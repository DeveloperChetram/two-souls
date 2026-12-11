import { type CoupleAnchor, MAP_BY_ID, MAPS } from '@shared/content';
import { sprite } from '../assets/loader';
import {
  addCollider,
  addCoupleSpot,
  addInteract,
  addObj,
  addPortal,
  type BenchObj,
  setT,
  SOLID,
  T,
  tAt,
  TS,
  World,
} from '../world';
import { MAP_LAYOUTS } from './layouts';
import type { LayoutObject, MapLayout, TileName, TilePoint } from './types';

// A function, not a constant: world.ts imports this module, so T is not yet
// defined while this module loads.
const tileIds = (): Record<TileName, number> => ({
  grass: T.GRASS,
  path: T.PATH,
  water: T.WATER,
  bridge: T.BRIDGE,
  sand: T.SAND,
  plaza: T.PLAZA,
  hedge: T.HEDGE,
  flowerbed: T.BED,
  floor: T.FLOOR,
  wall: T.WALL,
  void: T.VOID,
  snow: T.SNOW,
  snowpath: T.SNOWPATH,
  ice: T.ICE,
  river: T.RIVER,
  cobble: T.COBBLE,
  cliff: T.CLIFF,
  deepsnow: T.DEEPSNOW,
  woodwall: T.WOODWALL,
  woodfloor: T.WOODFLOOR,
});

/**
 * Objects that are couple spots by themselves (warm hands, a shared blanket, a bed),
 * with the spot `dy` px from the object's anchor (a bed's spot is its pillow line).
 */
const SPOT_SPRITES: Readonly<Record<string, { kind: CoupleAnchor; dy: number }>> = {
  'hp.bonfire': { kind: 'bonfire', dy: 0 },
  'hp.in.bed': { kind: 'bed', dy: -33 },
  'hp.in.fireplace': { kind: 'hearth', dy: 0 },
  'hp.in.bukhari': { kind: 'hearth', dy: 0 },
  'hp.in.lowtable': { kind: 'table', dy: 0 },
};

/** Builds every layout in game/maps/layouts into the world, then links their portals. */
export function buildMapLayouts(layouts: readonly MapLayout[] = MAP_LAYOUTS): void {
  for (const layout of layouts) {
    validateLayout(layout);
    buildLayout(layout);
  }
  // Portals last: their destination may be an entry of a layout built after them.
  for (const layout of layouts) linkPortals(layout);
  checkConnections();
}

/**
 * Region maps join edge to edge (shared/content/maps.ts `connections`): the road or
 * bridge must be walkable on both sides of the edge, or players would hit a wall
 * where the map promises a way through.
 */
function checkConnections(): void {
  for (const m of MAPS) {
    for (const c of m.connections ?? []) {
      const [a, b] = c.span;
      for (let i = a; i < b; i++) {
        // This map's edge tile, then the first tile across the edge.
        const [x, y, dx, dy] =
          c.side === 'north'
            ? [m.origin.x + i, m.origin.y, 0, -1]
            : c.side === 'south'
              ? [m.origin.x + i, m.origin.y + m.h - 1, 0, 1]
              : c.side === 'west'
                ? [m.origin.x, m.origin.y + i, -1, 0]
                : [m.origin.x + m.w - 1, m.origin.y + i, 1, 0];
        if (SOLID[tAt(x, y)] || SOLID[tAt(x + dx, y + dy)]) {
          throw new Error(
            `[maps] ${m.id} → ${c.to} (${c.side}, tile ${i}) is blocked: the ${c.kind} must be walkable on both sides`,
          );
        }
      }
    }
  }
}

/** World pixel position of a map-local tile point. */
function toWorld(layout: MapLayout, [tx, ty]: TilePoint): { x: number; y: number } {
  const m = MAP_BY_ID[layout.map];
  return { x: Math.round((m.origin.x + tx) * TS), y: Math.round((m.origin.y + ty) * TS) };
}

/**
 * Removes the objects (and their colliders) standing in some tiles of an already built
 * map. Flowers and hearts stay: they are synced by index, so they never move or vanish.
 */
