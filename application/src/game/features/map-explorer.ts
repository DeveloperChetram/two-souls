import {
  areaOf,
  areaTiles,
  MAP_BY_ID,
  type MapId,
  MAPS,
  mapIdAt,
  mapRect,
  mapsInArea,
  type PlacedMap,
  placeAt,
  REGIONS,
  spaceOf,
} from '@shared/content';
import { TILE_SIZE } from '@shared/constants';
import { drawGround, groundOverview, OVERVIEW_PX, refineOverview } from '../ground';
import { PAL, type Player } from '../player';
import { mk } from '../utils';
import { type MarkerIcon, World } from '../world';

/**
 * The map explorer (M): every outdoor area laid out on one canvas (the atlas) — the
 * valley in the middle, places joined to it by land where they really are (Himachal,
 * up the Snowline Pass to the east), other places around them — drawn from the real
 * ground and objects at any zoom, with unexplored places in fog, markers, labels, the
 * routes between places, and both players. Navigation only: nothing here moves a player.
 *
 * Coordinates: "world" px are where things really are in the game; "atlas" px are where
 * they are drawn on the explorer canvas. Each area keeps its own shape and is shifted
 * as a whole (see `toAtlas`); areas joined by land are shifted together, so they touch.
 */

export const MARKER_ICONS: Readonly<Record<MarkerIcon, { emoji: string; meaning: string }>> = {
  home: { emoji: '🏠', meaning: 'Village / home' },
  mountain: { emoji: '⛰️', meaning: 'Mountain area' },
  forest: { emoji: '🌲', meaning: 'Forest' },
  bridge: { emoji: '🌉', meaning: 'Bridge / connection' },
  tunnel: { emoji: '🚇', meaning: 'Tunnel' },
  couple: { emoji: '💗', meaning: 'Couple activity' },
  gift: { emoji: '🎁', meaning: 'Hidden reward' },
  star: { emoji: '⭐', meaning: 'Special place' },
  campfire: { emoji: '🔥', meaning: 'Rest area' },
  camera: { emoji: '📷', meaning: 'Photo viewpoint' },
  cafe: { emoji: '☕', meaning: 'Café / food' },
  shop: { emoji: '🛍️', meaning: 'Shop' },
  bus: { emoji: '🚌', meaning: 'Bus' },
  boat: { emoji: '⛵', meaning: 'Boat' },
  temple: { emoji: '🛕', meaning: 'Temple' },
};

/** An outdoor area: one map, or a whole region (one island, one tab). */
export interface ExplorerSpace {
  key: string;
  name: string;
  mapId: MapId;
  /** The land it belongs to (shared `spaceOf`): areas of the same land touch and are walkable between. */
  land: string;
  /** Its maps, in world px: what is really there inside the bounds. */
  rects: ReadonlyArray<{ x: number; y: number; w: number; h: number }>;
  /** Bounds in world px. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Top-left corner on the explorer canvas (atlas px). */
  ax: number;
  ay: number;
}

/** Bounds of a rectangle in atlas px. */
export interface AtlasRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ExplorerMarker {
  id: string;
  /** World px (for distances and the guide arrow). */
  x: number;
  y: number;
  /** Atlas px (for drawing). */
  ax: number;
  ay: number;
  icon: MarkerIcon;
  name: string;
  /** Place the marker is in (for fog). */
  placeId: string;
  /** Space the marker is in. */
  space: string;
}

export interface ExplorerLabel {
  ax: number;
  ay: number;
  name: string;
  /** Maps are labelled large, zones small. */
  major: boolean;
}

/** A way to travel between two spaces (the bus, the boat...), in atlas px. */
export interface ExplorerRoute {
  key: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Where its badge goes: halfway across the sea between the two spaces. */
  mx: number;
  my: number;
  name: string;
  icon: MarkerIcon | null;
}

/** View transform: atlas point at the canvas centre, and screen px per atlas px. */
export interface ExplorerView {
  cx: number;
  cy: number;
  z: number;
}

export interface ExplorerLayers {
  labels: boolean;
  markers: boolean;
  fog: boolean;
}

export interface ExplorerLive {
  me: Player | null;
  partner: Player | null;
  visited: ReadonlySet<string>;
  selected: ExplorerMarker | null;
  nav: { x: number; y: number } | null;
}

const TS = TILE_SIZE;

/** Sea between two spaces on the explorer canvas. */
const ATLAS_GAP = 24 * TS;

