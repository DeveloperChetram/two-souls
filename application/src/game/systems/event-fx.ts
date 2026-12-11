import type { WorldFxId } from '@shared/content';
import { cam, VIEW } from '../camera';
import { rand } from '../utils';
import type { SpritesBank } from '../world';

/**
 * Effects drawn for running world events (shared/content/world-events.ts `fx`).
 *
 * One renderer per effect id: the Record type makes adding an effect to WORLD_FX
 * fail to compile until it is drawn here. Particles live in world space around
 * the camera and wrap at the view's edges, so they cost the same anywhere.
 */

export interface FxView {
  /** Visible world rect. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FxDrawState {
  tn: number;
  /** 0 (day) .. 1 (night). */
  night: number;
  spr: SpritesBank;
}

interface FxRenderer {
  update(dt: number, view: FxView): void;
  draw(ctx: CanvasRenderingContext2D, view: FxView, s: FxDrawState): void;
  reset(): void;
}

interface Drift {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ph: number;
  size: number;
  col: string;
}

/** Keeps a particle inside the view (with a margin), entering from the opposite edge. */
function wrap(p: { x: number; y: number }, v: FxView, m = 12): void {
  if (p.x < v.x - m) p.x += v.w + 2 * m;
  else if (p.x > v.x + v.w + m) p.x -= v.w + 2 * m;
  if (p.y < v.y - m) p.y += v.h + 2 * m;
  else if (p.y > v.y + v.h + m) p.y -= v.h + 2 * m;
}

/** Pool of drifting particles (snow, petals): spawned lazily over the view. */
function driftField(
  count: number,
  make: (v: FxView) => Drift,
  sway: number,
  draw: (ctx: CanvasRenderingContext2D, p: Drift, s: FxDrawState) => void,
): FxRenderer {
  let list: Drift[] = [];
  return {
    reset: () => {
      list = [];
    },
    update(dt, v) {
      if (!list.length) for (let i = 0; i < count; i++) list.push(make(v));
      for (const p of list) {
        p.x += (p.vx + Math.sin(p.y / 30 + p.ph) * sway) * dt;
        p.y += p.vy * dt;
        wrap(p, v);
      }
    },
    draw(ctx, _v, s) {
      for (const p of list) draw(ctx, p, s);
    },
  };
}

const anywhere = (v: FxView) => ({ x: v.x + rand(0, v.w), y: v.y + rand(0, v.h) });

/**
 * Where snow falls, when it comes from the weather of snowy maps rather than an
 * event: only over those maps, so from a map next to one you see it snowing ahead.
 * Null: everywhere in view.
 */
let snowWhere: ((x: number, y: number) => boolean) | null = null;
export function setSnowArea(where: ((x: number, y: number) => boolean) | null): void {
  snowWhere = where;
}

const snow = driftField(
  90,
  (v) => ({ ...anywhere(v), vx: rand(-3, 3), vy: rand(10, 22), ph: rand(0, 6), size: rand(1, 2.4), col: '#ffffff' }),
  6,
  (ctx, p) => {
    // Each flake tests a point a little to its side, so the edge of the snowfall is ragged, not a line.
    if (snowWhere && !snowWhere(p.x + (p.ph - 3) * 6, p.y + 10)) return;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = p.col;
    const sz = Math.round(p.size);
    ctx.fillRect(Math.round(p.x), Math.round(p.y), sz, sz);
  },
);

const PETALS = ['#ffd1dc', '#ffb7c9', '#ff9ebb', '#fff0f5'];
const petalStorm = driftField(
  60,
  (v) => ({
    ...anywhere(v),
    vx: rand(14, 26),
    vy: rand(8, 16),
    ph: rand(0, 6),
    size: rand(1.5, 2.5),
    col: PETALS[Math.floor(rand(0, PETALS.length))],
  }),
  10,
  (ctx, p, s) => {
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = p.col;
    const flip = Math.floor(s.tn / 260 + p.ph) % 2;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), flip ? 3 : 2, flip ? 1 : 2);
  },
);

interface Lantern extends Drift {
  life: number;
}

