import { MAP_HEIGHT_TILES, MAP_WIDTH_TILES } from '@shared/constants';
import {
  type CoupleAnchor,
  FLOWER_KINDS,
  type FlowerKind,
  type InteriorId,
  INTERIORS,
  type MapId,
  OUTDOOR_ZONES,
  placeAt,
  type SnowmanSiteId,
  TOTAL_PLACES,
  WORLD_TILES_H,
  WORLD_TILES_W,
} from '@shared/content';
import type { Direction } from '@shared/events';
import type { EventInteraction } from './features/world-events';
import { buildMapLayouts } from './maps/build';
import { mulberry32 } from './utils';

export { FLOWER_KINDS };
export type FlowerKindKey = FlowerKind;

export const TS = 16;
/** World grid size in tiles (every map, see shared/content/maps.ts). */
export const MW = WORLD_TILES_W;
export const WH = WORLD_TILES_H;
/** Height of the valley map (the original outdoor world). */
export const MH = MAP_HEIGHT_TILES;
/** Width of the valley map. */
const VW = MAP_WIDTH_TILES;

export const T = {
  GRASS: 0,
  PATH: 1,
  WATER: 2,
  BRIDGE: 3,
  SAND: 4,
  PLAZA: 5,
  HEDGE: 6,
  BED: 7,
  FLOOR: 8,
  WALL: 9,
  VOID: 10,
  FURN: 11,
  MAT: 12,
  // Winter tiles (Himachal)
  SNOW: 13,
  SNOWPATH: 14,
  ICE: 15,
  RIVER: 16,
  COBBLE: 17,
  CLIFF: 18,
  DEEPSNOW: 19,
  // Himachal interiors: kath-kuni timber walls and deodar floorboards.
  WOODWALL: 20,
  WOODFLOOR: 21,
} as const;

export const SOLID = new Uint8Array(32);
SOLID[T.WATER] = SOLID[T.HEDGE] = SOLID[T.WALL] = SOLID[T.VOID] = SOLID[T.FURN] = 1;
SOLID[T.RIVER] = SOLID[T.CLIFF] = SOLID[T.DEEPSNOW] = SOLID[T.WOODWALL] = 1;

/** Tiles that show footprints and take snow angels. */
export const SNOWY = new Uint8Array(32);
SNOWY[T.SNOW] = SNOWY[T.SNOWPATH] = 1;

export const tiles = new Uint8Array(MW * WH);
export const tAt = (x: number, y: number): number =>
  x < 0 || y < 0 || x >= MW || y >= WH ? T.VOID : tiles[y * MW + x];
export const setT = (x: number, y: number, t: number): void => {
  if (x >= 0 && y >= 0 && x < MW && y < WH) tiles[y * MW + x] = t;
};
export function rectT(x: number, y: number, w: number, h: number, t: number, only?: number[]): void {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) {
      if (!only || only.includes(tAt(i, j))) setT(i, j, t);
    }
  }
}

export interface ColliderRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WorldObject {
  k: string;
  idx?: number;
  kind?: string;
  x: number;
  y: number;
  ox: number;
  oy: number;
  spr: HTMLCanvasElement;
  col?: ColliderRect;
  bx: number;
  by: number;
  bw: number;
  bh: number;
  /** 'ground' objects (towels, rugs...) are drawn under players and other objects. */
  layer?: 'ground';
}

export interface BenchObj {
  x: number;
  y: number;
  seats: [number, number];
}

export interface WorldFlower {
  id: number;
  x: number;
  y: number;
  kind: FlowerKindKey;
  picked: boolean;
  regrowAt: number;
}

export interface WorldHeart {
  id: number;
  x: number;
  y: number;
  found: boolean;
}

/**
 * A way from one place to another (house doors, interior exits, the boat...).
 * Used with E when near (x, y, r), and/or by walking into `walk.rect` facing `walk.dir`.
 */
export interface Portal {
  id: string;
  x: number;
  y: number;
  label: string;
  walk?: { rect: ColliderRect; dir: Direction };
  to: { x: number; y: number; dir: Direction };
  sfx?: string;
}

/** A named arrival point (map layouts refer to it as `mapId:entryId`). */
export interface MapEntry {
  x: number;
  y: number;
  dir: Direction;
}

