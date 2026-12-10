import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CoupleSession, CoupleSessionSchema } from '../../schemas/couple-session.schema';
import { RoomsModule } from '../rooms/rooms.module';
import { CoupleSessionsController } from './couple-sessions.controller';
import { CoupleSessionsService } from './couple-sessions.service';
import { CoupleStatsListener } from './couple-stats.listener';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: CoupleSession.name, schema: CoupleSessionSchema }]),
    RoomsModule,
  ],
  controllers: [CoupleSessionsController],
  providers: [CoupleSessionsService, CoupleStatsListener],
  exports: [CoupleSessionsService],
})
export class CoupleSessionsModule {}
