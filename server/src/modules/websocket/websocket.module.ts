import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module';
import { CoupleSessionsModule } from '../couple-sessions/couple-sessions.module';
import { InventoryModule } from '../inventory/inventory.module';
import { PlayersModule } from '../players/players.module';
import { QuestsModule } from '../quests/quests.module';
import { RoomsModule } from '../rooms/rooms.module';
import { GameGateway } from './game.gateway';

@Module({
  imports: [
    RoomsModule,
    PlayersModule,
    CoupleSessionsModule,
    InventoryModule,
    QuestsModule,
    ChatModule,
  ],
  providers: [GameGateway],
})
export class WebsocketModule {}