export interface Interactable {
  type:
    | 'portal'
    | 'spot'
    | 'carve'
    | 'wish'
    | 'bench'
    | 'flower'
    | 'tree'
    | 'water'
    | 'event'
    // Himachal
    | 'seat'
    | 'snowman'
    | 'cafe'
    | 'wardrobe'
    | 'decor';
  x: number;
  y: number;
  r?: number;
  h?: number;
  label: string;
  /** Not offered when the player stands more than this many px above it. */
  maxAbove?: number;
  /** Offered within `r` px of this rect instead of the point (a bed: from any side). */
  zone?: Rect;
  portal?: Portal;
  /** For type 'event': the world event interaction (features/world-events.ts). */
  event?: EventInteraction;
  say?: string;
  duo?: string;
  poem?: number;
  piano?: number;
  bench?: BenchObj;
  f?: WorldFlower;
  t?: WorldObject;
  /** For type 'seat': the bed, table or hearth to sit or lie at. */
  spot?: CoupleSpot;
  /** For type 'snowman': where the snowman is built. */
  site?: SnowmanSite;
}

export interface FurnItem {
  k: string;
  x: number;
  y: number;
  w: number;
  h: number;
  solid?: number;
  say?: string;
  label?: string;
  poem?: number;
  piano?: number;
}

export interface RoomInstance {
  i: number;
  rx: number;
  ry: number;
  w: number;
  h: number;
  id: string;
  name: string;
  windows: number[];
  furn: FurnItem[];
  door: { x: number; y: number };
  inside: { x: number; y: number };
}

export interface HouseMeta {
  i: number;
  x: number;
  y: number;
  chimney: { x: number; y: number };
  windows: Array<[number, number]>;
  smokeT?: number;
}

/** Kinds of map explorer markers (the legend). */
export type MarkerIcon =
  | 'home'
  | 'mountain'
  | 'forest'
  | 'bridge'
  | 'tunnel'
  | 'couple'
  | 'gift'
  | 'star'
  | 'campfire'
  | 'camera'
  | 'cafe'
  | 'shop'
  | 'bus'
  | 'boat'
  | 'temple';

/** A named point of interest shown on the map explorer. */
export interface MapMarker {
  x: number;
  y: number;
  icon: MarkerIcon;
  name: string;
}

/**
 * A spot where couple actions happen (shared/content/couple-actions.ts `place`):
 * a bed, a bonfire, a hearth, a café table. Benches count too (World.benches).
 * Where the two players go is worked out in features/couple-spots.ts.
 */
export interface CoupleSpot {
  kind: CoupleAnchor;
  x: number;
  y: number;
  /** For benches: the bench (its seats). */
  bench?: BenchObj;
  /**
   * The furniture's footprint (world px), for a bed: being next to any side of it counts
   * as being at the bed (E to lie down, the bed's couple actions). The quilt fits it.
   */
  foot?: Rect;
}

/** A world rect (px). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Distance (px) from a point to a rect; 0 inside it. */
export function rectDist(r: Rect, x: number, y: number): number {
  const dx = Math.max(r.x - x, 0, x - (r.x + r.w));
  const dy = Math.max(r.y - y, 0, y - (r.y + r.h));
  return Math.hypot(dx, dy);
}

/** Where a snowman can be built (shared/content/snowman.ts). */
export interface SnowmanSite {
  id: SnowmanSiteId;
  x: number;
  y: number;
}

export const World = {
  markers: [] as MapMarker[],
  spots: [] as CoupleSpot[],
  snowmanSites: [] as SnowmanSite[],
  objects: [] as WorldObject[],
  trees: [] as WorldObject[],
  grid: new Map<number, ColliderRect[]>(),
  interact: [] as Interactable[],
  benches: [] as BenchObj[],
  lights: [] as Array<{ x: number; y: number; s: number; win?: number }>,
  houses: [] as HouseMeta[],
  rooms: [] as RoomInstance[],
  portals: [] as Portal[],
  entries: new Map<string, MapEntry>(),
  hearts: [] as WorldHeart[],
  flowers: [] as WorldFlower[],
  smoke: [] as unknown[],
  fountain: null as WorldObject | null,
  loveTree: null as WorldObject | null,
  gazebo: null as WorldObject | null,
  spawn: { male: { x: 616, y: 548 }, female: { x: 664, y: 548 } },
  lake: { cx: 62, cy: 52, rx: 14, ry: 8.5 },
};

const CELL = 64;
export function addCollider(r: ColliderRect): void {
  for (let cy = Math.floor(r.y / CELL); cy <= Math.floor((r.y + r.h) / CELL); cy++) {
    for (let cx = Math.floor(r.x / CELL); cx <= Math.floor((r.x + r.w) / CELL); cx++) {
      const k = cy * 1000 + cx;
      let a = World.grid.get(k);
      if (!a) {
        a = [];
        World.grid.set(k, a);
      }
      a.push(r);
    }
  }
}

