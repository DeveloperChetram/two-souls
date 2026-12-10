import { ell, mk, mulberry32, pxHeart } from '../utils';
import { registerSprite } from './loader';

/**
 * Furniture for the Himachal interiors (the Cushion Café, the Apple Blossom
 * Homestay), drawn in code in the same soft pixel style as assets/himachal.ts.
 * Registered under `hp.in.*`. Anchors (ox, oy) are the middle of each base.
 *
 * Beds are drawn without their quilt: the renderer draws the quilt on top, so the
 * people lying in bed are tucked in (see systems/couple-scene.ts).
 */

type Ctx = CanvasRenderingContext2D;

const WOOD = '#8a5636';
const WOOD_L = '#a56d47';
const WOOD_D = '#6a3f25';
const WOOD_DD = '#4f2e1b';
const SHADOW = 'rgba(50,25,20,.25)';

function rect(c: Ctx, col: string, x: number, y: number, w: number, h: number): void {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
}

/** Double bed, carved deodar headboard, two pillows. Pillow line is 33 px above the base. */
function bed(): HTMLCanvasElement {
  return mk(46, 52, (c) => {
    ell(c, 23, 49, 22, 3, SHADOW);
    // posts and headboard
    rect(c, WOOD_D, 2, 2, 5, 22);
    rect(c, WOOD_D, 39, 2, 5, 22);
    rect(c, WOOD_L, 2, 1, 5, 2);
    rect(c, WOOD_L, 39, 1, 5, 2);
    rect(c, WOOD, 6, 4, 34, 11);
    rect(c, WOOD_L, 6, 4, 34, 2);
    rect(c, WOOD_D, 6, 13, 34, 2);
    // carved diamonds, a heart in the middle
    for (let x = 10; x < 37; x += 6) {
      if (x === 22) continue;
      rect(c, WOOD_D, x + 1, 8, 2, 1);
      rect(c, WOOD_D, x, 9, 4, 1);
      rect(c, WOOD_D, x + 1, 10, 2, 1);
    }
    pxHeart(c, 23, 9, '#c45a6a');
    // mattress and sheet
    rect(c, '#efe5d8', 4, 14, 38, 32);
    rect(c, '#fbf6ee', 5, 14, 36, 4);
    rect(c, '#ddd0bf', 4, 44, 38, 2);
    // pillows
    for (const px of [7, 25]) {
      rect(c, '#e6dccd', px, 13, 14, 9);
      rect(c, '#fffaf2', px, 12, 14, 8);
      rect(c, '#ffffff', px + 2, 13, 8, 2);
      rect(c, '#efe4d4', px, 19, 14, 1);
    }
    // footboard and legs
    rect(c, WOOD, 3, 45, 40, 4);
    rect(c, WOOD_L, 3, 45, 40, 1);
    rect(c, WOOD_DD, 3, 49, 3, 2);
    rect(c, WOOD_DD, 40, 49, 3, 2);
  });
}

/** Stone fireplace with a timber mantel; the fire glows through the light system. */
function fireplace(): HTMLCanvasElement {
  return mk(44, 46, (c) => {
    ell(c, 22, 44, 21, 2, SHADOW);
    // chimney breast
    rect(c, '#b9b0a4', 6, 0, 32, 34);
    const r = mulberry32(17);
    for (let y = 1; y < 34; y += 4) {
      for (let x = 6 + ((y >> 2) % 2) * 3; x < 37; x += 6) {
        rect(c, r() < 0.5 ? '#a89f93' : '#c7beb2', x, y, 5, 3);
      }
    }
    // mantel shelf with a candle and a little photo frame
    rect(c, WOOD_D, 2, 14, 40, 3);
    rect(c, WOOD_L, 2, 14, 40, 1);
    rect(c, '#fff3d6', 8, 9, 2, 5);
    rect(c, '#ffcf5a', 8, 7, 2, 2);
    rect(c, WOOD, 30, 8, 7, 6);
    rect(c, '#f6d8e0', 31, 9, 5, 4);
    pxHeart(c, 33, 11, '#e0789a');
    // hearth opening
    rect(c, '#4a3c3a', 10, 20, 24, 18);
    rect(c, '#2e2422', 12, 22, 20, 16);
    rect(c, '#8f8578', 8, 18, 28, 3);
    // logs and flames
    rect(c, '#6e4a34', 13, 34, 18, 3);
    rect(c, '#553a2f', 16, 32, 12, 3);
    rect(c, '#e8622e', 15, 27, 14, 6);
    rect(c, '#f39c34', 16, 24, 12, 7);
    rect(c, '#f5c542', 19, 22, 6, 7);
    rect(c, '#fff1a8', 21, 26, 2, 3);
    // stone hearth step
    rect(c, '#9a9186', 4, 38, 36, 5);
    rect(c, '#b3aa9e', 4, 38, 36, 1);
  });
}

