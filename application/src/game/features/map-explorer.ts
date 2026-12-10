import {
  MAP_BY_ID,
  type MapId,
  MAPS,
  mapIdAt,
  type PlacedMap,
  placeAt,
  REGIONS,
  sameSpace,
  spaceOf,
  spaceTiles,
} from '@shared/content';
import { TILE_SIZE } from '@shared/constants';
import { PAL, type Player } from '../player';
import { mk } from '../utils';
import { type MarkerIcon, World } from '../world';

/**
 * The map explorer (M): the whole world, drawn from the real ground and objects at
 * any zoom, with unexplored places in fog, markers, labels and both players.
 * Navigation only: nothing here moves a player.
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

/** An outdoor space: one map, or a whole region of connected maps. */
export interface ExplorerSpace {
  key: string;
  name: string;
  mapId: MapId;
  /** Bounds in world px. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ExplorerMarker {
  id: string;
  x: number;
  y: number;
  icon: MarkerIcon;
  name: string;
  /** Place the marker is in (for fog). */
  placeId: string;
}

export interface ExplorerLabel {
  x: number;
  y: number;
  name: string;
  /** Maps are labelled large, zones small. */
  major: boolean;
}

/** View transform: world point at the canvas centre, and screen px per world px. */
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

/** Every outdoor space, the valley first. */
export function explorerSpaces(): ExplorerSpace[] {
  const seen = new Set<string>();
  const out: ExplorerSpace[] = [];
  for (const m of MAPS) {
    if (m.kind !== 'outdoor') continue;
    const key = spaceOf(m.id);
    if (seen.has(key)) continue;
    seen.add(key);
    const t = spaceTiles(m.id);
    const name = m.region ? REGIONS[m.region].name : m.name;
    out.push({ key, name, mapId: m.id, x: t.x * TS, y: t.y * TS, w: t.w * TS, h: t.h * TS });
  }
  return out;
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
  return spaces.find((s) => sameSpace(s.mapId, outdoor)) ?? spaces[0];
}

const inSpace = (s: ExplorerSpace, x: number, y: number) =>
  x >= s.x && y >= s.y && x < s.x + s.w && y < s.y + s.h;