export function collides(x: number, y: number): boolean {
  const l = x - 5;
  const r = x + 5;
  const t = y - 6;
  const b = y;
  const tx0 = Math.floor(l / TS);
  const tx1 = Math.floor((r - 0.01) / TS);
  const ty0 = Math.floor(t / TS);
  const ty1 = Math.floor((b - 0.01) / TS);
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (SOLID[tAt(tx, ty)]) return true;
    }
  }
  for (let cy = Math.floor(t / CELL); cy <= Math.floor(b / CELL); cy++) {
    for (let cx = Math.floor(l / CELL); cx <= Math.floor(r / CELL); cx++) {
      const a = World.grid.get(cy * 1000 + cx);
      if (!a) continue;
      for (const c of a) {
        if (l < c.x + c.w && r > c.x && t < c.y + c.h && b > c.y) return true;
      }
    }
  }
  return false;
}

/**
 * Spatial index of what never moves once the world is built (objects, lights, things to
 * use): bucketed into 256 px cells, so each frame only looks at what is near the camera
 * or the player, however many maps the world has. Built by indexWorld() after genWorld.
 */
const IDX = 256;
type Light = (typeof World.lights)[number];
interface Buckets<T> {
  cells: Map<number, T[]>;
  /** How far past its cell an item can reach (sprite size, light radius, use range). */
  pad: number;
}
const emptyBuckets = <T>(): Buckets<T> => ({ cells: new Map(), pad: 0 });
let objIdx = emptyBuckets<WorldObject>();
let lightIdx = emptyBuckets<Light>();
let useIdx = emptyBuckets<Interactable>();

const cellKey = (cx: number, cy: number) => cy * 65536 + cx;

function bucket<T>(items: readonly T[], at: (t: T) => [number, number], reach: (t: T) => number): Buckets<T> {
  const b = emptyBuckets<T>();
  for (const t of items) {
    const [x, y] = at(t);
    const k = cellKey(Math.floor(x / IDX), Math.floor(y / IDX));
    let list = b.cells.get(k);
    if (!list) b.cells.set(k, (list = []));
    list.push(t);
    b.pad = Math.max(b.pad, reach(t));
  }
  return b;
}

function near<T>(b: Buckets<T>, x: number, y: number, w: number, h: number): T[] {
  const out: T[] = [];
  const cx0 = Math.floor((x - b.pad) / IDX);
  const cy0 = Math.floor((y - b.pad) / IDX);
  const cx1 = Math.floor((x + w + b.pad) / IDX);
  const cy1 = Math.floor((y + h + b.pad) / IDX);
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const list = b.cells.get(cellKey(cx, cy));
      if (list) for (const t of list) out.push(t);
    }
  }
  return out;
}

/** Indexes the built world's objects, lights and interactables (call after genWorld). */
export function indexWorld(): void {
  objIdx = bucket(World.objects, (o) => [o.x, o.y], (o) => Math.max(o.ox, o.bw - o.ox, o.oy, o.bh - o.oy));
  lightIdx = bucket(World.lights, (l) => [l.x, l.y], (l) => 48 * l.s);
  useIdx = bucket(
    World.interact,
    (it) => [it.x, it.y],
    (it) => (it.r || 20) + (it.zone ? Math.hypot(it.zone.w, it.zone.h) / 2 : 0),
  );
}

/** Objects that may overlap a world rect (px); check their bounds for the exact answer. */
export function objectsNear(x: number, y: number, w: number, h: number): WorldObject[] {
  return near(objIdx, x, y, w, h);
}

/** Lights whose glow may reach a world rect (px). */
export function lightsNear(x: number, y: number, w: number, h: number): Light[] {
  return near(lightIdx, x, y, w, h);
}

/** Interactables whose range may reach a world point (px). */
export function interactablesNear(x: number, y: number): Interactable[] {
  return near(useIdx, x, y, 0, 0);
}

export function findFree(x: number, y: number, maxR = 96): { x: number; y: number } {
  if (!collides(x, y)) return { x, y };
  for (let r = 4; r <= maxR; r += 4) {
    for (let a = 0; a < 16; a++) {
      const g = (a / 16) * Math.PI * 2;
      const nx = x + Math.cos(g) * r;
      const ny = y + Math.sin(g) * r;
      if (!collides(nx, ny)) return { x: nx, y: ny };
    }
  }
  return { x, y };
}

export const ZONES = OUTDOOR_ZONES;