/** Window on the wall, with snowy peaks and pines outside, and little curtains. */
function snowWindow(): HTMLCanvasElement {
  return mk(30, 26, (c) => {
    rect(c, WOOD_D, 1, 1, 28, 22);
    rect(c, '#bcd8ec', 3, 3, 24, 18);
    rect(c, '#d7e8f4', 3, 3, 24, 7);
    // mountains
    c.fillStyle = '#f4f8fc';
    for (let i = 0; i < 12; i++) c.fillRect(5 + i, 15 - Math.min(i, 11 - i), 1, 6 + Math.min(i, 11 - i));
    c.fillStyle = '#e3ecf5';
    for (let i = 0; i < 10; i++) c.fillRect(15 + i, 16 - Math.min(i, 9 - i) * 0.8, 1, 6 + Math.min(i, 9 - i));
    // pines
    for (const px of [7, 21]) {
      rect(c, '#3f6b55', px, 14, 3, 7);
      rect(c, '#4f8066', px - 1, 17, 5, 4);
      rect(c, '#f4f8fc', px, 14, 3, 1);
    }
    rect(c, '#f4f8fc', 3, 19, 24, 2);
    // flakes
    for (const [x, y] of [
      [6, 5],
      [12, 8],
      [19, 4],
      [24, 9],
      [15, 12],
    ] as const) {
      rect(c, '#ffffff', x, y, 1, 1);
    }
    // muntins and sill
    rect(c, WOOD, 14, 3, 2, 18);
    rect(c, WOOD, 3, 11, 24, 1);
    rect(c, WOOD_L, 0, 22, 30, 3);
    rect(c, '#f4f8fc', 1, 21, 28, 1);
    // curtains
    rect(c, '#d9566a', 0, 0, 4, 20);
    rect(c, '#b8435a', 3, 0, 1, 20);
    rect(c, '#d9566a', 26, 0, 4, 20);
    rect(c, '#b8435a', 26, 0, 1, 20);
    rect(c, '#e8b04a', 0, 12, 4, 1);
    rect(c, '#e8b04a', 26, 12, 4, 1);
  });
}

/** Carved wardrobe: "Change clothes" lives here. */
function wardrobe(): HTMLCanvasElement {
  return mk(30, 44, (c) => {
    ell(c, 15, 42, 14, 2, SHADOW);
    rect(c, WOOD_D, 1, 2, 28, 40);
    rect(c, WOOD, 3, 5, 11, 34);
    rect(c, WOOD, 16, 5, 11, 34);
    rect(c, WOOD_L, 3, 5, 11, 1);
    rect(c, WOOD_L, 16, 5, 11, 1);
    rect(c, WOOD_L, 0, 0, 30, 3);
    for (const x of [5, 18]) {
      rect(c, WOOD_D, x + 2, 10, 3, 1);
      rect(c, WOOD_D, x + 1, 11, 5, 1);
      rect(c, WOOD_D, x + 2, 12, 3, 1);
      rect(c, WOOD_D, x + 1, 28, 6, 6);
      rect(c, WOOD_L, x + 2, 29, 4, 4);
    }
    rect(c, '#e8b04a', 12, 22, 1, 3);
    rect(c, '#e8b04a', 17, 22, 1, 3);
    // a scarf peeking out
    rect(c, '#c8455a', 14, 36, 2, 5);
  });
}

/** Kullu rug: bands of geometric pattern. */
function kulluRug(w: number, h: number, base: string, band: string, accent: string): HTMLCanvasElement {
  return mk(w, h, (c) => {
    rect(c, base, 0, 1, w, h - 2);
    rect(c, base, 1, 0, w - 2, h);
    rect(c, band, 2, 2, w - 4, 3);
    rect(c, band, 2, h - 5, w - 4, 3);
    for (let x = 4; x < w - 6; x += 6) {
      rect(c, accent, x + 1, 3, 2, 1);
      rect(c, accent, x + 1, h - 4, 2, 1);
    }
    for (let x = 6; x < w - 8; x += 8) {
      const y = Math.floor(h / 2);
      rect(c, accent, x + 2, y - 2, 1, 1);
      rect(c, accent, x + 1, y - 1, 3, 1);
      rect(c, band, x, y, 5, 1);
      rect(c, accent, x + 1, y + 1, 3, 1);
      rect(c, accent, x + 2, y + 2, 1, 1);
    }
    c.fillStyle = '#f4ece2';
    for (let y = 2; y < h - 2; y += 2) {
      c.fillRect(0, y, 1, 1);
      c.fillRect(w - 1, y, 1, 1);
    }
  });
}

