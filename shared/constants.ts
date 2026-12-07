export const PROTOCOL_VERSION = 1;

export const ROOM_REGEX = /^[a-z0-9][a-z0-9-]{2,31}$/;

export const TILE_SIZE = 16;
export const MAP_WIDTH_TILES = 96;
export const MAP_HEIGHT_TILES = 64;
export const WORLD_HEIGHT_TILES = 80;
export const WORLD_MAX_X = MAP_WIDTH_TILES * TILE_SIZE;
export const WORLD_MAX_Y = WORLD_HEIGHT_TILES * TILE_SIZE;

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
export const VALID_DIRS = new Set(['up', 'down', 'left', 'right']);
export const VALID_POSES = new Set(['sit', 'dance', 'wave', 'cry', 'laugh', 'hug', 'kiss']);
export const VALID_EMOTES = new Set([
  'heart',
  'kiss',
  'hug',
  'rose',
  'laugh',
  'smile',
  'wave',
  'dance',
  'love',
  'cry',
]);
export const VALID_ACTIONS = new Set([
  'hug',
  'kiss',
  'hands',
  'dance',
  'rose',
  'blowkiss',
  'hop',
  'heart',
  'pick',
  'carve',
  'skip',
  'wish',
  'piano',
  'photo',
]);

export const EMOTE_LIST = [
  { id: 'heart', e: '❤️', name: 'Heart' },
  { id: 'kiss', e: '😘', name: 'Kiss' },
  { id: 'hug', e: '🫂', name: 'Hug' },
  { id: 'rose', e: '🌹', name: 'Give a rose' },
  { id: 'laugh', e: '😂', name: 'Laugh' },
  { id: 'smile', e: '😊', name: 'Smile' },
  { id: 'wave', e: '👋', name: 'Wave' },
  { id: 'dance', e: '💃', name: 'Dance' },
  { id: 'love', e: '🥰', name: 'Love' },
  { id: 'cry', e: '😢', name: 'Cry' },
] as const;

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
export const TOTAL_PLACES = 13;

export interface QuestDefinition {
  id: string;
  title: string;
  description: string;
  target: number;
}

export const COUPLE_QUESTS: QuestDefinition[] = [
  {
    id: 'explore_world',
    title: 'Hand in Hand Explorers',
    description: 'Discover all 13 places across the world & interiors',
    target: TOTAL_PLACES,
  },
  {
    id: 'find_hearts',
    title: 'Hidden Hearts',
    description: 'Find all 8 hidden hearts tucked across the world',
    target: HIDDEN_HEART_COUNT,
  },
  {
    id: 'gather_bouquet',
    title: 'Bouquet Makers',
    description: 'Gather 10 flowers together',
    target: 10,
  },
  {
    id: 'carve_initials',
    title: 'Love Tree Promise',
    description: 'Carve your initials together at Sakura Hill',
    target: 1,
  },
  {
    id: 'fountain_wish',
    title: 'Fountain Wishes',
    description: 'Toss a coin & make a wish at Town Square',
    target: 1,
  },
];
