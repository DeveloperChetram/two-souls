import { COUPLE_QUESTS } from '../../../../shared/content';
import { CoupleSessionsService } from '../couple-sessions/couple-sessions.service';
import { CoupleStatsListener } from '../couple-sessions/couple-stats.listener';
import { QuestProgressListener } from '../quests/quest-progress.listener';
import { QuestsService } from '../quests/quests.service';
import { GameEventBus } from './game-event-bus';

describe('GameEventBus', () => {
  it('delivers to every listener, isolates failures and supports unsubscribe', async () => {
    const bus = new GameEventBus();
    const ok = jest.fn();
    const off = bus.on('stat.changed', ok);
    bus.on('stat.changed', () => {
      throw new Error('boom');
    });
    jest.spyOn(bus['logger'], 'error').mockImplementation(() => undefined);

    await expect(bus.emitAsync('stat.changed', { roomCode: 'r', stat: 's', value: 1 })).resolves.toBeUndefined();
    expect(ok).toHaveBeenCalledTimes(1);

    off();
    await bus.emitAsync('stat.changed', { roomCode: 'r', stat: 's', value: 2 });
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it('turns action stats into quest progress', async () => {
    const bus = new GameEventBus();
    const coupleSessions = { incrementStat: jest.fn(async () => 3) } as unknown as CoupleSessionsService;
    const quests = { updateQuestProgress: jest.fn(async () => null) } as unknown as QuestsService;
    new CoupleStatsListener(bus, coupleSessions).onModuleInit();
    new QuestProgressListener(bus, quests).onModuleInit();

    await bus.emitAsync('couple.started', { roomCode: 'r', initiator: 'male', action: 'cuddle', stat: 'cuddlesCount' });
    expect(coupleSessions.incrementStat).toHaveBeenCalledWith('r', 'cuddlesCount');
    expect(quests.updateQuestProgress).toHaveBeenCalledWith('r', 'cozy_cuddles', 3);

    // Actions without a stat are ignored
    await bus.emitAsync('action.performed', { roomCode: 'r', role: 'male', action: 'hop' });
    expect(coupleSessions.incrementStat).toHaveBeenCalledTimes(1);
  });

  it('every quest tracks a stat', () => {
    for (const q of COUPLE_QUESTS) expect(q.stat).toMatch(/^[a-zA-Z][a-zA-Z0-9]*$/);
  });
});
