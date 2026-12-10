import { MOVEMENT_CONSTANTS } from '../constants';
import type { Pose } from './poses';

/**
 * Couple actions: two-player animations that can require the partner's consent.
 *
 * Flow (server-authoritative):
 *   COUPLE_REQUEST  -> partner sees a prompt (or the action starts at once when `consent` is false)
 *   COUPLE_RESPONSE -> accept / decline
 *   COUPLE_START    -> both clients play the animation, anchored by the server
 *   COUPLE_END      -> finished, cancelled (either player) or interrupted (moved away / left)
 *
 * To add a couple action, add an entry here. If it uses a new pose, add the pose to
 * poses.ts and draw it in `drawChar` (application/src/game/player.ts). No server or
 * engine changes are needed. To count it for a quest, set `stat` and add a quest
 * with the same stat in quests.ts.
 */

export type CoupleCategory = 'affection' | 'intimate';

/** Visual effect played while the action runs. */
export type CoupleFx = 'hearts' | 'kiss' | 'notes' | 'moment';

export interface CoupleActionDef {
  id: string;
  name: string;
  icon: string;
  /**
   * 'intimate' actions can be turned off by each player in the menu; incoming
   * requests are then declined automatically.
   */
  category: CoupleCategory;
  /** The partner must accept before the action starts. */
  consent: boolean;
  /** Max distance (px) between the players the server accepts, with latency slack. */
  maxPartnerDist: number;
  durationMs: number;
  /** Pose of the player who asked, and of the partner. */
  poses: { initiator: Pose; partner: Pose };
  /** Distance (px) of each body from the shared anchor point. */
  gap: number;
  fx: CoupleFx;
  /** Sound effect name (see application/src/game/sound.ts). */
  sfx?: string;
  /** Couple stat incremented each time the action starts. */
  stat?: string;
  /** `{name}` is replaced with the other player's name. */
  text: {
    /** Shown to the partner when asked. */
    request: string;
    /** Shown to both when it starts. */
    started: string;
  };
}

const CLOSE = MOVEMENT_CONSTANTS.NEAR_DIST + 48;

export const COUPLE_REQUEST_TIMEOUT_MS = 15000;
/** After a decline, the same player waits this long before asking again. */
export const COUPLE_REQUEST_COOLDOWN_MS = 3000;

export const COUPLE_ACTIONS = [
  {
    id: 'cuddle',
    name: 'Cuddle',
    icon: '🤗',
    category: 'affection',
    consent: true,
    maxPartnerDist: CLOSE,
    durationMs: 9000,
    poses: { initiator: 'cuddle', partner: 'cuddle' },
    gap: 4.5,
    fx: 'hearts',
    sfx: 'heart',
    stat: 'cuddlesCount',
    text: { request: '{name} wants to cuddle 🤗', started: 'Cuddling with {name} 🤗' },
  },
  {
    id: 'nuzzle',
    name: 'Nuzzle',
    icon: '🥰',
    category: 'affection',
    consent: false,
    maxPartnerDist: CLOSE,
    durationMs: 2500,
    poses: { initiator: 'nuzzle', partner: 'nuzzle' },
    gap: 4,
    fx: 'hearts',
    sfx: 'pop',
    stat: 'nuzzlesCount',
    text: { request: '{name} wants to nuzzle 🥰', started: 'Nuzzling {name} 🥰' },
  },
  {
    id: 'forehead_kiss',
    name: 'Forehead kiss',
    icon: '😚',
    category: 'affection',
    consent: true,
    maxPartnerDist: CLOSE,
    durationMs: 3000,
    poses: { initiator: 'kiss', partner: 'nuzzle' },
    gap: 5,
    fx: 'kiss',
    sfx: 'kiss',
    stat: 'foreheadKissesCount',
    text: { request: '{name} wants to kiss your forehead 😚', started: 'A forehead kiss with {name} 😚' },
  },
  {
    id: 'slow_dance',
    name: 'Slow dance',
    icon: '💞',
    category: 'affection',
    consent: true,
    maxPartnerDist: CLOSE,
    durationMs: 12000,
    poses: { initiator: 'slowdance', partner: 'slowdance' },
    gap: 5,
    fx: 'notes',
    sfx: 'dance',
    stat: 'slowDancesCount',
    text: { request: '{name} asks you for a slow dance 💞', started: 'Slow dancing with {name} 💞' },
  },
  {
    id: 'tender_moment',
    name: 'Tender moment',
    icon: '❤️‍🔥',
    category: 'intimate',
    consent: true,
    maxPartnerDist: CLOSE,
    durationMs: 7000,
    poses: { initiator: 'cuddle', partner: 'cuddle' },
    gap: 4,
    fx: 'moment',
    sfx: 'heart',
    stat: 'momentsShared',
    text: { request: '{name} wants a tender moment ❤️‍🔥', started: 'A tender moment with {name} ❤️' },
  },
] as const satisfies readonly CoupleActionDef[];

export type CoupleActionId = (typeof COUPLE_ACTIONS)[number]['id'];

export const COUPLE_ACTION_BY_ID: Readonly<Record<CoupleActionId, CoupleActionDef>> =
  Object.fromEntries(COUPLE_ACTIONS.map((a) => [a.id, a])) as Record<CoupleActionId, CoupleActionDef>;

export function isCoupleActionId(v: unknown): v is CoupleActionId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(COUPLE_ACTION_BY_ID, v);
}

/** Fills `{name}` in a couple-action text template. */
export function coupleText(template: string, name: string): string {
  return template.replace(/\{name\}/g, name);
}
