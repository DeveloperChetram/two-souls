import { ell, mk, mulberry32, pxHeart } from '../utils';
import { registerHimachalInteriorSprites } from './himachal-interiors';
import { registerSprite } from './loader';

/**
 * Himachal winter sprites, drawn in code in the game's soft pixel style (no outlines,
 * 3–4 tone shading, flat ground shadows). Registered under `hp.*` keys for the
 * Himachal map layouts. Anchors (ox, oy) are the middle of each sprite's base.
 */

const SNOW = '#f4f8fc';
const SNOW_SHADE = '#d9e3ee';
const SHADOW = 'rgba(40,50,70,.22)';

type Ctx = CanvasRenderingContext2D;

function rect(c: Ctx, col: string, x: number, y: number, w: number, h: number): void {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
}

/** A soft blob of snow resting on something: bright top, shaded underside. */
function snowCap(c: Ctx, x: number, y: number, w: number, h = 2): void {
  rect(c, SNOW_SHADE, x, y + h - 1, w, 1);
  rect(c, SNOW, x, y, w, h - 1 || 1);
  rect(c, '#ffffff', x + 1, y, Math.max(1, w - 3), 1);
}

// ---------------------------------------------------------------- trees

/** Himalayan deodar: tall, with drooping tiers, each carrying snow. */
function deodar(seed: number): HTMLCanvasElement {
  const r = mulberry32(seed);
  const W = 40;
  const H = 70;
  return mk(W, H, (c) => {
    ell(c, 20, 67, 13, 2, SHADOW);
    rect(c, '#5d4035', 18, 52, 5, 15);
    rect(c, '#46302a', 21, 52, 2, 15);
    const tiers = 6;
    for (let t = 0; t < tiers; t++) {
      const k = t / (tiers - 1); // 0 = top
      const cy = 8 + t * 8.5;
      const hw = 4 + k * 14 + r() * 2;
      // a tier droops: wider at the bottom, ends curl down
      for (let y = 0; y < 9; y++) {
        const w = Math.round(hw * (0.35 + 0.65 * (y / 8)));
        const yy = Math.round(cy + y);
        rect(c, '#2f5a4c', 20 - w, yy, w * 2, 1);
        rect(c, '#3c6d5b', 20 - w + 1, yy, Math.max(1, w - 1), 1);
        if (y > 2) rect(c, '#4f8169', 20 - w + 2, yy, Math.max(1, (w >> 1) - 1), 1);
      }
      // drooping tips
      rect(c, '#2a5143', Math.round(20 - hw), Math.round(cy + 8), 2, 2);
      rect(c, '#2a5143', Math.round(20 + hw - 2), Math.round(cy + 8), 2, 2);
      // snow along the upper edge of the tier, heavier on the left (wind)
      const sw = Math.round(hw * 1.2);
      for (let x = -sw; x < sw; x++) {
        const edge = Math.round(cy + 3 + (Math.abs(x) / Math.max(1, sw)) * 4);
        if (r() < 0.82) rect(c, SNOW, 20 + x, edge, 1, x < 0 ? 2 : 1);
      }
      rect(c, '#ffffff', Math.round(20 - sw * 0.5), Math.round(cy + 4), 3, 1);
    }
    rect(c, SNOW, 19, 5, 3, 3);
    rect(c, '#ffffff', 20, 4, 1, 1);
  });
}

/** Smaller snowy pine, for forest edges and slopes. */
function snowPine(seed: number): HTMLCanvasElement {
  const r = mulberry32(seed);
  return mk(28, 46, (c) => {
    ell(c, 14, 43, 9, 2, SHADOW);
    rect(c, '#5d4035', 12, 34, 4, 9);
    for (const [by, hw, h] of [
      [37, 13, 12],
      [28, 10, 10],
      [19, 7, 10],
    ] as const) {
      for (let y = 0; y < h; y++) {
        const w = Math.max(1, Math.round((hw * (y + 1)) / h));
        const yy = by - h + y;
        rect(c, '#325f50', 14 - w, yy, w * 2, 1);
        rect(c, '#41745f', 14 - w + 1, yy, Math.max(1, w - 1), 1);
      }
      for (let x = -hw + 1; x < hw - 1; x++) {
        const yy = by - Math.round(((hw - Math.abs(x)) / hw) * (h - 2)) - 1;
        if (r() < 0.75) rect(c, SNOW, 14 + x, yy, 1, 2);
      }
    }
    rect(c, SNOW, 13, 8, 2, 2);
  });
}

/** A bare apple tree in winter (orchards), snow lining the branches. */
function appleTree(seed: number): HTMLCanvasElement {
  const r = mulberry32(seed);
  return mk(34, 38, (c) => {
    ell(c, 17, 35, 10, 2, SHADOW);
    rect(c, '#6b4a3c', 15, 20, 4, 15);
    rect(c, '#553a2f', 17, 20, 2, 15);
    const branch = (x: number, y: number, dx: number, dy: number, n: number) => {
      for (let i = 0; i < n; i++) {
        rect(c, '#6b4a3c', Math.round(x + dx * i), Math.round(y + dy * i), 2, 1);
        if (i % 2 === 0) rect(c, SNOW, Math.round(x + dx * i), Math.round(y + dy * i) - 1, 2, 1);
      }
    };
    branch(16, 21, -1.2, -1, 9);
    branch(18, 21, 1.2, -1, 9);
    branch(17, 20, 0.2, -1.4, 10);
    branch(10, 15, -1, -0.6, 5);
    branch(24, 15, 1, -0.6, 5);
    for (let i = 0; i < 5; i++) {
      // a few last red apples
      if (r() < 0.6) rect(c, '#d9413e', Math.round(6 + r() * 22), Math.round(6 + r() * 12), 2, 2);
    }
  });
}

