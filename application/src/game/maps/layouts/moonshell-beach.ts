import type { MapLayout } from '../types';

/**
 * Moonshell Beach: reached by rowboat from the Lovers' Pier (see valley-dock.ts).
 * Pure data: tiles, decorations, things to do and the boat back.
 */
export const MOONSHELL_BEACH: MapLayout = {
  map: 'moonshell_beach',
  tiles: {
    legend: { '~': 'water', '.': 'sand', ',': 'grass', '#': 'bridge', '=': 'path', h: 'hedge' },
    rows: [
      '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~##~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~##~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~##~~~~~~~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~..~~~~~~~##~~~~~~~~~...~~~~~~~~~~',
      '~~~~~~~~~~.....~...~##~~~~~~~~.....~~~~~~~~~',
      '~~~~.~~~~...........##~~~...........~~..~~~~',
      '~~~....~............##~~.................~~~',
      '~~~.................##...................~~~',
      '~~~.................==...................~~~',
      'hh..................==....................~~',
      'hh..................==....................hh',
      'hh..................==....................hh',
      'hh..................==....................hh',
      'hh..................==....................hh',
      'hh..................==....................hh',
      'hh..................==....................hh',
      'hh..................==....................hh',
      'hh..,,,,,,...,,,,,,.==,,,,,,...,,,,,,...,,hh',
      'hh,,,,,,,,,,,,,,,,,,==,,,,,,,,,,,,,,,,,,,,hh',
      'hh,,,,,,,,,,,,,,,,,,==,,,,,,,,,,,,,,,,,,,,hh',
      'hh,,,,,,,,=======================,,,,,,,,,hh',
      'hh,,,,,,,,=======================,,,,,,,,,hh',
      'hh,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,hh',
      'hh,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,hh',
      'hhhhhh,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,hhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
    ],
  },
  objects: [
    { sprite: 'beach.boat', at: [24, 3.3] },
    // palms
    ...([
      [5, 11],
      [9, 16],
      [15, 10.5],
      [29, 10.5],
      [35, 15.5],
      [40, 11.5],
      [4, 21],
      [39, 21],
      [13, 25],
      [30, 25],
    ] as const).map((at) => ({ sprite: 'beach.palm', at, solid: [-3, -3, 6, 3] as const })),
    // parasols with towels
    { sprite: 'beach.parasol', at: [11, 13], solid: [-2, -2, 4, 2] },
    { sprite: 'beach.towel', at: [12.2, 14.6], ground: true },
    { sprite: 'beach.parasol', at: [33, 13], solid: [-2, -2, 4, 2] },
    { sprite: 'beach.towel', at: [34.2, 14.6], ground: true },
    { sprite: 'beach.sandcastle', at: [26, 14], solid: true },
    // shells and starfish
    ...([
      [7, 10.2],
      [17, 12.5],
      [28, 9.6],
      [38, 12.3],
      [24.5, 17],
    ] as const).map((at) => ({ sprite: 'beach.shell', at, ground: true })),
    ...([
      [24, 10.4],
      [8, 14],
      [36, 9.8],
    ] as const).map((at) => ({ sprite: 'beach.starfish', at, ground: true })),
    // pines on the dunes
    { sprite: 'tree.pine.0', at: [4, 26.6], solid: true },
    { sprite: 'tree.pine.1', at: [40, 26.6], solid: true },
  ],
  benches: [
    [15, 22.6],
    [27, 22.6],
  ],
  lamps: [
    [12, 21.6],
    [30, 21.6],
    [19, 24.8],
    [23, 24.8],
  ],
  spots: [
    {
      at: [17, 12.9],
      label: 'Listen to a seashell',
      say: 'You hold the shell to your ear: the sea whispers your names 🐚',
      duo: 'You share the shell and listen together… it sounds like the sea, and like you 🐚💕',
    },
    {
      at: [21, 10],
      label: 'Watch the waves',
      say: 'The waves roll in, slow and gentle 🌊',
      duo: 'You watch the waves together, shoulder to shoulder 🌊💕',
    },
    {
      at: [26, 15.6],
      label: 'Write in the sand',
      say: 'You draw a little heart in the sand ✍️💗',
      duo: 'You write both your names in the sand, inside one big heart 💕',
    },
    {
      at: [33, 16],
      label: 'Lie under the parasol',
      say: 'You stretch out in the warm shade ☀️',
      duo: 'You lie side by side in the shade, listening to the sea ☀️💕',
    },
  ],
  entries: {
    dock: { at: [21, 4], dir: 'down' },
  },
  markers: [
    { at: [22.5, 3.3], icon: 'boat', name: 'Rowboat to the Lovers’ Pier' },
    { at: [21, 9.5], icon: 'camera', name: 'Moonshell Pier' },
    { at: [26, 14], icon: 'couple', name: 'Sandcastle' },
    { at: [21, 23], icon: 'star', name: 'Beach Promenade' },
  ],
  portals: [
    {
      id: 'boat',
      at: [21, 4.3],
      r: 20,
      label: 'Row back to the Lovers’ Pier ⛵',
      to: 'valley:pier',
      sfx: 'plop',
    },
  ],
};
