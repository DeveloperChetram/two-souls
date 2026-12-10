import {
  type ActionId,
  type ActiveWorldEvent,
  eventOnMap,
  isWorldEventId,
  MAP_BY_ID,
  type MapId,
  WORLD_EVENT_BY_ID,
  type WorldEventDef,
  type WorldEventId,
  type WorldFxId,
} from '@shared/content';

export interface WorldEventsHost {
  toast(text: string): void;
  emit(): void;
}

/** What the HUD shows for a running event. */
export interface WorldEventChip {
  id: WorldEventId;
  icon: string;
  name: string;
  /** "until 21:45", or "until Jan 15" for long events. */
  until: string;
}

export interface EventInteraction {
  event: WorldEventId;
  action: ActionId;
  label: string;
}

/** Ends this far past `endsAt` (local clock) are dropped even if the server's END never arrives. */
const EXPIRY_GRACE_MS = 30000;

/**
 * Client side of world events (shared/content/world-events.ts).
 *
 * The server says which events run (on join and in WORLD_EVENT_STATE); this keeps
 * that list, announces new events, and answers "what is visible / usable on this map".
 */
export class WorldEventsController {
  private active: ActiveWorldEvent[] = [];

  constructor(private readonly host: WorldEventsHost) {}

  /** Applies the server's list. `announce` toasts the events in `started`. */
  apply(data: { active?: unknown; started?: unknown }, announce: boolean): void {
    this.active = parseActive(data.active);
    if (announce && Array.isArray(data.started)) {
      for (const id of data.started) {
        if (isWorldEventId(id) && this.isActive(id)) this.host.toast(WORLD_EVENT_BY_ID[id].announce);
      }
    }
    this.host.emit();
  }

  /** Drops events whose end passed (if the server's update was missed). Returns true when something changed. */
  prune(now: number): boolean {
    const before = this.active.length;
    this.active = this.active.filter((e) => e.endsAt + EXPIRY_GRACE_MS > now);
    if (this.active.length === before) return false;
    this.host.emit();
    return true;
  }

  clear(): void {
    this.active = [];
  }

  isActive(id: WorldEventId): boolean {
    return this.active.some((e) => e.id === id);
  }

  /** Running events visible on the map. */
  visibleOn(mapId: MapId): WorldEventDef[] {
    const kind = MAP_BY_ID[mapId].kind;
    return this.active.map((e) => WORLD_EVENT_BY_ID[e.id]).filter((def) => eventOnMap(def, mapId, kind));
  }

  /** Effects to draw on the map. */
  fxOn(mapId: MapId): WorldFxId[] {
    return this.visibleOn(mapId).map((d) => d.fx);
  }

  /** The E action a running event offers on the map, if any. */
  interactionOn(mapId: MapId): EventInteraction | null {
    for (const def of this.visibleOn(mapId)) {
      if (def.interaction && isWorldEventId(def.id)) {
        return { event: def.id, action: def.interaction.action, label: def.interaction.label };
      }
    }
    return null;
  }

  chips(): WorldEventChip[] {
    return this.active.map((e) => {
      const def = WORLD_EVENT_BY_ID[e.id];
      return { id: e.id, icon: def.icon, name: def.name, until: untilLabel(e.endsAt) };
    });
  }
}

function parseActive(v: unknown): ActiveWorldEvent[] {
  if (!Array.isArray(v)) return [];
  const out: ActiveWorldEvent[] = [];
  for (const e of v) {
    if (!e || typeof e !== 'object') continue;
    const { id, endsAt } = e as { id?: unknown; endsAt?: unknown };
    if (isWorldEventId(id) && typeof endsAt === 'number' && Number.isFinite(endsAt)) out.push({ id, endsAt });
  }
  return out;
}

function untilLabel(endsAt: number): string {
  const end = new Date(endsAt);
  if (endsAt - Date.now() < 20 * 3600 * 1000) {
    return `until ${end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  }
  // Seasons end at midnight UTC: show the last day they run.
  const lastDay = new Date(endsAt - 1);
  return `until ${lastDay.toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: 'UTC' })}`;
}