function lanterns(): FxRenderer {
  let list: Lantern[] = [];
  const spawn = (v: FxView, anyY: boolean): Lantern => ({
    x: v.x + rand(0, v.w),
    y: anyY ? v.y + rand(0, v.h) : v.y + v.h + rand(0, 30),
    vx: rand(-2, 2),
    vy: -rand(7, 13),
    ph: rand(0, 6),
    size: rand(0.8, 1.2),
    col: '#ffb347',
    life: 0,
  });
  return {
    reset: () => {
      list = [];
    },
    update(dt, v) {
      if (!list.length) for (let i = 0; i < 18; i++) list.push(spawn(v, true));
      for (let i = 0; i < list.length; i++) {
        const l = list[i];
        l.life += dt;
        l.x += (l.vx + Math.sin(l.life / 1.7 + l.ph) * 3) * dt;
        l.y += l.vy * dt;
        // Far off the view (camera moved, or floated away): start again from below.
        if (l.y < v.y - 40 || Math.abs(l.x - (v.x + v.w / 2)) > v.w) list[i] = spawn(v, false);
      }
    },
    draw(ctx, _v, s) {
      for (const l of list) {
        const flick = 0.75 + 0.25 * Math.sin(s.tn / 140 + l.ph);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (0.35 + 0.4 * s.night) * flick;
        ctx.drawImage(s.spr.glowS, Math.round(l.x) - 9, Math.round(l.y) - 9, 18, 18);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        const w = Math.round(4 * l.size) + 1;
        const h = Math.round(5 * l.size) + 1;
        const x = Math.round(l.x - w / 2);
        const y = Math.round(l.y - h / 2);
        ctx.fillStyle = '#c0392b';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#ffcf6b';
        ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
        ctx.fillStyle = '#7a2a1e';
        ctx.fillRect(x, y - 1, w, 1);
      }
    },
  };
}

interface Star {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
}

function shootingStars(): FxRenderer {
  let list: Star[] = [];
  let nextIn = 0.3;
  return {
    reset: () => {
      list = [];
      nextIn = 0.3;
    },
    update(dt, v) {
      nextIn -= dt;
      if (nextIn <= 0) {
        nextIn = rand(0.5, 1.6);
        const speed = rand(160, 240);
        const a = rand(0.35, 0.65); // downward-right
        const dir = Math.random() < 0.5 ? 1 : -1;
        list.push({
          x: v.x + rand(0, v.w),
          y: v.y + rand(0, v.h * 0.5),
          vx: Math.cos(a) * speed * dir,
          vy: Math.sin(a) * speed,
          age: 0,
          life: rand(0.6, 1.1),
        });
      }
      for (const st of list) {
        st.age += dt;
        st.x += st.vx * dt;
        st.y += st.vy * dt;
      }
      list = list.filter((st) => st.age < st.life);
    },
    draw(ctx, _v, s) {
      ctx.globalCompositeOperation = 'lighter';
      for (const st of list) {
        const k = 1 - st.age / st.life;
        const a = (0.45 + 0.55 * s.night) * Math.min(1, k * 2);
        const tail = 0.12;
        ctx.strokeStyle = `rgba(255,244,214,${a * 0.6})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x - st.vx * tail, st.y - st.vy * tail);
        ctx.stroke();
        ctx.globalAlpha = a;
        ctx.drawImage(s.spr.glowS, Math.round(st.x) - 5, Math.round(st.y) - 5, 10, 10);
        ctx.fillStyle = '#fffbe8';
        ctx.fillRect(Math.round(st.x), Math.round(st.y), 1, 1);
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}

function fireflySwarm(): FxRenderer {
  let list: Drift[] = [];
  return {
    reset: () => {
      list = [];
    },
    update(dt, v) {
      if (!list.length) {
        for (let i = 0; i < 40; i++) {
          list.push({ ...anywhere(v), vx: rand(-6, 6), vy: rand(-6, 6), ph: rand(0, 6), size: 1, col: '#fff3a0' });
        }
      }
      for (const f of list) {
        f.ph += dt;
        f.x += (f.vx + Math.cos(f.ph * 1.3) * 5) * dt;
        f.y += (f.vy + Math.sin(f.ph) * 5) * dt;
        wrap(f, v);
      }
    },
    draw(ctx, _v, s) {
      ctx.globalCompositeOperation = 'lighter';
      for (const f of list) {
        ctx.globalAlpha = (0.35 + 0.55 * s.night) * (0.5 + 0.5 * Math.sin(s.tn / 300 + f.ph * 3));
        ctx.drawImage(s.spr.glowS, Math.round(f.x) - 5, Math.round(f.y) - 5, 10, 10);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}

const RENDERERS: Record<WorldFxId, FxRenderer> = {
  shooting_stars: shootingStars(),
  firefly_swarm: fireflySwarm(),
  lanterns: lanterns(),
  petal_storm: petalStorm,
  snow,
};

let shown = new Set<WorldFxId>();

function viewRect(): FxView {
  return { x: cam.x, y: cam.y, w: VIEW.w / VIEW.s, h: VIEW.h / VIEW.s };
}

/** Advances the effects in `ids`; effects that stopped showing are reset. */
export function updateEventFx(dt: number, ids: readonly WorldFxId[]): void {
  const next = new Set(ids);
  for (const id of shown) if (!next.has(id)) RENDERERS[id].reset();
  shown = next;
  if (!next.size) return;
  const v = viewRect();
  for (const id of next) RENDERERS[id].update(dt, v);
}

/** Draws the effects in world space (call with the world transform set). */
export function drawEventFx(ctx: CanvasRenderingContext2D, ids: readonly WorldFxId[], s: FxDrawState): void {
  if (!ids.length) return;
  const v = viewRect();
  ctx.save();
  for (const id of ids) RENDERERS[id].draw(ctx, v, s);
  ctx.restore();
}
