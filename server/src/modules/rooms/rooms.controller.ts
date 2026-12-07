import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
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
  createRoom(@Body() dto: CreateRoomConfigOrCreate) {
    return this.roomsService.createOrGetRoom(dto);
  }

  @Get(':roomCode')
  getRoom(@Param('roomCode') roomCode: string) {
    return this.roomsService.getRoomInfo(roomCode);
  }

  @Patch(':roomCode/config')
  updateConfig(
    @Param('roomCode') roomCode: string,
    @Body() dto: UpdateRoomConfigDto,
  ) {
    return this.roomsService.updateRoomConfig(roomCode, dto.chatPersistence);
  }
}

type CreateRoomConfigOrCreate = CreateRoomDto;
