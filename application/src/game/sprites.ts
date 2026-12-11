import { ell, hash2, lerp, mk, mulberry32, pxHeart } from './utils';
import { MAP_WIDTH_TILES } from '@shared/constants';
import {
  type FurnItem,
  MH,
  MW,
  type RoomInstance,
  SOLID,
  type SpritesBank,
  T,
  TS,
  WH,
  World,
  tAt,
} from './world';

export const TREE_PAL = {
  oak: ['#5c9e6a', '#76b77b', '#93cc8b', '#b0dc9e'],
  sakura: ['#d97a9c', '#ec9bb7', '#f7bfd2', '#fde3ec'],
  willow: ['#5f9a5c', '#79b56b', '#95c983', '#b2dba0'],
  pine: ['#3f7d5a', '#539a6b', '#6db47f', '#8ccb95'],
} as const;

export function treeSprite(
  kind: 'oak' | 'sakura' | 'willow' | 'pine',
  seed: number,
): { ox: number; oy: number; spr: HTMLCanvasElement } {
  const r = mulberry32(seed);
  const pal = TREE_PAL[kind];
  if (kind === 'pine') {
    return {
      ox: 15,
      oy: 44,
      spr: mk(30, 47, (c) => {
        ell(c, 15, 44, 10, 2, 'rgba(40,50,60,.22)');
        c.fillStyle = '#6b4636';
        c.fillRect(13, 34, 4, 10);
        c.fillStyle = '#55372b';
        c.fillRect(15, 34, 2, 10);
        for (const [by, hw, h] of [
          [37, 14, 13],
          [28, 11, 11],
          [19, 8, 11],
        ]) {
          for (let y = 0; y < h; y++) {
            const w = Math.max(1, Math.round((hw * (y + 1)) / h));
            c.fillStyle = pal[0];
            c.fillRect(15 - w, by - h + y, w * 2, 1);
            c.fillStyle = pal[1];
            c.fillRect(15 - w + 1, by - h + y, Math.max(1, w - 1), 1);
            if (y > 1) {
              c.fillStyle = pal[2];
              c.fillRect(15 - w + 2, by - h + y, Math.max(1, (w >> 1) - 1), 1);
            }
          }
        }
        c.fillStyle = pal[3];
        c.fillRect(14, 9, 1, 1);
        c.fillRect(11, 19, 1, 1);
      }),
    };
  }
  return {
    ox: 17,
    oy: 41,
    spr: mk(34, 44, (c) => {
      ell(c, 17, 41, 12, 2, 'rgba(40,50,60,.22)');
      c.fillStyle = kind === 'sakura' ? '#7a4f45' : '#8a5c45';
      c.fillRect(14, 24, 6, 17);
      c.fillStyle = kind === 'sakura' ? '#5f3a33' : '#6f4636';
      c.fillRect(17, 24, 3, 17);
      c.fillRect(12, 39, 3, 2);
      c.fillRect(19, 39, 3, 2);
      ell(c, 17, 17, 15, 13, pal[0]);
      ell(c, 16, 15, 13, 11, pal[1]);
      ell(c, 13, 12, 8, 6, pal[2]);
      ell(c, 11, 9, 4, 3, pal[3]);
      for (let i = 0; i < 16; i++) {
        const a = r() * 6.28;
        const d = r() * 12;
        c.fillStyle = pal[r() < 0.5 ? 0 : 2];
        c.fillRect(Math.round(17 + Math.cos(a) * d * 1.1), Math.round(17 + Math.sin(a) * d * 0.9), 2, 1);
      }
      if (kind === 'willow') {
        for (let x = 3; x < 32; x += 2) {
          c.fillStyle = pal[r() < 0.5 ? 0 : 1];
          c.fillRect(x, Math.round(18 + r() * 5), 1, Math.round(6 + r() * 12));
        }
      }
      if (kind === 'sakura') {
        for (let i = 0; i < 10; i++) {
          c.fillStyle = '#fff4f8';
          c.fillRect(Math.round(5 + r() * 24), Math.round(6 + r() * 20), 1, 1);
        }
      }
      if (kind === 'oak' && r() < 0.45) {
        for (let i = 0; i < 6; i++) {
          c.fillStyle = r() < 0.5 ? '#ff8fa3' : '#fff1a8';
          c.fillRect(Math.round(6 + r() * 22), Math.round(8 + r() * 16), 2, 2);
        }
      }
    }),
  };
}

export function loveTreeSprite(): { ox: number; oy: number; spr: HTMLCanvasElement } {
  const r = mulberry32(77);
  return {
    ox: 38,
    oy: 81,
    spr: mk(76, 84, (c) => {
      ell(c, 38, 81, 22, 3, 'rgba(40,50,60,.22)');
      c.fillStyle = '#7a4f45';
      c.fillRect(33, 50, 10, 32);
      c.fillStyle = '#5f3a33';
      c.fillRect(39, 50, 4, 32);
      c.fillRect(28, 78, 6, 3);
      c.fillRect(42, 78, 7, 3);
      const pal = TREE_PAL.sakura;
      const heart = (dx: number, dy: number, s: number, col: string) => {
        ell(c, 26 * s + dx, 26 * s + dy, Math.round(19 * s), Math.round(18 * s), col);
        ell(c, 50 * s + dx, 26 * s + dy, Math.round(19 * s), Math.round(18 * s), col);
        c.fillStyle = col;
        for (let y = 0; y < 34 * s; y++) {
          const w = Math.round(lerp(37, 0, y / (34 * s)) * s);
          c.fillRect(Math.round(38 * s + dx - w), Math.round(28 * s + dy + y), w * 2, 1);
        }
      };
      heart(0, 0, 1, pal[0]);
      heart(4, 2, 0.88, pal[1]);
      heart(10, 4, 0.62, pal[2]);
      ell(c, 22, 16, 6, 4, pal[3]);
      for (let i = 0; i < 26; i++) {
        c.fillStyle = r() < 0.6 ? '#fff4f8' : pal[0];
        c.fillRect(Math.round(10 + r() * 56), Math.round(8 + r() * 44), r() < 0.5 ? 2 : 1, 1);
      }
    }),
  };
}