// ---------------------------------------------------------------- buildings

interface BuildingOpts {
  w: number;
  /** Wall height (px) below the roof. */
  wall: number;
  storeys?: 1 | 2;
  sign?: 'cup' | 'bed' | 'shawl' | 'none';
  door?: 'wood' | 'glass';
}

/**
 * Kath-kuni building: walls of alternating stone and deodar-wood courses, a grey
 * slate roof heavy with snow, a carved wooden balcony on two-storey buildings, and
 * windows glowing warm from inside.
 */
function kathKuni(o: BuildingOpts): { spr: HTMLCanvasElement; ox: number; oy: number } {
  const roofH = Math.round(o.w * 0.34);
  const H = roofH + o.wall + 6;
  const W = o.w + 8;
  const spr = mk(W, H, (c) => {
    const x0 = 4;
    const top = roofH;
    rect(c, 'rgba(40,50,70,.2)', 2, H - 5, W - 4, 5);
    // walls: stone and wood courses
    for (let y = top; y < top + o.wall; y++) {
      const band = Math.floor((y - top) / 4) % 2;
      rect(c, band ? '#8a5c40' : '#a7a19a', x0, y, o.w, 1);
    }
    for (let y = top; y < top + o.wall; y += 4) {
      rect(c, '#6e4a34', x0, y + 3, o.w, 1);
      for (let x = x0 + ((y / 4) % 2 ? 3 : 7); x < x0 + o.w; x += 9) rect(c, '#8f8982', x, y, 1, 3);
    }
    // corner posts
    rect(c, '#5c3d2c', x0, top, 3, o.wall);
    rect(c, '#5c3d2c', x0 + o.w - 3, top, 3, o.wall);
    // plinth with snow banked against it
    rect(c, '#7d7781', x0 - 1, top + o.wall - 4, o.w + 2, 4);
    for (let x = x0 - 2; x < x0 + o.w + 2; x++) rect(c, SNOW, x, top + o.wall - 2 - ((x * 7) % 3 === 0 ? 1 : 0), 1, 3);

    const doorW = 12;
    const doorX = x0 + Math.round(o.w / 2 - doorW / 2);
    const wallBottom = top + o.wall - 3;
    // windows, glowing warm
    const win = (wx: number, wy: number) => {
      rect(c, '#4a3226', wx - 1, wy - 1, 12, 12);
      rect(c, '#ffcf7a', wx, wy, 10, 10);
      rect(c, '#ffe6b0', wx + 1, wy + 1, 3, 3);
      rect(c, '#4a3226', wx + 4, wy, 2, 10);
      rect(c, '#4a3226', wx, wy + 4, 10, 2);
      snowCap(c, wx - 2, wy - 3, 14);
    };
    const lowWinY = wallBottom - 20;
    win(x0 + 7, lowWinY);
    win(x0 + o.w - 17, lowWinY);
    if (o.w >= 80) {
      win(x0 + 22, lowWinY);
      win(x0 + o.w - 32, lowWinY);
    }
    if (o.storeys === 2) {
      const upY = top + 6;
      win(x0 + 7, upY);
      win(x0 + o.w - 17, upY);
      win(doorX + 1, upY);
      // carved balcony
      const by = upY + 14;
      rect(c, '#5c3d2c', x0 + 2, by, o.w - 4, 2);
      for (let x = x0 + 4; x < x0 + o.w - 4; x += 4) rect(c, '#7a5038', x, by + 2, 2, 5);
      rect(c, '#5c3d2c', x0 + 2, by + 7, o.w - 4, 2);
      snowCap(c, x0 + 2, by - 2, o.w - 4);
    }
    // door
    rect(c, '#4a3226', doorX - 1, wallBottom - 19, doorW + 2, 19);
    if (o.door === 'glass') {
      rect(c, '#ffd88f', doorX, wallBottom - 18, doorW, 18);
      rect(c, '#8a5c40', doorX + 5, wallBottom - 18, 2, 18);
    } else {
      rect(c, '#9a6646', doorX, wallBottom - 18, doorW, 18);
      rect(c, '#875838', doorX + 5, wallBottom - 18, 2, 18);
      rect(c, '#f5c542', doorX + doorW - 3, wallBottom - 9, 1, 2);
    }
    rect(c, '#8a5c40', doorX - 3, wallBottom, doorW + 6, 2);
    // sign above the door
    if (o.sign && o.sign !== 'none') {
      const sy = wallBottom - 27;
      rect(c, '#5c3d2c', doorX - 4, sy, doorW + 8, 8);
      rect(c, '#f2dfc0', doorX - 3, sy + 1, doorW + 6, 6);
      const cx = doorX + doorW / 2;
      if (o.sign === 'cup') {
        rect(c, '#b5655a', cx - 3, sy + 3, 5, 3);
        rect(c, '#b5655a', cx + 2, sy + 3, 1, 2);
        rect(c, '#e8e1d6', cx - 2, sy + 1, 1, 1);
        rect(c, '#e8e1d6', cx, sy + 2, 1, 1);
      } else if (o.sign === 'bed') {
        rect(c, '#6f8fd6', cx - 4, sy + 3, 8, 2);
        rect(c, '#ffffff', cx - 4, sy + 2, 3, 1);
        rect(c, '#5c3d2c', cx - 4, sy + 5, 1, 1);
        rect(c, '#5c3d2c', cx + 3, sy + 5, 1, 1);
      } else {
        rect(c, '#d9413e', cx - 4, sy + 2, 3, 4);
        rect(c, '#f5c542', cx - 1, sy + 2, 2, 4);
        rect(c, '#3f7fbf', cx + 1, sy + 2, 3, 4);
      }
    }
    // slate roof
    for (let y = 0; y < roofH; y++) {
      const inset = Math.round((roofH - y) * 0.55);
      const row = Math.floor(y / 3);
      rect(c, row % 2 ? '#6d6a78' : '#7b7887', inset, y + 2, W - inset * 2, 1);
    }
    for (let y = 2; y < roofH + 2; y += 3) {
      const inset = Math.round((roofH - y + 2) * 0.55);
      for (let x = inset + ((y / 3) % 2 ? 2 : 5); x < W - inset; x += 6) rect(c, '#5e5b69', x, y, 1, 2);
    }
    // eaves (carved wooden fringe)
    rect(c, '#5c3d2c', 0, roofH + 1, W, 2);
    for (let x = 1; x < W; x += 3) rect(c, '#7a5038', x, roofH + 3, 1, 2);
    // thick snow on the roof, drifting over the ridge and eaves
    for (let y = 0; y < roofH; y++) {
      const inset = Math.round((roofH - y) * 0.55);
      const depth = y < roofH * 0.7 ? 1 : 0;
      if (depth) {
        rect(c, SNOW, inset, y + 1, W - inset * 2, 1);
        if (y % 4 === 0) rect(c, SNOW_SHADE, inset + 2, y + 1, Math.max(1, W - inset * 2 - 4), 1);
      }
    }
    rect(c, '#ffffff', Math.round(roofH * 0.55), 1, W - Math.round(roofH * 1.1), 2);
    for (let x = 0; x < W; x++) rect(c, SNOW, x, roofH, 1, 1 + ((x * 13) % 5 === 0 ? 2 : 0));
    // icicles along the eaves
    for (let x = 2; x < W - 2; x += 5) rect(c, '#dff1f8', x, roofH + 3, 1, 2 + (x % 3));
    // chimney with snow
    const chx = W - Math.round(W * 0.3);
    rect(c, '#8f8982', chx, 0, 7, Math.round(roofH * 0.45));
    rect(c, '#7d7781', chx + 5, 0, 2, Math.round(roofH * 0.45));
    snowCap(c, chx - 1, 0, 9, 3);
  });
  return { spr, ox: Math.round(W / 2), oy: H - 3 };
}

