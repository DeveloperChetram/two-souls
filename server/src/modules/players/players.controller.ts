import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { IsBoolean, IsOptional } from 'class-validator';
import { RoomAuthGuard } from '../../common/guards/room-auth.guard';
import { PlayersService } from './players.service';

class UpdatePreferencesDto {
  @IsOptional()
  @IsBoolean()
  sound?: boolean;

  @IsOptional()
  @IsBoolean()
  music?: boolean;
}

@UseGuards(RoomAuthGuard)
@Controller('api/players')
export class PlayersController {
  constructor(private readonly playersService: PlayersService) {}

  @Get('room/:roomCode')
  findByRoom(@Param('roomCode') roomCode: string) {
    return this.playersService.findByRoom(roomCode);
  }

  @Patch(':id/preferences')
  updatePreferences(@Param('id') id: string, @Body() dto: UpdatePreferencesDto) {
    return this.playersService.updatePreferences(id, dto);
  }
}
