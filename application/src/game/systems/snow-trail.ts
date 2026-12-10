import { MAP_BY_ID } from '@shared/content';
import { addFx } from '../effects';
import type { Player } from '../player';
import { rand } from '../utils';
import { SNOWY, tAt, TS } from '../world';

/**
 * Winter details for players on snowy maps: footprints that fade behind them on
 * snow, and little clouds of breath in the cold air.
 */

interface Print {
  x: number;
  y: number;
  /** Which foot: offsets the print sideways. */
  side: -1 | 1;
  vertical: boolean;
  t0: number;
}

const PRINT_LIFE_MS = 9000;
const STEP_PX = 7;
const MAX_PRINTS = 220;

const prints: Print[] = [];
/** Snow angels left behind (couple action 'snow_angels'): they stay a couple of minutes. */
const angels: Array<{ x: number; y: number; t0: number }> = [];
const ANGEL_LIFE_MS = 150000;

/** Leaves the imprint of a snow angel where a player lay (x, y = feet). */
export function addSnowAngel(x: number, y: number): void {
  if (!SNOWY[tAt(Math.floor(x / TS), Math.floor((y - 8) / TS))]) return;
  angels.push({ x: Math.round(x), y: Math.round(y), t0: performance.now() });
  if (angels.length > 12) angels.shift();
}
const lastStep = new WeakMap<Player, { x: number; y: number; side: -1 | 1 }>();
const nextBreath = new WeakMap<Player, number>();

/** Records footprints and breath for a player; call every frame for each visible player. */
export function trackSnowTrail(p: Player, tn: number): void {
  if (!p.hasPos || MAP_BY_ID[p.mapId].weather !== 'snow') return;

  const last = lastStep.get(p);
  if (!last) {
    lastStep.set(p, { x: p.x, y: p.y, side: 1 });
  } else {
    const d = Math.hypot(p.x - last.x, p.y - last.y);
    if (d > 40) {
      // teleported (bus, portal): start a new trail
      lastStep.set(p, { x: p.x, y: p.y, side: 1 });
    } else if (d >= STEP_PX) {
      // Someone being carried leaves no footprints of their own.
      if (p.pose !== 'ride' && p.pose !== 'cradled' && SNOWY[tAt(Math.floor(p.x / TS), Math.floor(p.y / TS))]) {
        prints.push({
          x: p.x,
          y: p.y,
          side: last.side,
          vertical: Math.abs(p.y - last.y) > Math.abs(p.x - last.x),
          t0: tn,
        });
        if (prints.length > MAX_PRINTS) prints.shift();
      }
      lastStep.set(p, { x: p.x, y: p.y, side: last.side === 1 ? -1 : 1 });
    }
  }

  // Breath: a soft puff every couple of seconds, from the mouth, drifting up.
  const due = nextBreath.get(p) ?? tn + rand(0, 1500);
  if (tn >= due) {
    const fx = p.dir === 'left' ? -4 : p.dir === 'right' ? 4 : 0;
    const fy = p.dir === 'up' ? -2 : 0;
    addFx({
      type: 'p',
      kind: 'breath',
      x: p.x + fx,
      y: p.y - 20 + fy,
      vx: fx * 1.5 + rand(-2, 2),
      vy: -6,
      g: 0,
      life: 1.4,
    });
    nextBreath.set(p, tn + rand(1800, 2600));
  } else if (!nextBreath.has(p)) {
    nextBreath.set(p, due);
  }
}

/** Draws the footprints (world transform set, before players and objects). */
export function drawSnowTrail(ctx: CanvasRenderingContext2D, tn: number): void {
  while (angels.length && tn - angels[0].t0 > ANGEL_LIFE_MS) angels.shift();
  for (const a of angels) {
    const k = (tn - a.t0) / ANGEL_LIFE_MS;
    ctx.globalAlpha = 0.6 * (1 - k * k * k);
    drawAngelImprint(ctx, a.x, a.y);
  }
  ctx.globalAlpha = 1;
  while (prints.length && tn - prints[0].t0 > PRINT_LIFE_MS) prints.shift();
  if (!prints.length) return;
  ctx.fillStyle = '#b8c6d8';
  for (const pr of prints) {
    const k = (tn - pr.t0) / PRINT_LIFE_MS;
    ctx.globalAlpha = 0.55 * (1 - k * k);
    if (pr.vertical) {
      ctx.fillRect(Math.round(pr.x + pr.side * 2) - 1, Math.round(pr.y) - 1, 2, 3);
    } else {
      ctx.fillRect(Math.round(pr.x) - 1, Math.round(pr.y + pr.side * 1.5) - 1, 3, 2);
    }
  }
  ctx.globalAlpha = 1;
}


/** A snow angel pressed into the snow: head, sweeping wings and a skirt of legs. */
function drawAngelImprint(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#c6d3e3';
  // wings: fans from the shoulders
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(x - 6 - i * 2, y - 20 + i, 3, 6 - Math.floor(i / 2));
    ctx.fillRect(x + 4 + i * 2, y - 20 + i, 3, 6 - Math.floor(i / 2));
  }
  // skirt: legs swept wide
  for (let i = 0; i < 5; i++) ctx.fillRect(x - 3 - i, y - 6 + i, 7 + i * 2, 1);
  ctx.fillRect(x - 4, y - 14, 9, 8);
  ctx.fillRect(x - 3, y - 23, 7, 7);
  ctx.fillStyle = '#d6e1ee';
  ctx.fillRect(x - 2, y - 22, 5, 5);
  ctx.fillRect(x - 3, y - 13, 7, 6);
}
