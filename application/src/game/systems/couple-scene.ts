import type { QuiltTheme } from '@shared/content';
import { cafeItem, drawCafeItem, isCafeItem } from '../features/cafe';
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
 * The patchwork quilt of a bed (spot = pillow line). `under` are the players in it:
 * their bodies make soft bumps, and a cuddle drapes an arm across.
 */
export function drawBedQuilt(
  c: CanvasRenderingContext2D,
  spot: CoupleSpot,
  theme: QuiltTheme,
  under: readonly Player[],
): void {
  const q = QUILTS[theme];
  const x0 = Math.round(spot.x) - 19;
  const y0 = Math.round(spot.y) + 3;
  const W = 38;
  const H = 26;
  const F = (col: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  F(q.dark, x0, y0 + 2, W, H - 2);
  F(q.main, x0, y0 + 2, W, H - 4);
  for (let gy = 0; gy < 3; gy++) {
    for (let gx = 0; gx < 5; gx++) {
      if ((gx + gy) % 2) F(q.light, x0 + 2 + gx * 7, y0 + 6 + gy * 6, 6, 5);
      else if ((gx * 3 + gy) % 4 === 0) F(q.patch, x0 + 2 + gx * 7, y0 + 6 + gy * 6, 6, 5);
    }
  }
  // stitching and the folded-down sheet
  c.fillStyle = 'rgba(255,255,255,.35)';
  for (let x = x0 + 2; x < x0 + W - 2; x += 3) c.fillRect(x, y0 + 5, 1, 1);
  F('#fbf6ee', x0, y0, W, 3);
  F('#e8ddd0', x0, y0 + 3, W, 1);
  // bodies under the quilt
  for (const p of under) {
    const bx = Math.round(p.x);
    c.fillStyle = 'rgba(255,255,255,.18)';
    c.fillRect(bx - 4, y0 + 5, 2, 18);
    c.fillStyle = 'rgba(0,0,0,.08)';
    c.fillRect(bx + 4, y0 + 5, 1, 18);
  }
  if (under.length === 2 && under.every((p) => p.pose === 'bedcuddle')) {
    const [a, b] = under[0].x <= under[1].x ? under : [under[1], under[0]];
    const P = paletteFor(a.role, a.wearing());
    F(P.top, Math.round(a.x) - 1, y0 + 4, Math.round(b.x - a.x) + 1, 3);
    F(P.skin, Math.round(b.x) - 1, y0 + 4, 3, 3);
  }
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
  F(paletteFor(l.role).skin, Math.round(l.x) + 3, y - 9, 2, 2);
  F(paletteFor(r.role).skin, Math.round(r.x) - 5, y - 9, 2, 2);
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
        // hands on the shoulders
        F(RP.skin, x - 6, y - 15 + bob, 2, 2);
        F(RP.skin, x + 4, y - 15 + bob, 2, 2);
      }
    }
    // legs wrapped round the carrier
    if (side) {
      const fwd = dir === 'left' ? -1 : 1;
      F(leg, x + fwd * 2 - 1, y - 10 + bob, 4, 2);
      F(leg, x + fwd * 4, y - 9 + bob, 2, 4);
      F(RP.shoe, x + fwd * 4, y - 5 + bob, 2, 1);
    } else {
      F(leg, x - 9, y - 11 + bob, 3, 5);
      F(leg, x + 6, y - 11 + bob, 3, 5);
      F(RP.shoe, x - 9, y - 6 + bob, 3, 2);
      F(RP.shoe, x + 6, y - 6 + bob, 3, 2);
    }
    return;
  }
  // In arms: the rider is drawn turned on their side, across the carrier's arms.
  const headLeft = dir === 'right';
  const drawRider = () => {
    c.save();
    c.translate(headLeft ? x + 11 : x - 11, y - 13);
    c.rotate(headLeft ? -Math.PI / 2 : Math.PI / 2);
    drawChar(c, 0, 0, rider.role, { ...rs, pose: 'cradled', dir: 'down', moving: false, shadow: false, z: 0 });
    c.restore();
  };
  if (back) {
    drawRider();
    drawChar(c, carrier.x, carrier.y, carrier.role, { ...cs, pose: 'liftcarry' });
  } else {
    drawChar(c, carrier.x, carrier.y, carrier.role, { ...cs, pose: 'liftcarry' });
    drawRider();
  }
}
