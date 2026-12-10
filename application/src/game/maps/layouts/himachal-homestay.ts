import type { MapLayout } from '../types';

/**
 * The Apple Blossom Homestay, Old Manali: a private timber room with a double bed,
 * a stone fireplace and snow at the window. The bed and the fireside are couple
 * spots (cuddle, sleep together and wake up to the sunrise, a private night); the
 * wardrobe has cozy nightwear; the chest has quilts to change.
 */
export const HIMACHAL_HOMESTAY: MapLayout = {
  map: 'apple_blossom_cabin',
  tiles: {
    legend: { W: 'woodwall', f: 'woodfloor' },
    rows: [
      'WWWWWWWWWWWWWWWW',
      'WWWWWWWWWWWWWWWW',
      'WWWWWWWWWWWWWWWW',
      'WffffffffffffffW',
      'WffffffffffffffW',
      'WffffffffffffffW',
      'WffffffffffffffW',
      'WffffffffffffffW',
      'WffffffffffffffW',
      'WffffffffffffffW',
      'WffffffffffffffW',
      'WffffffffffffffW',
      'WWWWWWWffWWWWWWW',
    ],
  },
  objects: [
    // On the back wall
    { sprite: 'hp.in.painting', at: [5, 2.5] },
    { sprite: 'hp.in.window', at: [9, 2.75] },
    // The bed and its nightstands
    { sprite: 'hp.in.nightstand', at: [2.3, 4.6], solid: [-7, -5, 14, 5], light: { dy: 20, s: 0.6 } },
    { sprite: 'hp.in.bed', at: [5, 6.4], solid: [-22, -38, 44, 38] },
    { sprite: 'hp.in.nightstand', at: [7.7, 4.6], solid: [-7, -5, 14, 5], light: { dy: 20, s: 0.6 } },
    // Fireside
    { sprite: 'hp.in.rug.rose', at: [11.5, 6.7], ground: true },
    { sprite: 'hp.in.fireplace', at: [11.5, 4.3], solid: [-20, -10, 40, 10], light: { dy: 16, s: 1.7 } },
    { sprite: 'hp.in.wardrobe', at: [14, 4.6], solid: [-14, -6, 28, 6] },
    // A little table for two, the quilt chest, books
    { sprite: 'hp.in.cushion.rose', at: [2.9, 9.4], ground: true },
    { sprite: 'hp.in.cushion.gold', at: [5.15, 9.4], ground: true },
    { sprite: 'hp.in.lowtable', at: [4, 9.4], solid: [-15, -7, 30, 7], light: { dy: 14, s: 0.5 } },
    { sprite: 'hp.in.chest', at: [11.2, 11.4], solid: [-12, -6, 24, 6] },
    { sprite: 'hp.in.bookshelf', at: [14, 11.6], solid: [-14, -6, 28, 6] },
    { sprite: 'hp.in.plant', at: [1.6, 11.6], solid: [-5, -4, 10, 4] },
    { sprite: 'hp.in.runner', at: [8, 10.9], ground: true },
  ],
  uses: [
    { kind: 'wardrobe', at: [14, 5.3], label: 'Change into cozy nightwear 🌙', r: 20 },
    { kind: 'decor', at: [11.2, 11.9], label: 'Change the quilt 🛏️', r: 20 },
  ],
  spots: [
    {
      at: [9, 3.7],
      label: 'Look out of the window',
      say: 'Moonlight on the snow, the apple trees asleep under it ❄️🌙',
      duo: 'You lean against each other at the window, watching the snow fall ❄️💕',
      r: 18,
    },
    {
      at: [14, 12],
      label: 'Browse the bookshelf',
      say: 'Old travel diaries and a book of Pahari folk songs 📚',
      r: 16,
    },
  ],
  entries: {
    door: { at: [8, 11.4], dir: 'up' },
  },
  portals: [
    {
      id: 'exit',
      at: [8, 11.9],
      label: 'Step outside',
      to: 'old_manali:homestay',
      walk: { rect: [7, 12, 2, 1], dir: 'down' },
      r: 18,
      sfx: 'step',
    },
  ],
};