function clearTiles(layout: MapLayout, [tx, ty, tw, th]: readonly [number, number, number, number]): void {
  const a = toWorld(layout, [tx, ty]);
  const b = toWorld(layout, [tx + tw, ty + th]);
  const inRect = (x: number, y: number) => x >= a.x && x < b.x && y >= a.y && y < b.y;
  const gone = new Set(World.objects.filter((o) => inRect(o.x, o.y)));
  if (!gone.size) return;
  const cols = new Set([...gone].map((o) => o.col).filter(Boolean));
  World.objects.splice(0, World.objects.length, ...World.objects.filter((o) => !gone.has(o)));
  World.trees.splice(0, World.trees.length, ...World.trees.filter((o) => !gone.has(o)));
  for (const [k, list] of World.grid) World.grid.set(k, list.filter((c) => !cols.has(c)));
}

function buildLayout(layout: MapLayout): void {
  const m = MAP_BY_ID[layout.map];
  for (const r of layout.clear ?? []) clearTiles(layout, r);
  if (layout.paint) {
    const ids = tileIds();
    for (const { rect, tile } of layout.paint) {
      const [x, y, w, h] = rect;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) setT(m.origin.x + x + i, m.origin.y + y + j, ids[tile]);
    }
  }
  if (layout.tiles) {
    const { legend, rows } = layout.tiles;
    const ids = tileIds();
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) setT(m.origin.x + x, m.origin.y + y, ids[legend[row[x]]]);
    });
  }

  for (const o of layout.objects ?? []) addLayoutObject(layout, o);

  for (const at of layout.benches ?? []) {
    const { x, y } = toWorld(layout, at);
    const b: BenchObj = { x, y, seats: [x - 6, x + 6] };
    const s = sprite('bench');
    addObj({ k: 'bench', x, y, ox: s.ox, oy: s.oy, spr: s.spr, col: { x: x - 13, y: y - 7, w: 26, h: 6 } });
    World.benches.push(b);
    addInteract({ type: 'bench', bench: b, x, y: y + 6, r: 20, label: 'Sit down' });
  }

  for (const at of layout.lamps ?? []) {
    const { x, y } = toWorld(layout, at);
    const s = sprite('lamp');
    addObj({ k: 'lamp', x, y, ox: s.ox, oy: s.oy, spr: s.spr, col: { x: x - 2, y: y - 3, w: 4, h: 3 } });
    World.lights.push({ x, y: y - 26, s: 1 });
  }

  for (const spot of layout.spots ?? []) {
    const { x, y } = toWorld(layout, spot.at);
    // At least 20 px: smaller prompts (a milestone, a signpost) were easy to miss. The
    // nearest prompt still wins where two are close.
    addInteract({ type: 'spot', x, y, r: Math.max(20, spot.r ?? 22), label: spot.label, say: spot.say, duo: spot.duo });
  }

  for (const mk of layout.markers ?? []) {
    World.markers.push({ ...toWorld(layout, mk.at), icon: mk.icon, name: mk.name });
  }

  for (const sp of layout.coupleSpots ?? []) addCoupleSpot({ kind: sp.kind, ...toWorld(layout, sp.at) });

  for (const sm of layout.snowmen ?? []) {
    if (World.snowmanSites.some((s) => s.id === sm.id)) {
      throw new Error(`[maps] layout "${layout.map}": snowman site "${sm.id}" is placed twice`);
    }
    const site = { id: sm.id, ...toWorld(layout, sm.at) };
    World.snowmanSites.push(site);
    addInteract({ type: 'snowman', site, x: site.x, y: site.y + 8, r: 24, label: 'Build a snowman ⛄' });
  }

  for (const u of layout.uses ?? []) {
    addInteract({ type: u.kind, ...toWorld(layout, u.at), r: u.r ?? 22, label: u.label });
  }

  for (const [id, e] of Object.entries(layout.entries ?? {})) {
    World.entries.set(`${layout.map}:${id}`, { ...toWorld(layout, e.at), dir: e.dir });
  }
}