/** Interior layouts; ids and names come from INTERIORS in shared/content/places.ts. */
const ROOM_LAYOUTS: Record<InteriorId, { windows: number[]; furn: FurnItem[] }> = {
  cottage: {
    windows: [3, 8],
    furn: [
      { k: 'bed', x: 1, y: 2, w: 2, h: 3, solid: 1, say: 'You snuggle under the quilt for a moment 💤', label: 'Rest' },
      { k: 'nightstand', x: 3, y: 2, w: 1, h: 1, solid: 1 },
      { k: 'fireplace', x: 6, y: 2, w: 2, h: 1, solid: 1, say: 'The fireplace crackles warmly 🔥', label: 'Warm up' },
      { k: 'wardrobe', x: 10, y: 2, w: 2, h: 1, solid: 1 },
      { k: 'plant', x: 12, y: 2, w: 1, h: 1, solid: 1 },
      { k: 'rug', x: 4, y: 5, w: 6, h: 3 },
      { k: 'table', x: 10, y: 6, w: 2, h: 2, solid: 1, say: 'Two cups of tea, still warm ☕', label: 'Have tea' },
      { k: 'plant', x: 1, y: 8, w: 1, h: 1, solid: 1 },
    ],
  },
  bakery: {
    windows: [],
    furn: [
      { k: 'shelf', x: 2, y: 2, w: 10, h: 1, solid: 1 },
      { k: 'counter', x: 2, y: 3, w: 10, h: 1, solid: 1, say: 'You share a strawberry cake 🍰', label: 'Share cake' },
      { k: 'rug', x: 5, y: 6, w: 4, h: 2 },
      { k: 'cafetable', x: 3, y: 6, w: 1, h: 1, solid: 1, say: 'A tiny table, just for two 💕', label: 'Sit close' },
      { k: 'cafetable', x: 10, y: 6, w: 1, h: 1, solid: 1, say: 'Hot cocoa with heart-shaped marshmallows ☕', label: 'Cocoa' },
      { k: 'plant', x: 1, y: 8, w: 1, h: 1, solid: 1 },
      { k: 'plant', x: 12, y: 8, w: 1, h: 1, solid: 1 },
    ],
  },
  library: {
    windows: [6],
    furn: [
      { k: 'bookshelf', x: 1, y: 2, w: 5, h: 1, solid: 1, poem: 1, label: 'Read a poem' },
      { k: 'bookshelf', x: 8, y: 2, w: 5, h: 1, solid: 1, poem: 1, label: 'Read a poem' },
      { k: 'rug', x: 2, y: 5, w: 5, h: 3 },
      { k: 'armchair', x: 2, y: 6, w: 1, h: 1, solid: 1 },
      { k: 'sidetable', x: 3, y: 6, w: 1, h: 1, solid: 1 },
      { k: 'armchair', x: 4, y: 6, w: 1, h: 1, solid: 1 },
      { k: 'piano', x: 9, y: 6, w: 3, h: 2, solid: 1, piano: 1, label: 'Play the piano' },
      { k: 'plant', x: 12, y: 8, w: 1, h: 1, solid: 1 },
    ],
  },
};

export const ROOMS = INTERIORS.map((r) => ({ ...r, ...ROOM_LAYOUTS[r.id] }));

export function zoneAt(x: number, y: number): { id: string; name: string } {
  return placeAt(x, y);
}

export const ALL_PLACES = TOTAL_PLACES;

export interface SpritesBank {
  trees: Record<'oak' | 'sakura' | 'willow' | 'pine', Array<{ ox: number; oy: number; spr: HTMLCanvasElement }>>;
  love: { ox: number; oy: number; spr: HTMLCanvasElement };
  houses: HTMLCanvasElement[];
  bench: HTMLCanvasElement;
  lamp: HTMLCanvasElement;
  fountain: HTMLCanvasElement;
  gazebo: HTMLCanvasElement;
  bush: HTMLCanvasElement[];
  rock: HTMLCanvasElement;
  glow: HTMLCanvasElement;
  glowS: HTMLCanvasElement;
}

export function addObj(o: Omit<WorldObject, 'bx' | 'by' | 'bw' | 'bh'>): WorldObject {
  const full: WorldObject = {
    ...o,
    bx: o.x - o.ox,
    by: o.y - o.oy,
    bw: o.spr.width,
    bh: o.spr.height,
  };
  World.objects.push(full);
  if (full.col) addCollider(full.col);
  return full;
}

/** Where to stand to use a spot alone with E, and what it says (beds: their whole side). */
const SEAT_USE: Partial<Record<CoupleAnchor, { dy: number; r: number; label: string }>> = {
  bed: { dy: 40, r: 24, label: 'Lie down 💤' },
  table: { dy: 8, r: 26, label: 'Sit on a cushion' },
  hearth: { dy: 14, r: 22, label: 'Warm up by the fire 🔥' },
};