export function houseSprite(roof: string, roofD: string, roofH: string, sign: string): HTMLCanvasElement {
  return mk(96, 94, (c) => {
    c.fillStyle = 'rgba(50,35,60,.18)';
    c.fillRect(4, 88, 90, 5);
    c.fillStyle = '#fff3e2';
    c.fillRect(6, 48, 84, 42);
    c.fillStyle = '#f1dcc4';
    c.fillRect(6, 84, 84, 6);
    c.fillStyle = '#d9bfa3';
    for (let x = 8; x < 88; x += 6) c.fillRect(x, 86, 4, 1);
    c.fillStyle = '#b07e5e';
    c.fillRect(6, 48, 2, 36);
    c.fillRect(88, 48, 2, 36);
    for (const wx of [14, 66]) {
      c.fillStyle = '#b07e5e';
      c.fillRect(wx - 1, 57, 18, 16);
      c.fillStyle = '#a9dcf2';
      c.fillRect(wx, 58, 16, 14);
      c.fillStyle = '#d7f1fb';
      c.fillRect(wx + 1, 59, 5, 4);
      c.fillStyle = '#b07e5e';
      c.fillRect(wx + 7, 58, 2, 14);
      c.fillRect(wx, 64, 16, 2);
      c.fillStyle = '#ffc2d4';
      c.fillRect(wx, 58, 3, 14);
      c.fillRect(wx + 13, 58, 3, 14);
      c.fillStyle = '#9b6646';
      c.fillRect(wx - 2, 73, 20, 4);
      ['#ff7f9e', '#fff1a8', '#ff7f9e', '#c9a8ff', '#ff7f9e', '#fff1a8'].forEach((col, i) => {
        c.fillStyle = '#5a9a58';
        c.fillRect(wx + i * 3, 72, 2, 1);
        c.fillStyle = col;
        c.fillRect(wx + i * 3, 70, 2, 2);
      });
    }
    c.fillStyle = '#8a5a3e';
    c.fillRect(40, 60, 16, 30);
    c.fillRect(42, 58, 12, 2);
    c.fillStyle = '#a86f4c';
    c.fillRect(42, 62, 12, 28);
    c.fillStyle = '#93603f';
    c.fillRect(47, 62, 2, 28);
    pxHeart(c, 48, 68, '#ffb3c6');
    c.fillStyle = '#f5c542';
    c.fillRect(51, 77, 2, 2);
    c.fillStyle = '#d9cfc5';
    c.fillRect(38, 89, 20, 3);
    for (let y = 0; y < 46; y++) {
      const inset = Math.max(0, Math.round((14 - y) * 1.3));
      c.fillStyle = y < 3 ? roofH : y % 6 === 5 ? roofD : roof;
      c.fillRect(inset, 6 + y, 96 - inset * 2, 1);
    }
    c.fillStyle = roofD;
    for (let row = 0; row < 8; row++) {
      const yy = 6 + row * 6;
      const inset = Math.max(0, Math.round((14 - row * 6) * 1.3));
      for (let x = (row % 2) * 5 + 2; x < 96; x += 10) {
        if (x > inset + 1 && x < 95 - inset) c.fillRect(x, yy + 1, 1, 4);
      }
    }
    c.fillStyle = 'rgba(60,30,50,.25)';
    c.fillRect(6, 52, 84, 3);
    c.fillStyle = '#b5655a';
    c.fillRect(70, 0, 10, 16);
    c.fillStyle = '#93504a';
    c.fillRect(70, 0, 10, 3);
    c.fillRect(70, 8, 10, 1);
    if (sign) {
      c.fillStyle = '#8a5a3e';
      c.fillRect(36, 50, 24, 9);
      c.fillStyle = '#f6e3c3';
      c.fillRect(37, 51, 22, 7);
      if (sign === 'cake') {
        c.fillStyle = '#ffb3c6';
        c.fillRect(44, 54, 8, 3);
        c.fillStyle = '#fff';
        c.fillRect(44, 53, 8, 1);
        c.fillStyle = '#e8455f';
        c.fillRect(47, 52, 2, 1);
      } else if (sign === 'book') {
        c.fillStyle = '#6f8fd6';
        c.fillRect(43, 52, 5, 5);
        c.fillStyle = '#d97a9c';
        c.fillRect(48, 52, 5, 5);
        c.fillStyle = '#4a2c4a';
        c.fillRect(48, 52, 1, 5);
      } else {
        pxHeart(c, 48, 54, '#ff7aa2');
      }
    }
  });
}

