import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Room, RoomSchema } from '../../schemas/room.schema';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';
import { RoomMemoryService } from './room-memory.service';

@Module({
  imports: [MongooseModule.forFeature([{ name: Room.name, schema: RoomSchema }])],
  controllers: [RoomsController],
  providers: [RoomsService, RoomMemoryService],
  exports: [RoomsService, RoomMemoryService],
})
export class RoomsModule {}
