import { MAP_BY_ID } from '@shared/content';
import { sprite } from '../assets/loader';
import {
  addCollider,
  addInteract,
  addObj,
  addPortal,
  type BenchObj,
  setT,
  T,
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
});

/** Builds every layout in game/maps/layouts into the world, then links their portals. */
export function buildMapLayouts(layouts: readonly MapLayout[] = MAP_LAYOUTS): void {
  for (const layout of layouts) {
    validateLayout(layout);
    buildLayout(layout);
  }
  // Portals last: their destination may be an entry of a layout built after them.
  for (const layout of layouts) linkPortals(layout);
}

/** World pixel position of a map-local tile point. */
function toWorld(layout: MapLayout, [tx, ty]: TilePoint): { x: number; y: number } {
  const m = MAP_BY_ID[layout.map];
  return { x: Math.round((m.origin.x + tx) * TS), y: Math.round((m.origin.y + ty) * TS) };
}

function buildLayout(layout: MapLayout): void {
  const m = MAP_BY_ID[layout.map];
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
    addInteract({ type: 'spot', x, y, r: spot.r ?? 22, label: spot.label, say: spot.say, duo: spot.duo });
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
  ];
  for (const [what, at] of points) {
    if (!inside(at)) throw new Error(`${where}: ${what} at ${at.join(',')} is outside the ${m.w}x${m.h} map`);
  }
}