/** Hadimba-style temple: a stone base under three tiers of wooden roofs and a brass finial. */
function pagodaTemple(): HTMLCanvasElement {
  return mk(72, 112, (c) => {
    rect(c, 'rgba(40,50,70,.22)', 4, 106, 64, 5);
    // stone base and steps
    rect(c, '#9a948c', 10, 78, 52, 28);
    for (let y = 80; y < 106; y += 5) rect(c, '#857f78', 10, y, 52, 1);
    rect(c, '#6e4a34', 28, 86, 16, 20);
    rect(c, '#8a5c40', 30, 88, 12, 18);
    rect(c, '#f5c542', 35, 92, 2, 2);
    rect(c, '#b3ada5', 24, 104, 24, 2);
    // carved wooden facade
    rect(c, '#7a5038', 14, 62, 44, 16);
    for (let x = 16; x < 58; x += 4) rect(c, '#5c3d2c', x, 64, 2, 12);
    rect(c, '#d9413e', 14, 62, 44, 2);
    // three roof tiers, the widest at the bottom
    const tier = (y: number, hw: number, h: number) => {
      for (let i = 0; i < h; i++) {
        const w = Math.round(hw * (0.45 + 0.55 * (i / (h - 1))));
        rect(c, i % 3 === 2 ? '#5e5b69' : '#6d6a78', 36 - w, y + i, w * 2, 1);
      }
      rect(c, '#5c3d2c', 36 - hw, y + h, hw * 2, 2);
      for (let x = 36 - hw + 1; x < 36 + hw; x += 3) rect(c, '#7a5038', x, y + h + 2, 1, 3);
      // snow on the tier
      for (let i = 0; i < h - 2; i++) {
        const w = Math.round(hw * (0.45 + 0.55 * (i / (h - 1))));
        rect(c, SNOW, 36 - w, y + i, w * 2, 1);
        if (i % 3 === 1) rect(c, SNOW_SHADE, 36 - w + 2, y + i, Math.max(1, w * 2 - 4), 1);
      }
      for (let x = 36 - hw; x < 36 + hw; x += 4) rect(c, '#dff1f8', x, y + h + 2, 1, 2);
    };
    tier(46, 34, 14);
    tier(30, 24, 12);
    tier(14, 14, 12);
    // cone and brass finial
    for (let i = 0; i < 10; i++) rect(c, '#6d6a78', 36 - Math.round(i * 0.7), 4 + i, Math.max(1, Math.round(i * 1.4)), 1);
    rect(c, '#e0b440', 35, 0, 2, 6);
    rect(c, '#f5d77a', 35, 0, 1, 2);
    // a string of marigolds at the door
    for (let x = 28; x < 44; x += 2) rect(c, x % 4 ? '#f39c34' : '#f5c542', x, 84 + (Math.abs(x - 36) < 4 ? 1 : 0), 2, 2);
  });
}

