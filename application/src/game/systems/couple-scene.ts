import type { QuiltTheme } from '@shared/content';
import { cafeItem, drawCafeItem, isCafeItem } from '../features/cafe';
import { drawFunFigures, FUN_FRAMES_PER_S } from '../char-hd';
import { drawChar, paletteFor, type Player } from '../player';
import type { CoupleSpot } from '../world';

/**
 * Drawing for couple scenes: the quilt over a bed (whoever lies in it is tucked in),
 * a blanket shared on a bench or by a fire, cups on a café table, one partner
 * carrying the other, and orders carried in hand.
 */

const QUILTS: Record<QuiltTheme, { main: string; light: string; dark: string; patch: string }> = {
  rose: { main: '#e07a8f', light: '#f4a7b6', dark: '#c45a72', patch: '#f6d36b' },
  pine: { main: '#4f8a6e', light: '#79b294', dark: '#3a6b53', patch: '#e8b04a' },
  sky: { main: '#5f8fc4', light: '#8fb7e2', dark: '#46719f', patch: '#f4ece2' },
  honey: { main: '#e3a64a', light: '#f2c97a', dark: '#c4862e', patch: '#c8455a' },
};

/** Lying players are drawn just after their bed (Player.sortY); the quilt goes on top of them. */
export const QUILT_SORT_DY = 34;

/**
 * The patchwork quilt of a bed (spot = pillow line), sized to the bed's footprint.
 * `under` are the players in it: their bodies make soft bumps, a cuddle drapes an arm
 * across, and having fun ('bedfun') rocks the quilt up and down over both of them.
 */
export function drawBedQuilt(
  c: CanvasRenderingContext2D,
  spot: CoupleSpot,
  theme: QuiltTheme,
  under: readonly Player[],
  tn: number,
): void {
  const q = QUILTS[theme];
  const foot = spot.foot;
  const W = foot ? foot.w - 6 : 38;
  const x0 = foot ? Math.round(foot.x) + 3 : Math.round(spot.x) - 19;
  const y0 = Math.round(spot.y) + 3;
  const H = foot ? Math.round(foot.y + foot.h) - y0 - 4 : 26;
  const F = (col: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  const cols = Math.floor((W - 2) / 7);
  const rows = Math.floor((H - 6) / 6);
  const patches = (yTop: number, xFrom: number, xTo: number) => {
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const px = x0 + 2 + gx * 7;
        if (px < xFrom || px + 6 > xTo) continue;
        if ((gx + gy) % 2) F(q.light, px, yTop + gy * 6, 6, 5);
        else if ((gx * 3 + gy) % 4 === 0) F(q.patch, px, yTop + gy * 6, 6, 5);
      }
    }
  };
  F(q.dark, x0, y0 + 2, W, H - 2);
  F(q.main, x0, y0 + 2, W, H - 4);
  patches(y0 + 6, x0, x0 + W);
  // stitching and the folded-down sheet
  c.fillStyle = 'rgba(255,255,255,.35)';
  for (let x = x0 + 2; x < x0 + W - 2; x += 3) c.fillRect(x, y0 + 5, 1, 1);
  F('#fbf6ee', x0, y0, W, 3);
  F('#e8ddd0', x0, y0 + 3, W, 1);
  // bodies under the quilt
  for (const p of under) {
    const bx = Math.round(p.x);
    c.fillStyle = 'rgba(255,255,255,.18)';
    c.fillRect(bx - 4, y0 + 5, 2, H - 8);
    c.fillStyle = 'rgba(0,0,0,.08)';
    c.fillRect(bx + 4, y0 + 5, 1, H - 8);
  }
  if (under.length !== 2) return;
  const [a, b] = under[0].x <= under[1].x ? under : [under[1], under[0]];
  if (under.every((p) => p.pose === 'bedfun')) {
    // Rocking together under the quilt: it bulges over both bodies, rising and falling
    // in time with their heads (char-hd.ts, same frames).
    const k = Math.floor(((tn - under[0].poseStart) / 1000) * FUN_FRAMES_PER_S) % 4;
    const lift = [0, 2, 3, 2][(k + 4) % 4];
    const hx0 = Math.max(x0, Math.round(a.x) - 8);
    const hx1 = Math.min(x0 + W, Math.round(b.x) + 8);
    const top = y0 + 4 - lift;
    const hh = Math.round(H * 0.55) + lift;
    F(q.dark, hx0, top + 1, hx1 - hx0, hh);
    F(q.main, hx0 + 1, top, hx1 - hx0 - 2, hh - 1);
    patches(top + 2, hx0 + 1, hx1 - 1);
    F(q.light, hx0 + 2, top, hx1 - hx0 - 4, 1);
    // The sheet's fold rides up with it.
    F('#fbf6ee', hx0 + 1, top - 3, hx1 - hx0 - 2, 3);
    F('#e8ddd0', hx0 + 1, top, hx1 - hx0 - 2, 1);
    // A soft shadow where the bulge meets the rest of the quilt.
    c.fillStyle = 'rgba(0,0,0,.12)';
    c.fillRect(hx0 + 1, top + hh, hx1 - hx0 - 2, 1);
    if (lift === 3) {
      // Little wiggle marks at the sides on each rise.
      c.fillStyle = 'rgba(255,255,255,.85)';
      c.fillRect(hx0 - 3, top + 2, 1, 2);
      c.fillRect(hx0 - 5, top + 5, 1, 2);
      c.fillRect(hx1 + 2, top + 2, 1, 2);
      c.fillRect(hx1 + 4, top + 5, 1, 2);
    }
    return;
  }
  if (under.every((p) => p.pose === 'bedcuddle')) {
    const P = paletteFor(a.role, a.wearing());
    F(P.top, Math.round(a.x) - 1, y0 + 4, Math.round(b.x - a.x) + 1, 3);
    F(P.skin, Math.round(b.x) - 1, y0 + 4, 3, 3);
  }
}

