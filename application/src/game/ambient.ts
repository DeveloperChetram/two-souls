import { cam, VIEW } from './camera';
import { PETAL_COLS } from './config';
import { EYE } from './player';
import { ell, pick, pxHeart, rand } from './utils';
import { TS, World } from './world';

export interface Butterfly {
  x: number;
  y: number;
  a: number;
  sp: number;
  col: string;
  ph: number;
  dead: boolean;
}

export interface FallingPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ph: number;
  col: string;
}

export interface Firefly {
  x: number;
  y: number;
  a: number;
  ph: number;
  dead: boolean;
}

export const AMB = {
  butterflies: [] as Butterfly[],
  petals: [] as FallingPetal[],
  fireflies: [] as Firefly[],
  swans: 0,
};

export function initAmbient(): void {
  AMB.butterflies.length = 0;
  AMB.petals.length = 0;
  AMB.fireflies.length = 0;
  const cols = ['#ffd1dc', '#fff3b0', '#cdb4ff', '#ffffff', '#ffb38a'];
  for (let i = 0; i < 7; i++) {
    AMB.butterflies.push({
      x: 0,
      y: 0,
      a: rand(0, 6.28),
      sp: rand(14, 24),
      col: cols[i % cols.length],
      ph: rand(0, 6),
      dead: true,
    });
  }
  for (let i = 0; i < 16; i++) {
    AMB.petals.push({
      x: rand(0, 400),
      y: rand(0, 300),
      vx: rand(6, 14),
      vy: rand(10, 18),
      ph: rand(0, 6),
      col: pick(PETAL_COLS),
    });
  }
  for (let i = 0; i < 22; i++) {
    AMB.fireflies.push({ x: 0, y: 0, a: rand(0, 6.28), ph: rand(0, 6), dead: true });
  }
}

export function updateAmbient(dt: number, tn: number, outdoors: boolean): void {
  if (!outdoors) return;
  const vw = VIEW.w / VIEW.s;
  const vh = VIEW.h / VIEW.s;
  const cx = cam.x + vw / 2;
  const cy = cam.y + vh / 2;

  for (const b of AMB.butterflies) {
    if (b.dead || Math.abs(b.x - cx) > vw * 0.8 || Math.abs(b.y - cy) > vh * 0.8) {
      b.x = cx + rand(-vw / 2, vw / 2);
      b.y = cy + rand(-vh / 2, vh / 2);
      b.dead = false;
    }
    b.a += rand(-3, 3) * dt;
    b.x += Math.cos(b.a) * b.sp * dt;
    b.y += Math.sin(b.a) * b.sp * dt * 0.6;
  }
  for (const p of AMB.petals) {
    p.x += (p.vx + Math.sin(tn / 700 + p.ph) * 8) * dt;
    p.y += p.vy * dt;
    if (p.y > cam.y + vh + 4 || p.x > cam.x + vw + 4 || p.x < cam.x - 20 || p.y < cam.y - 40) {
      p.x = cam.x + rand(-20, vw);
      p.y = cam.y - rand(2, 30);
    }
  }
  for (const f of AMB.fireflies) {
    if (f.dead || Math.abs(f.x - cx) > vw * 0.8 || Math.abs(f.y - cy) > vh * 0.8) {
      f.x = cx + rand(-vw / 2, vw / 2);
      f.y = cy + rand(-vh / 2, vh / 2);
      f.dead = false;
    }
    f.a += rand(-2, 2) * dt;
    f.x += Math.cos(f.a) * 9 * dt;
    f.y += Math.sin(f.a) * 9 * dt;
  }
}

export function drawSwans(c: CanvasRenderingContext2D, tn: number): void {
  const L = World.lake;
  const base = (tn / 1000) * 0.06;
  for (let i = 0; i < 2; i++) {
    const a = base + i * 0.16;
    const x = L.cx * TS + Math.cos(a) * 92;
    const y = L.cy * TS + 8 + Math.sin(a) * 40;
    const dirL = Math.sin(a) > 0;
    const ox = Math.round(x);
    const oy = Math.round(y + Math.sin(tn / 600 + i) * 0.6);
    const F = (dx: number, dy: number, w: number, h: number, col: string) => {
      c.fillStyle = col;
      c.fillRect(dirL ? ox - dx - w : ox + dx, oy + dy, w, h);
    };
    c.globalAlpha = 0.45;
    ell(c, ox, oy + 2, 8, 1, '#e9f8ff');
    c.globalAlpha = 1;
    F(-5, -3, 9, 4, '#ffffff');
    F(-6, -2, 2, 2, '#ffffff');
    F(-4, 0, 8, 1, '#e4e0ee');
    F(-3, -4, 5, 1, '#f1eef6');
    F(3, -9, 2, 6, '#ffffff');
    F(4, -10, 2, 2, '#ffffff');
    F(6, -9, 2, 1, '#ff9f43');
    F(5, -10, 1, 1, EYE);
  }
  const hx = L.cx * TS + Math.cos(base + 0.08) * 92;
  const hy = L.cy * TS - 10 + Math.sin(base + 0.08) * 40;
  if (Math.floor(tn / 1500) % 3 === 0) {
    pxHeart(c, Math.round(hx), Math.round(hy + Math.sin(tn / 300) * 1.5), '#ff8fab');
  }
}
