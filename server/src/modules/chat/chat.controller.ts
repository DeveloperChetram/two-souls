import { Controller, Get, Param, Query } from '@nestjs/common';
import { ChatService } from './chat.service';

@Controller('api/chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get(':roomCode')
  getHistory(
    @Param('roomCode') roomCode: string,
    @Query('limit') limit?: string,
  ) {
    return this.chatService.getHistory(roomCode, limit ? Number(limit) : 100);
  }
}