/** Winter clothing stall: wooden frame, canvas awning, shawls and caps on display. */
function marketStall(seed: number): HTMLCanvasElement {
  const r = mulberry32(seed);
  const awn = ['#d9413e', '#3f7fbf', '#2e8b6f'][seed % 3];
  return mk(46, 44, (c) => {
    ell(c, 23, 41, 20, 2, SHADOW);
    rect(c, '#6e4a34', 3, 12, 3, 30);
    rect(c, '#6e4a34', 40, 12, 3, 30);
    // awning with stripes, snow on top
    for (let x = 0; x < 46; x++) rect(c, Math.floor(x / 5) % 2 ? awn : '#f2ead8', x, 6, 1, 8);
    for (let x = 0; x < 46; x += 5) rect(c, Math.floor(x / 5) % 2 ? awn : '#f2ead8', x, 14, 4, 2);
    snowCap(c, 0, 3, 46, 4);
    // counter
    rect(c, '#8a5c40', 4, 30, 38, 8);
    rect(c, '#a5704c', 4, 30, 38, 2);
    // hanging shawls (Kullu patterns: bands of colour)
    const shawl = ['#b0304a', '#3f5fa8', '#e0a030', '#6a3d8f', '#2e7d6a'];
    for (let i = 0; i < 5; i++) {
      const x = 7 + i * 7;
      const col = shawl[(i + seed) % shawl.length];
      rect(c, col, x, 17, 5, 12);
      rect(c, '#f2ead8', x, 20, 5, 1);
      rect(c, '#f5c542', x, 25, 5, 1);
    }
    // Himachali caps on the counter
    for (let i = 0; i < 4; i++) {
      const x = 7 + i * 9;
      rect(c, r() < 0.5 ? '#5a8f4e' : '#b0304a', x, 26, 7, 4);
      rect(c, '#f2ead8', x, 29, 7, 1);
    }
  });
}

/** Roadside chai stall: a kettle steaming on a little stove, cups and a sign. */
function chaiStall(): HTMLCanvasElement {
  return mk(36, 40, (c) => {
    ell(c, 18, 37, 15, 2, SHADOW);
    rect(c, '#6e4a34', 2, 10, 2, 28);
    rect(c, '#6e4a34', 32, 10, 2, 28);
    rect(c, '#7b7887', 0, 6, 36, 5);
    snowCap(c, 0, 3, 36, 4);
    rect(c, '#8a5c40', 3, 26, 30, 8);
    rect(c, '#a5704c', 3, 26, 30, 2);
    // stove and kettle
    rect(c, '#3c3a44', 6, 20, 10, 6);
    rect(c, '#f39c34', 8, 24, 6, 1);
    rect(c, '#9aa0aa', 8, 15, 7, 5);
    rect(c, '#c0c6cf', 9, 15, 3, 1);
    rect(c, '#9aa0aa', 15, 16, 2, 1);
    // little glasses of chai
    for (let i = 0; i < 4; i++) {
      rect(c, '#e8e1d6', 19 + i * 3, 22, 2, 4);
      rect(c, '#b5714a', 19 + i * 3, 23, 2, 3);
    }
    // sign
    rect(c, '#f2dfc0', 10, 11, 16, 6);
    rect(c, '#b5655a', 12, 13, 3, 2);
    rect(c, '#b5655a', 17, 13, 7, 1);
    rect(c, '#b5655a', 17, 15, 5, 1);
  });
}

/** Bus shelter with a route board. */
function busShelter(): HTMLCanvasElement {
  return mk(52, 40, (c) => {
    ell(c, 26, 37, 23, 2, SHADOW);
    rect(c, '#7d7781', 3, 8, 3, 30);
    rect(c, '#7d7781', 46, 8, 3, 30);
    rect(c, '#c8d8e2', 6, 12, 40, 18);
    rect(c, '#dfeaf1', 8, 14, 10, 6);
    rect(c, '#3f6fa8', 0, 4, 52, 6);
    snowCap(c, 0, 1, 52, 4);
    rect(c, '#8a5c40', 9, 28, 34, 3);
    rect(c, '#6e4a34', 10, 31, 2, 6);
    rect(c, '#6e4a34', 40, 31, 2, 6);
    // route board
    rect(c, '#f5c542', 20, 14, 14, 9);
    rect(c, '#3c3a44', 22, 16, 10, 1);
    rect(c, '#3c3a44', 22, 18, 7, 1);
    rect(c, '#3c3a44', 22, 20, 9, 1);
  });
}

