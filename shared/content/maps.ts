import { MAP_HEIGHT_TILES, MAP_WIDTH_TILES, TILE_SIZE } from '../constants';

/**
 * Maps, shared by client and server.
 *
 * All maps live side by side in one world grid, so every position (x, y) belongs to
 * exactly one map and the server can tell whether two players are together just from
 * their coordinates. Players move between separate maps through portals (doors,
 * boats, buses: client-side, see application/src/game/maps).
 *
 * Maps of the same `region` are placed edge to edge, as one connected world: walking
 * across a `connections` edge simply continues onto the next map's tiles, with no
 * portal and no loading. Players anywhere in a region are "in the same space" (they
 * see each other, the camera roams the whole region). Every map is always in memory
 * (a map is a few KB of tiles), so neighbours never need to be streamed in.
 *
 * To add a map: add an entry to MAP_DEFS (no `origin`: it is placed automatically
 * below the existing maps; region maps give `regionAt` instead), then add its layout
 * in application/src/game/maps/layouts. The map (or each of its zones) becomes a place
 * for the explore quest automatically.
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

export type MapSide = 'north' | 'south' | 'east' | 'west';

/**
 * A walkable edge into a neighbouring map of the same region. The tiles along `span`
 * must be walkable on both sides (checked when the maps are built), so the road,
 * bridge or trail simply continues.
 */
export interface MapConnection {
  to: string;
  side: MapSide;
  /** Tiles along the edge, [from, to) in this map's local coordinates (x for north/south, y for east/west). */
  span: readonly [number, number];
  kind: 'road' | 'bridge' | 'trail' | 'tunnel';
  /** Shown on the map explorer. */
  name?: string;
}

/** Regions: maps that join into one continuous world. */
export const REGIONS = {
  himachal: { name: 'Himachal Winter Wonderland' },
} as const;
export type RegionId = keyof typeof REGIONS;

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
  /** Joins a region: placed at `regionAt` (tiles) inside the region's block. */
  region?: RegionId;
  regionAt?: { x: number; y: number };
  connections?: readonly MapConnection[];
  /** Weather that is always on there (the client draws it). */
  weather?: 'snow';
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

  // Himachal, north to south: Solang Valley, Palchan, Manali, Old Manali.
  {
    id: 'solang',
    name: 'Solang Valley',
    kind: 'outdoor',
    w: 64,
    h: 40,
    region: 'himachal',
    regionAt: { x: 0, y: 0 },
    weather: 'snow',
    zones: [
      { id: 'solang_ropeway', name: 'Solang Ropeway', x: 46, y: 6, w: 16, h: 26 },
      { id: 'solang_lake', name: 'Frozen Lake', x: 2, y: 22, w: 16, h: 10 },
      { id: 'solang_slopes', name: 'Solang Ski Slopes', x: 2, y: 3, w: 44, h: 19 },
      { id: 'solang_valley', name: 'Solang Valley', x: 0, y: 0, w: 64, h: 40 },
    ],
    connections: [{ to: 'palchan', side: 'south', span: [29, 34], kind: 'road', name: 'Solang Road' }],
  },
  {
    id: 'palchan',
    name: 'Palchan',
    kind: 'outdoor',
    w: 64,
    h: 18,
    region: 'himachal',
    regionAt: { x: 0, y: 40 },
    weather: 'snow',
    connections: [
      { to: 'solang', side: 'north', span: [29, 34], kind: 'road', name: 'Solang Road' },
      { to: 'manali', side: 'south', span: [29, 34], kind: 'road', name: 'Manali–Leh Highway' },
    ],
  },
  {
    id: 'manali',
    name: 'Manali',
    kind: 'outdoor',
    w: 64,
    h: 44,
    region: 'himachal',
    regionAt: { x: 0, y: 58 },
    weather: 'snow',
    zones: [
      { id: 'manali_busstand', name: 'Manali Bus Stand', x: 44, y: 29, w: 20, h: 9 },
      { id: 'manu_chowk', name: 'Manu Chowk', x: 22, y: 26, w: 20, h: 7 },
      { id: 'mall_road', name: 'Mall Road', x: 9, y: 16, w: 43, h: 10 },
      { id: 'hadimba_temple', name: 'Hadimba Temple', x: 2, y: 0, w: 16, h: 16 },
      { id: 'manali_riverside', name: 'Manalsu Riverside', x: 2, y: 34, w: 60, h: 10 },
      { id: 'manali_town', name: 'Manali', x: 0, y: 0, w: 64, h: 44 },
    ],
    connections: [
      { to: 'palchan', side: 'north', span: [29, 34], kind: 'road', name: 'Manali–Leh Highway' },
      { to: 'old_manali', side: 'south', span: [12, 15], kind: 'bridge', name: 'Manalsu Bridge' },
    ],
  },
  {
    id: 'old_manali',
    name: 'Old Manali',
    kind: 'outdoor',
    w: 64,
    h: 32,
    region: 'himachal',
    regionAt: { x: 0, y: 102 },
    weather: 'snow',
    zones: [
      { id: 'old_manali_cafes', name: 'Old Manali Café Lane', x: 2, y: 3, w: 36, h: 19 },
      { id: 'apple_orchard', name: 'Apple Orchard', x: 38, y: 3, w: 24, h: 19 },
      { id: 'pine_campfire', name: 'Pine Forest Campfire', x: 30, y: 22, w: 32, h: 10 },
      { id: 'old_manali', name: 'Old Manali', x: 0, y: 0, w: 64, h: 32 },
    ],
    connections: [{ to: 'manali', side: 'north', span: [12, 15], kind: 'bridge', name: 'Manalsu Bridge' }],
  },

  // Himachal interiors, entered through doors in Old Manali.
  { id: 'cushion_cafe', name: 'Cushion Café', kind: 'interior', w: 18, h: 13 },
  { id: 'apple_blossom_cabin', name: 'Apple Blossom Homestay', kind: 'interior', w: 16, h: 13 },
] as const satisfies readonly MapDef[];