function nightstand(): HTMLCanvasElement {
  return mk(16, 24, (c) => {
    ell(c, 8, 22, 7, 2, SHADOW);
    rect(c, WOOD, 1, 10, 14, 12);
    rect(c, WOOD_L, 1, 10, 14, 2);
    rect(c, WOOD_D, 3, 15, 10, 1);
    rect(c, '#e8b04a', 7, 17, 2, 1);
    // little lamp
    rect(c, '#6a3f25', 7, 4, 2, 6);
    rect(c, '#ffd98a', 4, 0, 8, 5);
    rect(c, '#ffeec2', 5, 1, 4, 2);
  });
}

function bookshelf(): HTMLCanvasElement {
  return mk(30, 40, (c) => {
    ell(c, 15, 38, 14, 2, SHADOW);
    rect(c, WOOD_D, 1, 1, 28, 37);
    const r = mulberry32(7);
    const cols = ['#c8455a', '#3f7fbf', '#e8b04a', '#5e9a6e', '#9a6ac8', '#efe5d8'];
    for (const y of [4, 15, 26]) {
      rect(c, WOOD_DD, 3, y + 9, 24, 2);
      for (let x = 3; x < 26; x += 3) {
        const hh = 6 + Math.floor(r() * 3);
        rect(c, cols[Math.floor(r() * cols.length)], x, y + 9 - hh, 2, hh);
      }
    }
    // a clay pot on top
    rect(c, '#b8643c', 18, 0, 6, 4);
    rect(c, '#5e9a6e', 19, -2, 4, 2);
  });
}

function plant(): HTMLCanvasElement {
  return mk(16, 24, (c) => {
    ell(c, 8, 22, 6, 2, SHADOW);
    rect(c, '#b8643c', 4, 15, 8, 7);
    rect(c, '#cf7a4e', 4, 15, 8, 2);
    c.fillStyle = '#4f8066';
    for (const [x, y, w, h] of [
      [6, 3, 4, 12],
      [2, 7, 4, 7],
      [10, 6, 4, 8],
      [4, 1, 3, 5],
      [9, 2, 3, 5],
    ] as const) {
      c.fillRect(x, y, w, h);
    }
    rect(c, '#6ea583', 7, 4, 2, 6);
    rect(c, '#6ea583', 3, 8, 2, 3);
  });
}

/** A string of warm fairy lights for the café walls. */
function fairyLights(): HTMLCanvasElement {
  return mk(96, 10, (c) => {
    c.fillStyle = '#5a4a40';
    for (let x = 0; x < 96; x++) c.fillRect(x, Math.round(2 + Math.sin((x / 96) * Math.PI * 3) * 2 + 2), 1, 1);
    const cols = ['#ffd98a', '#ff9ebb', '#9fd3ff', '#fff1a8'];
    for (let i = 0; i < 12; i++) {
      const x = 4 + i * 8;
      const y = Math.round(2 + Math.sin((x / 96) * Math.PI * 3) * 2 + 4);
      rect(c, cols[i % 4], x, y, 2, 2);
    }
  });
}

/** Café counter: espresso machine, chai kettle, a cake under glass. */
function counter(): HTMLCanvasElement {
  return mk(96, 40, (c) => {
    ell(c, 48, 38, 46, 2, SHADOW);
    rect(c, WOOD, 0, 18, 96, 20);
    rect(c, WOOD_L, 0, 18, 96, 2);
    rect(c, '#e9dccb', 0, 14, 96, 5);
    rect(c, '#f6ede0', 0, 14, 96, 1);
    for (let x = 6; x < 92; x += 14) {
      rect(c, WOOD_D, x, 23, 10, 11);
      rect(c, WOOD_L, x + 1, 24, 8, 1);
    }
    // espresso machine
    rect(c, '#c9ccd3', 8, 2, 18, 13);
    rect(c, '#a7abb5', 8, 12, 18, 3);
    rect(c, '#3c3a44', 12, 8, 3, 3);
    rect(c, '#3c3a44', 19, 8, 3, 3);
    rect(c, '#e8622e', 10, 4, 2, 2);
    // chai kettle on a little stove
    rect(c, '#3c3a44', 34, 11, 14, 4);
    rect(c, '#b88a3c', 36, 3, 10, 8);
    rect(c, '#d9a95a', 37, 3, 6, 2);
    rect(c, '#b88a3c', 46, 5, 3, 2);
    // jars of cookies
    for (const [x, col] of [
      [54, '#e8b04a'],
      [62, '#c8455a'],
    ] as const) {
      rect(c, '#dfeef6', x, 5, 7, 10);
      rect(c, col, x + 1, 9, 5, 5);
      rect(c, WOOD_D, x, 4, 7, 2);
    }
    // cake dome
    ell(c, 82, 14, 9, 2, '#e9dccb');
    rect(c, '#f6c6d4', 76, 8, 12, 6);
    rect(c, '#fff7fb', 76, 8, 12, 2);
    rect(c, '#c8455a', 81, 6, 2, 2);
    c.fillStyle = 'rgba(220,240,255,.55)';
    c.fillRect(74, 2, 16, 12);
  });
}

