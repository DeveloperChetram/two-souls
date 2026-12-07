import type { PlayerRole } from '@shared/events';

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const rand = (a: number, b: number): number => a + Math.random() * (b - a);
export const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const now = (): number => performance.now();

export function mulberry32(a: number): () => number {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x: number, y: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export const escapeHTML = (s: string): string =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));

export const cleanText = (s: unknown, max: number): string =>
  String(s == null ? '' : s)
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ')
    .trim()
    .slice(0, max);

export const otherRole = (r: PlayerRole): PlayerRole => (r === 'male' ? 'female' : 'male');
export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function mk(
  w: number,
  h: number,
  fn?: (c: CanvasRenderingContext2D, w: number, h: number) => void,
): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d')!;
  if (fn) fn(c, w, h);
  return cv;
}

export function ell(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  col?: string,
): void {
  if (col) c.fillStyle = col;
  for (let y = -ry; y <= ry; y++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
    if (w > 0) c.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2, 1);
  }
}

export const HEART5 = [' X X ', 'XXXXX', 'XXXXX', ' XXX ', '  X  '];
export const HEART7 = [' XX XX ', 'XXXXXXX', 'XXXXXXX', ' XXXXX ', '  XXX  ', '   X   '];

export function pxHeart(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  col: string,
  s = 1,
  big = false,
): void {
  const m = big ? HEART7 : HEART5;
  const w = m[0].length;
  const h = m.length;
  c.fillStyle = col;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (m[j][i] === 'X') {
        c.fillRect(Math.round(x + (i - (w >> 1)) * s), Math.round(y + (j - (h >> 1)) * s), s, s);
      }
    }
  }
  if (big) {
    c.fillStyle = 'rgba(255,255,255,.75)';
    c.fillRect(Math.round(x - 2 * s), Math.round(y - 2 * s), s, s);
  }
}

export function roundRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export function wrapLines(
  c: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (let w of words) {
    while (c.measureText(w).width > maxW) {
      let i = w.length - 1;
      while (i > 1 && c.measureText(w.slice(0, i)).width > maxW) i--;
      if (cur) {
        lines.push(cur);
        cur = '';
      }
      lines.push(w.slice(0, i));
      w = w.slice(i);
    }
    const test = cur ? cur + ' ' + w : w;
    if (c.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].replace(/.{0,2}$/, '…');
  }
  return lines;
}
