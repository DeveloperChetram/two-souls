import { Logger } from '@nestjs/common';
import { randomBytes } from 'crypto';
import {
  COUPLE_ACTION_BY_ID,
  COUPLE_ANCHOR_REACH,
  COUPLE_INSIST_MIN_GAP_MS,
  COUPLE_INSIST_TAPS,
  COUPLE_REQUEST_COOLDOWN_MS,
  COUPLE_REQUEST_TIMEOUT_MS,
  type CoupleActionDef,
  type CoupleActionId,
  coupleAnchors,
  isCoupleActionId,
  MAP_BY_ID,
  mapIdAt,
  morningOffset,
  sameSpace,
} from '../../../../shared/content';
import { isFiniteNumber } from '../../utils/sanitize';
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
  | 'wrong_place'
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
    const at = anchorPoint(def, data.at);
    if (at === undefined || !placeOk(def, client, at) || !placeOk(def, partner, at)) {
      return reject('wrong_place');
    }

    if (!def.consent) {
      this.start(room, def, role, undefined, at);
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
      at,
      effort: 0,
      lastTap: {},
    };
    const out = { id, action, expiresIn: COUPLE_REQUEST_TIMEOUT_MS, insist: canInsist(def, partner) };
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
    if (!placeOk(def, client, pending.at) || !placeOk(def, partner, pending.at)) {
      return declined('wrong_place');
    }
    this.start(room, def, pending.from, pending.id, pending.at);
  }

  /**
   * COUPLE_EFFORT: insisting on a pending request. Each tap from the one who asked
   * fills the bar a step, each push-back from the partner empties it a step; full,
   * the action starts. The partner can still say no at any time (COUPLE_RESPONSE).
   */
  effort(client: ActiveClient, data: Record<string, unknown>): void {
    const ctx = this.context(client);
    if (!ctx) return;
    const { room, partner } = ctx;
    const pending = room.couple.pending;
    if (!pending || pending.id !== data.id || !partner) return;
    const def = COUPLE_ACTION_BY_ID[pending.action];
    const asker = pending.from === client.role;
    if (data.push !== (asker ? 1 : -1)) return;
    // Intimate: only if the partner (the one asked) allowed it.
    if (asker && !canInsist(def, partner)) return;
    const t = Date.now();
    const role = client.role!;
    if (t - (pending.lastTap[role] ?? -Infinity) < COUPLE_INSIST_MIN_GAP_MS) return;
    pending.lastTap[role] = t;
    const step = 1 / COUPLE_INSIST_TAPS[def.category];
    pending.effort = Math.min(1, Math.max(0, pending.effort + (asker ? step : -step)));
    if (asker) {
      // Insisting keeps the request open.
      clearTimeout(pending.timer);
      pending.timer = setTimeout(() => this.expire(room, pending.id), COUPLE_REQUEST_TIMEOUT_MS);
      pending.timer.unref?.();
      pending.expiresAt = t + COUPLE_REQUEST_TIMEOUT_MS;
    }
    const full = pending.effort >= 1 - 1e-9;
    this.toBoth(room, WS_EVENTS.COUPLE_EFFORT, {
      id: pending.id,
      effort: full ? 1 : Math.round(pending.effort * 1000) / 1000,
      expiresIn: Math.max(0, pending.expiresAt - t),
    });
    if (!full) return;
    clearTimeout(pending.timer);
    room.couple.pending = null;
    const declined = (reason: CoupleDeclineReason) =>
      this.toBoth(room, WS_EVENTS.COUPLE_DECLINED, { id: pending.id, action: def.id, reason });
    if (this.deps.roomMemory.distanceBetween(client, partner) > def.maxPartnerDist) return declined('too_far');
    if (!placeOk(def, client, pending.at) || !placeOk(def, partner, pending.at)) return declined('wrong_place');
    this.start(room, def, pending.from, pending.id, pending.at, true);
  }

  /** COUPLE_PREFS: what the player allows their partner to insist on. */
  prefs(client: ActiveClient, data: Record<string, unknown>): void {
    client.insistIntimate = data.insistIntimate === true;
    // Tell the partner's pending request whether insisting is possible now.
    const ctx = this.context(client);
    const pending = ctx?.room.couple.pending;
    if (!ctx || !pending || pending.from === client.role) return;
    const asker = ctx.partner;
    if (asker) {
      this.deps.send(
        asker,
        WS_EVENTS.COUPLE_EFFORT,
        { id: pending.id, effort: pending.effort, insist: canInsist(COUPLE_ACTION_BY_ID[pending.action], client) },
        ctx.room.roomCode,
      );
    }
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
    const active = ctx.room.couple.active;
    const def = COUPLE_ACTION_BY_ID[active.action];
    // Carrying: the partner is held until put down (✕) or they step down (by moving),
    // however far the carrier walks; the rider's own updates can lag (a door, a tab in
    // the background), so distance never ends it.
    if (def.arrange === 'carry') return;
    const dist = ctx.partner ? this.deps.roomMemory.distanceBetween(client, ctx.partner) : Infinity;
    if (dist <= def.maxPartnerDist + APART_SLACK) return;
    this.end(ctx.room, 'apart');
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

  private start(
    room: ActiveRoom,
    def: CoupleActionDef,
    initiator: PlayerRole,
    id = newId(),
    at: { x: number; y: number } | null = null,
    insisted = false,
  ): void {
    const a = room.clients.get(initiator);
    const b = room.clients.get(initiator === 'male' ? 'female' : 'male');
    if (!a || !b) return;

    // A carry has no time limit: it lasts until put down.
    const held = def.arrange === 'carry';
    const timer = held ? undefined : setTimeout(() => this.end(room, 'done'), def.durationMs);
    timer?.unref?.();
    room.couple.active = {
      id,
      action: def.id as CoupleActionId,
      initiator,
      endsAt: held ? Number.POSITIVE_INFINITY : Date.now() + def.durationMs,
      timer,
    };

    this.toBoth(
      room,
      WS_EVENTS.COUPLE_START,
      {
        id,
        action: def.id,
        initiator,
        mx: at ? at.x : Math.round((a.x + b.x) / 2),
        my: at ? at.y : Math.round((a.y + b.y) / 2),
        left: a.x <= b.x ? a.role : b.role,
        // 0: until put down (a carry).
        durationMs: held ? 0 : def.durationMs,
        insisted,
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
    if (reason === 'done' && COUPLE_ACTION_BY_ID[active.action].morning) {
      room.clockOffsetMs = morningOffset(Date.now(), room.clockOffsetMs);
      this.toBoth(room, WS_EVENTS.WORLD_CLOCK, { offsetMs: room.clockOffsetMs, reason: 'morning' });
    }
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

/**
 * The spot of an anchored action, from the request (`at`), rounded; null for actions
 * without a place; undefined when the request lacks a valid spot.
 */
function anchorPoint(def: CoupleActionDef, raw: unknown): { x: number; y: number } | null | undefined {
  if (!coupleAnchors(def).length) return null;
  const at = raw as { x?: unknown; y?: unknown } | null;
  if (!at || !isFiniteNumber(at.x) || !isFiniteNumber(at.y)) return undefined;
  return { x: Math.round(at.x), y: Math.round(at.y) };
}

/** The player is where the action can happen: at its spot, and on snow when it needs snow. */
function placeOk(def: CoupleActionDef, c: ActiveClient, at: { x: number; y: number } | null): boolean {
  if (def.place?.snow && MAP_BY_ID[c.mapId].weather !== 'snow') return false;
  if (!at) return true;
  if (!sameSpace(mapIdAt(at.x, at.y), c.mapId)) return false;
  return Math.hypot(c.x - at.x, c.y - at.y) <= COUPLE_ANCHOR_REACH;
}

function newId(): string {
  return randomBytes(6).toString('hex');
}

/** Can the one asking insist (tap to fill the effort bar)? Intimate: if the partner allowed it. */
function canInsist(def: CoupleActionDef, asked: ActiveClient): boolean {
  return def.category !== 'intimate' || asked.insistIntimate === true;
}