type AtlasSide = 'right' | 'left' | 'bottom' | 'top';

/**
 * Which side of the valley's land each other land sits on (areas joined to the valley by
 * land, like Himachal, are not listed: they go where they really are). A land not listed
 * here takes the next side in turn, further out than what is already there, so new
 * places never overlap.
 */
const ATLAS_SIDE: Readonly<Record<string, AtlasSide>> = {
  moonshell_beach: 'left',
};
const SIDE_ORDER: readonly AtlasSide[] = ['right', 'left', 'bottom', 'top'];

/** Every outdoor area, the valley first, placed on the explorer canvas around the valley. */
export function explorerSpaces(): ExplorerSpace[] {
  const seen = new Set<string>();
  const out: ExplorerSpace[] = [];
  for (const m of MAPS) {
    if (m.kind !== 'outdoor') continue;
    const key = areaOf(m.id);
    if (seen.has(key)) continue;
    seen.add(key);
    const t = areaTiles(m.id);
    const name = m.region ? REGIONS[m.region].name : m.name;
    out.push({
      key,
      name,
      mapId: m.id,
      land: spaceOf(m.id),
      rects: mapsInArea(m.id).map(mapRect),
      x: t.x * TS,
      y: t.y * TS,
      w: t.w * TS,
      h: t.h * TS,
      ax: 0,
      ay: 0,
    });
  }
  if (!out.length) return out;
  // Lands (areas joined by land), each kept in its real shape: its first area anchors it.
  const lands = new Map<string, ExplorerSpace[]>();
  for (const s of out) lands.set(s.land, [...(lands.get(s.land) ?? []), s]);
  const box = (list: readonly ExplorerSpace[]) => {
    const x = Math.min(...list.map((s) => s.x));
    const y = Math.min(...list.map((s) => s.y));
    return { x, y, w: Math.max(...list.map((s) => s.x + s.w)) - x, h: Math.max(...list.map((s) => s.y + s.h)) - y };
  };
  /** Places a land with its anchor area's top-left at (ax, ay). */
  const placeLand = (list: readonly ExplorerSpace[], ax: number, ay: number) => {
    const a = list[0];
    for (const s of list) {
      s.ax = ax + s.x - a.x;
      s.ay = ay + s.y - a.y;
    }
  };
  const [homeLand, ...others] = [...lands.values()];
  placeLand(homeLand, 0, 0);
  const home = homeLand[0];
  const hb = box(homeLand);
  // Home land's box on the canvas, then the outer edge used so far on each side.
  const hx = hb.x - home.x;
  const hy = hb.y - home.y;
  const edge = { right: hx + hb.w, left: hx, bottom: hy + hb.h, top: hy };
  let next = 0;
  for (const list of others) {
    const b = box(list);
    // Where the land's box goes, then its anchor area relative to the box.
    const dx = list[0].x - b.x;
    const dy = list[0].y - b.y;
    const side = ATLAS_SIDE[list[0].land] ?? SIDE_ORDER[next++ % SIDE_ORDER.length];
    if (side === 'right' || side === 'left') {
      // Level with the valley itself, so the beach sits beside it, not beside Himachal.
      const by = Math.round((home.h - b.h) / 2);
      const bx = side === 'right' ? edge.right + ATLAS_GAP : edge.left - ATLAS_GAP - b.w;
      if (side === 'right') edge.right = bx + b.w;
      else edge.left = bx;
      placeLand(list, bx + dx, by + dy);
    } else {
      const bx = Math.round((home.w - b.w) / 2);
      const by = side === 'bottom' ? edge.bottom + ATLAS_GAP : edge.top - ATLAS_GAP - b.h;
      if (side === 'bottom') edge.bottom = by + b.h;
      else edge.top = by;
      placeLand(list, bx + dx, by + dy);
    }
  }
  return out;
}

/** The rectangle holding every space on the explorer canvas. */
export function atlasBounds(spaces: readonly ExplorerSpace[]): AtlasRect {
  const x = Math.min(...spaces.map((s) => s.ax));
  const y = Math.min(...spaces.map((s) => s.ay));
  const r = Math.max(...spaces.map((s) => s.ax + s.w));
  const b = Math.max(...spaces.map((s) => s.ay + s.h));
  return { x, y, w: r - x, h: b - y };
}

