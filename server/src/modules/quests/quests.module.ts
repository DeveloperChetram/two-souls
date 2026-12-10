import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { QuestProgress, QuestProgressSchema } from '../../schemas/quest-progress.schema';
import { RoomsModule } from '../rooms/rooms.module';
import { QuestsController } from './quests.controller';
import { QuestProgressListener } from './quest-progress.listener';
import { QuestsService } from './quests.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: QuestProgress.name, schema: QuestProgressSchema }]),
    RoomsModule,
  ],
  controllers: [QuestsController],
  providers: [QuestsService, QuestProgressListener],
  exports: [QuestsService],
})
export class QuestsModule {}
