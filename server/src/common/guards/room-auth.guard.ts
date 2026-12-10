import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { PlayerRole } from '../../../../shared/events';
import { RoomMemoryService } from '../../modules/rooms/room-memory.service';
import { extractReconnectToken } from '../../utils/auth';
import { cleanRoomCode } from '../../utils/sanitize';

export interface RoomAuthContext {
  roomCode: string;
  role: PlayerRole;
  playerId?: string;
}

export type AuthenticatedRequest = Request & { roomAuth?: RoomAuthContext };

@Injectable()
export class RoomAuthGuard implements CanActivate {
  constructor(private readonly roomMemory: RoomMemoryService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = extractReconnectToken(
      req.headers as Record<string, string | string[] | undefined>,
    );
    if (!token) {
      throw new UnauthorizedException('Reconnect token is required.');
    }

    const client = this.roomMemory.findClientByToken(token);
    if (!client || !client.room || !client.role) {
      throw new UnauthorizedException('Invalid or expired reconnect token.');
    }

    const roomParam = req.params?.roomCode;
    if (typeof roomParam === 'string' && roomParam.length > 0) {
      if (cleanRoomCode(roomParam) !== client.room) {
        throw new ForbiddenException('Reconnect token is not valid for this room.');
      }
    }

    const idParam = req.params?.id;
    if (typeof idParam === 'string' && idParam.length > 0) {
      if (!client.playerId || client.playerId !== idParam) {
        throw new ForbiddenException('Reconnect token is not valid for this player.');
      }
    }

    req.roomAuth = {
      roomCode: client.room,
      role: client.role,
      playerId: client.playerId,
    };
    return true;
  }
}