const inSpace = (s: ExplorerSpace, x: number, y: number) =>
  s.rects.some((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h);

/** True when two areas are joined by land (straight-line distances and the guide line make sense). */
export function sameLand(spaces: readonly ExplorerSpace[], a: string, b: string): boolean {
  const la = spaces.find((s) => s.key === a)?.land;
  return la !== undefined && la === spaces.find((s) => s.key === b)?.land;
}

/** A world point inside `s`, on the explorer canvas. */
export function toAtlas(s: ExplorerSpace, x: number, y: number): [number, number] {
  return [x - s.x + s.ax, y - s.y + s.ay];
}

/** The space a world point is in, if it is outdoors. */
export function spaceAtWorld(spaces: readonly ExplorerSpace[], x: number, y: number): ExplorerSpace | null {
  return spaces.find((s) => inSpace(s, x, y)) ?? null;
}

/** The space under (or nearest to) a point of the explorer canvas. */
export function spaceAtAtlas(spaces: readonly ExplorerSpace[], x: number, y: number): ExplorerSpace {
  let best = spaces[0];
  let bd = Infinity;
  for (const s of spaces) {
    const dx = Math.max(s.ax - x, 0, x - (s.ax + s.w));
    const dy = Math.max(s.ay - y, 0, y - (s.ay + s.h));
    const d = Math.hypot(dx, dy);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

/** The outdoor space a map is in, or (for interiors) the one its door is in. */
export function explorerSpaceFor(mapId: MapId, spaces: readonly ExplorerSpace[]): ExplorerSpace {
  let outdoor = mapId;
  if (MAP_BY_ID[mapId].kind !== 'outdoor') {
    for (const p of World.portals) {
      if (mapIdAt(p.to.x, p.to.y) === mapId) {
        outdoor = mapIdAt(p.x, p.y);
        break;
      }
    }
  }
  return spaces.find((s) => s.key === areaOf(outdoor)) ?? spaces[0];
}

/** Where a player shows on the explorer: where they stand, or at the door of the building they are in. */
export function playerOnAtlas(spaces: readonly ExplorerSpace[], p: Player): [number, number] | null {
  const s = spaceAtWorld(spaces, p.x, p.y);
  if (s) return toAtlas(s, p.x, p.y);
  if (MAP_BY_ID[p.mapId].kind === 'outdoor') return null;
  for (const door of World.portals) {
    if (mapIdAt(door.to.x, door.to.y) !== p.mapId) continue;
    const ds = spaceAtWorld(spaces, door.x, door.y);
    if (ds) return toAtlas(ds, door.x, door.y);
  }
  return null;
}

/** Markers in a space: from the map layouts, plus the edges joining region maps, plus found hearts. */
export function explorerMarkers(space: ExplorerSpace): ExplorerMarker[] {
  const out: ExplorerMarker[] = [];
  const add = (m: Omit<ExplorerMarker, 'ax' | 'ay' | 'space'>) => {
    const [ax, ay] = toAtlas(space, m.x, m.y);
    out.push({ ...m, ax, ay, space: space.key });
  };
  World.markers.forEach((m, i) => {
    if (inSpace(space, m.x, m.y)) add({ ...m, id: `m${i}`, placeId: placeAt(m.x, m.y).id });
  });
  for (const m of MAPS as readonly PlacedMap[]) {
    if (!inSpace(space, m.origin.x * TS, m.origin.y * TS)) continue;
    for (const c of m.connections ?? []) {
      // One marker per edge: from the map on its north / west side.
      if (c.side !== 'south' && c.side !== 'east') continue;
      const mid = (c.span[0] + c.span[1]) / 2;
      const x = (c.side === 'south' ? m.origin.x + mid : m.origin.x + m.w) * TS;
      const y = (c.side === 'south' ? m.origin.y + m.h : m.origin.y + mid) * TS;
      // Map connections use the bridge icon (tunnels their own).
      const icon: MarkerIcon = c.kind === 'tunnel' ? 'tunnel' : 'bridge';
      add({
        id: `c-${m.id}-${c.to}`,
        x,
        y,
        icon,
        name: c.name ?? `${m.name} ↔ ${MAP_BY_ID[c.to as MapId]?.name ?? c.to}`,
        placeId: placeAt(x, y - 1).id,
      });
    }
  }
  for (const h of World.hearts) {
    if (h.found && inSpace(space, h.x, h.y)) {
      add({ id: `h${h.id}`, x: h.x, y: h.y, icon: 'gift', name: 'Hidden heart (found)', placeId: placeAt(h.x, h.y).id });
    }
  }
  return out;
}

/** Place names to print on the map: each space (largest), each map of a region (large) and each zone (small). */
export function explorerLabels(space: ExplorerSpace): ExplorerLabel[] {
  const out: ExplorerLabel[] = [];
  for (const m of MAPS) {
    if (m.kind !== 'outdoor' || !inSpace(space, m.origin.x * TS, m.origin.y * TS)) continue;
    const at = (tx: number, ty: number) => toAtlas(space, tx * TS, ty * TS);
    if (mapsInArea(m.id).length > 1) {
      const [ax, ay] = at(m.origin.x + m.w / 2, m.origin.y + m.h / 2);
      out.push({ ax, ay, name: m.name, major: true });
    }
    const zones = m.zones ?? [];
    zones.forEach((z, i) => {
      // The last zone is the map's fallback, usually the whole map: skip it.
      if (i === zones.length - 1 && z.w >= m.w && z.h >= m.h) return;
      const [ax, ay] = at(m.origin.x + z.x + z.w / 2, m.origin.y + z.y + z.h / 2);
      out.push({ ax, ay, name: z.name, major: false });
    });
  }
  return out;
}

/** Ways between spaces (doors whose two ends are in different outdoor spaces), one per pair. */
export function explorerRoutes(spaces: readonly ExplorerSpace[]): ExplorerRoute[] {
  const out: ExplorerRoute[] = [];
  const seen = new Set<string>();
  const travelMarker = (x: number, y: number) =>
    World.markers.find((m) => Math.hypot(m.x - x, m.y - y) < 64 && (m.icon === 'bus' || m.icon === 'boat'));
  for (const p of World.portals) {
    const a = spaceAtWorld(spaces, p.x, p.y);
    const b = spaceAtWorld(spaces, p.to.x, p.to.y);
    // Joined by land: you walk there, no route to draw.
    if (!a || !b || a.land === b.land) continue;
    const key = [a.key, b.key].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const near = travelMarker(p.x, p.y) ?? travelMarker(p.to.x, p.to.y);
    const [ax, ay] = toAtlas(a, p.x, p.y);
    const [bx, by] = toAtlas(b, p.to.x, p.to.y);
    // The part of the line out at sea: from where it leaves `a` to where it reaches `b`.
    const t0 = segmentRect(ax, ay, bx, by, a)[1];
    const t1 = segmentRect(ax, ay, bx, by, b)[0];
    const t = (t0 + t1) / 2;
    out.push({
      key,
      ax,
      ay,
      bx,
      by,
      mx: ax + (bx - ax) * t,
      my: ay + (by - ay) * t,
      name: near?.name ?? p.label,
      icon: near?.icon ?? null,
    });
  }
  return out;
}

/** Where a segment (t from 0 to 1) is inside a space's atlas rectangle: [enter, leave]. */
function segmentRect(ax: number, ay: number, bx: number, by: number, s: ExplorerSpace): [number, number] {
  let lo = 0;
  let hi = 1;
  const axis = (p: number, d: number, min: number, max: number) => {
    if (Math.abs(d) < 1e-9) return;
    const u = (min - p) / d;
    const v = (max - p) / d;
    lo = Math.max(lo, Math.min(u, v));
    hi = Math.min(hi, Math.max(u, v));
  };
  axis(ax, bx - ax, s.ax, s.ax + s.w);
  axis(ay, by - ay, s.ay, s.ay + s.h);
  return lo <= hi ? [lo, hi] : [0.5, 0.5];
}

const fogCache = new Map<string, { visitedKey: string; canvas: HTMLCanvasElement }>();

/** Fog over unexplored places: 1 px per tile, drawn scaled up with smoothing for soft edges. */
function fogFor(space: ExplorerSpace, visited: ReadonlySet<string>): HTMLCanvasElement {
  const visitedKey = [...visited].sort().join(',');
  const hit = fogCache.get(space.key);
  if (hit && hit.visitedKey === visitedKey) return hit.canvas;
  const tw = space.w / TS;
  const th = space.h / TS;
  const canvas = mk(tw, th, (c) => {
    const img = c.createImageData(tw, th);
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const wx = space.x + (x + 0.5) * TS;
        const wy = space.y + (y + 0.5) * TS;
        const m = mapIdAt(wx, wy);
        const covered = areaOf(m) === space.key && MAP_BY_ID[m].kind === 'outdoor';
        if (covered && visited.has(placeAt(wx, wy).id)) continue;
        const i = (y * tw + x) * 4;
        img.data[i] = 38;
        img.data[i + 1] = 32;
        img.data[i + 2] = 52;
        img.data[i + 3] = covered ? 150 : 235;
      }
    }
    c.putImageData(img, 0, 0);
  });
  fogCache.set(space.key, { visitedKey, canvas });
  return canvas;
}

/** Objects of each space, sorted back to front (the world's objects don't change once built). */
const objectCache = new WeakMap<object, Map<string, typeof World.objects>>();
function objectsIn(space: ExplorerSpace): typeof World.objects {
  let bySpace = objectCache.get(World.objects);
  if (!bySpace) {
    bySpace = new Map();
    objectCache.set(World.objects, bySpace);
  }
  let list = bySpace.get(space.key);
  if (!list) {
    list = World.objects.filter((o) => o.spr && inSpace(space, o.x, o.y));
    bySpace.set(space.key, list);
  }
  return list;
}

/** Smallest zoom: the whole atlas fits; largest: 3 screen px per atlas px. */
export function zoomLimits(bounds: AtlasRect, w: number, h: number): [number, number] {
  return [Math.min(w / bounds.w, h / bounds.h) * 0.92, 3];
}

/** Zoom that fits one space in the frame. */
export function fitZoom(space: AtlasRect, w: number, h: number): number {
  return Math.min(3, Math.min(w / space.w, h / space.h) * 0.92);
}

/** Keeps the view over the atlas (it can be dragged anywhere, but not off into empty sea). */
export function clampView(v: ExplorerView, bounds: AtlasRect, w: number, h: number): ExplorerView {
  const [zMin, zMax] = zoomLimits(bounds, w, h);
  const z = Math.min(zMax, Math.max(zMin, v.z));
  const halfW = w / 2 / z;
  const halfH = h / 2 / z;
  const clampAxis = (c: number, lo: number, size: number, half: number) =>
    size <= half * 2 ? lo + size / 2 : Math.min(lo + size - half, Math.max(lo + half, c));
  return { z, cx: clampAxis(v.cx, bounds.x, bounds.w, halfW), cy: clampAxis(v.cy, bounds.y, bounds.h, halfH) };
}

export function toScreen(v: ExplorerView, w: number, h: number, x: number, y: number): [number, number] {
  return [(x - v.cx) * v.z + w / 2, (y - v.cy) * v.z + h / 2];
}

export function toWorld(v: ExplorerView, w: number, h: number, sx: number, sy: number): [number, number] {
  return [(sx - w / 2) / v.z + v.cx, (sy - h / 2) / v.z + v.cy];
}

/** Marker under a screen point (within 18 px), if any. */
export function markerAt(
  markers: readonly ExplorerMarker[],
  v: ExplorerView,
  w: number,
  h: number,
  sx: number,
  sy: number,
): ExplorerMarker | null {
  let best: ExplorerMarker | null = null;
  let bd = 18;
  for (const m of markers) {
    const [x, y] = toScreen(v, w, h, m.ax, m.ay);
    const d = Math.hypot(x - sx, y - sy);
    if (d < bd) {
      bd = d;
      best = m;
    }
  }
  return best;
}

/** Draws the explorer. `ctx` is in CSS px (the caller handles device pixel ratio). */
export function drawExplorer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  v: ExplorerView,
  spaces: readonly ExplorerSpace[],
  markers: readonly ExplorerMarker[],
  labels: readonly ExplorerLabel[],
  routes: readonly ExplorerRoute[],
  layers: ExplorerLayers,
  live: ExplorerLive,
  tn: number,
): void {
  // The sea between places, with a faint grid that moves with the map.
  ctx.fillStyle = '#211b29';
  ctx.fillRect(0, 0, w, h);
  const grid = 8 * TS * v.z;
  if (grid > 14) {
    const [ox, oy] = toScreen(v, w, h, 0, 0);
    ctx.strokeStyle = 'rgba(255,255,255,.035)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = (((ox % grid) + grid) % grid); x < w; x += grid) {
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, h);
    }
    for (let y = (((oy % grid) + grid) % grid); y < h; y += grid) {
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(w, Math.round(y) + 0.5);
    }
    ctx.stroke();
  }
  const [x0, y0] = toWorld(v, w, h, 0, 0);
  const [x1, y1] = toWorld(v, w, h, w, h);

  // Routes between places, under the maps (their badges go on top, below).
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.lineDashOffset = -tn / 50;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,214,150,.6)';
  for (const r of routes) {
    const [ax, ay] = toScreen(v, w, h, r.ax, r.ay);
    const [bx, by] = toScreen(v, w, h, r.bx, r.by);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.restore();

  const visible = spaces.filter((s) => !(s.ax > x1 || s.ay > y1 || s.ax + s.w < x0 || s.ay + s.h < y0));
  /** Adds an area's maps to the current path, in screen px. */
  const pathOf = (s: ExplorerSpace) => {
    for (const r of s.rects) {
      const [rx, ry] = toScreen(v, w, h, ...toAtlas(s, r.x, r.y));
      ctx.rect(rx, ry, r.w * v.z, r.h * v.z);
    }
  };
  /** Clips to an area's maps, or to its whole land (areas joined to it touch it). */
  const clipTo = (s: ExplorerSpace, land: boolean) => {
    ctx.beginPath();
    if (land) {
      for (const o of spaces) if (o.land === s.land) pathOf(o);
    } else {
      pathOf(s);
    }
    ctx.clip();
  };

  // A soft shadow under every place, so each land sits on the canvas like an island.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#2b2236';
  for (const s of visible) {
    ctx.beginPath();
    pathOf(s);
    ctx.fill();
  }
  ctx.restore();

  // Ground. Zoomed out: the small overview of the whole world (refined chunk by chunk
  // while the map is open). Zoomed in: the painted chunks themselves, a few new ones per
  // frame. Either way only what is on screen costs anything (see ground.ts).
  const overview = groundOverview();
  const useOverview = v.z <= (OVERVIEW_PX / TS) * 1.25;
  for (const s of visible) {
    // The part of this area on screen, in world px.
    const wx0 = Math.max(s.ax, Math.floor(x0)) - s.ax + s.x;
    const wy0 = Math.max(s.ay, Math.floor(y0)) - s.ay + s.y;
    const wx1 = Math.min(s.ax + s.w, Math.ceil(x1)) - s.ax + s.x;
    const wy1 = Math.min(s.ay + s.h, Math.ceil(y1)) - s.ay + s.y;
    if (wx1 <= wx0 || wy1 <= wy0) continue;
    ctx.save();
    clipTo(s, false);
    // From world px to the screen.
    const [ox, oy] = toScreen(v, w, h, s.ax - s.x, s.ay - s.y);
    ctx.translate(ox, oy);
    ctx.scale(v.z, v.z);
    if (useOverview) {
      const k = OVERVIEW_PX / TS;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(overview, wx0 * k, wy0 * k, (wx1 - wx0) * k, (wy1 - wy0) * k, wx0, wy0, wx1 - wx0, wy1 - wy0);
      refineOverview(wx0, wy0, wx1 - wx0, wy1 - wy0, 2);
    } else {
      ctx.imageSmoothingEnabled = v.z < 1;
      drawGround(ctx, wx0, wy0, wx1 - wx0, wy1 - wy0, 3);
    }
    ctx.restore();
  }
  // Objects (trees, buildings...), back to front; a tree on an edge may lean over into the next map.
  for (const s of visible) {
    ctx.save();
    clipTo(s, true);
    ctx.imageSmoothingEnabled = v.z < 1;
    for (const o of objectsIn(s)) {
      const [ox, oy] = toAtlas(s, o.x, o.y);
      if (ox < x0 - 120 || ox > x1 + 120 || oy < y0 - 20 || oy > y1 + 140) continue;
      const [dx, dy] = toScreen(v, w, h, ox - o.ox, oy - o.oy);
      ctx.drawImage(o.spr!, dx, dy, o.spr!.width * v.z, o.spr!.height * v.z);
    }
    ctx.restore();
  }
  if (layers.fog) {
    for (const s of visible) {
      ctx.save();
      clipTo(s, false);
      ctx.imageSmoothingEnabled = true;
      const [sx0, sy0] = toScreen(v, w, h, s.ax, s.ay);
      ctx.drawImage(fogFor(s, live.visited), sx0, sy0, s.w * v.z, s.h * v.z);
      ctx.restore();
    }
  }

  // Each area's name above it.
  if (layers.labels) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = '800 17px Nunito, system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(33,27,41,.9)';
    ctx.fillStyle = '#ffd9a0';
    for (const s of visible) {
      const [sx0, sy0] = toScreen(v, w, h, s.ax, s.ay);
      const sw = s.w * v.z;
      const tx = Math.min(Math.max(sx0 + sw / 2, sx0 + 80), sx0 + sw - 80);
      ctx.strokeText(s.name, tx, sy0 - 8);
      ctx.fillText(s.name, tx, sy0 - 8);
    }
  }

  for (const r of routes) {
    if (!r.icon) continue;
    const [x, y] = toScreen(v, w, h, r.mx, r.my);
    if (x > -120 && x < w + 120 && y > -40 && y < h + 40) drawRouteBadge(ctx, x, y, r, v.z);
  }

  // Labels
  if (layers.labels) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of labels) {
      if (!l.major && v.z < 0.32) continue;
      const [x, y] = toScreen(v, w, h, l.ax, l.ay);
      if (x < -100 || x > w + 100 || y < -20 || y > h + 20) continue;
      ctx.font = l.major ? '800 15px Nunito, system-ui, sans-serif' : '700 12px Nunito, system-ui, sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(33,27,41,.75)';
      ctx.strokeText(l.name, x, y);
      ctx.fillStyle = l.major ? '#fff4e0' : '#f3ecff';
      ctx.fillText(l.name, x, y);
    }
  }

  // Navigation line to the chosen destination (when both ends are on the same land)
  if (live.nav && live.me) {
    const sNav = spaceAtWorld(spaces, live.nav.x, live.nav.y);
    const sMe = spaceAtWorld(spaces, live.me.x, live.me.y);
    if (sNav && sMe && sNav.land === sMe.land) {
      const [ax, ay] = toScreen(v, w, h, ...toAtlas(sMe, live.me.x, live.me.y));
      const [bx, by] = toScreen(v, w, h, ...toAtlas(sNav, live.nav.x, live.nav.y));
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -tn / 40;
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255,122,162,.9)';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Markers: round badges with an icon, constant size on screen
  if (layers.markers) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const m of markers) {
      const [x, y] = toScreen(v, w, h, m.ax, m.ay);
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;
      const explored = live.visited.has(m.placeId);
      const sel = live.selected?.id === m.id && live.selected.space === m.space;
      const r = sel ? 15 : 12;
      ctx.globalAlpha = explored ? 1 : 0.55;
      ctx.beginPath();
      ctx.arc(x, y, r + 2, 0, Math.PI * 2);
      ctx.fillStyle = sel ? '#ff7aa2' : 'rgba(74,44,74,.85)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#fffaf3';
      ctx.fill();
      ctx.font = `${sel ? 16 : 13}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      ctx.fillStyle = '#000';
      ctx.fillText(explored ? MARKER_ICONS[m.icon].emoji : '❔', x, y + 1);
      ctx.globalAlpha = 1;
    }
  }

  // Players, with a soft pulse
  const pulse = 0.5 + 0.5 * Math.sin(tn / 300);
  const drawPlayer = (p: Player | null, label: string) => {
    if (!p || !p.hasPos) return;
    const at = playerOnAtlas(spaces, p);
    if (!at) return;
    const [x, y] = toScreen(v, w, h, at[0], at[1]);
    const col = PAL[p.role].top;
    ctx.beginPath();
    ctx.arc(x, y, 10 + pulse * 6, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${0.35 * (1 - pulse)})`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.font = '800 11px Nunito, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(33,27,41,.8)';
    ctx.strokeText(label, x, y - 16);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x, y - 16);
  };
  if (live.partner?.online) drawPlayer(live.partner, live.partner.name || 'Partner');
  drawPlayer(live.me, 'You');
}

/** The bus or boat badge in the middle of a route, with its name when zoomed in enough. */
function drawRouteBadge(ctx: CanvasRenderingContext2D, x: number, y: number, r: ExplorerRoute, z: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 14, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(74,44,74,.92)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fillStyle = '#fff4e0';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '14px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  ctx.fillStyle = '#000';
  ctx.fillText(MARKER_ICONS[r.icon!].emoji, x, y + 1);
  if (z > 0.18) {
    ctx.font = '700 12px Nunito, system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(33,27,41,.85)';
    ctx.strokeText(r.name, x, y + 26);
    ctx.fillStyle = '#ffe6bf';
    ctx.fillText(r.name, x, y + 26);
  }
  ctx.restore();
}
