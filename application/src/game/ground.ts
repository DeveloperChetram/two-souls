import { groundData, type GroundData, paintGround } from './sprites';
import { mk } from './utils';
import { MW, T, tAt, TS, WH } from './world';
import { tileColor } from './maps/runtime';

/**
 * The painted ground, in chunks made only when they come into view.
 *
 * The world is never painted as one image: that would cost memory and boot time for
 * every map ever added (and phones refuse very large canvases). Instead the ground is
 * cut into CHUNK x CHUNK tile pieces, painted the first time the camera nears them, and
 * kept in a small cache that forgets the least recently seen. So the cost follows what
 * is on screen, however big the world grows.
 *
 * The map explorer, zoomed out, uses the overview instead: the whole world at a few px
 * per tile, filled in with flat tile colours first and refined with the real painted
 * ground chunk by chunk.
 */

/** Chunk size in tiles (256 px). */
const CHUNK = 16;
const CPX = CHUNK * TS;
/** Chunks kept painted (256 KB each): a screen needs about 12, the explorer zoomed in up to ~40. */
const MAX_CHUNKS = 64;

const CW = Math.ceil(MW / CHUNK);
const CH = Math.ceil(WH / CHUNK);

let data: GroundData | null = null;
/** Painted chunks, least recently used first (a Map keeps insertion order). */
const cache = new Map<number, HTMLCanvasElement>();
/** Chunks with nothing to paint (between maps). */
let empty: Uint8Array = new Uint8Array(0);

const keyOf = (cx: number, cy: number) => cy * CW + cx;

/** Call once the world is built (and again if it is rebuilt). Paints nothing yet. */
export function prepareGround(): void {
  data = groundData();
  cache.clear();
  empty = new Uint8Array(CW * CH);
  for (let cy = 0; cy < CH; cy++) {
    for (let cx = 0; cx < CW; cx++) {
      let any = false;
      for (let y = cy * CHUNK; y < Math.min(WH, (cy + 1) * CHUNK) && !any; y++) {
        for (let x = cx * CHUNK; x < Math.min(MW, (cx + 1) * CHUNK); x++) {
          if (tAt(x, y) !== T.VOID) {
            any = true;
            break;
          }
        }
      }
      if (!any) empty[keyOf(cx, cy)] = 1;
    }
  }
  overview = null;
  refined = new Uint8Array(CW * CH);
}

/** A chunk's painted ground, painting it now if needed; null where there is nothing. */
function chunk(cx: number, cy: number): HTMLCanvasElement | null {
  if (!data || cx < 0 || cy < 0 || cx >= CW || cy >= CH) return null;
  const k = keyOf(cx, cy);
  if (empty[k]) return null;
  let c = cache.get(k);
  if (c) {
    // Most recently used goes last.
    cache.delete(k);
    cache.set(k, c);
    return c;
  }
  const g = data;
  c = mk(CPX, CPX, (ctx) => {
    ctx.translate(-cx * CPX, -cy * CPX);
    paintGround(ctx, g, cx * CHUNK, cy * CHUNK, (cx + 1) * CHUNK, (cy + 1) * CHUNK);
  });
  cache.set(k, c);
  while (cache.size > MAX_CHUNKS) cache.delete(cache.keys().next().value!);
  refineInto(cx, cy, c);
  return c;
}

const isPainted = (cx: number, cy: number) => cache.has(keyOf(cx, cy)) || empty[keyOf(cx, cy)] === 1;

/**
 * Draws the ground under a world rect (px) onto `ctx`, which is already transformed to
 * world px. At most `maxNew` chunks are painted now (the rest on later frames); a chunk
 * not painted yet shows the overview, so nothing is ever blank.
 */
export function drawGround(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, maxNew = Infinity): void {
  const cx0 = Math.max(0, Math.floor(x / CPX));
  const cy0 = Math.max(0, Math.floor(y / CPX));
  const cx1 = Math.min(CW - 1, Math.floor((x + w) / CPX));
  const cy1 = Math.min(CH - 1, Math.floor((y + h) / CPX));
  let budget = maxNew;
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      if (!isPainted(cx, cy)) {
        if (budget <= 0) {
          drawOverviewPart(ctx, cx, cy);
          continue;
        }
        budget--;
      }
      const c = chunk(cx, cy);
      if (c) ctx.drawImage(c, cx * CPX, cy * CPX);
    }
  }
}

let idleQueued = false;

/**
 * Paints, when the browser is idle, one chunk around a world rect that is not painted
 * yet, so walking on finds the next stretch of ground ready. Call every frame; it does
 * nothing while a paint is pending or everything nearby is painted.
 */