export function buildSprites(): SpritesBank {
  const trees = {} as SpritesBank['trees'];
  for (const k of ['oak', 'sakura', 'willow', 'pine'] as const) {
    trees[k] = [0, 1, 2].map((i) => treeSprite(k, 1000 + i * 97 + k.length * 13));
  }
  const love = loveTreeSprite();
  const houses = [
    houseSprite('#e8798f', '#c85b73', '#f5a3b5', 'heart'),
    houseSprite('#f0a868', '#cf8648', '#f8c793', 'cake'),
    houseSprite('#7fa7d9', '#5d84b8', '#a9c6ec', 'book'),
  ];
  const bench = mk(30, 20, (c) => {
    ell(c, 15, 18, 13, 2, 'rgba(40,30,50,.2)');
    c.fillStyle = '#7a4f36';
    c.fillRect(4, 3, 2, 12);
    c.fillRect(24, 3, 2, 12);
    c.fillStyle = '#c48a5c';
    c.fillRect(3, 3, 24, 3);
    c.fillRect(3, 7, 24, 2);
    c.fillStyle = '#a8714a';
    c.fillRect(3, 5, 24, 1);
    c.fillStyle = '#d9a06e';
    c.fillRect(2, 10, 26, 4);
    c.fillStyle = '#b57b51';
    c.fillRect(2, 13, 26, 1);
    c.fillStyle = '#6b4430';
    c.fillRect(4, 14, 2, 4);
    c.fillRect(24, 14, 2, 4);
  });
  const lamp = mk(12, 36, (c) => {
    ell(c, 6, 34, 4, 1, 'rgba(40,30,50,.25)');
    c.fillStyle = '#5b4660';
    c.fillRect(5, 12, 2, 22);
    c.fillRect(3, 31, 6, 3);
    c.fillRect(2, 4, 8, 2);
    c.fillRect(3, 6, 6, 8);
    c.fillRect(5, 1, 2, 3);
    c.fillStyle = '#ffeaa0';
    c.fillRect(4, 7, 4, 6);
    c.fillStyle = '#fff8d8';
    c.fillRect(4, 7, 1, 2);
  });
  const fountain = mk(60, 46, (c) => {
    ell(c, 30, 42, 27, 3, 'rgba(40,30,50,.2)');
    ell(c, 30, 34, 27, 9, '#cfc4bb');
    ell(c, 30, 33, 25, 7, '#e9e1d8');
    ell(c, 30, 34, 22, 5, '#8fd3ee');
    ell(c, 26, 33, 10, 2, '#b8e6f6');
    c.fillStyle = '#ddd3c9';
    c.fillRect(27, 14, 6, 20);
    c.fillStyle = '#c4b8ad';
    c.fillRect(31, 14, 2, 20);
    ell(c, 30, 14, 9, 3, '#e9e1d8');
    ell(c, 30, 14, 7, 2, '#9fdcf2');
    pxHeart(c, 30, 7, '#ff7aa2', 1, true);
  });
  const gazebo = mk(64, 66, (c) => {
    ell(c, 32, 58, 29, 7, 'rgba(40,30,50,.2)');
    ell(c, 32, 56, 28, 7, '#efe4d6');
    ell(c, 32, 55, 26, 6, '#f8f1e7');
    for (const x of [8, 21, 42, 55]) {
      c.fillStyle = '#fff7ee';
      c.fillRect(x, 26, 3, 30);
      c.fillStyle = '#e0d3c4';
      c.fillRect(x + 2, 26, 1, 30);
    }
    ell(c, 32, 24, 31, 9, '#d97a9c');
    ell(c, 32, 20, 28, 10, '#f5a3bd');
    ell(c, 32, 15, 20, 8, '#f9bfd1');
    ell(c, 30, 11, 9, 4, '#fde3ec');
    c.fillStyle = '#fff7ee';
    for (let x = 4; x < 61; x += 6) c.fillRect(x, 31, 3, 2);
    c.fillStyle = '#fff1a8';
    for (let x = 6; x < 60; x += 5) c.fillRect(x, 34 + (x % 2), 1, 1);
    pxHeart(c, 32, 4, '#ff7aa2', 1, true);
  });
  const bush = [0, 1, 2].map((i) =>
    mk(18, 14, (c) => {
      const r = mulberry32(300 + i);
      ell(c, 9, 12, 8, 2, 'rgba(40,50,60,.2)');
      ell(c, 9, 7, 8, 6, '#5fa36d');
      ell(c, 8, 6, 6, 4, '#79bb7d');
      ell(c, 6, 4, 2, 1, '#9ed394');
      for (let k = 0; k < 5; k++) {
        c.fillStyle = i === 0 ? '#ff8fab' : i === 1 ? '#fff' : '#c9a8ff';
        c.fillRect(Math.round(3 + r() * 12), Math.round(3 + r() * 8), 2, 2);
      }
    }),
  );
  const rock = mk(14, 10, (c) => {
    ell(c, 7, 8, 6, 1, 'rgba(40,50,60,.2)');
    ell(c, 7, 5, 6, 4, '#b9b0b8');
    ell(c, 6, 4, 4, 2, '#d3ccd2');
  });
  const glow = mk(96, 96, (c) => {
    const g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, 'rgba(255,214,140,.9)');
    g.addColorStop(0.4, 'rgba(255,190,120,.35)');
    g.addColorStop(1, 'rgba(255,180,120,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 96, 96);
  });
  const glowS = mk(16, 16, (c) => {
    const g = c.createRadialGradient(8, 8, 0, 8, 8, 8);
    g.addColorStop(0, 'rgba(230,255,160,1)');
    g.addColorStop(1, 'rgba(230,255,160,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 16, 16);
  });
  return { trees, love, houses, bench, lamp, fountain, gazebo, bush, rock, glow, glowS };
}

const FLOWER_COLS = ['#ffd1dc', '#fff3b0', '#cdb4ff', '#ffffff', '#ffb3c6', '#ffc9a8'];
const BED_COLS = ['#ff7f9e', '#e8455f', '#fff1a8', '#c9a8ff', '#ffb3c6'];

function flowerProb(x: number, y: number): number {
  let p = 0.07;
  const d = (ax: number, ay: number) => Math.hypot(x - ax, y - ay);
  if (d(40, 6) < 8) p = 0.5;
  if (x >= 73 && x <= 91 && y >= 18 && y <= 43) p = 0.4;
  if (x > 74 && y > 45) p = 0.32;
  if (d(16, 48.5) < 5) p = 0.45;
  return p;
}

function tinyFlower(c: CanvasRenderingContext2D, x: number, y: number, col: string): void {
  c.fillStyle = '#6aa860';
  c.fillRect(x, y + 1, 1, 2);
  c.fillStyle = col;
  c.fillRect(x - 1, y, 3, 1);
  c.fillRect(x, y - 1, 1, 3);
  c.fillStyle = '#ffe680';
  c.fillRect(x, y, 1, 1);
}

function tileBase(c: CanvasRenderingContext2D, x: number, y: number, d: number): void {
  const t = tAt(x, y);
  const X = x * TS;
  const Y = y * TS;
  const h = (i: number) => hash2(x * 31 + i * 7, y * 17 + i * 13);
  const dots = (cols: string[], n: number, w = 1, hh = 1) => {
    for (let i = 0; i < n; i++) {
      c.fillStyle = cols[i % cols.length];
      c.fillRect(X + Math.floor(h(i) * (16 - w)), Y + Math.floor(h(i + 40) * (16 - hh)), w, hh);
    }
  };
  switch (t) {
    case T.GRASS: {
      c.fillStyle = '#a8db8f';
      c.fillRect(X, Y, TS, TS);
      dots(['#98cf80', '#b8e6a0'], 6);
      if (h(90) < 0.35) {
        const tx = X + 2 + Math.floor(h(91) * 11);
        const ty = Y + 4 + Math.floor(h(92) * 9);
        c.fillStyle = '#8cc475';
        c.fillRect(tx, ty, 1, 2);
        c.fillRect(tx + 2, ty, 1, 2);
        c.fillRect(tx + 1, ty - 1, 1, 3);
      }
      const fp = flowerProb(x, y);
      if (h(93) < fp) {
        tinyFlower(
          c,
          X + 2 + Math.floor(h(94) * 11),
          Y + 3 + Math.floor(h(95) * 10),
          FLOWER_COLS[Math.floor(h(96) * FLOWER_COLS.length)],
        );
      }
      if (h(97) < fp * 0.6) {
        tinyFlower(
          c,
          X + 2 + Math.floor(h(98) * 11),
          Y + 3 + Math.floor(h(99) * 10),
          FLOWER_COLS[Math.floor(h(100) * FLOWER_COLS.length)],
        );
      }
      break;
    }
    case T.SAND:
      c.fillStyle = '#f3e3b9';
      c.fillRect(X, Y, TS, TS);
      dots(['#e7d3a2', '#fbefcf'], 5);
      break;
    case T.PATH:
      c.fillStyle = '#ead3a4';
      c.fillRect(X, Y, TS, TS);
      dots(['#d8bd88', '#f5e5c2', '#dcc394'], 5, 2, 1);
      break;
    case T.PLAZA: {
      const ring = Math.hypot(x + 0.5 - 40, y + 0.5 - 31);
      c.fillStyle = ring > 5.1 ? '#e0d2c1' : '#ece2d4';
      c.fillRect(X, Y, TS, TS);
      c.fillStyle = '#d6c8b7';
      c.fillRect(X, Y + 7, 16, 1);
      c.fillRect(X, Y + 15, 16, 1);
      c.fillRect(X + 3, Y, 1, 7);
      c.fillRect(X + 11, Y, 1, 7);
      c.fillRect(X + 7, Y + 8, 1, 7);
      c.fillRect(X + 15, Y + 8, 1, 7);
      if (h(3) < 0.3) {
        c.fillStyle = 'rgba(255,255,255,.35)';
        c.fillRect(X + 4, Y + 1, 6, 5);
      }
      if (ring > 2.8 && ring < 3.6 && h(4) < 0.5) {
        c.fillStyle = '#f2b8c8';
        c.fillRect(X + 5, Y + 9, 3, 3);
      }
      break;
    }
    case T.WATER:
      c.fillStyle = d <= 1 ? '#98d7ef' : d === 2 ? '#86cbea' : '#76bfe3';
      c.fillRect(X, Y, TS, TS);
      if (h(5) < 0.3) {
        c.fillStyle = 'rgba(255,255,255,.18)';
        c.fillRect(X + Math.floor(h(6) * 12), Y + Math.floor(h(7) * 14), 3, 1);
      }
      break;
    case T.BRIDGE:
      c.fillStyle = '#cf9a6c';
      c.fillRect(X, Y, TS, TS);
      c.fillStyle = '#ad7a52';
      for (let i = 0; i < 16; i += 4) c.fillRect(X + i, Y, 1, 16);
      c.fillStyle = '#8c6040';
      c.fillRect(X + 2, Y + 3, 1, 1);
      c.fillRect(X + 2, Y + 12, 1, 1);
      c.fillRect(X + 10, Y + 3, 1, 1);
      c.fillRect(X + 10, Y + 12, 1, 1);
      break;
    case T.HEDGE:
      c.fillStyle = '#4f9862';
      c.fillRect(X, Y, TS, TS);
      c.fillStyle = '#67b276';
      c.fillRect(X, Y, 16, 11);
      for (let i = 0; i < 4; i++) {
        ell(c, X + 2 + Math.floor(h(i) * 12), Y + 2 + Math.floor(h(i + 9) * 6), 3, 2, '#7cc285');
      }
      c.fillStyle = '#3f8052';
      c.fillRect(X, Y + 14, 16, 2);
      if (h(20) < 0.55) {
        c.fillStyle = '#ff7f9e';
        c.fillRect(X + 3 + Math.floor(h(21) * 9), Y + 3 + Math.floor(h(22) * 6), 2, 2);
      }
      break;
    case T.BED:
      c.fillStyle = '#a77658';
      c.fillRect(X, Y, TS, TS);
      c.fillStyle = '#93654a';
      c.fillRect(X, Y + 7, 16, 1);
      c.fillRect(X, Y + 15, 16, 1);
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 4; i++) {
          const fx = X + 2 + i * 4;
          const fy = Y + 3 + row * 8;
          c.fillStyle = '#5a9a58';
          c.fillRect(fx, fy + 1, 1, 3);
          c.fillStyle = BED_COLS[(x * 3 + y * 5 + row) % BED_COLS.length];
          c.fillRect(fx - 1, fy, 3, 1);
          c.fillRect(fx, fy - 1, 1, 3);
        }
      }
      break;
    case T.FLOOR:
    case T.MAT:
    case T.FURN:
      c.fillStyle = '#e0b68c';
      c.fillRect(X, Y, TS, TS);
      c.fillStyle = '#cc9f75';
      for (let i = 3; i < 16; i += 4) c.fillRect(X, Y + i, 16, 1);
      c.fillRect(X + ((x * 5 + y * 3) % 16), Y, 1, 3);
      c.fillRect(X + ((x * 7 + y * 11) % 16), Y + 8, 1, 3);
      if (t === T.MAT) {
        c.fillStyle = '#d8697a';
        c.fillRect(X, Y + 3, 16, 11);
        c.fillStyle = '#f4a3b1';
        for (let i = 1; i < 16; i += 4) c.fillRect(X + i, Y + 5, 2, 7);
      }
      break;
    case T.WALL:
      c.fillStyle = '#6f4f66';
      c.fillRect(X, Y, TS, TS);
      break;
    case T.SNOW: {
      c.fillStyle = '#eef3f9';
      c.fillRect(X, Y, TS, TS);
      dots(['#e2e9f2', '#f8fbff', '#e6edf5'], 7);
      // soft wind-blown ripples
      if (h(30) < 0.45) {
        const rx = X + 1 + Math.floor(h(31) * 9);
        const ry = Y + 2 + Math.floor(h(32) * 11);
        c.fillStyle = '#dde6f0';
        c.fillRect(rx, ry + 1, 5, 1);
        c.fillStyle = '#fbfdff';
        c.fillRect(rx + 1, ry, 4, 1);
      }
      if (h(33) < 0.12) {
        // a dry grass tuft poking through
        const gx = X + 3 + Math.floor(h(34) * 10);
        const gy = Y + 4 + Math.floor(h(35) * 9);
        c.fillStyle = '#a9b58f';
        c.fillRect(gx, gy, 1, 2);
        c.fillRect(gx + 2, gy + 1, 1, 1);
        c.fillStyle = '#8d9a76';
        c.fillRect(gx + 1, gy - 1, 1, 3);
      } else if (h(36) < 0.08) {
        // a pebble
        const px = X + 3 + Math.floor(h(37) * 10);
        const py = Y + 4 + Math.floor(h(38) * 9);
        c.fillStyle = '#b4b6c2';
        c.fillRect(px, py, 2, 1);
        c.fillStyle = '#fbfdff';
        c.fillRect(px, py - 1, 2, 1);
      }
      if (h(39) < 0.35) {
        c.fillStyle = '#ffffff';
        c.fillRect(X + Math.floor(h(40) * 15), Y + Math.floor(h(41) * 15), 1, 1);
      }
      break;
    }
    case T.DEEPSNOW: {
      // A drift heaped on the snow: shaded foot, bright rounded crest.
      c.fillStyle = '#eef3f9';
      c.fillRect(X, Y, TS, TS);
      const mx = X + 7 + Math.floor(h(50) * 3);
      ell(c, mx, Y + 10, 8, 5, '#d6e0eb');
      ell(c, mx - 1, Y + 8, 7, 5, '#e9eff6');
      ell(c, mx - 2, Y + 6, 5, 3, '#f8fbfe');
      c.fillStyle = '#ffffff';
      c.fillRect(mx - 4, Y + 4, 3, 1);
      break;
    }
    case T.SNOWPATH: {
      const isP = (v: number) => v === T.SNOWPATH || v === T.COBBLE || v === T.BRIDGE;
      c.fillStyle = '#d6dce4';
      c.fillRect(X, Y, TS, TS);
      dots(['#c8cfd9', '#e4e8ee', '#ccd2db'], 7, 2, 1);
      const vert = isP(tAt(x, y - 1)) || isP(tAt(x, y + 1));
      const horiz = isP(tAt(x - 1, y)) || isP(tAt(x + 1, y));
      // Tyre / sled tracks along the road.
      c.fillStyle = '#c2c9d3';
      if (vert && !horiz) {
        c.fillRect(X + 4, Y, 2, 16);
        c.fillRect(X + 10, Y, 2, 16);
        c.fillStyle = '#b9b0a5';
        if (h(52) < 0.5) c.fillRect(X + 4, Y + Math.floor(h(53) * 13), 1, 3);
      } else if (horiz && !vert) {
        c.fillRect(X, Y + 4, 16, 2);
        c.fillRect(X, Y + 10, 16, 2);
        c.fillStyle = '#b9b0a5';
        if (h(52) < 0.5) c.fillRect(X + Math.floor(h(53) * 13), Y + 10, 3, 1);
      }
      if (h(54) < 0.25) {
        c.fillStyle = '#bcae9e';
        c.fillRect(X + 2 + Math.floor(h(55) * 11), Y + 2 + Math.floor(h(56) * 11), 2, 1);
      }
      break;
    }
    case T.COBBLE: {
      // Old stone paving, snow packed into the joints.
      c.fillStyle = '#dfe4ea';
      c.fillRect(X, Y, TS, TS);
      const stones = ['#aaa39c', '#b7b0a8', '#a09890', '#b1a9a0'];
      for (let row = 0; row < 4; row++) {
        const off = (row + y) % 2 ? 2 : 0;
        for (let col = -1; col < 4; col++) {
          const sx = X + col * 4 + off;
          const sy = Y + row * 4;
          const k = Math.floor(h(60 + row * 5 + col + 1) * stones.length);
          const x0 = Math.max(X, sx);
          const x1 = Math.min(X + 16, sx + 3);
          if (x1 <= x0) continue;
          c.fillStyle = stones[k];
          c.fillRect(x0, sy, x1 - x0, 3);
          c.fillStyle = '#c9c3bc';
          c.fillRect(x0, sy, x1 - x0, 1);
        }
      }
      if (h(70) < 0.3) {
        c.fillStyle = '#f4f7fb';
        c.fillRect(X + Math.floor(h(71) * 12), Y + Math.floor(h(72) * 12), 3, 2);
      }
      break;
    }
    case T.ICE: {
      c.fillStyle = '#c6e7f4';
      c.fillRect(X, Y, TS, TS);
      c.fillStyle = '#b5dcec';
      c.fillRect(X, Y + 9 + Math.floor(h(80) * 4), 16, 1);
      c.fillStyle = '#e8f7fd';
      for (let i = 0; i < 2; i++) {
        const sx = X + Math.floor(h(81 + i) * 10);
        const sy = Y + Math.floor(h(83 + i) * 12);
        c.fillRect(sx, sy + 2, 1, 1);
        c.fillRect(sx + 1, sy + 1, 1, 1);
        c.fillRect(sx + 2, sy, 2, 1);
      }
      if (h(85) < 0.35) {
        // a hairline crack
        c.fillStyle = '#9fcbe0';
        let cx2 = X + 2 + Math.floor(h(86) * 10);
        let cy2 = Y + 2 + Math.floor(h(87) * 6);
        for (let i = 0; i < 6; i++) {
          c.fillRect(cx2, cy2, 1, 1);
          cx2 += h(88 + i) < 0.5 ? 1 : 0;
          cy2 += 1;
        }
      }
      break;
    }
    case T.RIVER:
      // Glacial Beas water: cold teal, darker towards the middle.
      c.fillStyle = d <= 1 ? '#6aa8bf' : d === 2 ? '#63a1b9' : '#5d9bb3';
      c.fillRect(X, Y, TS, TS);
      c.fillStyle = '#4c8299';
      if (h(90) < 0.6) c.fillRect(X + Math.floor(h(91) * 10), Y + Math.floor(h(92) * 15), 5, 1);
      c.fillStyle = '#7fbcd0';
      if (h(93) < 0.5) c.fillRect(X + Math.floor(h(94) * 12), Y + Math.floor(h(95) * 15), 3, 1);
      if (h(96) < 0.15) {
        // a smooth boulder in the stream, with snow on top
        const bx = X + 4 + Math.floor(h(97) * 6);
        const by = Y + 5 + Math.floor(h(98) * 5);
        ell(c, bx, by, 3, 2, '#8c8a95');
        c.fillStyle = '#f2f6fa';
        c.fillRect(bx - 2, by - 2, 4, 1);
        c.fillStyle = '#d9eef6';
        c.fillRect(bx - 3, by + 2, 7, 1);
      }
      break;
    case T.CLIFF: {
      // Grey Himalayan rock in strata; snow settles on top (see tileEdges).
      c.fillStyle = '#8a8593';
      c.fillRect(X, Y, TS, TS);
      c.fillStyle = '#76717f';
      const o = (y * 3) % 5;
      c.fillRect(X, Y + 4 + o, 16, 1);
      c.fillRect(X, Y + 11 + (o % 3), 16, 1);
      c.fillStyle = '#9f9aa9';
      c.fillRect(X + Math.floor(h(100) * 10), Y + 2 + o, 5, 1);
      c.fillRect(X + Math.floor(h(101) * 10), Y + 9, 4, 1);
      c.fillStyle = '#6a6574';
      c.fillRect(X + Math.floor(h(102) * 14), Y + Math.floor(h(103) * 12), 1, 3);
      if (h(104) < 0.4) {
        c.fillStyle = '#eef3f9';
        c.fillRect(X + Math.floor(h(105) * 12), Y + 4 + o - 1, 3, 1);
      }
      break;
    }
    case T.WOODFLOOR: {
      // Deodar floorboards, staggered seams, the odd knot.
      c.fillStyle = '#c99566';
      c.fillRect(X, Y, TS, TS);
      c.fillStyle = '#b8834f';
      for (let i = 3; i < 16; i += 4) c.fillRect(X, Y + i, 16, 1);
      for (let r = 0; r < 4; r++) {
        const sx = Math.floor(hash2(x * 5 + r, y * 9) * 14) + 1;
        c.fillRect(X + sx, Y + r * 4, 1, 3);
      }
      c.fillStyle = '#d6a679';
      c.fillRect(X + Math.floor(h(110) * 10), Y + 1 + 4 * Math.floor(h(111) * 4), 5, 1);
      if (h(112) < 0.18) {
        c.fillStyle = '#a06f42';
        c.fillRect(X + 3 + Math.floor(h(113) * 10), Y + 1 + 4 * Math.floor(h(114) * 4), 2, 1);
      }
      break;
    }
    case T.WOODWALL: {
      const below = tAt(x, y + 1);
      const below2 = tAt(x, y + 2);
      // The two wall rows above the floor show their face; the rest is roof timber.
      const face = !SOLID[below] || (below === T.WOODWALL && !SOLID[below2]);
      if (face) {
        // Kath-kuni: timber beams laid between bands of whitewashed stone.
        c.fillStyle = '#e6ddcf';
        c.fillRect(X, Y, TS, TS);
        c.fillStyle = '#cfc4b3';
        for (let i = 0; i < 3; i++) c.fillRect(X + Math.floor(h(120 + i) * 14), Y + 5 + (i % 2) * 7, 2, 1);
        for (const by of [0, 8]) {
          c.fillStyle = '#8a5a3a';
          c.fillRect(X, Y + by, 16, 4);
          c.fillStyle = '#a06d48';
          c.fillRect(X, Y + by, 16, 1);
          c.fillStyle = '#6e4529';
          c.fillRect(X, Y + by + 3, 16, 1);
          c.fillRect(X + ((x * 7 + by) % 13) + 1, Y + by + 1, 1, 2);
        }
        if (below !== T.WOODWALL) {
          c.fillStyle = '#5e3b24';
          c.fillRect(X, Y + 13, 16, 3);
          c.fillStyle = '#7a4f33';
          c.fillRect(X, Y + 13, 16, 1);
        }
      } else {
        // Seen from above: the dark roof timbers of the side and back walls.
        c.fillStyle = '#4a3324';
        c.fillRect(X, Y, TS, TS);
        c.fillStyle = '#5a3f2c';
        c.fillRect(X + 2, Y, 1, 16);
        c.fillRect(X + 9, Y, 1, 16);
        const open = (v: number) => v !== T.WOODWALL && v !== T.VOID;
        c.fillStyle = '#6e4d36';
        if (open(tAt(x + 1, y))) c.fillRect(X + 14, Y, 2, 16);
        if (open(tAt(x - 1, y))) c.fillRect(X, Y, 2, 16);
        if (open(below)) c.fillRect(X, Y + 14, 16, 2);
      }
      break;
    }
    default:
      c.fillStyle = '#2b1f2e';
      c.fillRect(X, Y, TS, TS);
  }
}