/** A Volvo coach, side view, snow on the roof. */
function bus(): HTMLCanvasElement {
  return mk(92, 44, (c) => {
    ell(c, 46, 41, 42, 3, SHADOW);
    rect(c, '#eef1f5', 4, 8, 84, 26);
    rect(c, '#3f6fa8', 4, 24, 84, 4);
    rect(c, '#2b4f7e', 4, 28, 84, 2);
    // windows
    for (let x = 10; x < 80; x += 11) {
      rect(c, '#5a7d99', x, 12, 9, 9);
      rect(c, '#8fb1c9', x + 1, 13, 3, 3);
    }
    rect(c, '#5a7d99', 80, 12, 7, 14);
    rect(c, '#2b2a33', 81, 26, 6, 6);
    // headlights, door
    rect(c, '#ffe6a0', 85, 29, 3, 2);
    rect(c, '#c8ced6', 70, 21, 8, 13);
    // wheels
    for (const x of [20, 68]) {
      ell(c, x, 34, 6, 6, '#2b2a33');
      ell(c, x, 34, 3, 3, '#9aa0aa');
    }
    snowCap(c, 6, 5, 80, 4);
    for (let x = 6; x < 86; x += 7) rect(c, '#dff1f8', x, 8, 1, 2);
  });
}

/** Prayer flags strung between two poles, fluttering colours. */
function prayerFlags(): HTMLCanvasElement {
  const cols = ['#3f7fbf', '#f4f4f4', '#d9413e', '#3e9a5a', '#f5c542'];
  return mk(64, 40, (c) => {
    rect(c, '#6e4a34', 2, 6, 2, 34);
    rect(c, '#6e4a34', 60, 2, 2, 38);
    snowCap(c, 1, 4, 4, 3);
    snowCap(c, 59, 0, 4, 3);
    for (let i = 0; i < 14; i++) {
      const t = (i + 0.5) / 14;
      const x = Math.round(4 + t * 56);
      const y = Math.round(8 - t * 4 + Math.sin(t * Math.PI) * 9);
      rect(c, '#b7a98f', x, y, 4, 1);
      rect(c, cols[i % cols.length], x, y + 1, 3, 5);
      rect(c, 'rgba(0,0,0,.08)', x + 2, y + 1, 1, 5);
    }
  });
}

/** Himachal road milestone: white stone with a yellow cap. */
function milestone(): HTMLCanvasElement {
  return mk(14, 20, (c) => {
    ell(c, 7, 18, 6, 1, SHADOW);
    rect(c, '#eceae4', 2, 7, 10, 11);
    rect(c, '#d6d3cc', 10, 7, 2, 11);
    ell(c, 7, 6, 5, 4, '#f2c230');
    rect(c, '#eceae4', 2, 7, 10, 1);
    rect(c, '#3c3a44', 4, 11, 6, 1);
    rect(c, '#3c3a44', 5, 14, 4, 1);
    snowCap(c, 3, 1, 8, 3);
  });
}

/** Wooden signpost with two arrows. */
function signpost(): HTMLCanvasElement {
  return mk(30, 34, (c) => {
    ell(c, 15, 32, 5, 1, SHADOW);
    rect(c, '#6e4a34', 14, 6, 3, 27);
    rect(c, '#a5704c', 3, 8, 22, 6);
    rect(c, '#a5704c', 25, 9, 2, 4);
    rect(c, '#a5704c', 7, 17, 22, 6);
    rect(c, '#a5704c', 5, 18, 2, 4);
    rect(c, '#6e4a34', 6, 10, 14, 1);
    rect(c, '#6e4a34', 10, 19, 14, 1);
    snowCap(c, 3, 6, 22, 3);
    snowCap(c, 7, 15, 22, 3);
  });
}

// ---------------------------------------------------------------- props

function snowman(): HTMLCanvasElement {
  return mk(24, 34, (c) => {
    ell(c, 12, 31, 9, 2, SHADOW);
    ell(c, 12, 24, 9, 7, SNOW_SHADE);
    ell(c, 11, 23, 8, 6, SNOW);
    ell(c, 12, 13, 6, 5, SNOW_SHADE);
    ell(c, 11, 12, 6, 5, SNOW);
    ell(c, 12, 5, 5, 4, SNOW);
    // scarf
    rect(c, '#d9413e', 7, 8, 10, 2);
    rect(c, '#d9413e', 14, 10, 2, 5);
    rect(c, '#f5c542', 14, 12, 2, 1);
    // face and buttons
    rect(c, '#3c3a44', 10, 4, 1, 1);
    rect(c, '#3c3a44', 13, 4, 1, 1);
    rect(c, '#f39c34', 11, 6, 4, 1);
    rect(c, '#3c3a44', 12, 13, 1, 1);
    rect(c, '#3c3a44', 12, 16, 1, 1);
    // stick arms
    rect(c, '#6e4a34', 2, 11, 5, 1);
    rect(c, '#6e4a34', 1, 9, 1, 2);
    rect(c, '#6e4a34', 17, 11, 5, 1);
    rect(c, '#6e4a34', 22, 9, 1, 2);
    // a little woolly cap
    rect(c, '#3f7fbf', 8, 0, 8, 3);
    rect(c, '#f4f4f4', 8, 2, 8, 1);
  });
}

/** Bonfire: crossed logs in a stone ring; the flame itself glows via the lights. */
function bonfire(): HTMLCanvasElement {
  return mk(26, 24, (c) => {
    ell(c, 13, 19, 12, 4, '#8f8a93');
    ell(c, 13, 18, 10, 3, '#3c3238');
    rect(c, '#6e4a34', 5, 15, 16, 3);
    rect(c, '#553a2f', 8, 13, 10, 3);
    rect(c, '#e8622e', 8, 9, 10, 5);
    rect(c, '#f39c34', 9, 6, 8, 6);
    rect(c, '#f5c542', 11, 3, 4, 6);
    rect(c, '#fff1a8', 12, 6, 2, 3);
    for (const [x, y] of [
      [3, 18],
      [6, 21],
      [12, 22],
      [19, 21],
      [23, 18],
    ] as const) {
      rect(c, '#9a948c', x - 1, y - 1, 3, 2);
      rect(c, SNOW, x - 1, y - 2, 3, 1);
    }
  });
}