export function prefetchGround(x: number, y: number, w: number, h: number): void {
  if (idleQueued || !data) return;
  const cx0 = Math.floor(x / CPX) - 1;
  const cy0 = Math.floor(y / CPX) - 1;
  const cx1 = Math.floor((x + w) / CPX) + 1;
  const cy1 = Math.floor((y + h) / CPX) + 1;
  for (let cy = Math.max(0, cy0); cy <= Math.min(CH - 1, cy1); cy++) {
    for (let cx = Math.max(0, cx0); cx <= Math.min(CW - 1, cx1); cx++) {
      if (isPainted(cx, cy)) continue;
      idleQueued = true;
      const run = () => {
        idleQueued = false;
        chunk(cx, cy);
      };
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
        .requestIdleCallback;
      if (ric) ric(run, { timeout: 400 });
      else setTimeout(run, 60);
      return;
    }
  }
}

// ---------------------------------------------------------------- overview

let overview: HTMLCanvasElement | null = null;
/** Chunks already copied into the overview from their painted ground. */
let refined: Uint8Array = new Uint8Array(0);

/** Overview px per tile: up to 8, fewer for a huge world so it stays under ~4 megapixels. */
export const OVERVIEW_PX = Math.max(2, Math.min(8, Math.floor(Math.sqrt(4_000_000 / (MW * WH)))));

/**
 * The whole world, small: OVERVIEW_PX per tile. Starts as flat tile colours (fast) and
 * gets the real painted ground as chunks are painted (see refineOverview).
 */
export function groundOverview(): HTMLCanvasElement {
  if (!overview) {
    const flat = mk(MW, WH, (c) => {
      const img = c.createImageData(MW, WH);
      for (let y = 0; y < WH; y++) {
        for (let x = 0; x < MW; x++) {
          const t = tAt(x, y);
          if (t === T.VOID) continue;
          const hex = tileColor(t);
          const i = (y * MW + x) * 4;
          img.data[i] = parseInt(hex.slice(1, 3), 16);
          img.data[i + 1] = parseInt(hex.slice(3, 5), 16);
          img.data[i + 2] = parseInt(hex.slice(5, 7), 16);
          img.data[i + 3] = 255;
        }
      }
      c.putImageData(img, 0, 0);
    });
    overview = mk(MW * OVERVIEW_PX, WH * OVERVIEW_PX, (c) => {
      c.imageSmoothingEnabled = false;
      c.drawImage(flat, 0, 0, MW * OVERVIEW_PX, WH * OVERVIEW_PX);
    });
    // Chunks painted before the overview existed.
    for (const [k, c] of cache) refineInto(k % CW, Math.floor(k / CW), c);
  }
  return overview;
}

function refineInto(cx: number, cy: number, c: HTMLCanvasElement): void {
  const k = keyOf(cx, cy);
  if (!overview || refined[k]) return;
  refined[k] = 1;
  const o = overview.getContext('2d')!;
  o.imageSmoothingEnabled = true;
  const s = OVERVIEW_PX / TS;
  o.drawImage(c, cx * CPX * s, cy * CPX * s, CPX * s, CPX * s);
}

/**
 * Paints up to `n` chunks inside a world rect that the overview does not have yet,
 * nearest the rect's centre first. The explorer calls it each frame while open.
 * Returns true while there is more to do.
 */
export function refineOverview(x: number, y: number, w: number, h: number, n = 2): boolean {
  if (!overview || !data) return false;
  const cx0 = Math.max(0, Math.floor(x / CPX));
  const cy0 = Math.max(0, Math.floor(y / CPX));
  const cx1 = Math.min(CW - 1, Math.floor((x + w) / CPX));
  const cy1 = Math.min(CH - 1, Math.floor((y + h) / CPX));
  const mx = (x + w / 2) / CPX;
  const my = (y + h / 2) / CPX;
  const todo: Array<[number, number, number]> = [];
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const k = keyOf(cx, cy);
      if (refined[k] || empty[k]) continue;
      todo.push([Math.hypot(cx + 0.5 - mx, cy + 0.5 - my), cx, cy]);
    }
  }
  todo.sort((a, b) => a[0] - b[0]);
  for (const [, cx, cy] of todo.slice(0, n)) {
    const c = cache.get(keyOf(cx, cy)) ?? chunk(cx, cy);
    if (c) refineInto(cx, cy, c);
  }
  return todo.length > n;
}

/** A chunk-sized piece of the overview, scaled up: a stand-in until the chunk is painted. */
function drawOverviewPart(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const o = groundOverview();
  const s = OVERVIEW_PX / TS;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(o, cx * CPX * s, cy * CPX * s, CPX * s, CPX * s, cx * CPX, cy * CPX, CPX, CPX);
  ctx.imageSmoothingEnabled = smooth;
}

/** How many chunks are painted right now (for checks). */
export function groundStats(): { chunks: number; max: number; total: number } {
  return { chunks: cache.size, max: MAX_CHUNKS, total: CW * CH };
}
