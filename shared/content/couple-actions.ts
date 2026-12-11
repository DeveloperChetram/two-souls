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
 *
 * Optional parts, all data:
 * - `place`: only next to a kind of spot (a bed, a bonfire, a café table...) or on snow.
 *   The client sends the spot's position; the server checks both players are there.
 * - `arrange`: how the two are placed (facing each other, side by side, on the spot's
 *   seats, or one carrying the other while walking).
 * - `scene`: timed steps (poses, fades, captions), e.g. falling asleep and waking up.
 * - `morning`: completing it moves the room's clock to the next morning.
 */

export type CoupleCategory = 'affection' | 'intimate';

/** Visual effect played while the action runs. */
export type CoupleFx = 'hearts' | 'kiss' | 'notes' | 'moment' | 'snow' | 'embers' | 'flash' | 'zzz';

/** Kinds of spots a couple action can be tied to (placed by map layouts). */
export type CoupleAnchor = 'bed' | 'bonfire' | 'bench' | 'table' | 'hearth';

/**
 * How the two players are placed:
 * - face: facing each other around the middle point (default)
 * - side: side by side at the middle point, facing the way their poses say
 * - seats: on the seats of the spot (bed pillows, bench, chairs, around the fire)
 * - carry: the initiator carries the partner and can walk around
 */
export type CoupleArrange = 'face' | 'side' | 'seats' | 'carry';

/** Drawn over both players while the action runs. */
export type CoupleOverlay = 'blanket' | 'quilt' | 'cups';

/** Full-screen fade of a scene step. */
export type CoupleFade = 'night' | 'black' | 'morning' | 'none';

export interface CoupleSceneStep {
  /** Time since the start, ms. */
  at: number;
  poses?: { initiator: Pose; partner: Pose };
  fade?: CoupleFade;
  /** Caption shown on the fade; `{name}` is the other player's name. */
  text?: string;
}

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
  /** How long it lasts. Carry actions ignore it: they last until put down. */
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
    /** Shown when it starts (to both, unless `initiator` is set). */
    started: string;
    /** Shown to the player who asked, when it starts. */
    initiator?: string;
  };
  /** Where it can happen; without it, anywhere next to the partner. */
  place?: { anchors?: readonly CoupleAnchor[]; snow?: boolean };
  arrange?: CoupleArrange;
  overlay?: CoupleOverlay;
  scene?: readonly CoupleSceneStep[];
  /** When it runs to the end, the room's clock jumps to the next morning. */
  morning?: boolean;
}

const CLOSE = MOVEMENT_CONSTANTS.NEAR_DIST + 48;

export const COUPLE_REQUEST_TIMEOUT_MS = 15000;
/** Max distance (px) of each player from the spot of a `place.anchors` action. */
export const COUPLE_ANCHOR_REACH = 72;
/** After a decline, the same player waits this long before asking again. */
export const COUPLE_REQUEST_COOLDOWN_MS = 3000;
/**
 * Insisting: taps on a pending request that fill the effort bar (each push-back from
 * the partner takes one away). Intimate actions take more effort, and only when the
 * partner has allowed it in their own menu.
 */