/**
 * 'Fun' positions 2-4 (switched with 1-4): the two drawn together (char-hd.ts
 * drawFunFigures), under the quilt, which covers them to the waist or the shoulders and
 * rises and falls with them. Nothing but heads, shoulders and nightwear shows.
 */
export function drawFunScene(
  c: CanvasRenderingContext2D,
  spot: CoupleSpot,
  theme: QuiltTheme,
  under: readonly Player[],
  pos: 2 | 3 | 4,
  tn: number,
  adult: boolean,
): void {
  const him = under.find((p) => p.role === 'male');
  const her = under.find((p) => p.role === 'female');
  if (!him || !her) return;
  const q = QUILTS[theme];
  const foot = spot.foot;
  const W = foot ? foot.w - 6 : 38;
  const x0 = foot ? Math.round(foot.x) + 3 : Math.round(spot.x) - 19;
  const base = Math.round(spot.y) + 3;
  const bottom = foot ? Math.round(foot.y + foot.h) - 4 : base + 26;
  const pt = (tn - him.poseStart) / 1000;
  const k = (Math.floor(pt * (pos === 3 ? 2.4 : FUN_FRAMES_PER_S)) % 4 + 4) % 4;
  drawFunFigures(c, Math.round(spot.x), Math.round(spot.y), {
    pos,
    frame: k,
    adult,
    him: { role: 'male', outfit: him.wearing(), pal: paletteFor('male', him.wearing()) },
    her: { role: 'female', outfit: her.wearing(), pal: paletteFor('female', her.wearing()) },
    himLeft: him.x <= her.x,
  });
  // Where the quilt starts: their chests (2), their laps (3), their shoulders (4).
  const top = pos === 2 ? base + 1 : pos === 3 ? base + 3 : base - 3;
  quiltBlock(c, q, x0, top, W, bottom - top);
  if (pos === 3) return;
  // A bulge rising and falling with them: over both (2), over her on his lap (4).
  const lift = pos === 2 ? [0, 2, 3, 2][k] : [0, 1, 2, 1][k];
  const herLeft = her.x < him.x;
  const cx = pos === 2 ? Math.round(spot.x) : Math.round(spot.x) + (herLeft ? -4 : 4);
  const hw = pos === 2 ? 16 : 10;
  const hx0 = Math.max(x0, cx - hw);
  const hx1 = Math.min(x0 + W, cx + hw);
  const ht = top + 2 - lift;
  const F = (col: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  F(q.dark, hx0, ht + 1, hx1 - hx0, 9 + lift);
  F(q.main, hx0 + 1, ht, hx1 - hx0 - 2, 8 + lift);
  F(q.light, hx0 + 2, ht, hx1 - hx0 - 4, 1);
  F('#fbf6ee', hx0 + 1, ht - 2, hx1 - hx0 - 2, 2);
  c.fillStyle = 'rgba(0,0,0,.12)';
  c.fillRect(hx0 + 1, ht + 9 + lift, hx1 - hx0 - 2, 1);
}

/** A rectangle of patchwork quilt with its folded-down sheet along the top. */
function quiltBlock(
  c: CanvasRenderingContext2D,
  q: (typeof QUILTS)[QuiltTheme],
  x0: number,
  y0: number,
  W: number,
  H: number,
): void {
  const F = (col: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  F(q.dark, x0, y0 + 2, W, H - 2);
  F(q.main, x0, y0 + 2, W, H - 4);
  const cols = Math.floor((W - 2) / 7);
  const rows = Math.floor((H - 6) / 6);
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      if ((gx + gy) % 2) F(q.light, x0 + 2 + gx * 7, y0 + 6 + gy * 6, 6, 5);
      else if ((gx * 3 + gy) % 4 === 0) F(q.patch, x0 + 2 + gx * 7, y0 + 6 + gy * 6, 6, 5);
    }
  }
  c.fillStyle = 'rgba(255,255,255,.35)';
  for (let x = x0 + 2; x < x0 + W - 2; x += 3) c.fillRect(x, y0 + 5, 1, 1);
  F('#fbf6ee', x0, y0, W, 3);
  F('#e8ddd0', x0, y0 + 3, W, 1);
}

