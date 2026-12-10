import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { RoomAuthGuard } from '../../common/guards/room-auth.guard';
import { ChatService } from './chat.service';

@UseGuards(RoomAuthGuard)
@Controller('api/chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get(':roomCode')
  getHistory(
    @Param('roomCode') roomCode: string,
    @Query('limit') limit?: string,
  ) {
    const parsed = Number(limit);
    const safeLimit = Number.isFinite(parsed) ? Math.min(Math.max(1, Math.trunc(parsed)), 200) : 100;
    return this.chatService.getHistory(roomCode, safeLimit);
  }
}
