import type { Player } from './player';
import { clamp, lerp, mk } from './utils';
import { DAY_CYCLE_MS, dayPhase, DEFAULT_MAP_ID, type MapId } from '@shared/content';
import { cameraBounds } from './maps/runtime';
import { TS } from './world';

export const VIEW = {
  s: 3,
  dpr: 1,
  w: 0,
  h: 0,
  vignette: null as HTMLCanvasElement | null,
};

export const cam = { x: 600, y: 400, snap: true };

export function resizeView(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): void {
  VIEW.dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * VIEW.dpr);
  canvas.height = Math.round(window.innerHeight * VIEW.dpr);
  VIEW.w = canvas.width;
  VIEW.h = canvas.height;
  const tilesW = VIEW.w < VIEW.h ? 14 : 24;
  VIEW.s = clamp(Math.floor(Math.min(VIEW.w / (tilesW * TS), VIEW.h / (14 * TS))), 2, 8);
  VIEW.vignette = mk(VIEW.w, VIEW.h, (c) => {
    const r = Math.hypot(VIEW.w, VIEW.h) / 2;
    const g = c.createRadialGradient(VIEW.w / 2, VIEW.h / 2, r * 0.5, VIEW.w / 2, VIEW.h / 2, r);
    g.addColorStop(0, 'rgba(43,25,50,0)');
    g.addColorStop(1, 'rgba(43,25,50,.32)');
    c.fillStyle = g;
    c.fillRect(0, 0, VIEW.w, VIEW.h);
  });
  ctx.imageSmoothingEnabled = false;
  cam.snap = true;
}

export function camBounds(mapId: MapId): [number, number, number, number] {
  return cameraBounds(mapId);
}

export function updateCamera(dt: number, tn: number, phase: string, me: Player | null): void {
  const vw = VIEW.w / VIEW.s;
  const vh = VIEW.h / VIEW.s;
  let tx: number;
  let ty: number;
  let mapId: MapId = DEFAULT_MAP_ID;
  if (me && (phase === 'play' || phase === 'success')) {
    tx = me.x - vw / 2;
    ty = me.y - 14 - vh / 2;
    mapId = me.mapId;
  } else {
    const k = (tn / 1000) * 0.035;
    tx = 720 + Math.sin(k) * 420 - vw / 2;
    ty = 520 + Math.sin(k * 1.7) * 260 - vh / 2;
  }
  const [x0, y0, x1, y1] = camBounds(mapId);
  tx = x1 - x0 <= vw ? (x0 + x1) / 2 - vw / 2 : clamp(tx, x0, x1 - vw);
  ty = y1 - y0 <= vh ? (y0 + y1) / 2 - vh / 2 : clamp(ty, y0, y1 - vh);
  if (cam.snap) {
    cam.x = tx;
    cam.y = ty;
    cam.snap = false;
  } else {
    const k = 1 - Math.exp(-dt * 7);
    cam.x = lerp(cam.x, tx, k);
    cam.y = lerp(cam.y, ty, k);
  }
}

export const CYCLE = DAY_CYCLE_MS;
export const SKY: ReadonlyArray<[number, number, number, number, number]> = [
  [0, 255, 255, 255, 0],
  [0.42, 255, 255, 255, 0],
  [0.5, 255, 205, 175, 0.15],
  [0.56, 196, 168, 214, 0.55],
  [0.62, 128, 128, 190, 1],
  [0.88, 128, 128, 190, 1],
  [0.95, 240, 206, 220, 0.3],
  [1, 255, 255, 255, 0],
];

/** Sky colour now; `offsetMs` is the room's clock offset (moves on after a night together). */
export function sky(offsetMs = 0): { r: number; g: number; b: number; night: number } {
  const p = dayPhase(Date.now(), offsetMs);
  for (let i = 1; i < SKY.length; i++) {
    if (p <= SKY[i][0]) {
      const a = SKY[i - 1];
      const b = SKY[i];
      const k = (p - a[0]) / (b[0] - a[0]);
      return {
        r: Math.round(lerp(a[1], b[1], k)),
        g: Math.round(lerp(a[2], b[2], k)),
        b: Math.round(lerp(a[3], b[3], k)),
        night: lerp(a[4], b[4], k),
      };
    }
  }
  return { r: 255, g: 255, b: 255, night: 0 };
}