/** Woodpile under a little roof. */
function woodpile(): HTMLCanvasElement {
  return mk(30, 24, (c) => {
    ell(c, 15, 21, 13, 2, SHADOW);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 5 - (row === 2 ? 1 : 0); i++) {
        const x = 4 + i * 5 + (row % 2) * 2;
        const y = 17 - row * 4;
        ell(c, x + 2, y, 2, 2, '#a5704c');
        rect(c, '#d9a877', x + 2, y, 1, 1);
      }
    }
    snowCap(c, 3, 5, 24, 4);
  });
}

/** Wooden crates of red Kullu apples. */
function appleCrates(): HTMLCanvasElement {
  return mk(28, 20, (c) => {
    ell(c, 14, 18, 12, 2, SHADOW);
    for (const [x, y] of [
      [2, 9],
      [14, 9],
      [8, 2],
    ] as const) {
      rect(c, '#a5704c', x, y + 3, 12, 7);
      rect(c, '#8a5c40', x, y + 6, 12, 1);
      for (let i = 0; i < 5; i++) rect(c, i % 2 ? '#d9413e' : '#b8302e', x + 1 + i * 2, y + 1, 2, 2);
    }
    snowCap(c, 8, 1, 12, 2);
  });
}

function snowRock(seed: number): HTMLCanvasElement {
  const r = mulberry32(seed);
  const w = 16 + Math.floor(r() * 8);
  return mk(w + 4, 16, (c) => {
    ell(c, (w + 4) / 2, 13, w / 2, 2, SHADOW);
    ell(c, (w + 4) / 2, 9, w / 2, 5, '#8a8593');
    ell(c, (w + 4) / 2 - 2, 8, w / 2 - 3, 3, '#a09bab');
    ell(c, (w + 4) / 2 - 1, 5, w / 2 - 2, 2, SNOW);
    rect(c, '#ffffff', Math.round((w + 4) / 2 - 3), 4, 3, 1);
  });
}

/** Solang's woolly yak with a bright saddle blanket and bell. */
function yak(): HTMLCanvasElement {
  return mk(36, 28, (c) => {
    ell(c, 18, 25, 14, 2, SHADOW);
    // legs
    for (const x of [9, 13, 23, 27]) rect(c, '#2e2629', x, 18, 3, 7);
    // shaggy body
    ell(c, 18, 14, 12, 7, '#3d3236');
    for (let x = 7; x < 30; x += 2) rect(c, '#2e2629', x, 18 + (x % 4 === 1 ? 1 : 0), 1, 3);
    ell(c, 17, 11, 9, 4, '#4a3e42');
    // saddle blanket
    rect(c, '#b0304a', 13, 7, 11, 9);
    rect(c, '#f5c542', 13, 9, 11, 1);
    rect(c, '#3f7fbf', 13, 12, 11, 2);
    rect(c, '#f5c542', 13, 15, 11, 1);
    // head with horns and a bell
    ell(c, 30, 13, 4, 4, '#3d3236');
    rect(c, '#e8e1d6', 28, 7, 2, 3);
    rect(c, '#e8e1d6', 33, 7, 2, 3);
    rect(c, '#e8e1d6', 27, 6, 1, 2);
    rect(c, '#e8e1d6', 35, 6, 1, 2);
    rect(c, '#e8e1d6', 31, 13, 1, 1);
    rect(c, '#e0b440', 30, 18, 3, 3);
    // snow on the back
    rect(c, SNOW, 9, 7, 5, 1);
    rect(c, SNOW, 24, 8, 4, 1);
  });
}

/** Ropeway station with a gondola waiting in the bay. */
function ropewayStation(): HTMLCanvasElement {
  return mk(76, 70, (c) => {
    rect(c, 'rgba(40,50,70,.2)', 2, 64, 72, 5);
    rect(c, '#b9bec7', 6, 30, 64, 36);
    rect(c, '#a2a8b2', 6, 30, 64, 3);
    rect(c, '#3c3a44', 18, 40, 40, 26);
    // gondola
    rect(c, '#7d7781', 37, 22, 2, 18);
    rect(c, '#d9413e', 27, 40, 22, 16);
    rect(c, '#b8302e', 27, 52, 22, 4);
    rect(c, '#bfe3f2', 29, 43, 8, 7);
    rect(c, '#bfe3f2', 39, 43, 8, 7);
    // roof
    rect(c, '#5e5b69', 0, 22, 76, 9);
    snowCap(c, 0, 18, 76, 5);
    // wheel house on top
    rect(c, '#7d7781', 26, 6, 24, 14);
    ell(c, 38, 12, 6, 6, '#3c3a44');
    ell(c, 38, 12, 3, 3, '#9aa0aa');
    snowCap(c, 25, 3, 26, 4);
    // cable heading up the mountain
    c.fillStyle = '#3c3a44';
    for (let i = 0; i < 40; i++) c.fillRect(38 + i, 12 - Math.round(i * 0.3), 1, 1);
  });
}

