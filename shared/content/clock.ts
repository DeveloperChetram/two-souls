/**
 * The day/night cycle. Both players see the same sky: the time of day comes from
 * the clock plus a per-room offset, which moves forward when the couple sleeps
 * through the night together (couple actions with `morning`).
 */
export const DAY_CYCLE_MS = 10 * 60 * 1000;

/** Point of the cycle (0..1) where a night's sleep ends: early sunrise. */
export const MORNING_PHASE = 0.94;

/** Cycle position 0..1 at `nowMs` with the room's offset. */
export function dayPhase(nowMs: number, offsetMs = 0): number {
  const t = (nowMs + offsetMs) % DAY_CYCLE_MS;
  return (t < 0 ? t + DAY_CYCLE_MS : t) / DAY_CYCLE_MS;
}

/** The offset that makes it early morning right now (keeps moving forward, never back). */
export function morningOffset(nowMs: number, currentOffsetMs: number): number {
  const p = dayPhase(nowMs, currentOffsetMs);
  let ahead = MORNING_PHASE - p;
  if (ahead < 0) ahead += 1;
  return (currentOffsetMs + Math.round(ahead * DAY_CYCLE_MS)) % DAY_CYCLE_MS;
}
