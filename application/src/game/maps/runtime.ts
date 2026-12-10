import { MAP_BY_ID, type MapId, mapIdAt, mapRect, type PlacedMap } from '@shared/content';
import type { Player } from '../player';
import { mk } from '../utils';
import { type Portal, roomOf, T, tAt, TS, World } from '../world';

/** Camera limits [x0, y0, x1, y1] in px for a map. Interiors frame the room itself. */
export function cameraBounds(mapId: MapId): [number, number, number, number] {
  const R = roomOf(mapId);
  if (R) return [R.rx * TS - TS, R.ry * TS - TS, (R.rx + R.w + 1) * TS, (R.ry + R.h + 1) * TS];
  const r = mapRect(MAP_BY_ID[mapId]);
  return [r.x, r.y, r.x + r.w, r.y + r.h];
}

/** A portal the player just walked into (facing its direction), if any. */
export function walkPortalAt(p: Player): Portal | null {
  for (const portal of World.portals) {
    const w = portal.walk;
    if (!w || p.dir !== w.dir) continue;
    const r = w.rect;
    if (p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h) return portal;
  }
  return null;
}

/** A portal on `onMap` that leads to `toMap` (e.g. the house door of an interior). */
export function portalBetween(onMap: MapId, toMap: MapId): Portal | null {
  for (const portal of World.portals) {
    if (mapIdAt(portal.x, portal.y) === onMap && mapIdAt(portal.to.x, portal.to.y) === toMap) return portal;
  }
  return null;
}

/**
 * The outdoor map shown on the minimap while on `mapId`: the map itself, or for an
 * interior the map its entrance is on.
 */
export function minimapMapFor(mapId: MapId): PlacedMap {
  const m = MAP_BY_ID[mapId];
  if (m.kind === 'outdoor') return m;
  for (const portal of World.portals) {
    if (mapIdAt(portal.to.x, portal.to.y) === mapId) {
      const outer = MAP_BY_ID[mapIdAt(portal.x, portal.y)];
      if (outer.kind === 'outdoor') return outer;
    }
  }
  return MAP_BY_ID.valley;
}

/** Where a player shows on a minimap of `viewMap`: their position, or the way in to where they are. */
export function minimapPosition(p: Player, viewMap: MapId): { x: number; y: number } | null {
  const at = p.mapId;
  if (at === viewMap) return p;
  return portalBetween(viewMap, at);
}

const MINI_COLORS: Record<number, string> = {
  [T.GRASS]: '#a8db8f',
  [T.PATH]: '#ead3a4',
  [T.PLAZA]: '#ece2d4',
  [T.WATER]: '#86cbea',
  [T.BRIDGE]: '#c48a5c',
  [T.SAND]: '#f3e3b9',
  [T.HEDGE]: '#4f9862',
  [T.BED]: '#e79ab3',
};

const minimapBases = new Map<MapId, HTMLCanvasElement>();

/** Uses a hand-made minimap for a map (the valley has trees and houses drawn on it). */
export function setMinimapBase(mapId: MapId, base: HTMLCanvasElement): void {
  minimapBases.set(mapId, base);
}

/** Minimap image of a map: 2 px per tile, built from its tiles on first use. */
export function minimapBase(m: PlacedMap): HTMLCanvasElement {
  let base = minimapBases.get(m.id);
  if (!base) {
    base = mk(m.w * 2, m.h * 2, (c) => {
      for (let y = 0; y < m.h; y++) {
        for (let x = 0; x < m.w; x++) {
          c.fillStyle = MINI_COLORS[tAt(m.origin.x + x, m.origin.y + y)] || '#2b1f2e';
          c.fillRect(x * 2, y * 2, 2, 2);
        }
      }
    });
    minimapBases.set(m.id, base);
  }
  return base;
}

export function clearMinimapBases(): void {
  minimapBases.clear();
}
