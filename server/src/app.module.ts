import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import * as path from 'path';
import appConfig from './config/app.config';
import databaseConfig from './config/database.config';
import { RateLimitMiddleware } from './common/middleware/rate-limit.middleware';
import { ChatModule } from './modules/chat/chat.module';
import { CoupleSessionsModule } from './modules/couple-sessions/couple-sessions.module';
import { EventsModule } from './modules/events/events.module';
import { WorldEventsModule } from './modules/world-events/world-events.module';
import { HealthModule } from './modules/health/health.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { PlayersModule } from './modules/players/players.module';
import { QuestsModule } from './modules/quests/quests.module';
import { RoomsModule } from './modules/rooms/rooms.module';
import { WebsocketModule } from './modules/websocket/websocket.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig],
      envFilePath: [
        '.env',
        '../.env',
        path.resolve(__dirname, '../../.env'),
        path.resolve(__dirname, '../../../.env'),
        path.resolve(__dirname, '../../../../.env'),
      ],
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri:
          configService.get<string>('database.uri') ||
          'mongodb://127.0.0.1:27017/two-souls',
      }),
    }),
    EventsModule,
    WorldEventsModule,
    HealthModule,
    PlayersModule,
    RoomsModule,
    CoupleSessionsModule,
    InventoryModule,
    QuestsModule,
    ChatModule,
    WebsocketModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RateLimitMiddleware).forRoutes('api/{*path}');
  }
}
