import { Logger } from '@nestjs/common';
import { randomBytes } from 'crypto';
import {
  COUPLE_ACTION_BY_ID,
  COUPLE_REQUEST_COOLDOWN_MS,
  COUPLE_REQUEST_TIMEOUT_MS,
  type CoupleActionDef,
  type CoupleActionId,
  isCoupleActionId,
} from '../../../../shared/content';
import { PlayerRole, WS_EVENTS } from '../../../../shared/events';
import { GameEventBus } from '../events/game-event-bus';
import { ActiveClient, ActiveRoom, RoomMemoryService } from '../rooms/room-memory.service';

/** Why a request did not lead to an action. Sent in COUPLE_DECLINED. */
export type CoupleDeclineReason =
  | 'declined'
  | 'timeout'
  | 'withdrawn'
  | 'busy'
  | 'cooldown'
  | 'too_far'
  | 'unavailable';

/** Why a running action stopped. Sent in COUPLE_END. */
export type CoupleEndReason = 'done' | 'cancelled' | 'apart' | 'left';

type SendFn = (
  client: ActiveClient,
  type: string,
  data: Record<string, unknown>,
  room?: string,
  from?: PlayerRole,
) => void;

export interface CoupleActionDeps {
  roomMemory: RoomMemoryService;
  bus: GameEventBus;
  send: SendFn;
  logger: Logger;
}

/** Extra distance allowed while an action runs before it is ended as 'apart'. */
const APART_SLACK = 40;

/**
 * Server-authoritative couple actions with consent.
 *
 * The data lives in shared/content/couple-actions.ts; this class only runs the
 * request -> response -> start -> end state machine. One pending request and one
 * running action per room at a time.
 */
export class CoupleActionManager {
  constructor(private readonly deps: CoupleActionDeps) {}

  /** COUPLE_REQUEST from a player. */
  request(client: ActiveClient, data: Record<string, unknown>): void {
    const ctx = this.context(client);
    if (!ctx) return;
    const { room, partner } = ctx;
    const action = data.action;
    if (!isCoupleActionId(action)) return;
    const def = COUPLE_ACTION_BY_ID[action];
    const role = client.role!;
    const reject = (reason: CoupleDeclineReason) =>
      this.toClient(client, WS_EVENTS.COUPLE_DECLINED, { action, reason });

    if (!partner) return reject('unavailable');
    if (room.couple.active || room.couple.pending) return reject('busy');
    if ((room.couple.cooldownUntil[role] ?? 0) > Date.now()) return reject('cooldown');
    if (this.deps.roomMemory.distanceBetween(client, partner) > def.maxPartnerDist) {
      return reject('too_far');
    }

    if (!def.consent) {
      this.start(room, def, role);
      return;
    }

    const id = newId();
    const timer = setTimeout(() => this.expire(room, id), COUPLE_REQUEST_TIMEOUT_MS);
    timer.unref?.();
    room.couple.pending = {
      id,
      action,
      from: role,
      expiresAt: Date.now() + COUPLE_REQUEST_TIMEOUT_MS,
      timer,
    };
    const out = { id, action, expiresIn: COUPLE_REQUEST_TIMEOUT_MS };
    // Echo to the requester (from = own role) so it learns the id; the partner gets the prompt.
    this.deps.send(client, WS_EVENTS.COUPLE_REQUEST, out, room.roomCode, role);
    this.deps.send(partner, WS_EVENTS.COUPLE_REQUEST, out, room.roomCode, role);
  }

  /** COUPLE_RESPONSE from the asked player. */
  respond(client: ActiveClient, data: Record<string, unknown>): void {
    const ctx = this.context(client);
    if (!ctx) return;
    const { room, partner } = ctx;
    const pending = room.couple.pending;
    if (!pending || pending.id !== data.id || pending.from === client.role) return;

    clearTimeout(pending.timer);
    room.couple.pending = null;
    const def = COUPLE_ACTION_BY_ID[pending.action];
    const declined = (reason: CoupleDeclineReason) =>
      this.toBoth(room, WS_EVENTS.COUPLE_DECLINED, { id: pending.id, action: def.id, reason });

    if (data.accept !== true) {
      room.couple.cooldownUntil[pending.from] = Date.now() + COUPLE_REQUEST_COOLDOWN_MS;
      return declined('declined');
    }
    if (!partner) return declined('unavailable');
    if (this.deps.roomMemory.distanceBetween(client, partner) > def.maxPartnerDist) {
      return declined('too_far');
    }
    this.start(room, def, pending.from, pending.id);
  }

