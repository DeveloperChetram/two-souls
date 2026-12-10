import { COLLECTIBLE_FLOWER_COUNT, HIDDEN_HEART_COUNT, TILE_SIZE } from '../../../shared/constants';
import { COUPLE_QUESTS, WORLD_MAX_X, WORLD_MAX_Y } from '../../../shared/content';

export const SPAWN_POSITIONS = {
  male: { x: 616, y: 548 },
  female: { x: 664, y: 548 },
} as const;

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