/** A Kullu shawl around two players sitting side by side. */
export function drawSharedBlanket(c: CanvasRenderingContext2D, a: Player, b: Player): void {
  const [l, r] = a.x <= b.x ? [a, b] : [b, a];
  const x0 = Math.round(l.x) - 8;
  const x1 = Math.round(r.x) + 8;
  const y = Math.round(Math.max(l.y, r.y));
  const F = (col: string, x: number, yy: number, w: number, h: number) => {
    c.fillStyle = col;
    c.fillRect(x, yy, w, h);
  };
  F('#8f302e', x0, y - 11, x1 - x0, 10);
  F('#b8433f', x0 + 1, y - 12, x1 - x0 - 2, 10);
  // shoulders
  F('#b8433f', Math.round(l.x) - 6, y - 14, 12, 3);
  F('#b8433f', Math.round(r.x) - 6, y - 14, 12, 3);
  // woven bands
  F('#e8b04a', x0 + 1, y - 9, x1 - x0 - 2, 1);
  F('#f4ece2', x0 + 1, y - 6, x1 - x0 - 2, 1);
  F('#e8b04a', x0 + 1, y - 4, x1 - x0 - 2, 1);
  for (let x = x0 + 3; x < x1 - 3; x += 4) F('#3f7fbf', x, y - 7, 2, 1);
  // fringe
  c.fillStyle = '#f4ece2';
  for (let x = x0 + 1; x < x1 - 1; x += 2) c.fillRect(x, y - 1, 1, 2);
  // hands holding it closed
  F(paletteFor(l.role).skin, Math.round(l.x) + 3, y - 9.5, 2, 1.5);
  F(paletteFor(r.role).skin, Math.round(r.x) - 5, y - 9.5, 2, 1.5);
}

/** Each player's order on the café table, on their side (chai when they ordered nothing). */
export function drawTableCups(c: CanvasRenderingContext2D, spot: CoupleSpot, players: readonly Player[], tn: number): void {
  for (const p of players) {
    const side = p.x < spot.x ? -1 : 1;
    const item = p.held && isCafeItem(p.held) ? cafeItem(p.held).id : 'chai';
    drawCafeItem(c, item, spot.x + side * 7, spot.y - 7, tn);
  }
}

/** An order carried in hand, beside the character. */
export function drawHeld(c: CanvasRenderingContext2D, p: Player, tn: number): void {
  if (!p.held || p.dir === 'up' || (p.pose && p.pose !== 'throw' && p.pose !== 'wave')) return;
  const dx = p.dir === 'left' ? -8 : p.dir === 'right' ? 8 : 7;
  drawCafeItem(c, p.held, p.x + dx, p.y - 7 - p.z, tn);
}

/** A shoe sole: the shoe colour, darker. */
function shade(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const d = (v: number) => Math.round(v * 0.7);
  return `rgb(${d((n >> 16) & 255)},${d((n >> 8) & 255)},${d(n & 255)})`;
}

/**
 * One partner carrying the other. Piggyback: the rider peeks over the carrier's
 * shoulder, legs at the carrier's sides. In arms: the rider lies across them.
 */