  /** COUPLE_CANCEL from either player: withdraw own request, or stop the running action. */
  cancel(client: ActiveClient): void {
    const ctx = this.context(client);
    if (!ctx) return;
    const { room } = ctx;
    const pending = room.couple.pending;
    if (pending && pending.from === client.role) {
      clearTimeout(pending.timer);
      room.couple.pending = null;
      this.toBoth(room, WS_EVENTS.COUPLE_DECLINED, {
        id: pending.id,
        action: pending.action,
        reason: 'withdrawn',
      });
      return;
    }
    if (room.couple.active) this.end(room, 'cancelled', client.role!);
  }

  /** Called after a position update: ends the running action if the players drifted apart. */
  checkDistance(client: ActiveClient): void {
    const ctx = this.context(client);
    if (!ctx?.room.couple.active) return;
    const def = COUPLE_ACTION_BY_ID[ctx.room.couple.active.action];
    const dist = ctx.partner ? this.deps.roomMemory.distanceBetween(client, ctx.partner) : Infinity;
    if (dist > def.maxPartnerDist + APART_SLACK) this.end(ctx.room, 'apart');
  }

  /** A player left the room (the client is already removed from `room.clients`). */
  onPlayerLeft(room: ActiveRoom, role: PlayerRole): void {
    const pending = room.couple.pending;
    if (pending) {
      clearTimeout(pending.timer);
      room.couple.pending = null;
      this.toBoth(room, WS_EVENTS.COUPLE_DECLINED, {
        id: pending.id,
        action: pending.action,
        reason: 'unavailable',
      });
    }
    if (room.couple.active) this.end(room, 'left', role);
  }

  private start(room: ActiveRoom, def: CoupleActionDef, initiator: PlayerRole, id = newId()): void {
    const a = room.clients.get(initiator);
    const b = room.clients.get(initiator === 'male' ? 'female' : 'male');
    if (!a || !b) return;

    const timer = setTimeout(() => this.end(room, 'done'), def.durationMs);
    timer.unref?.();
    room.couple.active = {
      id,
      action: def.id as CoupleActionId,
      initiator,
      endsAt: Date.now() + def.durationMs,
      timer,
    };

    this.toBoth(
      room,
      WS_EVENTS.COUPLE_START,
      {
        id,
        action: def.id,
        initiator,
        mx: Math.round((a.x + b.x) / 2),
        my: Math.round((a.y + b.y) / 2),
        left: a.x <= b.x ? a.role : b.role,
        durationMs: def.durationMs,
      },
      initiator,
    );
    this.deps.bus.emit('couple.started', {
      roomCode: room.roomCode,
      initiator,
      action: def.id,
      stat: def.stat,
    });
  }

  private end(room: ActiveRoom, reason: CoupleEndReason, by?: PlayerRole): void {
    const active = room.couple.active;
    if (!active) return;
    clearTimeout(active.timer);
    room.couple.active = null;
    this.toBoth(room, WS_EVENTS.COUPLE_END, {
      id: active.id,
      action: active.action,
      reason,
      ...(by ? { by } : {}),
    });
  }

  private expire(room: ActiveRoom, id: string): void {
    const pending = room.couple.pending;
    if (!pending || pending.id !== id) return;
    room.couple.pending = null;
    this.toBoth(room, WS_EVENTS.COUPLE_DECLINED, { id, action: pending.action, reason: 'timeout' });
  }

  private context(client: ActiveClient): { room: ActiveRoom; partner: ActiveClient | null } | null {
    if (!client.room || !client.role) return null;
    const room = this.deps.roomMemory.getRoom(client.room);
    if (!room) return null;
    room.lastActivity = Date.now();
    return { room, partner: this.deps.roomMemory.getPartner(client) };
  }

  private toClient(client: ActiveClient, type: string, data: Record<string, unknown>): void {
    this.deps.send(client, type, data, client.room ?? undefined);
  }

  private toBoth(room: ActiveRoom, type: string, data: Record<string, unknown>, from?: PlayerRole): void {
    for (const c of room.clients.values()) this.deps.send(c, type, data, room.roomCode, from);
  }
}

function newId(): string {
  return randomBytes(6).toString('hex');
}