export type MapId = (typeof MAP_DEFS)[number]['id'];
/** The valley's house interiors (pinned, drawn by the original room builder). */
export type InteriorId = Extract<(typeof MAP_DEFS)[number], { kind: 'interior'; origin: object }>['id'];

/** True for the valley's three house interiors (see InteriorId). */
export function isHouseInterior(def: MapDef): boolean {
  return def.kind === 'interior' && Boolean(def.origin);
}

export interface PlacedMap extends MapDef {
  id: MapId;
  origin: { x: number; y: number };
}

/** Empty tiles kept between auto-placed maps (and regions). */
const MAP_GAP = 2;

/** Size of a region's block: the bounding box of its maps' `regionAt` + size. */
function regionBlock(defs: readonly MapDef[], region: string): { w: number; h: number } {
  const maps = defs.filter((d) => d.region === region);
  return {
    w: Math.max(...maps.map((d) => (d.regionAt?.x ?? 0) + d.w)),
    h: Math.max(...maps.map((d) => (d.regionAt?.y ?? 0) + d.h)),
  };
}

/**
 * Pinned maps keep their origin; the others are packed in rows below them, in
 * order. A region is packed as one block (where its first map is listed) and its
 * maps are placed inside it at `regionAt`.
 */
function placeMaps(defs: readonly MapDef[]): PlacedMap[] {
  const pinned = defs.filter((d) => d.origin);
  const width = Math.max(MAP_WIDTH_TILES, ...pinned.map((d) => d.origin!.x + d.w));
  let x = 0;
  let y = Math.max(...pinned.map((d) => d.origin!.y + d.h)) + MAP_GAP;
  let rowH = 0;
  const regionOrigins = new Map<string, { x: number; y: number }>();
  const place = (w: number, h: number) => {
    if (x > 0 && x + w > width) {
      x = 0;
      y += rowH + MAP_GAP;
      rowH = 0;
    }
    const at = { x, y };
    x += w + MAP_GAP;
    rowH = Math.max(rowH, h);
    return at;
  };
  return defs.map((d) => {
    if (d.origin) return { ...d, origin: d.origin } as PlacedMap;
    if (d.region) {
      let base = regionOrigins.get(d.region);
      if (!base) {
        const block = regionBlock(defs, d.region);
        base = place(block.w, block.h);
        regionOrigins.set(d.region, base);
      }
      const at = d.regionAt ?? { x: 0, y: 0 };
      return { ...d, origin: { x: base.x + at.x, y: base.y + at.y } } as PlacedMap;
    }
    return { ...d, origin: place(d.w, d.h) } as PlacedMap;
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

/**
 * The "space" a map belongs to: its region, or the map itself. Players in the same
 * space can see and reach each other; the camera roams the whole space.
 */
export function spaceOf(mapId: MapId): string {
  const m = MAP_BY_ID[mapId] as PlacedMap;
  return m.region ?? m.id;
}

export function sameSpace(a: MapId, b: MapId): boolean {
  return a === b || spaceOf(a) === spaceOf(b);
}

/** Maps in the same space as `mapId` (just itself outside regions). */
export function mapsInSpace(mapId: MapId): PlacedMap[] {
  const space = spaceOf(mapId);
  return MAPS.filter((m) => (m.region ?? m.id) === space);
}

/** The space's bounding box in tiles. */
export function spaceTiles(mapId: MapId): { x: number; y: number; w: number; h: number } {
  const maps = mapsInSpace(mapId);
  const x = Math.min(...maps.map((m) => m.origin.x));
  const y = Math.min(...maps.map((m) => m.origin.y));
  return {
    x,
    y,
    w: Math.max(...maps.map((m) => m.origin.x + m.w)) - x,
    h: Math.max(...maps.map((m) => m.origin.y + m.h)) - y,
  };
}

/** The space's bounding box in world pixels. */
export function spaceRect(mapId: MapId): { x: number; y: number; w: number; h: number } {
  const t = spaceTiles(mapId);
  return { x: t.x * TILE_SIZE, y: t.y * TILE_SIZE, w: t.w * TILE_SIZE, h: t.h * TILE_SIZE };
}

/** A map's area in world pixels. */
export function mapRect(m: PlacedMap): { x: number; y: number; w: number; h: number } {
  return { x: m.origin.x * TILE_SIZE, y: m.origin.y * TILE_SIZE, w: m.w * TILE_SIZE, h: m.h * TILE_SIZE };
}