/** Reach (px) of a bed's E prompt and couple actions, from the edge of its footprint. */
export const BED_REACH = 14;

/** Registers a couple spot, and the E-interaction to use it alone (lie down, sit...). */
export function addCoupleSpot(spot: CoupleSpot): void {
  World.spots.push(spot);
  const use = SEAT_USE[spot.kind];
  if (!use) return;
  if (spot.foot) {
    const f = spot.foot;
    addInteract({ type: 'seat', spot, x: f.x + f.w / 2, y: f.y + f.h / 2, r: BED_REACH, zone: f, label: use.label });
  } else {
    addInteract({ type: 'seat', spot, x: spot.x, y: spot.y + use.dy, r: use.r, label: use.label });
  }
}

export function addInteract(it: Interactable): Interactable {
  World.interact.push(it);
  return it;
}

/** Registers a portal and the matching E-interaction. */
export function addPortal(portal: Portal, opts: { r?: number; maxAbove?: number } = {}): Portal {
  World.portals.push(portal);
  addInteract({ type: 'portal', portal, x: portal.x, y: portal.y, r: opts.r ?? 18, maxAbove: opts.maxAbove, label: portal.label });
  return portal;
}

/** The interior room on a map, if that map is a house interior. */
export function roomOf(mapId: MapId): RoomInstance | undefined {
  return World.rooms.find((R) => R.id === mapId);
}