export const COUPLE_INSIST_TAPS: Record<CoupleCategory, number> = { affection: 6, intimate: 12 };
/** Taps closer together than this count once (per player). */
export const COUPLE_INSIST_MIN_GAP_MS = 90;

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
  {
    id: 'piggyback',
    name: 'Piggyback ride',
    icon: '🐨',
    category: 'affection',
    consent: true,
    maxPartnerDist: CLOSE,
    durationMs: 180000,
    poses: { initiator: 'carry', partner: 'ride' },
    gap: 0,
    fx: 'hearts',
    sfx: 'hop',
    stat: 'carriesCount',
    arrange: 'carry',
    text: {
      request: '{name} offers you a piggyback ride 🐨',
      started: 'Riding on {name}’s back 🐨 (move to hop down)',
      initiator: 'Carrying {name} on your back 🐨',
    },
  },
  {
    id: 'carry_arms',
    name: 'Sweep off their feet',
    icon: '🫶',
    category: 'affection',
    consent: true,
    maxPartnerDist: CLOSE,
    durationMs: 120000,
    poses: { initiator: 'liftcarry', partner: 'cradled' },
    gap: 0,
    fx: 'hearts',
    sfx: 'heart',
    stat: 'carriesCount',
    arrange: 'carry',
    text: {
      request: '{name} wants to sweep you off your feet 🫶',
      started: 'In {name}’s arms 🫶 (move to step down)',
      initiator: 'Carrying {name} in your arms 🫶',
    },
  },
  {
    id: 'couple_selfie',
    name: 'Couple selfie',
    icon: '🤳',
    category: 'affection',
    consent: true,
    maxPartnerDist: CLOSE,
    durationMs: 3600,
    poses: { initiator: 'selfie', partner: 'lean' },
    gap: 6,
    fx: 'flash',
    sfx: 'pop',
    stat: 'selfiesTaken',
    arrange: 'side',
    text: { request: '{name} wants a selfie together 🤳', started: 'Squeeze in… say cheese! 🤳' },
  },
  {
    id: 'snow_angels',
    name: 'Snow angels',
    icon: '👼',
    category: 'affection',
    consent: true,
    maxPartnerDist: CLOSE,
    durationMs: 7000,
    poses: { initiator: 'angel', partner: 'angel' },
    gap: 11,
    fx: 'snow',
    sfx: 'pop',
    stat: 'snowAngels',
    arrange: 'side',
    place: { snow: true },
    text: { request: '{name} wants to make snow angels together 👼❄️', started: 'Making snow angels with {name} 👼' },
  },
  {
    id: 'warm_hands',
    name: 'Warm hands by the fire',
    icon: '🔥',
    category: 'affection',
    consent: true,
    maxPartnerDist: CLOSE + 12,
    durationMs: 11000,
    poses: { initiator: 'warmhands', partner: 'warmhands' },
    gap: 0,
    fx: 'embers',
    sfx: 'pop',
    stat: 'handsWarmed',
    arrange: 'seats',
    place: { anchors: ['bonfire', 'hearth'] },
    text: { request: '{name} wants to warm your hands by the fire 🔥', started: 'Warming your hands together by the fire 🔥' },
  },
  {
    id: 'shared_blanket',
    name: 'Share a blanket',
    icon: '🧣',
    category: 'affection',
    consent: true,
    maxPartnerDist: CLOSE + 12,
    durationMs: 22000,
    poses: { initiator: 'blanket', partner: 'blanket' },
    gap: 0,
    fx: 'hearts',
    sfx: 'heart',
    stat: 'blanketsShared',
    arrange: 'seats',
    overlay: 'blanket',
    place: { anchors: ['bench', 'bonfire', 'hearth'] },
    text: { request: '{name} opens a blanket for two 🧣', started: 'Snuggled under one blanket with {name} 🧣' },
  },
  {
    id: 'cafe_date',
    name: 'Café date',
    icon: '☕',
    category: 'affection',
    consent: true,
    maxPartnerDist: CLOSE + 16,
    durationMs: 26000,
    poses: { initiator: 'cafesit', partner: 'cafesit' },
    gap: 0,
    fx: 'hearts',
    sfx: 'chime',
    stat: 'cafeDates',
    arrange: 'seats',
    overlay: 'cups',
    place: { anchors: ['table'] },
    text: { request: '{name} asks you on a café date ☕💕', started: 'A café date with {name} ☕💕' },
  },
  {
    id: 'bed_cuddle',
    name: 'Cuddle in bed',
    icon: '🛏️',
    category: 'affection',
    consent: true,
    maxPartnerDist: CLOSE + 16,
    durationMs: 20000,
    poses: { initiator: 'bedcuddle', partner: 'bedcuddle' },
    gap: 0,
    fx: 'hearts',
    sfx: 'heart',
    stat: 'bedCuddles',
    arrange: 'seats',
    overlay: 'quilt',
    place: { anchors: ['bed'] },
    text: { request: '{name} wants to cuddle under the quilt 🛏️💕', started: 'Cuddled up under the quilt with {name} 🛏️' },
  },
  {
    id: 'sleep_together',
    name: 'Sleep together',
    icon: '🌙',
    category: 'affection',
    consent: true,
    maxPartnerDist: CLOSE + 16,
    durationMs: 19000,
    poses: { initiator: 'bedcuddle', partner: 'bedcuddle' },
    gap: 0,
    fx: 'zzz',
    sfx: 'chime',
    stat: 'nightsTogether',
    arrange: 'seats',
    overlay: 'quilt',
    place: { anchors: ['bed'] },
    morning: true,
    scene: [
      { at: 4200, fade: 'night', text: 'The fire burns low… sweet dreams 🌙', poses: { initiator: 'sleep', partner: 'sleep' } },
      { at: 12000, fade: 'morning', text: '☀️ Good morning, {name}' },
      { at: 14500, fade: 'none', poses: { initiator: 'awake', partner: 'awake' } },
    ],
    text: { request: '{name} invites you to sleep together tonight 🌙', started: 'Drifting off next to {name} 🌙' },
  },
  {
    id: 'spend_night',
    name: 'Spend the night',
    icon: '🕯️',
    category: 'intimate',
    consent: true,
    maxPartnerDist: CLOSE + 16,
    durationMs: 21000,
    poses: { initiator: 'bedcuddle', partner: 'bedcuddle' },
    gap: 0,
    fx: 'moment',
    sfx: 'kiss',
    stat: 'nightsShared',
    arrange: 'seats',
    overlay: 'quilt',
    place: { anchors: ['bed'] },
    morning: true,
    scene: [
      { at: 3800, fade: 'black', text: '💞', poses: { initiator: 'sleep', partner: 'sleep' } },
      { at: 13000, fade: 'morning', text: 'The next morning… ☀️' },
      { at: 15800, fade: 'none', poses: { initiator: 'awake', partner: 'awake' } },
    ],
    text: { request: '{name} wants to spend the night with you 🕯️', started: 'A private night with {name} 🕯️' },
  },
  {
    // Under the quilt together: the quilt rocks up and down, hearts rise; then a soft
    // fade, and they cuddle. Nothing explicit is drawn.
    id: 'bed_fun',
    name: 'Fun',
    icon: '💕',
    category: 'intimate',
    consent: true,
    maxPartnerDist: CLOSE + 16,
    durationMs: 45000,
    poses: { initiator: 'bedfun', partner: 'bedfun' },
    gap: 0,
    fx: 'hearts',
    sfx: 'heart',
    stat: 'momentsShared',
    arrange: 'seats',
    overlay: 'quilt',
    place: { anchors: ['bed'] },
    // Positions switch with 1-4 while it plays (application: systems/fun-scene.ts).
    scene: [
      { at: 38000, fade: 'black', text: '💞' },
      { at: 40500, fade: 'none', poses: { initiator: 'bedcuddle', partner: 'bedcuddle' } },
    ],
    text: {
      request: '{name} wants to have some fun under the quilt 😘',
      started: 'Having fun with {name} under the quilt 💕',
    },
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

/** The anchors (spot kinds) a couple action needs, or none. */
export function coupleAnchors(def: CoupleActionDef): readonly CoupleAnchor[] {
  return def.place?.anchors ?? [];
}
