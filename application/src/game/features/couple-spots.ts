import { AWAY_FACING_POSES, COUPLE_ANCHOR_REACH, type CoupleAnchor, LYING_POSES, sameSpace, mapIdAt } from '@shared/content';
import type { Pose } from '@shared/events';
import type { Player } from '../player';
import { type CoupleSpot, rectDist, World } from '../world';

/**
 * Couple spots (beds, bonfires, hearths, café tables, benches) and where the two
 * players go at each: their seats depend on the spot and on the pose (warming hands
 * means facing the fire; sharing a blanket means sitting side by side).
 */

export interface Seat {
  x: number;
  y: number;
}

/** What each kind of spot is called in messages ("Find a bed first"). */
export const SPOT_NAMES: Record<CoupleAnchor, string> = {
  bed: 'a bed',
  bonfire: 'a bonfire',
  bench: 'a bench',
  table: 'a café table',
  hearth: 'a fireplace',
};

/** Poses taken alone at a spot with E (see interactions.ts, type 'seat'). */
export const SOLO_SEAT_POSE: Partial<Record<CoupleAnchor, Pose>> = {
  bed: 'sleep',
  table: 'cafesit',
  hearth: 'warmhands',
};

let benchSpots: CoupleSpot[] | null = null;
let benchCount = -1;

/** Every couple spot, benches included. */
export function allSpots(): readonly CoupleSpot[] {
  if (!benchSpots || benchCount !== World.benches.length) {
    benchCount = World.benches.length;
    benchSpots = World.benches.map((b) => ({ kind: 'bench' as const, x: b.x, y: b.y, bench: b }));
  }
  return [...World.spots, ...benchSpots];
}

/**
 * How far (x, y) is from a spot, px. A bed counts from the edge of its footprint, so
 * any side of it is close (a step away from the edge = 10 px, like standing by a table).
 */
export function spotDist(s: CoupleSpot, x: number, y: number): number {
  return s.foot ? rectDist(s.foot, x, y) + 10 : Math.hypot(s.x - x, s.y - y);
}

/** The nearest spot of one of `kinds` within `reach` px of (x, y), on the same map. */
export function spotNear(
  kinds: readonly CoupleAnchor[],
  x: number,
  y: number,
  reach = COUPLE_ANCHOR_REACH - 8,
): CoupleSpot | null {
  let best: CoupleSpot | null = null;
  let bd = reach;
  const here = mapIdAt(x, y);
  for (const s of allSpots()) {
    if (!kinds.includes(s.kind) || !sameSpace(mapIdAt(s.x, s.y), here)) continue;
    // The server measures from the spot itself (its pillow line): stay within its reach.
    if (s.foot && Math.hypot(s.x - x, s.y - y) > COUPLE_ANCHOR_REACH - 4) continue;
    const d = spotDist(s, x, y);
    if (d <= bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

/**
 * The spot exactly at (x, y), give or take `tol` px: the anchor the server sent for a
 * starting action is the spot's own point (a bed's pillow line), not where anyone stands.
 */
export function spotAt(kinds: readonly CoupleAnchor[], x: number, y: number, tol = 6): CoupleSpot | null {
  for (const s of allSpots()) {
    if (kinds.includes(s.kind) && Math.hypot(s.x - x, s.y - y) <= tol) return s;
  }
  return null;
}

/** Left and right seats at a spot for a pose. */
export function seatsFor(spot: CoupleSpot, pose: Pose): [Seat, Seat] {
  const { x, y } = spot;
  const away = AWAY_FACING_POSES.has(pose);
  switch (spot.kind) {
    case 'bed':
      return [
        { x: x - 8, y },
        { x: x + 8, y },
      ];
    case 'bench': {
      const b = spot.bench;
      const seats = b ? b.seats : [x - 6, x + 6];
      return [
        { x: seats[0], y: y - 1 },
        { x: seats[1], y: y - 1 },
      ];
    }
    case 'bonfire':
      return away
        ? [
            { x: x - 10, y: y + 13 },
            { x: x + 10, y: y + 13 },
          ]
        : [
            { x: x - 8, y: y - 12 },
            { x: x + 8, y: y - 12 },
          ];
    case 'hearth':
      return away
        ? [
            { x: x - 9, y: y + 13 },
            { x: x + 9, y: y + 13 },
          ]
        : [
            { x: x - 8, y: y + 28 },
            { x: x + 8, y: y + 28 },
          ];
    case 'table':
      return [
        { x: x - 18, y },
        { x: x + 18, y },
      ];
  }
}

/**
 * Lying in bed or seated at a spot (café cushion, fireside): standing poses (a hug, a
 * dance) would pull them up inside the furniture, so those wait until they get up.
 */
export function restingAtSpot(p: Player): boolean {
  const pose = p.pose;
  return Boolean(pose && ((LYING_POSES.has(pose) && pose !== 'angel') || pose === 'cafesit' || pose === 'warmhands'));
}

/** The bed a lying player is in, if any (for the quilt). */
export function bedOf(p: Player): CoupleSpot | null {
  if (!p.pose || !LYING_POSES.has(p.pose) || p.pose === 'angel') return null;
  for (const s of World.spots) {
    if (s.kind === 'bed' && Math.abs(p.y - s.y) < 3 && Math.abs(p.x - s.x) < 14) return s;
  }
  return null;
}