export function genWorld(SPR: SpritesBank): void {
  World.objects.length = 0;
  World.markers.length = 0;
  World.spots.length = 0;
  World.snowmanSites.length = 0;
  World.trees.length = 0;
  World.grid.clear();
  World.interact.length = 0;
  World.benches.length = 0;
  World.lights.length = 0;
  World.houses.length = 0;
  World.rooms.length = 0;
  World.portals.length = 0;
  World.entries.clear();
  World.hearts.length = 0;
  World.flowers.length = 0;
  World.spawn = { male: { x: 616, y: 548 }, female: { x: 664, y: 548 } };

  const rng = mulberry32(20261206);
  tiles.fill(T.VOID);
  rectT(0, 0, VW, MH, T.GRASS);

  const L = World.lake;
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < VW; x++) {
      const dx = (x + 0.5 - L.cx) / L.rx;
      const dy = (y + 0.5 - L.cy) / L.ry;
      const a = Math.atan2(dy, dx);
      const rr = 1 + 0.08 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5);
      if (dx * dx + dy * dy < rr * rr) setT(x, y, T.WATER);
    }
  }
  for (let y = 0; y < 46; y++) {
    const cx = 63 + Math.sin(y * 0.17) * 1.8;
    for (let x = Math.round(cx - 1.6); x <= Math.round(cx + 1.6); x++) setT(x, y, T.WATER);
  }
  const sand: Array<[number, number]> = [];
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < VW; x++) {
      if (tAt(x, y) === T.GRASS) {
        outer: for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            if (tAt(x + i, y + j) === T.WATER && y + j < MH) {
              sand.push([x, y]);
              break outer;
            }
          }
        }
      }
    }
  }
  sand.forEach(([x, y]) => setT(x, y, T.SAND));
  for (let y = 22; y < 41; y++) {
    for (let x = 30; x < 51; x++) {
      if ((x + 0.5 - 40) ** 2 + (y + 0.5 - 31) ** 2 < 6.2 ** 2) setT(x, y, T.PLAZA);
    }
  }
  const G = [T.GRASS, T.SAND];
  rectT(4, 30, 32, 2, T.PATH, G);
  rectT(39, 7, 2, 20, T.PATH, G);
  rectT(45, 30, 41, 2, T.PATH, G);
  rectT(39, 36, 2, 10, T.PATH, G);
  rectT(41, 45, 12, 2, T.PATH, G);
  rectT(14, 32, 2, 13, T.PATH, G);

  for (let x = 50; x <= 59; x++) {
    for (let y = 45; y <= 46; y++) if (tAt(x, y) === T.WATER) setT(x, y, T.BRIDGE);
  }
  for (let x = 50; x <= 75; x++) {
    for (let y = 30; y <= 31; y++) if (tAt(x, y) === T.WATER) setT(x, y, T.BRIDGE);
  }

  for (let x = 72; x <= 92; x++) {
    setT(x, 17, T.HEDGE);
    setT(x, 44, T.HEDGE);
  }
  for (let y = 17; y <= 44; y++) {
    setT(72, y, T.HEDGE);
    setT(92, y, T.HEDGE);
  }
  rectT(72, 30, 1, 2, T.PATH);
  rectT(73, 30, 19, 2, T.PATH);
  rectT(81, 18, 2, 27, T.PATH);
  for (const [x, y] of [
    [74, 20],
    [74, 24],
    [84, 37],
    [84, 41],
  ]) {
    rectT(x, y, 6, 2, T.BED);
  }
  for (let y = 33; y <= 42; y++) {
    for (let x = 73; x <= 80; x++) {
      const u = (x + 0.5 - 77) / 3.6;
      const v = -(y + 0.5 - 37.3) / 3.6;
      const q = u * u + v * v - 1;
      if (q * q * q - u * u * v * v * v < 0) setT(x, y, T.BED);
    }
  }
  for (let y = 44; y < 53; y++) {
    for (let x = 11; x < 21; x++) {
      if ((x + 0.5 - 16) ** 2 + (y + 0.5 - 48.5) ** 2 < 3 ** 2) setT(x, y, T.PATH);
    }
  }

  const occ = new Uint8Array(VW * MH);
  const occupy = (x0: number, y0: number, w: number, h: number) => {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        if (x >= 0 && y >= 0 && x < VW && y < MH) occ[y * VW + x] = 1;
      }
    }
  };

  [7, 16, 25].forEach((hx, i) => {
    const base = 28 * TS;
    const cx = (hx + 3) * TS;
    rectT(hx + 2, 28, 2, 2, T.PATH, G);
    addObj({
      k: 'house',
      idx: i,
      x: cx,
      y: base,
      ox: 48,
      oy: 90,
      spr: SPR.houses[i],
      col: { x: hx * TS + 6, y: base - 40, w: 84, h: 38 },
    });
    World.houses.push({
      i,
      x: cx,
      y: base,
      chimney: { x: cx - 48 + 75, y: base - 90 },
      windows: [
        [cx - 48 + 22, base - 90 + 65],
        [cx - 48 + 74, base - 90 + 65],
      ],
    });
    occupy(hx - 1, 21, 8, 9);
    const R: RoomInstance = {
      i,
      rx: 3 + i * 18,
      ry: MH + 3,
      w: 14,
      h: 11,
      ...ROOMS[i],
      door: { x: cx, y: base + 8 },
      inside: { x: (3 + i * 18 + 7) * TS, y: (MH + 3 + 10) * TS - 3 },
    };
    World.rooms.push(R);
    rectT(R.rx, R.ry, R.w, R.h, T.WALL);
    rectT(R.rx + 1, R.ry + 2, R.w - 2, R.h - 3, T.FLOOR);
    setT(R.rx + 6, R.ry + 9, T.MAT);
    setT(R.rx + 7, R.ry + 9, T.MAT);
    for (const f of R.furn) if (f.solid) rectT(R.rx + f.x, R.ry + f.y, f.w, f.h, T.FURN);
    // Door: E nearby, or walk up into it. Exit: E nearby, or walk down onto the mat.
    addPortal(
      {
        id: `${R.id}:door`,
        x: cx,
        y: base + 6,
        label: 'Enter ' + ROOMS[i].name,
        walk: { rect: { x: cx - 9, y: base - 4, w: 18, h: 18 }, dir: 'up' },
        to: { x: R.inside.x, y: R.inside.y - 4, dir: 'up' },
      },
      { r: 16 },
    );
    addPortal(
      {
        id: `${R.id}:exit`,
        x: R.inside.x,
        y: R.inside.y,
        label: 'Go outside',
        walk: { rect: { x: (R.rx + 6) * TS, y: (R.ry + 10) * TS - 5, w: 2 * TS, h: 7 }, dir: 'down' },
        to: { x: R.door.x, y: R.door.y + 6, dir: 'down' },
      },
      { r: 18, maxAbove: 18 },
    );
    for (const f of R.furn) {
      if (f.k === 'bed') {
        // A bed for two: lie down with E, or share it (couple actions, the quilt).
        const X = (R.rx + f.x) * TS;
        const Y = (R.ry + f.y) * TS;
        addCoupleSpot({ kind: 'bed', x: X + (f.w * TS) / 2, y: Y + 9, foot: { x: X, y: Y, w: f.w * TS, h: f.h * TS } });
        continue;
      }
      if (f.say || f.poem || f.piano) {
        addInteract({
          type: 'spot',
          x: (R.rx + f.x + f.w / 2) * TS,
          y: (R.ry + f.y + f.h) * TS + 6,
          r: 22,
          label: f.label || 'Look',
          say: f.say,
          poem: f.poem,
          piano: f.piano,
        });
      }
    }
  });

  occupy(30, 21, 21, 20);
  occupy(71, 16, 23, 30);
  occupy(33, 0, 15, 10);
  occupy(40, 41, 14, 7);
  occupy(11, 44, 11, 9);

  World.loveTree = addObj({ k: 'lovetree', x: 640, y: 88, ...SPR.love, col: { x: 630, y: 80, w: 20, h: 8 } });
  addInteract({ type: 'carve', x: 640, y: 100, r: 22, label: 'Carve your initials' });
  World.fountain = addObj({
    k: 'fountain',
    x: 640,
    y: 508,
    ox: 30,
    oy: 42,
    spr: SPR.fountain,
    col: { x: 613, y: 490, w: 54, h: 18 },
  });
  addInteract({ type: 'wish', x: 640, y: 518, r: 30, label: 'Toss a coin & wish' });
  World.gazebo = addObj({
    k: 'gazebo',
    x: 1400,
    y: 392,
    ox: 32,
    oy: 62,
    spr: SPR.gazebo,
    col: { x: 1374, y: 380, w: 52, h: 12 },
  });
  addInteract({ type: 'spot', x: 1400, y: 402, r: 26, label: 'Admire the lights', say: 'Fairy lights twinkle above you ✨' });
  addInteract({
    type: 'spot',
    x: 990,
    y: 500,
    r: 30,
    label: 'Lean on the railing',
    say: 'You lean on the railing and watch the river flow 🌊',
    duo: 'You watch the river flow together, shoulder to shoulder 🌊💕',
  });
  addInteract({
    type: 'spot',
    x: 952,
    y: 742,
    r: 22,
    label: 'Look across the lake',
    say: 'The lake sparkles all around you ✨',
    duo: 'The whole lake sparkles just for you two ✨💕',
  });

  for (const [x, y] of [
    [600, 446],
    [680, 446],
    [568, 110],
    [712, 110],
    [760, 700],
    [1232, 440],
    [1392, 560],
    [256, 760],
  ]) {
    const b: BenchObj = { x, y, seats: [x - 6, x + 6] };
    addObj({ k: 'bench', x, y, ox: 15, oy: 18, spr: SPR.bench, col: { x: x - 13, y: y - 7, w: 26, h: 6 } });
    World.benches.push(b);
    addInteract({ type: 'bench', bench: b, x, y: y + 6, r: 20, label: 'Sit down' });
    occupy(Math.floor(x / TS) - 1, Math.floor(y / TS) - 1, 3, 2);
  }

  for (const [tx, ty] of [
    [11, 32],
    [21, 32],
    [31, 32],
    [34, 34],
    [46, 34],
    [41, 11],
    [38, 18],
    [48, 29],
    [56, 29],
    [68, 29],
    [70, 32],
    [80, 29],
    [84, 32],
    [42, 40],
    [38, 44],
    [49, 44],
    [37, 5],
    [44, 5],
    [13, 44],
    [18, 44],
  ]) {
    const t = tAt(tx, ty);
    if (t !== T.GRASS && t !== T.SAND && t !== T.PLAZA && t !== T.BED) continue;
    const x = tx * TS + 8;
    const y = ty * TS + 14;
    addObj({ k: 'lamp', x, y, ox: 6, oy: 34, spr: SPR.lamp, col: { x: x - 2, y: y - 3, w: 4, h: 3 } });
    World.lights.push({ x, y: y - 26, s: 1 });
    occ[ty * VW + tx] = 1;
  }
  for (const h of World.houses) {
    for (const [wx, wy] of h.windows) World.lights.push({ x: wx, y: wy, s: 0.55, win: 1 });
  }

  const bad = new Set<number>([T.PATH, T.PLAZA, T.WATER, T.BRIDGE, T.HEDGE, T.BED, T.SAND]);
  const fits = (x: number, y: number) => {
    if (tAt(x, y) !== T.GRASS || occ[y * VW + x]) return false;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        if (bad.has(tAt(x + i, y + j))) return false;
        if (occ[(y + j) * VW + x + i] && y + j >= 0 && y + j < MH && x + i >= 0 && x + i < VW) return false;
      }
    }
    return true;
  };
  const nearWater = (x: number, y: number) => {
    for (let j = -3; j <= 3; j++) {
      for (let i = -3; i <= 3; i++) {
        if (tAt(x + i, y + j) === T.WATER) return true;
      }
    }
    return false;
  };

  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < VW; x++) {
      const border = x < 2 || y < 2 || x > VW - 3 || y > MH - 3;
      const woods = x < 33 && y > 34;
      let p = 0.04;
      if (border) p = 0.9;
      else if (woods) p = 0.42;
      else if (x > 74 && y > 46) p = 0.02;
      if (rng() >= p) continue;
      const ok = border ? tAt(x, y) === T.GRASS && !occ[y * VW + x] : fits(x, y);
      if (!ok) continue;
      let kind: 'oak' | 'sakura' | 'willow' | 'pine';
      if (nearWater(x, y)) kind = rng() < 0.6 ? 'willow' : 'oak';
      else if (woods || border) kind = rng() < 0.5 ? 'pine' : 'oak';
      else kind = rng() < 0.38 ? 'sakura' : 'oak';
      const v = SPR.trees[kind][Math.floor(rng() * 3)];
      const tx = x * TS + 8 + Math.round(rng() * 6 - 3);
      const ty = y * TS + 14;
      World.trees.push(
        addObj({ k: 'tree', kind, x: tx, y: ty, ox: v.ox, oy: v.oy, spr: v.spr, col: { x: tx - 4, y: ty - 5, w: 8, h: 5 } }),
      );
      occupy(x - (border ? 0 : 1), y - (border ? 0 : 1), border ? 1 : 3, border ? 1 : 3);
    }
  }

  for (let i = 0; i < 70; i++) {
    const x = 2 + Math.floor(rng() * (VW - 4));
    const y = 2 + Math.floor(rng() * (MH - 4));
    if (!fits(x, y)) continue;
    const rock = rng() < 0.3;
    const px = x * TS + 8;
    const py = y * TS + 12;
    addObj(
      rock
        ? { k: 'rock', x: px, y: py, ox: 7, oy: 8, spr: SPR.rock, col: { x: px - 5, y: py - 4, w: 10, h: 4 } }
        : { k: 'bush', x: px, y: py, ox: 9, oy: 12, spr: SPR.bush[i % 3] },
    );
    occ[y * VW + x] = 1;
  }
  World.objects.sort((a, b) => a.y - b.y);

  const R0 = World.rooms[0];
  [
    [16, 50],
    [4.5, 59],
    [20, 22.4],
    [46, 4],
    [90.5, 19.5],
    [59.5, 46.6],
    [86, 58],
    [R0.rx + 12.5, R0.ry + 9.6],
  ].forEach(([tx, ty], id) => {
    const p = findFree(tx * TS, ty * TS);
    World.hearts.push({ id, x: p.x, y: p.y, found: false });
  });

  const cands = (test: (x: number, y: number) => boolean) => {
    const a: Array<[number, number]> = [];
    for (let y = 1; y < MH - 1; y++) {
      for (let x = 1; x < VW - 1; x++) {
        if (test(x, y)) a.push([x, y]);
      }
    }
    return a;
  };

  const groups: Array<[Array<[number, number]>, number]> = [
    [cands((x, y) => tAt(x, y) === T.BED), 9],
    [cands((x, y) => tAt(x, y) === T.GRASS && Math.hypot(x - 40, y - 6) < 7 && !occ[y * VW + x]), 5],
    [cands((x, y) => tAt(x, y) === T.GRASS && x > 74 && x < 92 && y > 46 && y < 61), 5],
    [cands((x, y) => tAt(x, y) === T.GRASS && Math.hypot(x - 16, y - 48.5) < 4.5), 3],
  ];
  const kinds = Object.keys(FLOWER_KINDS) as FlowerKindKey[];
  let fid = 0;
  for (const [list, n] of groups) {
    let placed = 0;
    let guard = 0;
    while (placed < n && guard++ < 300 && list.length) {
      const [x, y] = list[Math.floor(rng() * list.length)];
      const px = x * TS + 8;
      const py = y * TS + 12;
      if (collides(px, py) || World.flowers.some((f) => Math.hypot(f.x - px, f.y - py) < 30)) continue;
      World.flowers.push({
        id: fid++,
        x: px,
        y: py,
        kind: kinds[Math.floor(rng() * kinds.length)],
        picked: false,
        regrowAt: 0,
      });
      placed++;
    }
  }
  for (const r of ['male', 'female'] as const) {
    World.spawn[r] = findFree(World.spawn[r].x, World.spawn[r].y);
  }

  // Data-driven maps and additions (game/maps/layouts), after the valley so its
  // seeded layout never changes when maps are added.
  buildMapLayouts();
  World.objects.sort((a, b) => a.y - b.y);
  indexWorld();
}
