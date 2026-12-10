import { Global, Module } from '@nestjs/common';
import { GameEventBus } from '../events/game-event-bus';
import { WorldEventsService } from './world-events.service';

@Global()
@Module({
  providers: [
    {
      // A factory, so Nest doesn't try to inject the service's optional clock argument.
      provide: WorldEventsService,
      useFactory: (bus: GameEventBus) =>
        new WorldEventsService(bus, {
          forced: (process.env.WORLD_EVENTS_FORCE ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean),
        }),
      inject: [GameEventBus],
    },
  ],
  exports: [WorldEventsService],
})
export class WorldEventsModule {}
