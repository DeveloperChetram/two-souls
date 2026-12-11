import { Logger } from '@nestjs/common';
import { COLLECTIBLE_FLOWER_COUNT, HIDDEN_HEART_COUNT } from '../../../../shared/constants';
import {
  type ActionDef,
  type ActionId,
  FLOWER_KIND_IDS,
  isFlowerKind,
  isQuiltTheme,
  isSnowmanSite,
  MAP_BY_ID,
  mapIdAt,
  SNOWMAN_STEPS,
} from '../../../../shared/content';
import { PlayerRole } from '../../../../shared/events';
import { clamp, isFiniteNumber } from '../../utils/sanitize';
import { CoupleSessionsService } from '../couple-sessions/couple-sessions.service';
import { GameEventBus } from '../events/game-event-bus';
import { InventoryService } from '../inventory/inventory.service';
import { ActiveClient, ActiveRoom } from '../rooms/room-memory.service';
import { RoomsService } from '../rooms/rooms.service';

export interface ActionContext {
  def: ActionDef;
  data: Record<string, unknown>;
  client: ActiveClient & { room: string; role: PlayerRole };
  room: ActiveRoom;
  partner: ActiveClient | null;
  /** Distance to the partner in px; Infinity when absent or in another area. */
  dist: number;
}

/**
 * Returns the payload relayed to the partner (`action` is added automatically),
 * or null to reject the action.
 */
export type ActionHandler = (
  ctx: ActionContext,
) => Record<string, unknown> | null | Promise<Record<string, unknown> | null>;

export interface ActionDeps {
  roomsService: RoomsService;
  inventoryService: InventoryService;
  coupleSessionsService: CoupleSessionsService;
  bus: GameEventBus;
  logger: Logger;
}

const FLOWER_REGROW_MS = 120000;
/** Farthest a snowball can be thrown (px). */
const SNOWBALL_RANGE = 240;
/** Café orders the client can show (application/src/game/features/cafe.ts). */
const CAFE_ITEMS = new Set(['chai', 'coffee', 'cocoa', 'maggi', 'siddu', 'pie']);

/**
 * One handler per action in shared/content/actions.ts; the Record type enforces that.
 *
 * Handlers validate and update room state. Stats declared with `stat` on the action
 * definition are counted by the gateway (`action.performed`); quests react to
 * `stat.changed` events, so handlers never call the quest service directly.
 */