/** Chalkboard menu for the wall. */
function menuBoard(): HTMLCanvasElement {
  return mk(34, 28, (c) => {
    rect(c, WOOD, 0, 0, 34, 26);
    rect(c, '#2f3a35', 2, 2, 30, 22);
    c.fillStyle = '#f4f0e6';
    // "MENU" in tiny chalk letters
    const letters: Array<[number, number, number, number]> = [
      [7, 4, 1, 4], [8, 5, 1, 1], [9, 4, 1, 4], [11, 4, 1, 4], [12, 4, 2, 1], [12, 6, 1, 1], [12, 7, 2, 1],
      [15, 4, 1, 4], [16, 5, 1, 1], [17, 6, 1, 1], [18, 4, 1, 4], [20, 4, 1, 4], [22, 4, 1, 4], [21, 7, 1, 1],
    ];
    for (const [x, y, w, h] of letters) c.fillRect(x, y, w, h);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = '#d9d4c8';
      c.fillRect(5, 11 + i * 3, 14 - (i % 2) * 3, 1);
      c.fillStyle = '#f5c542';
      c.fillRect(25, 11 + i * 3, 4, 1);
    }
    rect(c, '#ff9ebb', 26, 4, 2, 2);
    rect(c, WOOD_D, 0, 25, 34, 2);
  });
}

/** Low wooden table for sitting on floor cushions, with a candle and a flower. */
function lowTable(): HTMLCanvasElement {
  return mk(30, 20, (c) => {
    ell(c, 15, 18, 14, 2, SHADOW);
    rect(c, WOOD_D, 3, 12, 3, 6);
    rect(c, WOOD_D, 24, 12, 3, 6);
    rect(c, WOOD, 0, 6, 30, 7);
    rect(c, WOOD_L, 0, 6, 30, 2);
    rect(c, WOOD_D, 0, 12, 30, 1);
    rect(c, '#fff3d6', 13, 1, 3, 6);
    rect(c, '#ffcf5a', 14, 0, 1, 1);
    rect(c, '#dfeef6', 19, 3, 3, 4);
    rect(c, '#c8455a', 19, 1, 3, 2);
  });
}

function cushion(main: string, edge: string): HTMLCanvasElement {
  return mk(18, 10, (c) => {
    ell(c, 9, 7, 8, 3, edge);
    ell(c, 9, 6, 7, 3, main);
    rect(c, edge, 8, 5, 2, 1);
    rect(c, 'rgba(255,255,255,.35)', 5, 4, 5, 1);
  });
}

/** A guitar on a stand, for the café corner. */
function guitar(): HTMLCanvasElement {
  return mk(14, 30, (c) => {
    ell(c, 7, 28, 6, 2, SHADOW);
    rect(c, '#3c3a44', 3, 26, 8, 1);
    rect(c, WOOD_D, 6, 2, 2, 14);
    rect(c, WOOD_DD, 5, 0, 4, 3);
    ell(c, 7, 19, 5, 4, '#c98a4b');
    ell(c, 7, 23, 6, 4, '#c98a4b');
    ell(c, 7, 21, 2, 2, '#4a3324');
    rect(c, '#e8d3b0', 6, 15, 2, 10);
  });
}

/** Bukhari: the cast-iron wood stove of Himachali homes. */
function bukhari(): HTMLCanvasElement {
  return mk(22, 46, (c) => {
    ell(c, 11, 44, 10, 2, SHADOW);
    rect(c, '#4a4650', 9, 0, 4, 26);
    rect(c, '#3a3640', 3, 24, 16, 18);
    rect(c, '#5a5662', 3, 24, 16, 2);
    rect(c, '#2a262e', 6, 30, 10, 7);
    rect(c, '#e8622e', 7, 32, 8, 4);
    rect(c, '#f5c542', 9, 33, 4, 2);
    rect(c, '#3a3640', 4, 42, 2, 3);
    rect(c, '#3a3640', 16, 42, 2, 3);
    rect(c, '#b88a3c', 13, 18, 7, 6);
  });
}

