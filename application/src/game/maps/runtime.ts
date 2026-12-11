import {
  areaOf,
  areaTiles,
  MAP_BY_ID,
  type MapId,
  mapIdAt,
  mapRect,
  mapsInSpace,
  neighboursOf,
} from '@shared/content';
import type { Player } from '../player';
import { mk } from '../utils';
import { type Portal, roomOf, T, tAt, TS, World } from '../world';

/**
 * Camera limits [x0, y0, x1, y1] in px for a map. Interiors frame the room itself;
 * outdoors the camera may also look across the edges into the maps joined to this one,
 * so walking from one map into the next never jolts it.
 */
export function cameraBounds(mapId: MapId): [number, number, number, number] {
  const R = roomOf(mapId);
  if (R) return [R.rx * TS - TS, R.ry * TS - TS, (R.rx + R.w + 1) * TS, (R.ry + R.h + 1) * TS];
  const rects = [MAP_BY_ID[mapId], ...neighboursOf(mapId)].map(mapRect);
  return [
    Math.min(...rects.map((r) => r.x)),
    Math.min(...rects.map((r) => r.y)),
    Math.max(...rects.map((r) => r.x + r.w)),
    Math.max(...rects.map((r) => r.y + r.h)),
  ];
}

/** What is really there in a map's space: the rectangles of its maps (px), to clip drawing to. */
export function spaceRects(mapId: MapId): Array<{ x: number; y: number; w: number; h: number }> {
  return mapsInSpace(mapId).map(mapRect);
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

/** What a minimap shows: one outdoor area (a map, or a whole region). */
export interface MinimapView {
  /** Area id (region or map id). */
  key: string;
  /** A map of that space. */
  mapId: MapId;
  /** The area's bounding box in tiles. */
  tiles: { x: number; y: number; w: number; h: number };
}

function viewOf(mapId: MapId): MinimapView {
  return { key: areaOf(mapId), mapId, tiles: areaTiles(mapId) };
}

/**
 * The outdoor area shown on the minimap while on `mapId`: its own area, or for an
 * interior the area its entrance is in.
 */
export function minimapViewFor(mapId: MapId): MinimapView {
  const m = MAP_BY_ID[mapId];
  if (m.kind === 'outdoor') return viewOf(mapId);
  for (const portal of World.portals) {
    if (mapIdAt(portal.to.x, portal.to.y) === mapId) {
      const outer = mapIdAt(portal.x, portal.y);
      if (MAP_BY_ID[outer].kind === 'outdoor') return viewOf(outer);
    }
  }
  return viewOf('valley');
}

/** Where a player shows on a minimap: their position, or the way in to where they are. */
export function minimapPosition(p: Player, view: MinimapView): { x: number; y: number } | null {
  const at = p.mapId;
  if (areaOf(at) === view.key) return p;
  for (const portal of World.portals) {
    if (areaOf(mapIdAt(portal.x, portal.y)) === view.key && mapIdAt(portal.to.x, portal.to.y) === at) return portal;
  }
  return null;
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
  [T.SNOW]: '#eef3f9',
  [T.DEEPSNOW]: '#dde7f1',
  [T.SNOWPATH]: '#c9cfd8',
  [T.COBBLE]: '#b3aca6',
  [T.ICE]: '#bfe3f2',
  [T.RIVER]: '#5f9fb8',
  [T.CLIFF]: '#7d7886',
  [T.FLOOR]: '#e0b68c',
  [T.WOODFLOOR]: '#c99566',
  [T.WOODWALL]: '#5a3d2b',
};

const minimapBases = new Map<string, HTMLCanvasElement>();

/** Uses a hand-made minimap for a space (the valley has trees and houses drawn on it). */
export function setMinimapBase(key: string, base: HTMLCanvasElement): void {
  minimapBases.set(key, base);
}

/** Colour of a tile on maps (minimap, map explorer). */
export function tileColor(t: number): string {
  return MINI_COLORS[t] || '#2b1f2e';
}

/** Minimap image of a space: 2 px per tile, built from its tiles on first use. */
export function minimapBase(view: MinimapView): HTMLCanvasElement {
  let base = minimapBases.get(view.key);
  if (!base) {
    const { x: ox, y: oy, w, h } = view.tiles;
    base = mk(w * 2, h * 2, (c) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          c.fillStyle = tileColor(tAt(ox + x, oy + y));
          c.fillRect(x * 2, y * 2, 2, 2);
        }
      }
    });
    minimapBases.set(view.key, base);
  }
  return base;
}

export function clearMinimapBases(): void {
  minimapBases.clear();
}
