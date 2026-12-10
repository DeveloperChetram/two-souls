import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { RoomAuthGuard } from '../../common/guards/room-auth.guard';
import { QuestsService } from './quests.service';

@UseGuards(RoomAuthGuard)
@Controller('api/quests')
export class QuestsController {
  constructor(private readonly questsService: QuestsService) {}

  @Get(':roomCode')
  getQuests(@Param('roomCode') roomCode: string) {
    return this.questsService.getByRoom(roomCode);
  }
}







