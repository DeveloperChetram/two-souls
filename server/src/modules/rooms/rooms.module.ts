import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RoomAuthGuard } from '../../common/guards/room-auth.guard';
import { Room, RoomSchema } from '../../schemas/room.schema';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';
import { RoomMemoryService } from './room-memory.service';

@Module({
  imports: [MongooseModule.forFeature([{ name: Room.name, schema: RoomSchema }])],
  controllers: [RoomsController],
  providers: [RoomsService, RoomMemoryService, RoomAuthGuard],
  exports: [RoomsService, RoomMemoryService, RoomAuthGuard],
})
export class RoomsModule {}