export function createActionHandlers(deps: ActionDeps): Record<ActionId, ActionHandler> {
  const { roomsService, inventoryService, coupleSessionsService, bus, logger } = deps;
  const statChanged = (roomCode: string, stat: string, value: number) =>
    bus.emit('stat.changed', { roomCode, stat, value });

  const coupleMove: ActionHandler = ({ data: d }) => {
    if (!isFiniteNumber(d.mx) || !isFiniteNumber(d.my)) return null;
    if (d.left !== 'male' && d.left !== 'female') return null;
    return { mx: d.mx, my: d.my, left: d.left };
  };

  return {
    hug: coupleMove,
    kiss: coupleMove,

    hands: ({ def, data: d, room, partner, dist }) => {
      const on = Boolean(d.on);
      if (on && (!partner || dist > def.maxPartnerDist!)) return null;
      room.holding = on && Boolean(partner);
      return { on };
    },

    dance: ({ def, data: d, partner, dist }) => {
      const couple = Boolean(d.couple) && Boolean(partner) && dist <= def.maxPartnerDist!;
      return { couple };
    },

    rose: async ({ data: d, client, partner }) => {
      let kind: string = isFlowerKind(d.kind) ? d.kind : 'rose';
      try {
        kind = await inventoryService.consumeAndGiftFlower(client.room, client.role, partner!.role!);
      } catch (err) {
        logger.error('Failed flower gift persistence', err);
      }
      return { kind };
    },

    heart: ({ data: d, client, room }) => {
      if (!isFiniteNumber(d.id)) return null;
      const id = Math.trunc(d.id);
      if (id < 0 || id >= HIDDEN_HEART_COUNT) return null;
      if (!room.foundHearts.has(id)) {
        room.foundHearts.add(id);
        room.stats.hearts = room.foundHearts.size;
        void Promise.all([
          roomsService.recordHeartFound(client.room, id),
          roomsService.syncHeartCount(client.room, room.foundHearts.size),
          inventoryService.addHeartCollectible(client.room, client.role, id),
          coupleSessionsService.incrementStat(client.room, 'heartsFound'),
        ]).catch((err) => logger.error('Failed heart persistence', err));
        statChanged(client.room, 'heartsFound', room.foundHearts.size);
      }
      return { id };
    },

    pick: ({ data: d, client, room }) => {
      if (!isFiniteNumber(d.id)) return null;
      const id = Math.trunc(d.id);
      if (id < 0 || id >= COLLECTIBLE_FLOWER_COUNT) return null;
      const now = Date.now();
      if ((room.pickedFlowers.get(id) ?? 0) > now) return null;
      room.pickedFlowers.set(id, now + FLOWER_REGROW_MS);
      room.stats.picked += 1;
      room.stats.together += 1;
      const kind = isFlowerKind(d.kind) ? d.kind : FLOWER_KIND_IDS[id % FLOWER_KIND_IDS.length];
      void Promise.all([
        inventoryService.addFlower(client.room, client.role, kind),
        roomsService.recordFlowerPicked(client.room),
        coupleSessionsService.incrementStat(client.room, 'flowersTogether'),
      ]).catch((err) => logger.error('Failed flower pick persistence', err));
      statChanged(client.room, 'flowersTogether', room.stats.together);
      return { id };
    },

    carve: ({ client, room }) => {
      if (!room.carved) {
        const maleName = room.clients.get('male')?.name || (client.role === 'male' ? client.name : 'Him');
        const femaleName =
          room.clients.get('female')?.name || (client.role === 'female' ? client.name : 'Her');
        room.carved = {
          a: (maleName || 'Him').slice(0, 10),
          b: (femaleName || 'Her').slice(0, 10),
        };
        void roomsService
          .recordCarved(client.room, room.carved)
          .catch((err) => logger.error('Failed carve persistence', err));
        statChanged(client.room, 'initialsCarved', 1);
      }
      return {};
    },

    wish: ({ client, room }) => {
      room.stats.wishes += 1;
      void Promise.all([
        roomsService.recordWish(client.room),
        coupleSessionsService.incrementStat(client.room, 'wishesMade'),
      ]).catch((err) => logger.error('Failed wish persistence', err));
      statChanged(client.room, 'wishesMade', room.stats.wishes);
      return {};
    },

    skip: ({ data: d }) => {
      if (!isFiniteNumber(d.x) || !isFiniteNumber(d.y)) return null;
      return {
        x: Math.round(d.x),
        y: Math.round(d.y),
        hops: isFiniteNumber(d.hops) ? clamp(Math.trunc(d.hops), 1, 6) : 1,
      };
    },

    photo: () => ({}),

    blowkiss: () => ({}),
    hop: () => ({}),
    piano: () => ({}),

    // World event actions: the gateway already checked that their event is running.
    star_wish: () => ({}),
    lantern: () => ({}),

    // Snowball fights happen on snowy maps only; the throw is relayed for the partner to dodge.
    snowball: ({ data: d, client }) => {
      if (MAP_BY_ID[mapIdAt(client.x, client.y)].weather !== 'snow') return null;
      if (!isFiniteNumber(d.tx) || !isFiniteNumber(d.ty)) return null;
      const dx = d.tx - client.x;
      const dy = d.ty - client.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) return null;
      const k = Math.min(1, SNOWBALL_RANGE / len);
      return {
        x: Math.round(client.x),
        y: Math.round(client.y),
        tx: Math.round(client.x + dx * k),
        ty: Math.round(client.y + dy * k),
      };
    },

    // Sent by the player who got hit (they are the one who could have dodged).
    snowball_hit: ({ partner, dist }) => (partner && dist <= SNOWBALL_RANGE + 60 ? {} : null),

    // One step of a snowman, by turns: the gateway checked the partner is close by.
    snowman: ({ data: d, client, room }) => {
      if (!isSnowmanSite(d.site) || !isFiniteNumber(d.stage)) return null;
      const cur = room.snowmen.get(d.site) ?? { stage: 0, last: null };
      if (cur.stage >= SNOWMAN_STEPS.length || Math.trunc(d.stage) !== cur.stage + 1) return null;
      if (cur.last === client.role) return null;
      const step = SNOWMAN_STEPS[cur.stage];
      const next = {
        stage: cur.stage + 1,
        last: client.role,
        scarf: step.id === 'scarf' ? client.role : cur.scarf,
      };
      room.snowmen.set(d.site, next);
      if (next.stage === SNOWMAN_STEPS.length) {
        bus.emit('action.performed', {
          roomCode: client.room,
          role: client.role,
          action: 'snowman',
          stat: 'snowmenBuilt',
        });
      }
      return { site: d.site, stage: next.stage, last: client.role, scarf: next.scarf ?? null };
    },

    order: ({ data: d }) => (typeof d.item === 'string' && CAFE_ITEMS.has(d.item) ? { item: d.item } : null),

    decor: ({ data: d }) => (isQuiltTheme(d.theme) ? { theme: d.theme } : null),
    funpos: ({ data: d }) => (Number.isInteger(d.pos) && (d.pos as number) >= 1 && (d.pos as number) <= 4 ? { pos: d.pos } : null),
  };
}
