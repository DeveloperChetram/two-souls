import { MOVEMENT_CONSTANTS } from '../constants';

/**
 * Player actions relayed through PLAYER_ACTION.
 *
 * To add an action: add an entry here. TypeScript will then require a handler in
 * - server/src/modules/websocket/action-handlers.ts (validation + persistence)
 * - application/src/game/engine.ts `actionHandlers` (what the partner sees)
 */
export interface ActionDef {
  id: string;
  /**
   * When true, the server rejects the action unless the partner is online,
   * in the same area and within `maxPartnerDist`.
   */
  requiresPartner?: boolean;
  /**
   * Max distance (px) to the partner the server accepts. Includes slack for latency.
   * Handlers may also read it for actions where the partner is optional.
   */
  maxPartnerDist?: number;
  /**
   * Couple stat incremented (server-side, via the game event bus) each time the
   * action is accepted. Quests can track it through `QuestDefinition.stat`.
   */
  stat?: string;
  /**
   * World event (world-events.ts) that must be running: the server rejects the
   * action otherwise. Used by event interactions such as wishing on a shooting star.
   */
  event?: string;
  /** Minimum time (ms) between two of these actions from one player; faster ones are dropped by the server. */
  cooldownMs?: number;
}

/** Quilt themes for the homestay bed (PLAYER_ACTION `decor`). */
export const QUILT_THEMES = ['rose', 'pine', 'sky', 'honey'] as const;
export type QuiltTheme = (typeof QUILT_THEMES)[number];
export function isQuiltTheme(v: unknown): v is QuiltTheme {
  return typeof v === 'string' && (QUILT_THEMES as readonly string[]).includes(v);
}

const NEAR = MOVEMENT_CONSTANTS.NEAR_DIST;
const NEAR_FAR = MOVEMENT_CONSTANTS.NEAR_FAR_DIST;

export const ACTIONS = [
  { id: 'hug', requiresPartner: true, maxPartnerDist: NEAR + 48, stat: 'hugsCount' },
  { id: 'kiss', requiresPartner: true, maxPartnerDist: NEAR + 48, stat: 'kissesCount' },
  { id: 'hands', maxPartnerDist: NEAR + 56 },
  { id: 'dance', maxPartnerDist: NEAR_FAR + 50, stat: 'dancesCount' },
  { id: 'rose', requiresPartner: true, maxPartnerDist: NEAR_FAR + 50 },
  { id: 'blowkiss' },
  { id: 'hop' },
  { id: 'heart' },
  { id: 'pick' },
  { id: 'carve' },
  { id: 'skip' },
  { id: 'wish' },
  { id: 'piano' },
  { id: 'photo', stat: 'photosTaken' },
  { id: 'star_wish', event: 'shooting_stars', stat: 'starWishes', cooldownMs: 3500 },
  { id: 'lantern', event: 'lantern_festival', stat: 'lanternsReleased', cooldownMs: 3500 },
  // Himachal: snowball fights, snowmen built together, café orders.
  { id: 'snowball', cooldownMs: 450 },
  { id: 'snowball_hit', stat: 'snowballHits', cooldownMs: 300 },
  { id: 'snowman', requiresPartner: true, maxPartnerDist: NEAR_FAR + 90, cooldownMs: 700 },
  { id: 'order', cooldownMs: 800 },
  { id: 'decor', cooldownMs: 500 },
  /** 'Fun' in bed: which position (1-4), so both see the same scene. */
  { id: 'funpos', cooldownMs: 200 },
] as const satisfies readonly ActionDef[];

export type ActionId = (typeof ACTIONS)[number]['id'];

export const ACTION_BY_ID: Readonly<Record<ActionId, ActionDef>> = Object.fromEntries(
  ACTIONS.map((a) => [a.id, a]),
) as Record<ActionId, ActionDef>;

export function isActionId(v: unknown): v is ActionId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(ACTION_BY_ID, v);
}
