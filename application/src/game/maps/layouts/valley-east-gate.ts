import type { MapLayout } from '../types';

/**
 * The Rose Garden's back gate: a gap in the east hedge where the valley's main road
 * walks on, out of the valley and up the Snowline Pass into Himachal (an open edge,
 * see shared/content/maps.ts `connections`). Added after the valley is generated, so
 * the valley's seeded layout stays exactly as it was; only the trees on the road go.
 */
export const VALLEY_EAST_GATE: MapLayout = {
  map: 'valley',
  clear: [[92, 28, 4, 6]],
  paint: [{ rect: [92, 30, 4, 2], tile: 'path' }],
  objects: [
    { sprite: 'bush.0', at: [93.4, 29.6] },
    { sprite: 'bush.2', at: [93.6, 33.4] },
  ],
  lamps: [[94.6, 29.2]],
  spots: [
    {
      at: [93.5, 31.6],
      label: 'Look east',
      say: 'Beyond the hedge the road climbs toward white peaks. You can almost smell the pine and snow ❄️',
      duo: 'Hand in hand at the garden gate, you look up at the snowy mountains. "Shall we?" ❄️💕',
      r: 20,
    },
  ],
};