function tileEdges(c: CanvasRenderingContext2D, x: number, y: number): void {
  const t = tAt(x, y);
  const X = x * TS;
  const Y = y * TS;
  const n = tAt(x, y - 1);
  const s = tAt(x, y + 1);
  const w = tAt(x - 1, y);
  const e = tAt(x + 1, y);
  if (t === T.PATH || t === T.PLAZA || t === T.SAND) {
    const isG = (v: number) => v === T.GRASS || v === T.HEDGE || v === T.BED;
    c.fillStyle = t === T.SAND ? '#e4cf9c' : '#d6ba86';
    if (isG(n)) c.fillRect(X, Y, 16, 1);
    if (isG(s)) c.fillRect(X, Y + 15, 16, 1);
    if (isG(w)) c.fillRect(X, Y, 1, 16);
    if (isG(e)) c.fillRect(X + 15, Y, 1, 16);
    c.fillStyle = '#a8db8f';
    for (let i = 0; i < 3; i++) {
      const o = Math.floor(hash2(x * 3 + i, y * 7) * 14) + 1;
      if (n === T.GRASS) c.fillRect(X + o, Y, 1, 1 + (i % 2));
      if (s === T.GRASS) c.fillRect(X + o, Y + 15 - (i % 2), 1, 1 + (i % 2));
      if (w === T.GRASS) c.fillRect(X, Y + o, 1 + (i % 2), 1);
      if (e === T.GRASS) c.fillRect(X + 15 - (i % 2), Y + o, 1 + (i % 2), 1);
    }
  }
  if (t === T.GRASS || t === T.PATH) {
    // The snowline (Snowline Pass): snow drifts in ragged tongues onto grass and road.
    const isS = (v: number) => v === T.SNOW || v === T.DEEPSNOW || v === T.SNOWPATH;
    if (isS(n) || isS(s) || isS(w) || isS(e)) {
      const k = (i: number) => hash2(x * 11 + i, y * 13 + i * 5);
      for (let i = 0; i < 16; i++) {
        const d = Math.round(k(i) * k(i + 7) * 7);
        c.fillStyle = '#eef3f9';
        if (isS(e)) c.fillRect(X + 16 - d, Y + i, d, 1);
        if (isS(w)) c.fillRect(X, Y + i, Math.round(k(i + 30) * k(i + 9) * 7), 1);
        if (isS(n)) c.fillRect(X + i, Y, 1, Math.round(k(i + 50) * k(i + 3) * 6));
        if (isS(s)) c.fillRect(X + i, Y + 16 - d, 1, d);
      }
      // A few loose flakes further in.
      c.fillStyle = '#f7fafd';
      for (let i = 0; i < 5; i++) {
        const fx = Math.floor(k(i + 70) * 14) + 1;
        const fy = Math.floor(k(i + 90) * 14) + 1;
        if ((isS(e) && fx > 7) || (isS(w) && fx < 9) || (isS(n) && fy < 9) || (isS(s) && fy > 7)) c.fillRect(X + fx, Y + fy, 1, 1);
      }
    }
  }
  if (t === T.WOODFLOOR) {
    // Soft shadow along the walls.
    c.fillStyle = 'rgba(60,30,20,.22)';
    if (n === T.WOODWALL) c.fillRect(X, Y, 16, 4);
    if (w === T.WOODWALL) c.fillRect(X, Y, 3, 16);
    if (e === T.WOODWALL) c.fillRect(X + 13, Y, 3, 16);
  }
  if (t === T.WATER) {
    const land = (v: number) => v !== T.WATER && v !== T.BRIDGE && !(y === 0 && v === T.VOID);
    if (land(n)) {
      c.fillStyle = '#5fa3c6';
      c.fillRect(X, Y + 1, 16, 2);
      c.fillStyle = '#e9f8ff';
      c.fillRect(X, Y, 16, 1);
    }
    c.fillStyle = '#e9f8ff';
    if (land(s)) c.fillRect(X, Y + 15, 16, 1);
    if (land(w)) c.fillRect(X, Y, 1, 16);
    if (land(e)) c.fillRect(X + 15, Y, 1, 16);
  }
  if (t === T.BRIDGE) {
    const rail = (yy: number) => {
      c.fillStyle = '#8a5a3c';
      for (let i = 3; i < 16; i += 8) c.fillRect(X + i, yy - 2, 2, 5);
      c.fillStyle = '#b77a50';
      c.fillRect(X, yy - 1, 16, 2);
    };
    if (n !== T.BRIDGE) rail(Y + 1);
    if (s !== T.BRIDGE) {
      c.fillStyle = 'rgba(40,60,90,.25)';
      c.fillRect(X, Y + 16, 16, 3);
      rail(Y + 14);
    }
  }
  if ((t === T.GRASS || t === T.PATH || t === T.SAND || t === T.PLAZA) && n === T.HEDGE) {
    c.fillStyle = 'rgba(40,70,40,.2)';
    c.fillRect(X, Y, 16, 3);
  }
  if (t === T.SNOWPATH || t === T.COBBLE || t === T.ICE) {
    // Snow drifts over the edges of roads, paving and ice.
    const isS = (v: number) => v === T.SNOW || v === T.DEEPSNOW;
    const k = (i: number) => hash2(x * 5 + i, y * 9 + i * 3);
    c.fillStyle = t === T.ICE ? '#e3f2f9' : '#eef3f9';
    if (isS(n)) for (let i = 0; i < 16; i++) c.fillRect(X + i, Y, 1, 1 + Math.round(k(i) * 2));
    if (isS(s)) for (let i = 0; i < 16; i++) c.fillRect(X + i, Y + 15 - Math.round(k(i + 20)), 1, 1 + Math.round(k(i + 20)));
    if (isS(w)) for (let i = 0; i < 16; i++) c.fillRect(X, Y + i, 1 + Math.round(k(i + 40) * 2), 1);
    if (isS(e)) for (let i = 0; i < 16; i++) c.fillRect(X + 15 - Math.round(k(i + 60)), Y + i, 1 + Math.round(k(i + 60)), 1);
    c.fillStyle = t === T.ICE ? 'rgba(120,170,200,.35)' : 'rgba(120,130,150,.18)';
    if (isS(n)) c.fillRect(X, Y + 2, 16, 1);
    if (isS(w)) c.fillRect(X + 2, Y, 1, 16);
  }
  if (t === T.RIVER) {
    // Snowy banks with a shelf of ice where the river meets land.
    const land = (v: number) => v !== T.RIVER && v !== T.BRIDGE;
    if (land(n)) {
      c.fillStyle = '#dff1f8';
      c.fillRect(X, Y, 16, 3);
      c.fillStyle = '#ffffff';
      c.fillRect(X, Y, 16, 1);
      c.fillStyle = '#3f7489';
      c.fillRect(X, Y + 3, 16, 1);
    }
    if (land(s)) {
      c.fillStyle = '#dff1f8';
      c.fillRect(X, Y + 14, 16, 2);
    }
    c.fillStyle = '#dff1f8';
    if (land(w)) c.fillRect(X, Y, 2, 16);
    if (land(e)) c.fillRect(X + 14, Y, 2, 16);
  }
  if (t === T.CLIFF && n !== T.CLIFF) {
    // Snow cap with icicle drips.
    c.fillStyle = '#f4f7fb';
    c.fillRect(X, Y, 16, 3);
    for (let i = 0; i < 16; i++) {
      const dl = Math.floor(hash2(x * 7 + i, y) * 4);
      if (dl) c.fillRect(X + i, Y + 3, 1, dl);
    }
    c.fillStyle = '#d8e2ee';
    c.fillRect(X, Y + 3, 16, 1);
  }
  if (t === T.CLIFF && s !== T.CLIFF && s !== T.VOID) {
    c.fillStyle = '#6a6574';
    c.fillRect(X, Y + 14, 16, 2);
  }
  if ((t === T.SNOW || t === T.SNOWPATH) && (n === T.CLIFF || n === T.DEEPSNOW)) {
    // Cool shadow at the foot of cliffs and snowbanks.
    c.fillStyle = n === T.CLIFF ? 'rgba(90,100,130,.22)' : 'rgba(150,170,200,.25)';
    c.fillRect(X, Y, 16, n === T.CLIFF ? 3 : 2);
  }
}

