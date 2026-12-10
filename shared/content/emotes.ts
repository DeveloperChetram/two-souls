import type { Pose } from './poses';

/**
 * Emotes shown in the toolbar (order = toolbar order and number keys 1..0).
 *
 * To add a simple emote, add an entry here; nothing else is needed.
 * For extra behaviour (e.g. triggering an action), add a handler in
 * `emoteExtras` in application/src/game/engine.ts.
 */
export interface EmoteDef {
  id: string;
  icon: string;
  name: string;
  /** Pose played while the emote shows (skipped when the character is sitting). */
  pose?: { id: Pose; ms: number };
  /** Can be used while sitting without standing up. */
  allowWhileSitting?: boolean;
  /** Burst of small hearts above the character. */
  heartBurst?: boolean;
}

export const EMOTES = [
  { id: 'heart', icon: '❤️', name: 'Heart', allowWhileSitting: true, heartBurst: true },
  { id: 'kiss', icon: '😘', name: 'Kiss' },
  { id: 'hug', icon: '🫂', name: 'Hug' },
  { id: 'rose', icon: '🌹', name: 'Give a rose' },
  { id: 'laugh', icon: '😂', name: 'Laugh', pose: { id: 'laugh', ms: 1600 }, allowWhileSitting: true },
  { id: 'smile', icon: '😊', name: 'Smile', allowWhileSitting: true },
  { id: 'wave', icon: '👋', name: 'Wave', pose: { id: 'wave', ms: 1600 } },
  { id: 'dance', icon: '💃', name: 'Dance' },
  { id: 'love', icon: '🥰', name: 'Love', allowWhileSitting: true, heartBurst: true },
  { id: 'cry', icon: '😢', name: 'Cry', pose: { id: 'cry', ms: 2800 }, allowWhileSitting: true },
] as const satisfies readonly EmoteDef[];

export type EmoteId = (typeof EMOTES)[number]['id'];

export const EMOTE_BY_ID: Readonly<Record<EmoteId, EmoteDef>> = Object.fromEntries(
  EMOTES.map((e) => [e.id, e]),
) as Record<EmoteId, EmoteDef>;

export function isEmoteId(v: unknown): v is EmoteId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(EMOTE_BY_ID, v);
}
