import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PlayersService } from './players.service';
import { PlayerRole } from '../../../../shared/events';

class UpsertPlayerDto {
  @IsString()
  @MaxLength(16)
  name!: string;

  @IsIn(['male', 'female'])
  role!: PlayerRole;

  @IsString()
  @MaxLength(32)
  roomCode!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  avatar?: string;
}

class UpdatePreferencesDto {
  @IsOptional()
  @IsBoolean()
  sound?: boolean;

  @IsOptional()
  @IsBoolean()
  music?: boolean;
}

@Controller('api/players')
export class PlayersController {
  constructor(private readonly playersService: PlayersService) {}

  @Post()
  createOrUpdate(@Body() dto: UpsertPlayerDto) {
    return this.playersService.upsertPlayer(dto);
  }

  @Get('room/:roomCode')
  findByRoom(@Param('roomCode') roomCode: string) {
    return this.playersService.findByRoom(roomCode);
  }

  @Patch(':id/preferences')
  updatePreferences(@Param('id') id: string, @Body() dto: UpdatePreferencesDto) {
    return this.playersService.updatePreferences(id, dto);
  }
}
