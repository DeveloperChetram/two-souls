import { Controller, Get } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { RoomMemoryService } from '../rooms/room-memory.service';

@Controller('api/health')
export class HealthController {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly roomMemory: RoomMemoryService,
  ) {}

  @Get()
  getHealth() {
    const dbReadyState = this.connection.readyState;
    const dbStatus = dbReadyState === 1 ? 'connected' : dbReadyState === 2 ? 'connecting' : 'disconnected';

    return {
      status: 'ok',
      service: 'two-souls-server',
      uptimeSec: Math.round(process.uptime()),
      database: dbStatus,
      activeRooms: this.roomMemory.getActiveRoomCount(),
      connectedPlayers: this.roomMemory.getConnectedPlayerCount(),
      timestamp: new Date().toISOString(),
    };
  }
}
