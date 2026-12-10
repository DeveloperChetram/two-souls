import type { ActionId } from './actions';
import type { MapId } from './maps';

/**
 * World events: timed or seasonal happenings, shared by client and server.
 *
 * Schedules are pure functions of the time (UTC), but only the server decides
 * which events are active: it broadcasts WORLD_EVENTS to every room when the set
 * changes and sends it on join, so clients never depend on their own clocks.
 *
 * To add an event: add an entry here. Its `fx` must be one of WORLD_FX (the
 * client draws each one; the Record type in the client enforces a renderer).
 * An optional `interaction` lets players press E anywhere on the event's maps;
 * that action should declare `event: '<this id>'` in actions.ts so the server
 * accepts it only while the event runs. Give the action a `stat` and add a quest
 * with that stat to make the event count towards a quest.
 */

/** Visual effects the client can draw for an event. */
export const WORLD_FX = ['shooting_stars', 'firefly_swarm', 'lanterns', 'petal_storm', 'snow'] as const;
export type WorldFxId = (typeof WORLD_FX)[number];

export type EventSchedule =
  /** Repeats every `everyMin` minutes (from the Unix epoch, shifted by `offsetMin`) for `durationMin`. */
  | { kind: 'cycle'; everyMin: number; durationMin: number; offsetMin?: number }
  /** Every year from `from` to `to` (inclusive, "MM-DD", UTC). May wrap past New Year. */
  | { kind: 'season'; from: string; to: string };

export interface WorldEventDef {
  id: string;
  name: string;
  icon: string;
  /** Shown in a toast when the event starts. */
  announce: string;
  schedule: EventSchedule;
  /** Maps where the event is visible. Omitted: every outdoor map. */
  maps?: readonly MapId[];
  fx: WorldFxId;
  /** Press E (with nothing else nearby) while the event runs. */
  interaction?: { action: ActionId; label: string };
}

export const WORLD_EVENTS = [
  {
    id: 'shooting_stars',
    name: 'Shooting Stars',
    icon: '🌠',
    announce: 'Shooting stars are falling! Make a wish together 🌠',
    schedule: { kind: 'cycle', everyMin: 45, durationMin: 6 },
    maps: ['valley', 'moonshell_beach'],
    fx: 'shooting_stars',
    interaction: { action: 'star_wish', label: 'Wish on a shooting star 🌠' },
  },
  {
    id: 'firefly_waltz',
    name: 'Firefly Waltz',
    icon: '✨',
    announce: 'Fireflies are gathering in the valley ✨',
    schedule: { kind: 'cycle', everyMin: 30, durationMin: 8, offsetMin: 20 },
    maps: ['valley'],
    fx: 'firefly_swarm',
  },
  {
    id: 'lantern_festival',
    name: 'Lantern Festival',
    icon: '🏮',
    announce: 'The Lantern Festival has begun: release a lantern together 🏮',
    schedule: { kind: 'season', from: '02-10', to: '02-16' },
    fx: 'lanterns',
    interaction: { action: 'lantern', label: 'Release a lantern 🏮' },
  },
  {
    id: 'sakura_season',
    name: 'Sakura Season',
    icon: '🌸',
    announce: 'Cherry blossoms are drifting on the wind 🌸',
    schedule: { kind: 'season', from: '03-20', to: '04-20' },
    maps: ['valley', 'moonshell_beach'],
    fx: 'petal_storm',
  },
  {
    id: 'winter_snow',
    name: 'Winter Snow',
    icon: '❄️',
    announce: 'Snow is falling softly ❄️',
    schedule: { kind: 'season', from: '12-01', to: '01-15' },
    fx: 'snow',
  },
] as const satisfies readonly WorldEventDef[];

export type WorldEventId = (typeof WORLD_EVENTS)[number]['id'];

export const WORLD_EVENT_BY_ID: Readonly<Record<WorldEventId, WorldEventDef>> = Object.fromEntries(
  WORLD_EVENTS.map((e) => [e.id, e]),
) as Record<WorldEventId, WorldEventDef>;

export function isWorldEventId(v: unknown): v is WorldEventId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(WORLD_EVENT_BY_ID, v);
}

/** An event running now, as the server sends it. */
export interface ActiveWorldEvent {
  id: WorldEventId;
  /** Epoch ms when it ends. */
  endsAt: number;
}

const MIN = 60000;
const DAY = 24 * 60 * MIN;

function parseMonthDay(md: string): [number, number] {
  const [m, d] = md.split('-').map(Number);
  return [m - 1, d];
}

/** Returns when the occurrence running at `now` ends, or null when the event is not running. */
export function eventEndsAt(schedule: EventSchedule, now: number): number | null {
  if (schedule.kind === 'cycle') {
    const period = schedule.everyMin * MIN;
    const shifted = now - (schedule.offsetMin ?? 0) * MIN;
    const into = ((shifted % period) + period) % period;
    return into < schedule.durationMin * MIN ? now - into + schedule.durationMin * MIN : null;
  }
  const date = new Date(now);
  const year = date.getUTCFullYear();
  const [fm, fd] = parseMonthDay(schedule.from);
  const [tm, td] = parseMonthDay(schedule.to);
  // Try the season that started this year and the one that started last year (wrapping seasons).
  for (const startYear of [year, year - 1]) {
    const start = Date.UTC(startYear, fm, fd);
    const endYear = tm < fm || (tm === fm && td < fd) ? startYear + 1 : startYear;
    const end = Date.UTC(endYear, tm, td) + DAY;
    if (now >= start && now < end) return end;
  }
  return null;
}

/** Events running at `now`, in registry order. */
export function activeWorldEvents(now: number): ActiveWorldEvent[] {
  const out: ActiveWorldEvent[] = [];
  for (const e of WORLD_EVENTS) {
    const endsAt = eventEndsAt(e.schedule, now);
    if (endsAt !== null) out.push({ id: e.id, endsAt });
  }
  return out;
}

/** True when the event is visible on the map (explicit list, or any outdoor map). */
export function eventOnMap(def: WorldEventDef, mapId: MapId, mapKind: 'outdoor' | 'interior'): boolean {
  return def.maps ? def.maps.includes(mapId) : mapKind === 'outdoor';
}
