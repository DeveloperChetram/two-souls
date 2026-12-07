import {
  CHAT_EMOJIS,
  EMOTE_LIST,
  MOVEMENT_CONSTANTS,
  NETWORK_LIMITS,
  PROTOCOL_VERSION,
  QUICK_MESSAGES,
  ROOM_REGEX,
} from '@shared/constants';
import type { PlayerRole, Pose } from '@shared/events';

export function getDefaultWsUrl(): string {
  const envUrl = import.meta.env.VITE_WS_URL;
  if (typeof envUrl === 'string' && envUrl.trim()) return envUrl.trim();
  if (/^https?:$/.test(window.location.protocol)) {
    if (import.meta.env.DEV && window.location.port === '5173') {
      return `${window.location.protocol === 'https:' ? 'wss://' : 'ws://'}${window.location.hostname}:8080`;
    }
    return `${window.location.protocol === 'https:' ? 'wss://' : 'ws://'}${window.location.host}`;
  }
  return 'ws://localhost:8080';
}

export function getApiBaseUrl(): string {
  const envApi = import.meta.env.VITE_API_URL;
  if (typeof envApi === 'string' && envApi.trim()) return envApi.trim().replace(/\/$/, '');
  return '';
}

export const CONFIG = {
  get DEFAULT_WS_URL() {
    return getDefaultWsUrl();
  },
  PROTOCOL_VERSION,
  MOVE_SEND_MS: NETWORK_LIMITS.MOVE_SEND_MS,
  KEEPALIVE_MOVE_MS: NETWORK_LIMITS.KEEPALIVE_MOVE_MS,
  INTERP_DELAY: NETWORK_LIMITS.INTERP_DELAY_MS,
  PING_MS: NETWORK_LIMITS.PING_MS,
  PONG_TIMEOUT_MS: NETWORK_LIMITS.PONG_TIMEOUT_MS,
  JOIN_TIMEOUT_MS: NETWORK_LIMITS.JOIN_TIMEOUT_MS,
  MAX_RECONNECT: NETWORK_LIMITS.MAX_RECONNECT,
  WALK: MOVEMENT_CONSTANTS.WALK_SPEED,
  RUN: MOVEMENT_CONSTANTS.RUN_SPEED,
  NEAR: MOVEMENT_CONSTANTS.NEAR_DIST,
  NEAR_FAR: MOVEMENT_CONSTANTS.NEAR_FAR_DIST,
} as const;

export const ROLE_LABEL: Record<PlayerRole, string> = {
  male: 'Him · Male',
  female: 'Her · Female',
};

export const EMOTES = EMOTE_LIST;
export const EMOTE_BY_ID = Object.fromEntries(EMOTES.map((e) => [e.id, e])) as Record<
  string,
  (typeof EMOTES)[number]
>;
export const POSE_FOR: Record<string, [Pose, number]> = {
  wave: ['wave', 1600],
  cry: ['cry', 2800],
  laugh: ['laugh', 1600],
};

export const QUICK = QUICK_MESSAGES;
export { CHAT_EMOJIS };
export const ROOM_RE = ROOM_REGEX;
export const WORDS = [
  'rose',
  'moon',
  'star',
  'petal',
  'honey',
  'sugar',
  'cloud',
  'lily',
  'berry',
  'peach',
  'dream',
  'sunny',
];

export const HEART_COLS = ['#ff5c8a', '#ff7aa2', '#ff9fbd', '#ffc2d4'];
export const PETAL_COLS = ['#ffb3c6', '#ff8fab', '#ffd1dc', '#e8455f'];

export const TREE_LINES = [
  'A little bird sings a song just for you 🐦',
  'You find a heart-shaped leaf 🍃',
  'The leaves whisper softly…',
  'You rest in the shade for a moment 🌳',
  'Something rustles… just a shy squirrel 🐿️',
  'Sunlight dances through the branches ☀️',
];

export const POEMS = [
  '“Whatever our souls are made of, his and mine are the same.” — E. Brontë 📖',
  '“Grow old along with me! The best is yet to be.” — R. Browning 📖',
  '“I love thee to the depth and breadth and height my soul can reach.” — E. B. Browning 📖',
  '“Love is composed of a single soul inhabiting two bodies.” — Aristotle 📖',
];