function painting(): HTMLCanvasElement {
  return mk(24, 18, (c) => {
    rect(c, '#b88a3c', 0, 0, 24, 18);
    rect(c, '#bcd8ec', 2, 2, 20, 14);
    c.fillStyle = '#f4f8fc';
    for (let i = 0; i < 10; i++) c.fillRect(4 + i, 12 - Math.min(i, 9 - i), 1, 4 + Math.min(i, 9 - i));
    rect(c, '#5e9a6e', 2, 13, 20, 3);
    rect(c, '#f5c542', 17, 4, 3, 3);
  });
}

/** Wooden chest with folded quilts on top (change the quilt here). */
function quiltChest(): HTMLCanvasElement {
  return mk(26, 24, (c) => {
    ell(c, 13, 22, 12, 2, SHADOW);
    rect(c, WOOD_D, 1, 10, 24, 11);
    rect(c, WOOD, 2, 11, 22, 9);
    rect(c, WOOD_L, 2, 11, 22, 1);
    rect(c, '#e8b04a', 12, 14, 2, 3);
    rect(c, WOOD_DD, 1, 20, 24, 1);
    // folded quilts: rose, pine, sky
    rect(c, '#e07a8f', 3, 7, 20, 3);
    rect(c, '#f4a7b6', 3, 7, 20, 1);
    rect(c, '#4f8a6e', 4, 4, 18, 3);
    rect(c, '#79b294', 4, 4, 18, 1);
    rect(c, '#5f8fc4', 5, 1, 16, 3);
    rect(c, '#8fb7e2', 5, 1, 16, 1);
  });
}

/** Registers every `hp.in.*` sprite. */
export function registerHimachalInteriorSprites(): void {
  registerSprite('hp.in.bed', { spr: bed(), ox: 23, oy: 50 });
  registerSprite('hp.in.fireplace', { spr: fireplace(), ox: 22, oy: 44 });
  registerSprite('hp.in.window', { spr: snowWindow(), ox: 15, oy: 25 });
  registerSprite('hp.in.wardrobe', { spr: wardrobe(), ox: 15, oy: 42 });
  registerSprite('hp.in.rug.rose', { spr: kulluRug(56, 30, '#c8455a', '#f2e3c9', '#3f7fbf'), ox: 28, oy: 15 });
  registerSprite('hp.in.rug.sky', { spr: kulluRug(40, 22, '#3f6f9f', '#f2e3c9', '#e8b04a'), ox: 20, oy: 11 });
  registerSprite('hp.in.runner', { spr: kulluRug(28, 64, '#8a3f52', '#e8b04a', '#f2e3c9'), ox: 14, oy: 32 });
  registerSprite('hp.in.nightstand', { spr: nightstand(), ox: 8, oy: 22 });
  registerSprite('hp.in.bookshelf', { spr: bookshelf(), ox: 15, oy: 38 });
  registerSprite('hp.in.plant', { spr: plant(), ox: 8, oy: 22 });
  registerSprite('hp.in.fairy', { spr: fairyLights(), ox: 48, oy: 5 });
  registerSprite('hp.in.counter', { spr: counter(), ox: 48, oy: 38 });
  registerSprite('hp.in.menu', { spr: menuBoard(), ox: 17, oy: 27 });
  registerSprite('hp.in.lowtable', { spr: lowTable(), ox: 15, oy: 18 });
  registerSprite('hp.in.cushion.rose', { spr: cushion('#e86a8a', '#c94f70'), ox: 9, oy: 7 });
  registerSprite('hp.in.cushion.gold', { spr: cushion('#e8b04a', '#c48f2e'), ox: 9, oy: 7 });
  registerSprite('hp.in.cushion.teal', { spr: cushion('#4f9a9a', '#3a7a7a'), ox: 9, oy: 7 });
  registerSprite('hp.in.guitar', { spr: guitar(), ox: 7, oy: 28 });
  registerSprite('hp.in.bukhari', { spr: bukhari(), ox: 11, oy: 44 });
  registerSprite('hp.in.painting', { spr: painting(), ox: 12, oy: 17 });
  registerSprite('hp.in.chest', { spr: quiltChest(), ox: 13, oy: 22 });
}