function drawFurn(c: CanvasRenderingContext2D, R: RoomInstance, f: FurnItem): void {
  const X = (R.rx + f.x) * TS;
  const Y = (R.ry + f.y) * TS;
  const W = f.w * TS;
  const H = f.h * TS;
  const F = (col: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  switch (f.k) {
    case 'bed':
      F('#8a5a3e', X + 2, Y - 6, W - 4, 9);
      F('#a8714a', X + 2, Y + 2, W - 4, H - 4);
      F('#fff', X + 5, Y + 3, W - 10, 8);
      F('#e9e3ef', X + 5, Y + 10, W - 10, 1);
      F('#f28cb1', X + 3, Y + 13, W - 6, H - 16);
      F('#ffbdd5', X + 3, Y + 13, W - 6, 2);
      pxHeart(c, X + W / 2, Y + 27, '#ffd6e5', 2);
      break;
    case 'nightstand':
      F('#a8714a', X + 2, Y + 2, 12, 11);
      F('#8a5a3e', X + 3, Y + 7, 10, 1);
      F('#8a5a3e', X + 7, Y, 2, 3);
      F('#ffe28a', X + 5, Y - 5, 6, 5);
      break;
    case 'fireplace':
      F('#c9bdb3', X, Y - 14, W, H + 12);
      F('#b3a69b', X, Y - 6, W, 1);
      F('#b3a69b', X, Y + 2, W, 1);
      F('#3b2a30', X + 7, Y - 4, W - 14, 12);
      F('#ff9b4a', X + 10, Y + 1, W - 20, 7);
      F('#ffd35a', X + 13, Y + 3, W - 26, 5);
      F('#8a5a3e', X - 2, Y - 17, W + 4, 3);
      pxHeart(c, X + W / 2, Y - 21, '#ff7aa2');
      break;
    case 'wardrobe':
      F('#9a6a4a', X + 1, Y - 14, W - 2, H + 11);
      F('#b8835e', X + 3, Y - 12, W / 2 - 4, H + 7);
      F('#b8835e', X + W / 2 + 1, Y - 12, W / 2 - 4, H + 7);
      F('#f5c542', X + W / 2 - 3, Y - 2, 2, 2);
      F('#f5c542', X + W / 2 + 1, Y - 2, 2, 2);
      break;
    case 'plant':
      F('#c8735a', X + 4, Y + 8, 8, 7);
      F('#dd8a6e', X + 3, Y + 7, 10, 2);
      ell(c, X + 8, Y + 4, 6, 5, '#5fa36d');
      ell(c, X + 7, Y + 2, 4, 3, '#7fc08a');
      break;
    case 'rug':
      F('#c86d8c', X, Y, W, H);
      F('#eaa1b8', X + 2, Y + 2, W - 4, H - 4);
      F('#f5c6d5', X + 4, Y + 4, W - 8, H - 8);
      pxHeart(c, X + W / 2, Y + H / 2, '#e0789a', 2, true);
      break;
    case 'table':
      F('#8a5a3e', X + 6, Y + 18, 3, 10);
      F('#8a5a3e', X + W - 9, Y + 18, 3, 10);
      ell(c, X + W / 2, Y + 14, W / 2 - 2, 10, '#fff7ee');
      ell(c, X + W / 2, Y + 15, W / 2 - 4, 8, '#ffe1ea');
      F('#fff', X + 8, Y + 10, 5, 4);
      F('#c48a5c', X + 9, Y + 10, 3, 1);
      F('#fff', X + W - 13, Y + 14, 5, 4);
      F('#c48a5c', X + W - 12, Y + 14, 3, 1);
      F('#e8455f', X + W / 2 - 1, Y + 5, 3, 3);
      F('#5a9a58', X + W / 2, Y + 8, 1, 4);
      break;
    case 'shelf':
      F('#9a6a4a', X, Y - 18, W, H + 16);
      for (const yy of [Y - 15, Y - 5, Y + 4]) {
        F('#7a4f36', X, yy + 8, W, 2);
        for (let i = X + 4; i < X + W - 6; i += 10) {
          ell(c, i + 3, yy + 5, 4, 3, (i / 10) % 2 ? '#e2a85f' : '#f0c27b');
          F('#bfe6ff', i + 7, yy + 2, 3, 6);
        }
      }
      break;
    case 'counter':
      F('#b57b51', X, Y + 2, W, H - 2);
      F('#e8c39a', X, Y, W, 5);
      F('#9a6646', X, Y + 12, W, 2);
      for (let i = X + 6; i < X + W - 10; i += 26) {
        F('#ffc2d4', i, Y - 5, 10, 5);
        F('#fff', i, Y - 6, 10, 2);
        F('#e8455f', i + 4, Y - 8, 2, 2);
      }
      break;
    case 'cafetable':
      F('#8a5a3e', X + 7, Y + 8, 2, 7);
      ell(c, X + 8, Y + 7, 7, 4, '#fff7ee');
      ell(c, X + 8, Y + 7, 5, 2, '#ffe1ea');
      F('#ffb3c6', X + 6, Y + 3, 4, 3);
      F('#fff', X + 6, Y + 2, 4, 1);
      break;
    case 'bookshelf': {
      F('#7a4f36', X, Y - 18, W, H + 16);
      const r = mulberry32(X + Y);
      const cols = ['#e8798f', '#7fa7d9', '#f0a868', '#8fd1a8', '#c9a8ff', '#fff1a8'];
      for (const yy of [Y - 16, Y - 6, Y + 4]) {
        F('#5f3d2a', X, yy + 9, W, 2);
        for (let i = X + 2; i < X + W - 3; i += 3) {
          const hh = 6 + Math.floor(r() * 3);
          F(cols[Math.floor(r() * cols.length)], i, yy + 9 - hh, 2, hh);
        }
      }
      break;
    }
    case 'armchair':
      F('#c2557a', X + 1, Y - 3, 14, 7);
      F('#d96b8f', X + 1, Y + 3, 14, 10);
      F('#c2557a', X, Y + 3, 3, 10);
      F('#c2557a', X + 13, Y + 3, 3, 10);
      F('#f19ab8', X + 3, Y + 5, 10, 4);
      break;
    case 'sidetable':
      ell(c, X + 8, Y + 9, 6, 3, '#a8714a');
      F('#8a5a3e', X + 7, Y + 10, 2, 5);
      F('#ffe28a', X + 6, Y + 1, 5, 5);
      F('#8a5a3e', X + 8, Y + 6, 1, 3);
      break;
    case 'piano':
      F('#3b2f3f', X, Y, W, H - 7);
      F('#574a5c', X, Y, W, 3);
      F('#fff', X + 3, Y + H - 17, W - 6, 7);
      c.fillStyle = '#1f1824';
      for (let i = X + 5; i < X + W - 5; i += 4) if ((i / 4) % 7 !== 2) c.fillRect(i, Y + H - 17, 2, 4);
      F('#5b4660', X + W / 2 - 9, Y + H - 5, 18, 4);
      F('#fff1a8', X + 6, Y + 4, 6, 5);
      break;
  }
}

function drawRoom(c: CanvasRenderingContext2D, R: RoomInstance): void {
  const X = R.rx * TS;
  const Y = R.ry * TS;
  const W = R.w * TS;
  const H = R.h * TS;
  c.fillStyle = '#f6d9dd';
  c.fillRect(X + TS, Y, W - 2 * TS, 2 * TS);
  c.fillStyle = '#efc6cd';
  for (let i = X + TS + 2; i < X + W - TS; i += 6) c.fillRect(i, Y + 3, 2, 2 * TS - 8);
  c.fillStyle = '#c99aa5';
  c.fillRect(X + TS, Y + 2 * TS - 6, W - 2 * TS, 6);
  c.fillStyle = '#b5848f';
  c.fillRect(X + TS, Y + 2 * TS - 1, W - 2 * TS, 1);
  c.fillStyle = '#6f4f66';
  c.fillRect(X, Y, TS, H);
  c.fillRect(X + W - TS, Y, TS, H);
  c.fillRect(X, Y + H - TS, W, TS);
  c.fillRect(X, Y, W, 3);
  c.fillStyle = '#8a6680';
  c.fillRect(X + TS - 2, Y + 2 * TS, 2, H - 3 * TS);
  c.fillRect(X + W - TS, Y + 2 * TS, 2, H - 3 * TS);
  c.fillRect(X + TS, Y + H - TS, W - 2 * TS, 2);
  c.fillStyle = '#a86f4c';
  c.fillRect(X + 6 * TS + 3, Y + H - TS + 3, 2 * TS - 6, TS - 3);
  c.fillStyle = '#ffe9b8';
  c.fillRect(X + 6 * TS + 5, Y + H - 4, 2 * TS - 10, 2);
  c.fillStyle = 'rgba(80,40,60,.15)';
  c.fillRect(X + TS, Y + 2 * TS, W - 2 * TS, 4);
  for (const wx of R.windows) {
    const wX = X + wx * TS;
    c.fillStyle = '#fff7ee';
    c.fillRect(wX, Y + 4, TS * 2, TS + 6);
    c.fillStyle = '#bfe6ff';
    c.fillRect(wX + 2, Y + 6, TS * 2 - 4, TS + 2);
    c.fillStyle = '#e3f5ff';
    c.fillRect(wX + 4, Y + 8, 6, 4);
    c.fillStyle = '#fff7ee';
    c.fillRect(wX + TS - 1, Y + 6, 2, TS + 2);
    c.fillStyle = '#ffc2d4';
    c.fillRect(wX - 1, Y + 3, 4, TS + 9);
    c.fillRect(wX + TS * 2 - 3, Y + 3, 4, TS + 9);
  }
  for (const f of R.furn) drawFurn(c, R, f);
}

/** Water tiles that get depth shading (lake and river). */
const isWet = (t: number): boolean => t === T.WATER || t === T.RIVER;

/** What painting the ground needs about the whole world: water depth (for shading) and lily pads. */
export interface GroundData {
  depth: Uint8Array;
  lilies: ReadonlyArray<{ x: number; y: number; flower: boolean }>;
}

/** Water depth from the shore, and where lily pads float. Cheap: a byte per tile, no drawing. */
export function groundData(): GroundData {
  const depth = new Uint8Array(MW * WH);
  const q: number[] = [];
  for (let y = 0; y < WH; y++) {
    for (let x = 0; x < MW; x++) {
      if (isWet(tAt(x, y))) {
        for (const [i, j] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const n = tAt(x + i, y + j);
          if (!isWet(n) && !(y + j < 0)) {
            depth[y * MW + x] = 1;
            q.push(x, y);
            break;
          }
        }
      }
    }
  }
  for (let k = 0; k < q.length; k += 2) {
    const x = q[k];
    const y = q[k + 1];
    const d = depth[y * MW + x];
    for (const [i, j] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + i;
      const ny = y + j;
      if (isWet(tAt(nx, ny)) && !depth[ny * MW + nx]) {
        depth[ny * MW + nx] = d + 1;
        q.push(nx, ny);
      }
    }
  }
  const lilies: Array<{ x: number; y: number; flower: boolean }> = [];
  const r = mulberry32(5);
  for (let i = 0; i < 40; i++) {
    const x = 48 + Math.floor(r() * 28);
    const y = 44 + Math.floor(r() * 16);
    if (tAt(x, y) !== T.WATER || depth[y * MW + x] < 2) continue;
    const px = x * TS + 4 + Math.floor(r() * 8);
    const py = y * TS + 4 + Math.floor(r() * 8);
    lilies.push({ x: px, y: py, flower: r() < 0.4 });
  }
  return { depth, lilies };
}

/**
 * Paints the ground of tiles [tx0, tx1) x [ty0, ty1) onto `c`, in world px (translate
 * `c` first). Tiles one beyond each side are painted too, because edges (shore lines,
 * bridge shadows...) spill a little into the next tile; `c`'s bounds cut off the rest.
 */
export function paintGround(c: CanvasRenderingContext2D, g: GroundData, tx0: number, ty0: number, tx1: number, ty1: number): void {
  const x0 = Math.max(0, tx0 - 1);
  const y0 = Math.max(0, ty0 - 1);
  const x1 = Math.min(MW, tx1 + 1);
  const y1 = Math.min(WH, ty1 + 1);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) tileBase(c, x, y, g.depth[y * MW + x]);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) tileEdges(c, x, y);
  for (const l of g.lilies) {
    if (l.x < x0 * TS || l.x >= x1 * TS || l.y < y0 * TS || l.y >= y1 * TS) continue;
    ell(c, l.x, l.y, 4, 2, '#6fb26a');
    c.fillStyle = '#76bfe3';
    c.fillRect(l.x, l.y - 2, 1, 2);
    if (l.flower) {
      c.fillStyle = '#ffb3c6';
      c.fillRect(l.x - 1, l.y - 1, 2, 2);
    }
  }
  for (const R of World.rooms) {
    if (R.rx + R.w < x0 || R.rx > x1 || R.ry + R.h < y0 || R.ry > y1) continue;
    drawRoom(c, R);
  }
}

