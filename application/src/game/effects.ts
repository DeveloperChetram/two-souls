import type { Player } from './player';
import { ell, lerp, now, pick, pxHeart, rand } from './utils';
import { FLOWER_KINDS, type FlowerKindKey } from './world';

export interface ParticleFx {
  type: 'p';
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  life: number;
  col?: string;
  s?: number;
  t0: number;
  age: number;
}

export interface RippleFx {
  type: 'ripple';
  x: number;
  y: number;
  life: number;
  t0: number;
  age: number;
}

export interface ProjectileFx {
  type: 'proj';
  from: Player;
  to: Player;
  sx: number;
  sy: number;
  kind: string;
  life: number;
  onEnd?: () => void;
  done: boolean;
  t0: number;
  age: number;
}

/** A snowball flying to a fixed point (features/snow-play.ts). */
export interface SnowballFx {
  type: 'snowball';
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  life: number;
  onEnd?: () => void;
  done: boolean;
  t0: number;
  age: number;
}

export type FxItem = ParticleFx | RippleFx | ProjectileFx | SnowballFx;

export interface FloatingEmoji {
  p: Player;
  e: string;
  t0: number;
  dx: number;
}

export const FX: FxItem[] = [];
export const EMO: FloatingEmoji[] = [];

export function addFx<T extends { type: string }>(o: T): T & { t0: number; age: number } {
  const item = Object.assign(o, { t0: now(), age: 0 });
  FX.push(item as unknown as FxItem);
  if (FX.length > 500) FX.shift();
  return item;
}

export function burst(
  x: number,
  y: number,
  kind: string,
  n: number,
  cols: readonly string[],
  spread = 22,
  up = 45,
): void {
  for (let i = 0; i < n; i++) {
    addFx({
      type: 'p',
      kind,
      x: x + rand(-4, 4),
      y: y + rand(-3, 3),
      vx: rand(-spread, spread),
      vy: rand(-up, -up * 0.35),
      g: kind === 'petal' ? 20 : -6,
      life: rand(0.9, 1.6),
      col: pick(cols),
      s: 1,
    });
  }
}

export function floatEmoji(p: Player, e: string): void {
  EMO.push({ p, e, t0: now(), dx: rand(-6, 6) });
  if (EMO.length > 20) EMO.shift();
}

export function projectile(from: Player, to: Player, kind: string, onEnd?: () => void): void {
  addFx({
    type: 'proj',
    from,
    to,
    sx: from.x,
    sy: from.y - 14,
    kind,
    life: 1.15,
    onEnd,
    done: false,
  });
}

export function updateFx(dt: number, tn: number): void {
  for (let i = FX.length - 1; i >= 0; i--) {
    const o = FX[i];
    o.age = (tn - o.t0) / 1000;
    if (o.age > o.life) {
      if ((o.type === 'proj' || o.type === 'snowball') && !o.done) {
        o.done = true;
        if (o.onEnd) o.onEnd();
      }
      FX.splice(i, 1);
      continue;
    }
    if (o.type === 'p') {
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.vy += o.g * dt;
      o.vx *= 1 - 1.5 * dt;
      if (o.kind === 'petal') o.x += Math.sin(o.age * 5) * 0.3;
    }
  }
  for (let i = EMO.length - 1; i >= 0; i--) {
    if (tn - EMO[i].t0 > 2200) EMO.splice(i, 1);
  }
}

