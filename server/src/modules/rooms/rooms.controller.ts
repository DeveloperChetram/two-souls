import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { RoomAuthGuard } from '../../common/guards/room-auth.guard';
import { RoomsService } from './rooms.service';

class CreateRoomDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  roomCode?: string;

  @IsOptional()
  @IsBoolean()
  chatPersistence?: boolean;
}

class UpdateRoomConfigDto {
  @IsBoolean()
  chatPersistence!: boolean;
}

@Controller('api/rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Post()
  async createRoom(@Body() dto: CreateRoomDto) {
    const doc = await this.roomsService.createOrGetRoom(dto);
    return { ok: true, roomCode: doc.roomCode };
  }

  @UseGuards(RoomAuthGuard)
  @Get(':roomCode')
  getRoom(@Param('roomCode') roomCode: string) {
    return this.roomsService.getRoomInfo(roomCode);
  }

  @UseGuards(RoomAuthGuard)
  @Patch(':roomCode/config')
  updateConfig(
    @Param('roomCode') roomCode: string,
    @Body() dto: UpdateRoomConfigDto,
  ) {
    return this.roomsService.updateRoomConfig(roomCode, dto.chatPersistence);
  }
}
