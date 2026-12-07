import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CoupleSession, CoupleSessionSchema } from '../../schemas/couple-session.schema';
import { CoupleSessionsController } from './couple-sessions.controller';
import { CoupleSessionsService } from './couple-sessions.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: CoupleSession.name, schema: CoupleSessionSchema }]),
  ],
  controllers: [CoupleSessionsController],
  providers: [CoupleSessionsService],
  exports: [CoupleSessionsService],
})
export class CoupleSessionsModule {}
