import { AWAY_FACING_POSES, COUPLE_ANCHOR_REACH, type CoupleAnchor, LYING_POSES, sameSpace, mapIdAt } from '@shared/content';
import type { Pose } from '@shared/events';
import type { Player } from '../player';
import { type CoupleSpot, World } from '../world';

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
    const d = Math.hypot(s.x - x, s.y - y);
    if (d <= bd) {
      bd = d;
      best = s;
    }
  }
  return best;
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

/** The bed a lying player is in, if any (for the quilt). */
export function bedOf(p: Player): CoupleSpot | null {
  if (!p.pose || !LYING_POSES.has(p.pose) || p.pose === 'angel') return null;
  for (const s of World.spots) {
    if (s.kind === 'bed' && Math.abs(p.y - s.y) < 3 && Math.abs(p.x - s.x) < 14) return s;
  }
  return null;
}
