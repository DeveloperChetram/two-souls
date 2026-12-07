import { Controller, Get, Param } from '@nestjs/common';
import { InventoryService } from './inventory.service';

@Controller('api/inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get(':roomCode/:role')
  getInventory(@Param('roomCode') roomCode: string, @Param('role') role: string) {
    return this.inventoryService.getInventory(roomCode, role);
  }
}
