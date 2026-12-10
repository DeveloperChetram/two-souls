import type { MapLayout } from '../types';

/**
 * The bus stop at the west end of the valley's main road: the Volvo to Manali
 * (Himachal region, see himachal-*.ts) leaves from here.
 */
export const VALLEY_BUS: MapLayout = {
  map: 'valley',
  objects: [
    { sprite: 'hp.bus', at: [3.3, 29.6], solid: [-40, -8, 80, 8] },
    { sprite: 'hp.milestone', at: [1.2, 32.6], solid: true },
  ],
  spots: [
    {
      at: [1.2, 33.3],
      label: 'Read the milestone',
      say: 'MANALI ↑ An overnight bus ride to the snow ❄️',
      r: 14,
    },
  ],
  entries: {
    busstop: { at: [4.6, 30.9], dir: 'right' },
  },
  // The valley's points of interest on the map explorer.
  markers: [
    { at: [3.3, 28.6], icon: 'bus', name: 'Bus to Manali' },
    { at: [40, 30], icon: 'star', name: 'Town Square Fountain' },
    { at: [40, 5], icon: 'couple', name: 'The Love Tree' },
    { at: [10, 27], icon: 'home', name: 'Rosewood Cottage' },
    { at: [19, 27], icon: 'cafe', name: 'Honey Bakery' },
    { at: [28, 27], icon: 'shop', name: 'Starlight Library' },
    { at: [62, 31], icon: 'bridge', name: 'Willow Bridge' },
    { at: [55.5, 47.5], icon: 'boat', name: 'Rowboat to Moonshell Beach' },
    { at: [82, 30], icon: 'star', name: 'Rose Garden' },
    { at: [16, 48], icon: 'gift', name: 'Secret Clearing' },
    { at: [12, 40], icon: 'forest', name: 'Whispering Woods' },
    { at: [64, 55], icon: 'camera', name: 'Moonlit Lake' },
  ],
  portals: [
    {
      id: 'bus',
      at: [3.6, 30.7],
      r: 22,
      label: 'Board the Volvo to Manali 🚌❄️',
      to: 'manali:busstand',
      sfx: 'step',
    },
  ],
};