export function drawFxWorld(c: CanvasRenderingContext2D): void {
  for (const o of FX) {
    const k = o.age / o.life;
    if (o.type === 'p') {
      c.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      const x = Math.round(o.x);
      const y = Math.round(o.y);
      switch (o.kind) {
        case 'heart':
          pxHeart(c, x, y, o.col || '#ff7aa2');
          break;
        case 'bigheart':
          pxHeart(c, x, y, o.col || '#ff5c8a', 1, true);
          break;
        case 'petal':
          c.fillStyle = o.col || '#ffb3c6';
          c.fillRect(x, y, Math.floor(o.age * 6) % 2 ? 2 : 1, 1);
          break;
        case 'spark': {
          c.fillStyle = o.col || '#fff';
          const s = Math.floor(o.age * 10) % 2;
          c.fillRect(x - s, y, 1 + 2 * s, 1);
          c.fillRect(x, y - s, 1, 1 + 2 * s);
          break;
        }
        case 'note':
          c.fillStyle = o.col || '#ff7aa2';
          c.fillRect(x, y, 1, 5);
          c.fillRect(x - 2, y + 4, 3, 2);
          c.fillRect(x + 1, y, 2, 1);
          break;
        case 'smoke':
          c.globalAlpha *= 0.55;
          ell(c, x, y, 2 + Math.round(o.age * 3), 1 + Math.round(o.age * 2), '#f4eef4');
          break;
        case 'drop':
          c.fillStyle = '#d9f4ff';
          c.fillRect(x, y, 1, 2);
          break;
        case 'dust':
          c.globalAlpha *= 0.6;
          ell(c, x, y, 1 + Math.round(o.age * 4), 1, '#efe0c2');
          break;
        case 'coin':
          c.fillStyle = '#f5c542';
          c.fillRect(x, y, 2, 2);
          break;
        case 'breath':
          // a soft cloud of breath that swells as it fades
          c.globalAlpha *= 0.45;
          ell(c, x, y, 1 + Math.round(o.age * 2.5), 1 + Math.round(o.age * 1.2), '#ffffff');
          break;
        case 'snow':
          // a chunk of a snowball splat
          c.fillStyle = o.col || '#ffffff';
          c.fillRect(x, y, 2, 2);
          break;
        case 'lantern':
          c.fillStyle = '#7a2a1e';
          c.fillRect(x - 2, y - 4, 5, 1);
          c.fillStyle = '#c0392b';
          c.fillRect(x - 2, y - 3, 5, 6);
          c.fillStyle = '#ffcf6b';
          c.fillRect(x - 1, y - 2, 3, 4);
          break;
      }
      c.globalAlpha = 1;
    } else if (o.type === 'snowball') {
      // Arcs higher the farther it goes; its shadow slides along the ground.
      const gx = lerp(o.sx, o.tx, k);
      const gy = lerp(o.sy, o.ty, k);
      const h = Math.sin(Math.PI * k) * (10 + Math.hypot(o.tx - o.sx, o.ty - o.sy) * 0.12);
      ell(c, Math.round(gx), Math.round(gy), 2, 1, 'rgba(40,50,70,.25)');
      const bx = Math.round(gx);
      const by = Math.round(gy - 12 - h);
      c.fillStyle = '#dfe9f4';
      c.fillRect(bx - 1, by - 1, 4, 4);
      c.fillStyle = '#ffffff';
      c.fillRect(bx - 1, by - 1, 3, 3);
    } else if (o.type === 'ripple') {
      c.globalAlpha = 1 - k;
      c.strokeStyle = '#e9f8ff';
      c.lineWidth = 1;
      const r = 2 + k * 14;
      c.beginPath();
      c.ellipse(o.x, o.y, r, r * 0.45, 0, 0, Math.PI * 2);
      c.stroke();
      if (k > 0.25) {
        c.beginPath();
        c.ellipse(o.x, o.y, r * 0.55, r * 0.25, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.globalAlpha = 1;
    } else if (o.type === 'proj') {
      const tx = o.to.x;
      const ty = o.to.y - 14;
      const e = k * k * (3 - 2 * k);
      const x = lerp(o.sx, tx, e);
      const y = lerp(o.sy, ty, e) - Math.sin(Math.PI * k) * 26;
      if (o.kind === 'kiss') {
        pxHeart(c, Math.round(x), Math.round(y), '#ff5c8a', 1, true);
      } else {
        const F = FLOWER_KINDS[(o.kind as FlowerKindKey) || 'rose'] || FLOWER_KINDS.rose;
        c.fillStyle = '#4f9a5a';
        c.fillRect(Math.round(x), Math.round(y), 1, 6);
        c.fillRect(Math.round(x) + 1, Math.round(y) + 3, 2, 1);
        c.fillStyle = F.color;
        c.fillRect(Math.round(x) - 2, Math.round(y) - 3, 5, 3);
        c.fillRect(Math.round(x) - 1, Math.round(y) - 4, 3, 5);
        c.fillStyle = F.shade;
        c.fillRect(Math.round(x), Math.round(y) - 3, 1, 2);
      }
      if (Math.random() < 0.35) {
        addFx({ type: 'p', kind: 'spark', x, y, vx: 0, vy: 8, g: 0, life: 0.4, col: '#fff' });
      }
    }
  }
}

/** Throws a snowball from (sx, sy) to (tx, ty), ground positions; `onLand` runs where it lands. */
export function throwSnowball(sx: number, sy: number, tx: number, ty: number, onLand?: () => void): void {
  const d = Math.hypot(tx - sx, ty - sy);
  addFx({ type: 'snowball', sx, sy, tx, ty, life: 0.32 + d / 520, onEnd: onLand, done: false });
}

/** A snowball bursting into chunks at (x, y). */
export function snowSplat(x: number, y: number, n = 9): void {
  for (let i = 0; i < n; i++) {
    addFx({
      type: 'p',
      kind: 'snow',
      x: x + rand(-2, 2),
      y: y + rand(-2, 2),
      vx: rand(-40, 40),
      vy: rand(-60, -20),
      g: 180,
      life: 0.5 + Math.random() * 0.3,
      col: Math.random() < 0.3 ? '#dfe9f4' : '#ffffff',
    });
  }
}