/** The valley's hand-made minimap (only the valley: other maps get theirs from their tiles). */
export function buildMinimap(): HTMLCanvasElement {
  const VW = MAP_WIDTH_TILES;
  const cv = mk(VW * 2, MH * 2);
  const c = cv.getContext('2d')!;
  const col: Record<number, string> = {
    [T.GRASS]: '#a8db8f',
    [T.PATH]: '#ead3a4',
    [T.PLAZA]: '#ece2d4',
    [T.WATER]: '#86cbea',
    [T.BRIDGE]: '#c48a5c',
    [T.SAND]: '#f3e3b9',
    [T.HEDGE]: '#4f9862',
    [T.BED]: '#e79ab3',
  };
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < VW; x++) {
      c.fillStyle = col[tAt(x, y)] || '#2b1f2e';
      c.fillRect(x * 2, y * 2, 2, 2);
    }
  }
  for (const t of World.trees) {
    const kind = (t.kind || 'oak') as keyof typeof TREE_PAL;
    c.fillStyle = TREE_PAL[kind][0];
    c.fillRect(Math.round(t.x / 8) - 1, Math.round(t.y / 8) - 3, 3, 3);
  }
  ['#e8798f', '#f0a868', '#7fa7d9'].forEach((cl, i) => {
    const h = World.houses[i];
    c.fillStyle = cl;
    c.fillRect(Math.round(h.x / 8) - 5, Math.round(h.y / 8) - 9, 10, 8);
  });
  c.fillStyle = '#f5a3bd';
  c.fillRect(77, 6, 6, 6);
  c.fillRect(172, 44, 6, 6);
  return cv;
}