export function drawCarry(
  c: CanvasRenderingContext2D,
  carrier: Player,
  rider: Player,
  kind: 'piggyback' | 'arms',
  tn: number,
): void {
  const cs = carrier.charState(tn);
  const rs = rider.charState(tn);
  const dir = carrier.dir;
  const side = dir === 'left' || dir === 'right';
  const back = dir === 'up';
  const x = Math.round(carrier.x);
  const y = Math.round(carrier.y - carrier.z);
  const RP = paletteFor(rider.role, rider.wearing());
  const leg = rider.role === 'female' ? RP.leg : RP.bot;
  const F = (col: string, xx: number, yy: number, w: number, h: number) => {
    c.fillStyle = col;
    c.fillRect(xx, yy, w, h);
  };
  if (kind === 'piggyback') {
    const riderState = { ...rs, pose: 'ride' as const, dir, face: null, moving: false, shadow: false, z: 0 };
    const bx = x + (side ? (dir === 'left' ? 4 : -4) : 0);
    const bob = cs.moving && Math.floor(cs.t * 7.5) % 2 ? -1 : 0;
    if (back) {
      drawChar(c, carrier.x, carrier.y, carrier.role, { ...cs, pose: 'carry' });
      drawChar(c, bx, y - 7 + bob, rider.role, riderState);
    } else {
      drawChar(c, bx, y - 8 + bob, rider.role, riderState);
      drawChar(c, carrier.x, carrier.y, carrier.role, { ...cs, pose: 'carry' });
      if (!side) {
        // Hands on the carrier's shoulders.
        F(RP.skin, x - 7, y - 14 + bob, 1.5, 1.5);
        F(RP.skin, x + 5.5, y - 14 + bob, 1.5, 1.5);
        F(RP.skinD, x - 7, y - 13 + bob, 1.5, 0.5);
        F(RP.skinD, x + 5.5, y - 13 + bob, 1.5, 0.5);
      }
    }
    // Legs wrapped round the carrier (half-pixel detail, like the characters).
    const legD = rider.role === 'female' ? RP.legD : RP.botD;
    if (side) {
      const fwd = dir === 'left' ? -1 : 1;
      const kx = x + fwd * 3.5;
      F(leg, Math.min(x, kx) - 0.5, y - 10.5 + bob, Math.abs(kx - x) + 1, 2);
      F(legD, Math.min(x, kx) - 0.5, y - 9 + bob, Math.abs(kx - x) + 1, 0.5);
      F(leg, kx - 1, y - 9.5 + bob, 2, 4);
      F(legD, kx + (fwd > 0 ? 0.5 : -1), y - 9.5 + bob, 0.5, 4);
      F(RP.shoe, kx - 1.5, y - 5.5 + bob, 3, 1.5);
    } else {
      for (const lx of [x - 9, x + 6.5]) {
        F(leg, lx, y - 11.5 + bob, 2.5, 5);
        F(legD, lx + 2, y - 11 + bob, 0.5, 4.5);
        F(RP.shoe, lx - 0.5, y - 6.5 + bob, 3.5, 2);
        F(shade(RP.shoe), lx - 0.5, y - 5 + bob, 3.5, 0.5);
      }
    }
    return;
  }
  // In arms, the bridal carry: the rider lies across the carrier's arms (back over one,
  // knees over the other), drawn from the carrier's feet (char-hd.ts paintCarried).
  const view = side ? 'side' : back ? 'back' : 'front';
  // Legs toward the carrier's right hand seen from the front; the same side from behind
  // is the other side of the screen; from the side, forward.
  const legsTo: 'left' | 'right' = side ? (dir === 'right' ? 'right' : 'left') : back ? 'right' : 'left';
  const fwd = legsTo === 'left' ? -1 : 1;
  const bob = cs.moving && Math.floor(cs.t * 7.5) % 2 ? -0.5 : 0;
  const CP = paletteFor(carrier.role, carrier.wearing());
  const drawRider = () =>
    drawChar(c, x, y + bob, rider.role, {
      ...rs,
      pose: 'cradled',
      dir: legsTo,
      carryView: view,
      face: null,
      moving: false,
      shadow: false,
      z: 0,
    });
  const drawCarrier = () => drawChar(c, carrier.x, carrier.y, carrier.role, { ...cs, pose: 'liftcarry' });
  if (back) {
    // From behind the carrier is in front: the rider's head and legs show either side.
    drawRider();
    drawCarrier();
    return;
  }
  drawCarrier();
  drawRider();
  // The carrier's hands holding them: under the knees and under the back.
  const hand = (hx: number, hy: number) => {
    F(CP.skin, hx - 0.75, hy + bob, 1.5, 1.5);
    F(CP.skinD, hx - 0.75, hy + 1 + bob, 1.5, 0.5);
  };
  if (side) {
    hand(x + fwd * 7, y - 5.5);
  } else {
    hand(x + fwd * 8, y - 7);
    hand(x - fwd * 4.5, y - 6.5);
  }
}
