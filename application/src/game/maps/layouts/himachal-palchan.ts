import type { MapLayout } from '../types';

/**
 * Palchan: a village on the highway between Manali and Solang, with a road bridge
 * and a footbridge over the stream.
 *
 * Generated from a design script; edit freely (it is plain data).
 */
export const HIMACHAL_PALCHAN: MapLayout = {
  map: 'palchan',
  tiles: {
    legend: { '#': 'bridge', ',': 'deepsnow', '.': 'snow', '=': 'snowpath', '^': 'cliff', '~': 'river' },
    rows: [
      '^^...........................=====............................^^',
      '^^,..........................=====...........................,^^',
      '^^...........................=====............................^^',
      '^^,..........................=====............................^^',
      '^^,.........==...............=====............................^^',
      '^^,.........==...............=====............................^^',
      '^^..........==...............=====............................^^',
      '^^..........==...............=====............................^^',
      '^^~~~~~~~~~~==~~~~~~~~~~~~~~~#####~~~~~~~~...................,^^',
      '^^~~~~~~~~~~==~~~~~~~~~~~~~~~#####~~~~~~~~~~~~~~~~~~~~~~~~~~~~^^',
      '^^~~~~~~~~~~==~~~~~~~~~~~~~~~#####~~~~~~~~~~~~~~~~~~~~~~~~~~~~^^',
      '^^,.........==...............=====......~~~~~~~~~~~~~~~~~~~~~~^^',
      '^^..........==...............=====............................^^',
      '^^,.........==...............=====...........................,^^',
      '^^..........==...............=====............................^^',
      '^^...........................=====...........................,^^',
      '^^,..........................=====...........................,^^',
      '^^...........................=====...........................,^^',
    ],
  },
  objects: [
    { sprite: 'hp.pine.1', at: [21.98, 2.19], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.deodar.0', at: [16.34, 3.09], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.apple.0', at: [40, 3.5], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.apple.0', at: [52, 3.5], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.apple.2', at: [56, 3.5], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.milestone', at: [35.2, 3.6], solid: true },
    { sprite: 'hp.house', at: [9.5, 5.4], solid: [-26, -30, 52, 28] },
    { sprite: 'hp.woodpile', at: [15.5, 5.6], solid: [-12, -4, 24, 4] },
    { sprite: 'hp.flags', at: [31.5, 5.6] },
    { sprite: 'hp.deodar.2', at: [26.4, 5.61], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.apples', at: [41.5, 6.1], solid: [-10, -3, 20, 3] },
    { sprite: 'hp.homestay', at: [47, 6.2], solid: [-34, -30, 68, 28] },
    { sprite: 'hp.pine.1', at: [23.77, 6.99], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.pine.0', at: [6.21, 12.27], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.deodar.0', at: [38.78, 12.99], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.pine.0', at: [26.0, 13.51], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.pine.1', at: [16.43, 15.32], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.deodar.0', at: [43.2, 15.69], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.deodar.2', at: [36.38, 16.79], solid: [-4, -3, 8, 3] },
    { sprite: 'hp.house', at: [20.5, 16.8], solid: [-26, -30, 52, 28] },
    { sprite: 'hp.house', at: [51.5, 16.8], solid: [-26, -30, 52, 28] },
    { sprite: 'hp.pine.0', at: [45.75, 16.9], solid: [-4, -3, 8, 3] },
  ],
  benches: [[38, 14.6]],
  lamps: [[28, 4], [35, 14.5], [10.5, 14.6]],
  spots: [
    {
      at: [9.5, 6.3],
      label: 'Knock on the door',
      say: 'An old auntie waves from the window and points you to the chai stall 👵',
      duo: 'She smiles at you two and says the valley is kind to couples 👵💕',
      r: 18,
    },
    {
      at: [35.2, 4.3],
      label: 'Read the milestone',
      say: 'PALCHAN · SOLANG 7 km ↑ · MANALI 7 km ↓',
      r: 16,
    },
    {
      at: [31.5, 9.6],
      label: 'Watch the stream',
      say: 'Under the bridge the stream rushes cold and clear between snowy boulders 🏞️',
      duo: 'You lean on the railing together and watch the water race by 🏞️💕',
      r: 28,
    },
    {
      at: [13, 9.5],
      label: 'Stop on the footbridge',
      say: 'The little bridge creaks; icicles hang from its rails ❄️',
      duo: 'You stop in the middle of the footbridge and brush the snow from each other’s hair ❄️💕',
      r: 20,
    },
  ],
  markers: [
    { at: [31.5, 9.5], icon: 'bridge', name: 'Palchan Road Bridge' },
    { at: [13, 9.5], icon: 'bridge', name: 'Palchan Footbridge' },
    { at: [47, 5.4], icon: 'home', name: 'Palchan Homestay' },
  ],
};
