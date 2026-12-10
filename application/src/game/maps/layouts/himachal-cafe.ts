import type { MapLayout } from '../types';

/**
 * The Cushion Café, Old Manali: floor cushions round low tables, a bukhari stove,
 * fairy lights, chai on the boil. Order at the counter, then share a table for a
 * café date (couple action `cafe_date`, at any low table).
 */
export const HIMACHAL_CAFE: MapLayout = {
  map: 'cushion_cafe',
  tiles: {
    legend: { W: 'woodwall', f: 'woodfloor' },
    rows: [
      'WWWWWWWWWWWWWWWWWW',
      'WWWWWWWWWWWWWWWWWW',
      'WWWWWWWWWWWWWWWWWW',
      'WffffffffffffffffW',
      'WffffffffffffffffW',
      'WffffffffffffffffW',
      'WffffffffffffffffW',
      'WffffffffffffffffW',
      'WffffffffffffffffW',
      'WffffffffffffffffW',
      'WffffffffffffffffW',
      'WffffffffffffffffW',
      'WWWWWWWWffWWWWWWWW',
    ],
  },
  objects: [
    // On the back wall
    { sprite: 'hp.in.fairy', at: [9, 1.4] },
    { sprite: 'hp.in.menu', at: [9.2, 2.8] },
    { sprite: 'hp.in.window', at: [11.8, 2.75] },
    { sprite: 'hp.in.window', at: [14.1, 2.75] },
    // Counter and stove
    { sprite: 'hp.in.counter', at: [4.5, 4.4], solid: [-48, -12, 96, 12], light: { dy: 22, s: 0.8 } },
    { sprite: 'hp.in.plant', at: [8.4, 4.3], solid: [-5, -4, 10, 4] },
    { sprite: 'hp.in.rug.sky', at: [14.4, 6.4], ground: true },
    { sprite: 'hp.in.bukhari', at: [15.6, 4.2], solid: [-8, -6, 16, 6], light: { dy: 10, s: 1.3 } },
    { sprite: 'hp.in.guitar', at: [16.3, 8.2], solid: [-4, -3, 8, 3] },
    // Low tables and their cushions
    { sprite: 'hp.in.cushion.rose', at: [2.5, 7.6], ground: true },
    { sprite: 'hp.in.cushion.gold', at: [4.75, 7.6], ground: true },
    { sprite: 'hp.in.lowtable', at: [3.6, 7.6], solid: [-15, -7, 30, 7], light: { dy: 14, s: 0.55 } },
    { sprite: 'hp.in.cushion.teal', at: [2.5, 10.4], ground: true },
    { sprite: 'hp.in.cushion.rose', at: [4.75, 10.4], ground: true },
    { sprite: 'hp.in.lowtable', at: [3.6, 10.4], solid: [-15, -7, 30, 7], light: { dy: 14, s: 0.55 } },
    { sprite: 'hp.in.cushion.gold', at: [12.3, 10], ground: true },
    { sprite: 'hp.in.cushion.teal', at: [14.55, 10], ground: true },
    { sprite: 'hp.in.lowtable', at: [13.4, 10], solid: [-15, -7, 30, 7], light: { dy: 14, s: 0.55 } },
    // Corners and the way in
    { sprite: 'hp.in.runner', at: [9, 10.8], ground: true },
    { sprite: 'hp.in.plant', at: [1.6, 11.7], solid: [-5, -4, 10, 4] },
    { sprite: 'hp.in.plant', at: [16.4, 11.7], solid: [-5, -4, 10, 4] },
  ],
  uses: [{ kind: 'cafe', at: [4.5, 5.1], label: 'Order at the counter ☕', r: 30 }],
  spots: [
    {
      at: [16.3, 8.9],
      label: 'Strum the guitar',
      say: 'You strum the few chords you know. It still sounds lovely in here 🎸',
      duo: 'You strum a slow song while your partner hums along 🎸💕',
      r: 16,
    },
    {
      at: [12.9, 3.6],
      label: 'Look out of the window',
      say: 'Snow drifts past the window onto the apple trees ❄️',
      duo: 'You watch the snow fall together, warm hands around warm cups ❄️☕',
      r: 18,
    },
  ],
  entries: {
    door: { at: [9, 11.4], dir: 'up' },
  },
  portals: [
    {
      id: 'exit',
      at: [9, 11.9],
      label: 'Step back out into the snow',
      to: 'old_manali:cafe',
      walk: { rect: [8, 12, 2, 1], dir: 'down' },
      r: 18,
      sfx: 'step',
    },
  ],
};
