import { Controller, Get, Param } from '@nestjs/common';
import { QuestsService } from './quests.service';

@Controller('api/quests')
export class QuestsController {
  constructor(private readonly questsService: QuestsService) {}

  @Get(':roomCode')
  getQuests(@Param('roomCode') roomCode: string) {
    return this.questsService.getByRoom(roomCode);
  }
}