function ropewayPylon(): HTMLCanvasElement {
  return mk(24, 72, (c) => {
    ell(c, 12, 69, 8, 2, SHADOW);
    rect(c, '#7d7781', 10, 10, 4, 60);
    rect(c, '#6a6574', 12, 10, 2, 60);
    for (let y = 16; y < 66; y += 10) {
      rect(c, '#7d7781', 7, y, 10, 1);
    }
    rect(c, '#5e5b69', 2, 6, 20, 4);
    snowCap(c, 2, 3, 20, 3);
    // a gondola gliding past
    rect(c, '#3c3a44', 18, 9, 1, 12);
    rect(c, '#3f7fbf', 13, 21, 11, 9);
    rect(c, '#bfe3f2', 15, 23, 3, 4);
    rect(c, '#bfe3f2', 19, 23, 3, 4);
  });
}

function skiRack(): HTMLCanvasElement {
  return mk(30, 30, (c) => {
    ell(c, 15, 28, 13, 2, SHADOW);
    rect(c, '#6e4a34', 2, 14, 26, 3);
    rect(c, '#6e4a34', 3, 17, 2, 11);
    rect(c, '#6e4a34', 25, 17, 2, 11);
    const cols = ['#d9413e', '#3f7fbf', '#f5c542', '#2e8b6f', '#6a3d8f'];
    for (let i = 0; i < 5; i++) {
      rect(c, cols[i], 5 + i * 4, 2, 2, 26);
      rect(c, '#f4f4f4', 5 + i * 4, 2, 2, 2);
    }
    snowCap(c, 2, 12, 26, 3);
  });
}

function sled(): HTMLCanvasElement {
  return mk(22, 12, (c) => {
    ell(c, 11, 10, 9, 1, SHADOW);
    rect(c, '#b8302e', 3, 3, 15, 4);
    rect(c, '#d9413e', 3, 3, 15, 1);
    rect(c, '#6e4a34', 2, 8, 17, 1);
    rect(c, '#6e4a34', 18, 6, 2, 2);
    rect(c, '#6e4a34', 5, 7, 1, 1);
    rect(c, '#6e4a34', 15, 7, 1, 1);
  });
}

function snowTubes(): HTMLCanvasElement {
  return mk(26, 22, (c) => {
    ell(c, 13, 20, 11, 2, SHADOW);
    for (const [y, col] of [
      [16, '#f39c34'],
      [12, '#3f7fbf'],
      [8, '#d9413e'],
    ] as const) {
      ell(c, 13, y, 10, 3, col);
      ell(c, 13, y, 4, 1, '#3c3a44');
    }
    snowCap(c, 5, 4, 16, 3);
  });
}

/** Iron street lantern with a little heart in the glass (Mall Road). */
function lantern(): HTMLCanvasElement {
  return mk(10, 30, (c) => {
    ell(c, 5, 28, 3, 1, SHADOW);
    rect(c, '#3c3a44', 4, 8, 2, 20);
    rect(c, '#3c3a44', 1, 6, 8, 2);
    rect(c, '#ffcf7a', 2, 0, 6, 6);
    rect(c, '#3c3a44', 2, 0, 6, 1);
    snowCap(c, 1, -1, 8, 2);
    pxHeart(c, 5, 3, '#ff9ebb');
  });
}

/**
 * The Himachal welcome sign at the snowline: a carved deodar board under a little
 * slate roof, painted with snowy peaks and a rising sun, hung with a marigold garland.
 */
function welcomeSign(): HTMLCanvasElement {
  return mk(60, 46, (c) => {
    ell(c, 30, 44, 26, 2, SHADOW);
    // posts on stone footings
    for (const x of [8, 49]) {
      rect(c, '#7d7781', x - 2, 39, 7, 5);
      rect(c, '#5c3d2c', x, 12, 3, 30);
      rect(c, '#46302a', x + 2, 12, 1, 30);
    }
    // board with a carved frame
    rect(c, '#5c3d2c', 4, 14, 52, 22);
    rect(c, '#a5704c', 6, 16, 48, 18);
    rect(c, '#8a5c40', 6, 33, 48, 1);
    // painted scene: sky, sun, two snowy peaks
    rect(c, '#9fd0ec', 9, 18, 42, 13);
    ell(c, 40, 23, 3, 3, '#ffd36b');
    const peak = (cx: number, base: number, hw: number, top: number, rock: string) => {
      for (let y = top; y <= base; y++) {
        const w = Math.round(((y - top) / (base - top)) * hw);
        rect(c, rock, cx - w, y, w * 2 + 1, 1);
        if (y < top + (base - top) * 0.45) rect(c, '#ffffff', cx - w, y, w * 2 + 1, 1);
      }
    };
    peak(23, 30, 12, 19, '#7d8aa6');
    peak(34, 30, 9, 22, '#6a7690');
    rect(c, '#eef3f9', 9, 29, 42, 2);
    // a tiny pink heart in the corner: Two Souls was here
    pxHeart(c, 13, 22, '#ff9ebb');
    // slate roof with snow
    rect(c, '#5d6172', 1, 9, 58, 5);
    rect(c, '#4a4e5e', 1, 13, 58, 1);
    for (let x = 3; x < 58; x += 5) rect(c, '#6d7183', x, 10, 3, 2);
    snowCap(c, 0, 6, 60, 4);
    for (let x = 4; x < 58; x += 6) rect(c, '#dff1f8', x, 14, 1, 2 + (x % 4 === 0 ? 1 : 0));
    // marigold garland along the bottom of the board
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const x = Math.round(6 + t * 48);
      const y = Math.round(35 + Math.sin(t * Math.PI) * 3);
      rect(c, i % 2 ? '#f39c34' : '#f5c542', x - 1, y, 3, 2);
    }
  });
}