/** Markers in a space: from the map layouts, plus the edges joining region maps, plus found hearts. */
export function explorerMarkers(space: ExplorerSpace): ExplorerMarker[] {
  const out: ExplorerMarker[] = [];
  World.markers.forEach((m, i) => {
    if (inSpace(space, m.x, m.y)) out.push({ ...m, id: `m${i}`, placeId: placeAt(m.x, m.y).id });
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
      out.push({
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
      out.push({ id: `h${h.id}`, x: h.x, y: h.y, icon: 'gift', name: 'Hidden heart (found)', placeId: placeAt(h.x, h.y).id });
    }
  }
  return out;
}

/** Place names to print on the map: each map (large) and each of its zones (small). */
export function explorerLabels(space: ExplorerSpace): ExplorerLabel[] {
  const out: ExplorerLabel[] = [];
  for (const m of MAPS) {
    if (m.kind !== 'outdoor' || !inSpace(space, m.origin.x * TS, m.origin.y * TS)) continue;
    const regionMaps = MAPS.filter((o) => sameSpace(o.id, m.id)).length > 1;
    if (regionMaps) out.push({ x: (m.origin.x + m.w / 2) * TS, y: (m.origin.y + m.h / 2) * TS, name: m.name, major: true });
    const zones = m.zones ?? [];
    zones.forEach((z, i) => {
      // The last zone is the map's fallback, usually the whole map: skip it.
      if (i === zones.length - 1 && z.w >= m.w && z.h >= m.h) return;
      out.push({ x: (m.origin.x + z.x + z.w / 2) * TS, y: (m.origin.y + z.y + z.h / 2) * TS, name: z.name, major: false });
    });
  }
  return out;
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
        const covered = sameSpace(m, space.mapId) && MAP_BY_ID[m].kind === 'outdoor';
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

/** Smallest zoom: the whole space fits; largest: 3 screen px per world px. */
export function zoomLimits(space: ExplorerSpace, w: number, h: number): [number, number] {
  return [Math.min(w / space.w, h / space.h) * 0.92, 3];
}

/** Keeps the view over the space (the map can't be dragged out of its frame). */
export function clampView(v: ExplorerView, space: ExplorerSpace, w: number, h: number): ExplorerView {
  const [zMin, zMax] = zoomLimits(space, w, h);
  const z = Math.min(zMax, Math.max(zMin, v.z));
  const halfW = w / 2 / z;
  const halfH = h / 2 / z;
  const clampAxis = (c: number, lo: number, size: number, half: number) =>
    size <= half * 2 ? lo + size / 2 : Math.min(lo + size - half, Math.max(lo + half, c));
  return { z, cx: clampAxis(v.cx, space.x, space.w, halfW), cy: clampAxis(v.cy, space.y, space.h, halfH) };
}

export function toScreen(v: ExplorerView, w: number, h: number, x: number, y: number): [number, number] {
  return [(x - v.cx) * v.z + w / 2, (y - v.cy) * v.z + h / 2];
}

export function toWorld(v: ExplorerView, w: number, h: number, sx: number, sy: number): [number, number] {
  return [(sx - w / 2) / v.z + v.cx, (sy - h / 2) / v.z + v.cy];
}

/** Marker under a screen point (within 16 px), if any. */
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
    const [x, y] = toScreen(v, w, h, m.x, m.y);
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
  space: ExplorerSpace,
  ground: HTMLCanvasElement,
  markers: readonly ExplorerMarker[],
  labels: readonly ExplorerLabel[],
  layers: ExplorerLayers,
  live: ExplorerLive,
  tn: number,
): void {
  ctx.fillStyle = '#211b29';
  ctx.fillRect(0, 0, w, h);
  const [x0, y0] = toWorld(v, w, h, 0, 0);
  const [x1, y1] = toWorld(v, w, h, w, h);

  ctx.save();
  ctx.beginPath();
  const [sx0, sy0] = toScreen(v, w, h, space.x, space.y);
  ctx.rect(sx0, sy0, space.w * v.z, space.h * v.z);
  ctx.clip();
  // Ground: crisp when zoomed in, smooth when zoomed out.
  ctx.imageSmoothingEnabled = v.z < 1;
  const gx0 = Math.max(space.x, Math.floor(x0));
  const gy0 = Math.max(space.y, Math.floor(y0));
  const gx1 = Math.min(space.x + space.w, Math.ceil(x1));
  const gy1 = Math.min(space.y + space.h, Math.ceil(y1));
  if (gx1 > gx0 && gy1 > gy0) {
    const [dx, dy] = toScreen(v, w, h, gx0, gy0);
    ctx.drawImage(ground, gx0, gy0, gx1 - gx0, gy1 - gy0, dx, dy, (gx1 - gx0) * v.z, (gy1 - gy0) * v.z);
  }
  // Objects (trees, buildings...), back to front.
  for (const o of World.objects) {
    if (!o.spr || o.x < x0 - 120 || o.x > x1 + 120 || o.y < y0 - 20 || o.y > y1 + 140) continue;
    if (!inSpace(space, o.x, o.y)) continue;
    const [dx, dy] = toScreen(v, w, h, o.x - o.ox, o.y - o.oy);
    ctx.drawImage(o.spr, dx, dy, o.spr.width * v.z, o.spr.height * v.z);
  }
  if (layers.fog) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(fogFor(space, live.visited), sx0, sy0, space.w * v.z, space.h * v.z);
  }
  ctx.restore();

  // Labels
  if (layers.labels) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of labels) {
      if (!l.major && v.z < 0.32) continue;
      const [x, y] = toScreen(v, w, h, l.x, l.y);
      if (x < -100 || x > w + 100 || y < -20 || y > h + 20) continue;
      ctx.font = l.major ? '800 15px Nunito, system-ui, sans-serif' : '700 12px Nunito, system-ui, sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(33,27,41,.75)';
      ctx.strokeText(l.name, x, y);
      ctx.fillStyle = l.major ? '#fff4e0' : '#f3ecff';
      ctx.fillText(l.name, x, y);
    }
  }

  // Navigation line to the chosen destination
  if (live.nav && live.me && inSpace(space, live.nav.x, live.nav.y) && inSpace(space, live.me.x, live.me.y)) {
    const [ax, ay] = toScreen(v, w, h, live.me.x, live.me.y);
    const [bx, by] = toScreen(v, w, h, live.nav.x, live.nav.y);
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

  // Markers: round badges with an icon, constant size on screen
  if (layers.markers) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const m of markers) {
      const [x, y] = toScreen(v, w, h, m.x, m.y);
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;
      const explored = live.visited.has(m.placeId);
      const sel = live.selected?.id === m.id;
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
    let at: { x: number; y: number } | null = inSpace(space, p.x, p.y) ? p : null;
    if (!at && MAP_BY_ID[p.mapId].kind !== 'outdoor') {
      // inside a building: show them at its door
      const door = World.portals.find((pt) => mapIdAt(pt.to.x, pt.to.y) === p.mapId && inSpace(space, pt.x, pt.y));
      if (door) at = door;
    }
    if (!at) return;
    const [x, y] = toScreen(v, w, h, at.x, at.y);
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
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(33,27,41,.8)';
    ctx.strokeText(label, x, y - 16);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x, y - 16);
  };
  if (live.partner?.online) drawPlayer(live.partner, live.partner.name || 'Partner');
  drawPlayer(live.me, 'You');
}
