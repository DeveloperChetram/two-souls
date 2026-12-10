import { Injectable, Logger } from '@nestjs/common';
import type { ActiveWorldEvent, WorldEventId } from '../../../../shared/content';
import type { PlayerRole } from '../../../../shared/events';

/**
 * Domain events raised by gameplay. Producers (gateway, action handlers) say
 * *what happened*; listeners (quests, stats, future achievements...) react.
 *
 * To add an event: add it to this map, emit it where it happens, and subscribe
 * from any provider with `bus.on(...)` in `onModuleInit`.
 */
export interface GameEvents {
  /** A PLAYER_ACTION passed validation and was relayed. */
  'action.performed': {
    roomCode: string;
    role: PlayerRole;
    action: string;
    /** Couple stat to increment, from the action definition. */
    stat?: string;
  };
  /** A couple action started (both players agreed). */
  'couple.started': {
    roomCode: string;
    initiator: PlayerRole;
    action: string;
    stat?: string;
  };
  /** A couple stat reached a new value. Quests track these. */
  'stat.changed': {
    roomCode: string;
    stat: string;
    value: number;
  };
  /** The set of running world events changed (WorldEventsService). */
  'world.events.changed': {
    active: ActiveWorldEvent[];
    started: WorldEventId[];
    ended: WorldEventId[];
  };
}

export type GameEventName = keyof GameEvents;
type Listener<K extends GameEventName> = (payload: GameEvents[K]) => void | Promise<void>;

@Injectable()
export class GameEventBus {
  private readonly logger = new Logger(GameEventBus.name);
  private readonly listeners = new Map<GameEventName, Set<Listener<GameEventName>>>();

  /** Subscribes to an event; returns an unsubscribe function. */
  on<K extends GameEventName>(event: K, listener: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<GameEventName>);
    return () => set!.delete(listener as Listener<GameEventName>);
  }

  /**
   * Notifies listeners. Fire-and-forget: a failing listener is logged and never
   * affects the emitter or other listeners.
   */
  emit<K extends GameEventName>(event: K, payload: GameEvents[K]): void {
    void this.emitAsync(event, payload);
  }

  /** Like `emit`, but resolves once every listener has settled (useful in tests). */
  async emitAsync<K extends GameEventName>(event: K, payload: GameEvents[K]): Promise<void> {
    const set = this.listeners.get(event);
    if (!set?.size) return;
    await Promise.all(
      Array.from(set, async (listener) => {
        try {
          await listener(payload);
        } catch (err) {
          this.logger.error(`Listener for "${event}" failed`, err instanceof Error ? err.stack : err);
        }
      }),
    );
  }
}
