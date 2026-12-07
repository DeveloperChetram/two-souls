import {
  COLLECTIBLE_FLOWER_COUNT,
  COUPLE_QUESTS,
  HIDDEN_HEART_COUNT,
  TILE_SIZE,
  WORLD_MAX_X,
  WORLD_MAX_Y,
} from '../../../shared/constants';

export const SPAWN_POSITIONS = {
  male: { x: 616, y: 548 },
  female: { x: 664, y: 548 },
} as const;

export const VALID_FLOWER_KINDS = new Set(['rose', 'tulip', 'daisy', 'lavender']);

export const VALID_ZONE_IDS = new Set([
  'pier',
  'bridge',
  'square',
  'hill',
  'village',
  'garden',
  'clearing',
  'woods',
  'lake',
  'meadow',
  'cottage',
  'bakery',
  'library',
]);

export const WORLD_BOUNDS = {
  minX: 0,
  minY: 0,
  maxX: WORLD_MAX_X,
  maxY: WORLD_MAX_Y,
  tileSize: TILE_SIZE,
  heartCount: HIDDEN_HEART_COUNT,
  flowerCount: COLLECTIBLE_FLOWER_COUNT,
};

export function createInitialActiveQuests() {
  return COUPLE_QUESTS.map((q) => ({
    questId: q.id,
    title: q.title,
    description: q.description,
    progress: 0,
    target: q.target,
  }));
}
