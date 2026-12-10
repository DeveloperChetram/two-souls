import { MAP_HEIGHT_TILES, MAP_WIDTH_TILES, TILE_SIZE } from '../constants';

/**
 * Maps, shared by client and server.
 *
 * All maps live side by side in one world grid, so every position (x, y) belongs to
 * exactly one map and the server can tell whether two players are together just from
 * their coordinates. Players move between maps through portals (client-side, see
 * application/src/game/maps).
 *
 * To add a map: add an entry to MAP_DEFS (no `origin`: it is placed automatically
 * below the existing maps), then add its layout in application/src/game/maps/layouts.
 * The map (or each of its zones) becomes a place for the explore quest automatically.
 */

/** A named area inside a map, in map-local tile units. */
export interface ZoneDef {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type MapKind = 'outdoor' | 'interior';

export interface MapDef {
  id: string;
  name: string;
  /** Outdoor maps get the day/night sky; interiors are lit rooms. */
  kind: MapKind;
  /** Size in tiles. */
  w: number;
  h: number;
  /**
   * Fixed position in the world grid (tiles). Only the original maps pin it so their
   * coordinates never change; leave it out for new maps.
   */
  origin?: { x: number; y: number };
  /**
   * Named places inside the map. The first match wins, so list small zones before
   * large ones; the last entry is the fallback. Without zones the map itself is one place.
   */
  zones?: readonly ZoneDef[];
}

/** The valley's places (map-local tiles = world tiles, the valley sits at 0,0). */
export const VALLEY_ZONES = [
  { id: 'pier', name: "Lovers' Pier", x: 48, y: 43, w: 13, h: 6 },
  { id: 'bridge', name: 'Willow Bridge', x: 56, y: 27, w: 12, h: 8 },
  { id: 'square', name: 'Town Square', x: 33, y: 24, w: 15, h: 15 },
  { id: 'hill', name: 'Sakura Hill', x: 30, y: 0, w: 20, h: 12 },
  { id: 'village', name: 'Maple Village', x: 2, y: 18, w: 33, h: 17 },
  { id: 'garden', name: 'Rose Garden', x: 72, y: 17, w: 21, h: 28 },
  { id: 'clearing', name: 'Secret Clearing', x: 10, y: 44, w: 12, h: 9 },
  { id: 'woods', name: 'Whispering Woods', x: 0, y: 35, w: 33, h: 29 },
  { id: 'lake', name: 'Moonlit Lake', x: 44, y: 40, w: 40, h: 24 },
  { id: 'meadow', name: 'Sunny Meadow', x: 0, y: 0, w: 96, h: 64 },
] as const satisfies readonly ZoneDef[];

const INTERIOR_SLOT = 18;

export const MAP_DEFS = [
  {
    id: 'valley',
    name: 'Two Souls Valley',
    kind: 'outdoor',
    w: MAP_WIDTH_TILES,
    h: MAP_HEIGHT_TILES,
    origin: { x: 0, y: 0 },
    zones: VALLEY_ZONES,
  },
  // The three house interiors, in a strip below the valley (one slot each).
  { id: 'cottage', name: 'Rosewood Cottage', kind: 'interior', w: INTERIOR_SLOT, h: 16, origin: { x: 0, y: 64 } },
  { id: 'bakery', name: 'Honey Bakery', kind: 'interior', w: INTERIOR_SLOT, h: 16, origin: { x: 18, y: 64 } },
  { id: 'library', name: 'Starlight Library', kind: 'interior', w: INTERIOR_SLOT, h: 16, origin: { x: 36, y: 64 } },
  // New maps: no origin needed.
  { id: 'moonshell_beach', name: 'Moonshell Beach', kind: 'outdoor', w: 44, h: 28 },
] as const satisfies readonly MapDef[];

export type MapId = (typeof MAP_DEFS)[number]['id'];
export type InteriorId = Extract<(typeof MAP_DEFS)[number], { kind: 'interior' }>['id'];

export interface PlacedMap extends MapDef {
  id: MapId;
  origin: { x: number; y: number };
}

/** Empty tiles kept between auto-placed maps. */
const MAP_GAP = 2;

function placeMaps(defs: readonly MapDef[]): PlacedMap[] {
  const pinned = defs.filter((d) => d.origin);
  const width = Math.max(MAP_WIDTH_TILES, ...pinned.map((d) => d.origin!.x + d.w));
  let x = 0;
  let y = Math.max(...pinned.map((d) => d.origin!.y + d.h)) + MAP_GAP;
  let rowH = 0;
  return defs.map((d) => {
    if (d.origin) return { ...d, origin: d.origin } as PlacedMap;
    if (x > 0 && x + d.w > width) {
      x = 0;
      y += rowH + MAP_GAP;
      rowH = 0;
    }
    const placed = { ...d, origin: { x, y } } as PlacedMap;
    x += d.w + MAP_GAP;
    rowH = Math.max(rowH, d.h);
    return placed;
  });
}

/** Every map with its position in the world grid. */
export const MAPS: readonly PlacedMap[] = placeMaps(MAP_DEFS);

export const MAP_BY_ID: Readonly<Record<MapId, PlacedMap>> = Object.fromEntries(
  MAPS.map((m) => [m.id, m]),
) as Record<MapId, PlacedMap>;

export const DEFAULT_MAP_ID: MapId = 'valley';

/** World grid size in tiles / max coordinates in pixels. */
export const WORLD_TILES_W = Math.max(...MAPS.map((m) => m.origin.x + m.w));
export const WORLD_TILES_H = Math.max(...MAPS.map((m) => m.origin.y + m.h));
export const WORLD_MAX_X = WORLD_TILES_W * TILE_SIZE;
export const WORLD_MAX_Y = WORLD_TILES_H * TILE_SIZE;

export function isMapId(v: unknown): v is MapId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(MAP_BY_ID, v);
}

/** The map containing a world position (pixels), or null between maps. */
export function mapAt(x: number, y: number): PlacedMap | null {
  const tx = x / TILE_SIZE;
  const ty = y / TILE_SIZE;
  for (const m of MAPS) {
    if (tx >= m.origin.x && tx < m.origin.x + m.w && ty >= m.origin.y && ty < m.origin.y + m.h) return m;
  }
  return null;
}

/** Id of the map at a world position; positions between maps count as the default map. */
export function mapIdAt(x: number, y: number): MapId {
  return mapAt(x, y)?.id ?? DEFAULT_MAP_ID;
}

/** A map's area in world pixels. */
export function mapRect(m: PlacedMap): { x: number; y: number; w: number; h: number } {
  return { x: m.origin.x * TILE_SIZE, y: m.origin.y * TILE_SIZE, w: m.w * TILE_SIZE, h: m.h * TILE_SIZE };
}
