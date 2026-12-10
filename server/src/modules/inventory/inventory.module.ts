import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PlayerInventory, PlayerInventorySchema } from '../../schemas/player-inventory.schema';
import { RoomsModule } from '../rooms/rooms.module';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: PlayerInventory.name, schema: PlayerInventorySchema }]),
    RoomsModule,
  ],
  controllers: [InventoryController],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}
