export const PROTOCOL_VERSION = 1;

/**
 * Room codes: six letters (new rooms, easy to share, e.g. "ROSEKX", stored lower case),
 * or the older long codes (12-32 letters, digits and dashes), which keep working.
 */
export const ROOM_REGEX = /^(?:[a-z]{6}|[a-z0-9][a-z0-9-]{11,31})$/;

export const TILE_SIZE = 16;
/** Size of the original valley map. World size comes from the maps (content/maps.ts: WORLD_MAX_X/Y). */
export const MAP_WIDTH_TILES = 96;
export const MAP_HEIGHT_TILES = 64;

export const NETWORK_LIMITS = {
  MOVE_SEND_MS: 66,
  KEEPALIVE_MOVE_MS: 3000,
  INTERP_DELAY_MS: 110,
  PING_MS: 4000,
  PONG_TIMEOUT_MS: 12000,
  JOIN_TIMEOUT_MS: 8000,
  MAX_RECONNECT: 12,
  MAX_MSG_BYTES: 16 * 1024,
  MAX_MSG_PER_SEC: 60,
  IDLE_TIMEOUT_MS: 120000,
} as const;

export const MOVEMENT_CONSTANTS = {
  WALK_SPEED: 62,
  RUN_SPEED: 112,
  NEAR_DIST: 42,
  NEAR_FAR_DIST: 140,
} as const;

export const VALID_ROLES = new Set(['male', 'female']);

export const QUICK_MESSAGES = [
  'I miss you!',
  'Come here.',
  "Let's explore.",
  'I love you.',
  'Follow me.',
  'Wait for me.',
  "Let's dance.",
  'You are cute.',
] as const;

export const CHAT_EMOJIS = ['❤️', '😘', '🥰', '😊', '😂', '🌹', '✨', '🥺', '😍', '💕', '🫶', '🌸'] as const;

export const HIDDEN_HEART_COUNT = 8;
export const COLLECTIBLE_FLOWER_COUNT = 22;
