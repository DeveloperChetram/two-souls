import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { IsBoolean, IsOptional } from 'class-validator';
import { RoomAuthGuard } from '../../common/guards/room-auth.guard';
import { CoupleSessionsService } from './couple-sessions.service';

class UpdateSessionPrefsDto {
  @IsOptional()
  @IsBoolean()
  chatPersistence?: boolean;

  @IsOptional()
  @IsBoolean()
  musicBoxEnabled?: boolean;
}

@UseGuards(RoomAuthGuard)
@Controller('api/sessions')
export class CoupleSessionsController {
  constructor(private readonly coupleSessionsService: CoupleSessionsService) {}

  @Get(':roomCode')
  getSession(@Param('roomCode') roomCode: string) {
    return this.coupleSessionsService.getByRoom(roomCode);
  }

  @Patch(':roomCode/preferences')
  updatePreferences(
    @Param('roomCode') roomCode: string,
    @Body() dto: UpdateSessionPrefsDto,
  ) {
    return this.coupleSessionsService.updatePreferences(roomCode, dto);
  }
}
