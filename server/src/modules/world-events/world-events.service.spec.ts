import { GameEventBus } from '../events/game-event-bus';
import { WorldEventsService } from './world-events.service';

describe('WorldEventsService', () => {
  const MIN = 60000;
  // June (no season), 10 minutes into a 45-minute shooting-star cycle.
  const quiet = Math.floor(Date.UTC(2026, 5, 3) / (45 * MIN)) * 45 * MIN + 10 * MIN;

  it('emits only when the active set changes', () => {
    const bus = new GameEventBus();
    const changed = jest.fn();
    bus.on('world.events.changed', changed);
    let now = quiet;
    const svc = new WorldEventsService(bus, { clock: () => now });
    svc.tick();
    expect(svc.isActive('shooting_stars')).toBe(false);
    changed.mockClear();

    now += 35 * MIN; // next shower
    expect(svc.tick()).toBe(true);
    expect(changed).toHaveBeenCalledWith(
      expect.objectContaining({ started: expect.arrayContaining(['shooting_stars']), ended: [] }),
    );
    expect(svc.tick()).toBe(false);

    now += 6 * MIN;
    svc.tick();
    expect(svc.isActive('shooting_stars')).toBe(false);
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ ended: expect.arrayContaining(['shooting_stars']) }));
  });

  it('keeps forced events running and ignores unknown ids', () => {
    const svc = new WorldEventsService(new GameEventBus(), {
      clock: () => quiet,
      forced: ['lantern_festival', 'nope'],
    });
    svc.tick();
    expect(svc.isActive('lantern_festival')).toBe(true);
    expect(svc.isActive('nope')).toBe(false);
    expect(svc.current().find((e) => e.id === 'lantern_festival')!.endsAt).toBeGreaterThan(quiet);
  });
});
