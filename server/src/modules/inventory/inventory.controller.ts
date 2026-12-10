import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { RoomAuthGuard } from '../../common/guards/room-auth.guard';
import { InventoryService } from './inventory.service';

@UseGuards(RoomAuthGuard)
@Controller('api/inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get(':roomCode/:role')
  getInventory(@Param('roomCode') roomCode: string, @Param('role') role: string) {
    return this.inventoryService.getInventory(roomCode, role);
  }
}
