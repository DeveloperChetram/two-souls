import { Injectable, OnModuleInit } from '@nestjs/common';
import { COUPLE_QUESTS } from '../../../../shared/content';
import { GameEventBus } from '../events/game-event-bus';
import { QuestsService } from './quests.service';

/** Advances every quest whose `stat` changed. Quests are pure data (shared/content/quests.ts). */
@Injectable()
export class QuestProgressListener implements OnModuleInit {
  constructor(
    private readonly bus: GameEventBus,
    private readonly questsService: QuestsService,
  ) {}

  onModuleInit(): void {
    this.bus.on('stat.changed', async ({ roomCode, stat, value }) => {
      const quests = COUPLE_QUESTS.filter((q) => q.stat === stat);
      for (const q of quests) {
        await this.questsService.updateQuestProgress(roomCode, q.id, value);
      }
    });
  }
}