/** Gate post at the snowline: carved deodar on a stone plinth, a slate cap and a brass lantern. */
function gatePost(): HTMLCanvasElement {
  return mk(16, 44, (c) => {
    ell(c, 8, 42, 7, 2, SHADOW);
    rect(c, '#8f8a93', 2, 34, 12, 8);
    rect(c, '#7d7781', 2, 40, 12, 2);
    rect(c, '#a7a19a', 3, 35, 4, 2);
    rect(c, '#5c3d2c', 5, 10, 6, 25);
    rect(c, '#46302a', 9, 10, 2, 25);
    for (let y = 14; y < 34; y += 6) rect(c, '#7a5038', 5, y, 6, 1);
    // slate cap
    rect(c, '#5d6172', 1, 6, 14, 4);
    rect(c, '#4a4e5e', 1, 9, 14, 1);
    snowCap(c, 0, 3, 16, 4);
    // brass lantern on a bracket
    rect(c, '#3c3a44', 11, 14, 4, 1);
    rect(c, '#3c3a44', 13, 15, 1, 2);
    rect(c, '#b5893a', 11, 17, 5, 1);
    rect(c, '#ffcf7a', 12, 18, 3, 4);
    rect(c, '#b5893a', 11, 22, 5, 1);
  });
}

/** Registers every `hp.*` sprite. Call once at boot, before the maps are built. */
export function registerHimachalSprites(): void {
  [11, 23, 37].forEach((seed, i) => registerSprite(`hp.deodar.${i}`, { spr: deodar(seed), ox: 20, oy: 67 }));
  [5, 9].forEach((seed, i) => registerSprite(`hp.pine.${i}`, { spr: snowPine(seed), ox: 14, oy: 43 }));
  [3, 8, 13].forEach((seed, i) => registerSprite(`hp.apple.${i}`, { spr: appleTree(seed), ox: 17, oy: 35 }));
  registerSprite('hp.cafe', kathKuni({ w: 64, wall: 40, sign: 'cup', door: 'glass' }));
  registerSprite('hp.house', kathKuni({ w: 56, wall: 38, sign: 'none' }));
  registerSprite('hp.homestay', kathKuni({ w: 72, wall: 56, storeys: 2, sign: 'bed' }));
  registerSprite('hp.hotel', kathKuni({ w: 88, wall: 58, storeys: 2, sign: 'bed', door: 'glass' }));
  registerSprite('hp.shop', kathKuni({ w: 60, wall: 40, sign: 'shawl', door: 'glass' }));
  registerSprite('hp.temple', { spr: pagodaTemple(), ox: 36, oy: 106 });
  [1, 2, 3].forEach((seed, i) => registerSprite(`hp.stall.${i}`, { spr: marketStall(seed), ox: 23, oy: 41 }));
  registerSprite('hp.chai', { spr: chaiStall(), ox: 18, oy: 37 });
  registerSprite('hp.busstop', { spr: busShelter(), ox: 26, oy: 37 });
  registerSprite('hp.bus', { spr: bus(), ox: 46, oy: 41 });
  registerSprite('hp.flags', { spr: prayerFlags(), ox: 32, oy: 39 });
  registerSprite('hp.milestone', { spr: milestone(), ox: 7, oy: 18 });
  registerSprite('hp.signpost', { spr: signpost(), ox: 15, oy: 32 });
  registerSprite('hp.snowman', { spr: snowman(), ox: 12, oy: 31 });
  registerSprite('hp.bonfire', { spr: bonfire(), ox: 13, oy: 19 });
  registerSprite('hp.woodpile', { spr: woodpile(), ox: 15, oy: 21 });
  registerSprite('hp.apples', { spr: appleCrates(), ox: 14, oy: 18 });
  [4, 7, 12].forEach((seed, i) => {
    const spr = snowRock(seed);
    registerSprite(`hp.rock.${i}`, { spr, ox: Math.round(spr.width / 2), oy: 13 });
  });
  registerSprite('hp.yak', { spr: yak(), ox: 18, oy: 25 });
  registerSprite('hp.ropeway', { spr: ropewayStation(), ox: 38, oy: 66 });
  registerSprite('hp.pylon', { spr: ropewayPylon(), ox: 12, oy: 69 });
  registerSprite('hp.skis', { spr: skiRack(), ox: 15, oy: 28 });
  registerSprite('hp.sled', { spr: sled(), ox: 11, oy: 10 });
  registerSprite('hp.tubes', { spr: snowTubes(), ox: 13, oy: 20 });
  registerSprite('hp.lantern', { spr: lantern(), ox: 5, oy: 28 });
  registerSprite('hp.welcome', { spr: welcomeSign(), ox: 30, oy: 43 });
  registerSprite('hp.gatepost', { spr: gatePost(), ox: 8, oy: 41 });
  registerHimachalInteriorSprites();
}
