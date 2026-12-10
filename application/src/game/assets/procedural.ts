import type { SpritesBank } from '../world';
import { registerSprite } from './loader';

/**
 * Registers the sprites drawn in code (sprites.ts) under keys, so map layouts can
 * use them just like sheet frames: `tree.oak.0`, `tree.pine.2`, `bench`, `lamp`,
 * `rock`, `bush.0`, `fountain`, `gazebo`, `lovetree`.
 * Anchors match how the valley generator places them.
 */
export function registerProceduralSprites(SPR: SpritesBank): void {
  for (const [kind, variants] of Object.entries(SPR.trees)) {
    variants.forEach((v, i) => registerSprite(`tree.${kind}.${i}`, v));
  }
  registerSprite('lovetree', SPR.love);
  registerSprite('bench', { spr: SPR.bench, ox: 15, oy: 18 });
  registerSprite('lamp', { spr: SPR.lamp, ox: 6, oy: 34 });
  registerSprite('rock', { spr: SPR.rock, ox: 7, oy: 8 });
  SPR.bush.forEach((spr, i) => registerSprite(`bush.${i}`, { spr, ox: 9, oy: 12 }));
  registerSprite('fountain', { spr: SPR.fountain, ox: 30, oy: 42 });
  registerSprite('gazebo', { spr: SPR.gazebo, ox: 32, oy: 62 });
}
