import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  type ActiveWorldEvent,
  activeWorldEvents,
  isWorldEventId,
  type WorldEventId,
} from '../../../../shared/content';
import { GameEventBus } from '../events/game-event-bus';

const TICK_MS = 10000;
const HOUR = 3600000;

export interface WorldEventsOptions {
  /** Clock, for tests. */
  clock?: () => number;
  /**
   * Events kept running regardless of their schedule (WORLD_EVENTS_FORCE env,
   * comma-separated ids): for testing, or to run a festival on demand.
   */
  forced?: readonly string[];
}

/**
 * Decides which world events (shared/content/world-events.ts) are running.
 *
 * The server's clock is the only one that counts: every tick it recomputes the
 * active set and, when it changes, emits `world.events.changed` on the game event
 * bus (the gateway broadcasts it to every room). Nothing here knows about sockets.
 */
@Injectable()
export class WorldEventsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorldEventsService.name);
  private active: ActiveWorldEvent[] = [];
  private timer?: NodeJS.Timeout;

  private readonly clock: () => number;
  private readonly forced: WorldEventId[];

  constructor(
    private readonly bus: GameEventBus,
    options: WorldEventsOptions = {},
  ) {
    this.clock = options.clock ?? Date.now;
    this.forced = [];
    for (const id of options.forced ?? []) {
      if (isWorldEventId(id)) this.forced.push(id);
      else this.logger.warn(`WORLD_EVENTS_FORCE: unknown event "${id}" ignored`);
    }
    if (this.forced.length) this.logger.warn(`world events forced on: ${this.forced.join(', ')}`);
  }

  onModuleInit(): void {
    this.tick();
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Events running now. */
  current(): ActiveWorldEvent[] {
    return this.active.map((e) => ({ ...e }));
  }

  isActive(id: string): boolean {
    return this.active.some((e) => e.id === id);
  }

  /** Recomputes the active set; emits when it changed. Returns true on change. */
  tick(): boolean {
    const now = this.clock();
    const next = activeWorldEvents(now);
    for (const id of this.forced) {
      // Forced events "end" at the next full hour, then are renewed (a quiet change of endsAt).
      if (!next.some((e) => e.id === id)) next.push({ id, endsAt: Math.floor(now / HOUR) * HOUR + HOUR });
    }
    const key = (list: ActiveWorldEvent[]) => list.map((e) => `${e.id}@${e.endsAt}`).join(',');
    if (key(next) === key(this.active)) return false;
    const before = new Set<WorldEventId>(this.active.map((e) => e.id));
    const after = new Set<WorldEventId>(next.map((e) => e.id));
    this.active = next;
    const started = next.filter((e) => !before.has(e.id)).map((e) => e.id);
    const ended = [...before].filter((id) => !after.has(id));
    if (started.length || ended.length) {
      this.logger.log(`world events: +[${started.join(',')}] -[${ended.join(',')}]`);
    }
    this.bus.emit('world.events.changed', { active: this.current(), started, ended });
    return true;
  }
}
