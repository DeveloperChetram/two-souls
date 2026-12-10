import type { MapLayout } from '../types';

/** Additions to the valley: a rowboat at the Lovers' Pier that sails to Moonshell Beach. */
export const VALLEY_DOCK: MapLayout = {
  map: 'valley',
  objects: [{ sprite: 'beach.boat', at: [55.5, 48.3] }],
  entries: {
    pier: { at: [55.5, 46.3], dir: 'down' },
  },
  portals: [
    {
      id: 'boat',
      at: [55.5, 46.6],
      label: 'Row to Moonshell Beach ⛵',
      to: 'moonshell_beach:dock',
      sfx: 'plop',
    },
  ],
};
