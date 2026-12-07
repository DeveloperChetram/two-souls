import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { QuestProgress, QuestProgressSchema } from '../../schemas/quest-progress.schema';
import { QuestsController } from './quests.controller';
import { QuestsService } from './quests.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: QuestProgress.name, schema: QuestProgressSchema }]),
  ],
  controllers: [QuestsController],
  providers: [QuestsService],
  exports: [QuestsService],
})
export class QuestsModule {}