function addLayoutObject(layout: MapLayout, o: LayoutObject): void {
  const { x, y } = toWorld(layout, o.at);
  const s = sprite(o.sprite);
  const obj = addObj({ k: o.sprite, x, y, ox: s.ox, oy: s.oy, spr: s.spr });
  if (o.ground) obj.layer = 'ground';
  const spot = SPOT_SPRITES[o.sprite];
  if (spot) {
    // A bed's footprint is its solid area: next to any side of it is "at the bed".
    const foot =
      spot.kind === 'bed' && Array.isArray(o.solid)
        ? { x: x + o.solid[0], y: y + o.solid[1], w: o.solid[2], h: o.solid[3] }
        : undefined;
    addCoupleSpot({ kind: spot.kind, x, y: y + spot.dy, foot });
  }
  if (o.light) World.lights.push({ x, y: y - o.light.dy, s: o.light.s ?? 1 });
  if (o.solid) {
    const [dx, dy, w, h] = o.solid === true ? [-5, -4, 10, 4] : o.solid;
    addCollider({ x: x + dx, y: y + dy, w, h });
  }
}

function linkPortals(layout: MapLayout): void {
  for (const p of layout.portals ?? []) {
    const to = World.entries.get(p.to);
    if (!to) {
      console.error(`[maps] portal "${layout.map}:${p.id}" leads to unknown entry "${p.to}"`);
      continue;
    }
    const { x, y } = toWorld(layout, p.at);
    let walk;
    if (p.walk) {
      const [rx, ry, rw, rh] = p.walk.rect;
      const tl = toWorld(layout, [rx, ry]);
      walk = { rect: { x: tl.x, y: tl.y, w: rw * TS, h: rh * TS }, dir: p.walk.dir };
    }
    addPortal({ id: `${layout.map}:${p.id}`, x, y, label: p.label, walk, to, sfx: p.sfx }, { r: p.r });
  }
}

/** Fails loudly on layout mistakes, so they show up the first time the map is built. */
export function validateLayout(layout: MapLayout): void {
  const m = MAP_BY_ID[layout.map];
  const where = `[maps] layout "${layout.map}"`;
  if (!m) throw new Error(`${where}: no such map in shared/content/maps.ts`);
  const inside = ([x, y]: TilePoint) => x >= 0 && y >= 0 && x <= m.w && y <= m.h;
  if (layout.tiles) {
    const { legend, rows } = layout.tiles;
    const ids = tileIds();
    if (rows.length !== m.h) throw new Error(`${where}: ${rows.length} tile rows, the map is ${m.h} tall`);
    rows.forEach((row, y) => {
      if (row.length !== m.w) throw new Error(`${where}: row ${y} has ${row.length} tiles, the map is ${m.w} wide`);
      for (const ch of row) {
        if (!legend[ch] || !(legend[ch] in ids)) throw new Error(`${where}: row ${y}: "${ch}" is not in the legend`);
      }
    });
  }
  const points: Array<[string, TilePoint]> = [
    ...(layout.objects ?? []).map((o) => [`object ${o.sprite}`, o.at] as [string, TilePoint]),
    ...(layout.benches ?? []).map((at) => ['bench', at] as [string, TilePoint]),
    ...(layout.lamps ?? []).map((at) => ['lamp', at] as [string, TilePoint]),
    ...(layout.spots ?? []).map((s) => [`spot ${s.label}`, s.at] as [string, TilePoint]),
    ...Object.entries(layout.entries ?? {}).map(([id, e]) => [`entry ${id}`, e.at] as [string, TilePoint]),
    ...(layout.portals ?? []).map((p) => [`portal ${p.id}`, p.at] as [string, TilePoint]),
    ...(layout.markers ?? []).map((mk) => [`marker ${mk.name}`, mk.at] as [string, TilePoint]),
    ...(layout.coupleSpots ?? []).map((sp) => [`spot ${sp.kind}`, sp.at] as [string, TilePoint]),
    ...(layout.snowmen ?? []).map((sm) => [`snowman ${sm.id}`, sm.at] as [string, TilePoint]),
    ...(layout.uses ?? []).map((u) => [`use ${u.kind}`, u.at] as [string, TilePoint]),
  ];
  for (const [x, y, w, h] of [...(layout.clear ?? []), ...(layout.paint ?? []).map((p) => p.rect)]) {
    if (!inside([x, y]) || !inside([x + w, y + h])) throw new Error(`${where}: rect ${x},${y},${w},${h} is outside the map`);
  }
  for (const [what, at] of points) {
    if (!inside(at)) throw new Error(`${where}: ${what} at ${at.join(',')} is outside the ${m.w}x${m.h} map`);
  }
}
