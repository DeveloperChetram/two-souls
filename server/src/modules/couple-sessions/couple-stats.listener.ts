import { Injectable, OnModuleInit } from '@nestjs/common';
import { GameEventBus } from '../events/game-event-bus';
import { CoupleSessionsService } from './couple-sessions.service';

/**
 * Increments the couple stat declared on an action (`stat` in shared/content)
 * and announces the new value so quests and other listeners can react.
 */
@Injectable()
export class CoupleStatsListener implements OnModuleInit {
  constructor(
    private readonly bus: GameEventBus,
    private readonly coupleSessionsService: CoupleSessionsService,
  ) {}

  onModuleInit(): void {
    const bump = async ({ roomCode, stat }: { roomCode: string; stat?: string }) => {
      if (!stat) return;
      const value = await this.coupleSessionsService.incrementStat(roomCode, stat);
      if (value !== null) await this.bus.emitAsync('stat.changed', { roomCode, stat, value });
    };
    this.bus.on('action.performed', bump);
    this.bus.on('couple.started', bump);
  }
}
