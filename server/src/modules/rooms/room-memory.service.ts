import { Injectable } from '@nestjs/common';
import { WebSocket } from 'ws';
import {
  MAP_HEIGHT_TILES,
  TILE_SIZE,
  WORLD_MAX_X,
  WORLD_MAX_Y,
} from '../../../../shared/constants';
import { Direction, PlayerRole, Pose } from '../../../../shared/events';
import { SPAWN_POSITIONS } from '../../utils/world-data';
import { clamp } from '../../utils/sanitize';

export interface ActiveClient {
  socket: WebSocket;
  room: string | null;
  role: PlayerRole | null;
  name: string | null;
  clientId: string;
  playerId?: string;
  seen: number;
  win: number;
  count: number;
  closed: boolean;
  x: number;
  y: number;
  dir: Direction;
  moving: boolean;
  running: boolean;
  pose: Pose | null;
  area: number;
}

export interface ActiveRoom {
  roomCode: string;
  clients: Map<PlayerRole, ActiveClient>;
  foundHearts: Set<number>;
  pickedFlowers: Map<number, number>;
  carved: { a: string; b: string } | null;
  holding: boolean;
  stats: {
    picked: number;
    together: number;
    wishes: number;
    hearts: number;
  };
  visitedPlaces: Set<string>;
  chatPersistence: boolean;
  lastActivity: number;
}

const ZONES = [
  { id: 'pier', x: 48, y: 43, w: 13, h: 6 },
  { id: 'bridge', x: 56, y: 27, w: 12, h: 8 },
  { id: 'square', x: 33, y: 24, w: 15, h: 15 },
  { id: 'hill', x: 30, y: 0, w: 20, h: 12 },
  { id: 'village', x: 2, y: 18, w: 33, h: 17 },
  { id: 'garden', x: 72, y: 17, w: 21, h: 28 },
  { id: 'clearing', x: 10, y: 44, w: 12, h: 9 },
  { id: 'woods', x: 0, y: 35, w: 33, h: 29 },
  { id: 'lake', x: 44, y: 40, w: 40, h: 24 },
  { id: 'meadow', x: 0, y: 0, w: 96, h: 64 },
] as const;

const ROOM_IDS = ['cottage', 'bakery', 'library'] as const;

export function areaOf(x: number, y: number): number {
  return y < MAP_HEIGHT_TILES * TILE_SIZE ? -1 : clamp(Math.floor(x / (18 * TILE_SIZE)), 0, 2);
}

export function zoneIdAt(x: number, y: number): string {
  const area = areaOf(x, y);
  if (area >= 0) return ROOM_IDS[area];
  const tx = x / TILE_SIZE;
  const ty = y / TILE_SIZE;
  for (const z of ZONES) {
    if (tx >= z.x && tx < z.x + z.w && ty >= z.y && ty < z.y + z.h) {
      return z.id;
    }
  }
  return 'meadow';
}

@Injectable()
export class RoomMemoryService {
  private readonly rooms = new Map<string, ActiveRoom>();
  private readonly socketMap = new Map<WebSocket, ActiveClient>();

  createClient(socket: WebSocket): ActiveClient {
    const client: ActiveClient = {
      socket,
      room: null,
      role: null,
      name: null,
      clientId: '',
      seen: Date.now(),
      win: 0,
      count: 0,
      closed: false,
      x: SPAWN_POSITIONS.male.x,
      y: SPAWN_POSITIONS.male.y,
      dir: 'down',
      moving: false,
      running: false,
      pose: null,
      area: -1,
    };
    this.socketMap.set(socket, client);
    return client;
  }

  getClient(socket: WebSocket): ActiveClient | undefined {
    return this.socketMap.get(socket);
  }

  removeClientRecord(socket: WebSocket): void {
    this.socketMap.delete(socket);
  }

  getOrCreateRoom(roomCode: string, chatPersistence = true): ActiveRoom {
    let room = this.rooms.get(roomCode);
    if (!room) {
      room = {
        roomCode,
        clients: new Map<PlayerRole, ActiveClient>(),
        foundHearts: new Set<number>(),
        pickedFlowers: new Map<number, number>(),
        carved: null,
        holding: false,
        stats: { picked: 0, together: 0, wishes: 0, hearts: 0 },
        visitedPlaces: new Set<string>(['meadow']),
        chatPersistence,
        lastActivity: Date.now(),
      };
      this.rooms.set(roomCode, room);
    }
    return room;
  }

  getRoom(roomCode: string): ActiveRoom | undefined {
    return this.rooms.get(roomCode);
  }

  deleteRoomIfEmpty(roomCode: string): void {
    const room = this.rooms.get(roomCode);
    if (room && room.clients.size === 0) {
      this.rooms.delete(roomCode);
    }
  }

  getPartner(client: ActiveClient): ActiveClient | null {
    if (!client.room) return null;
    const room = this.rooms.get(client.room);
    if (!room) return null;
    for (const p of room.clients.values()) {
      if (p !== client) return p;
    }
    return null;
  }

  updatePosition(
    client: ActiveClient,
    x: number,
    y: number,
    dir?: Direction,
    moving?: boolean,
    running?: boolean,
    pose?: Pose | null,
  ): string | null {
    client.x = clamp(x, 0, WORLD_MAX_X);
    client.y = clamp(y, 0, WORLD_MAX_Y);
    if (dir) client.dir = dir;
    if (typeof moving === 'boolean') client.moving = moving;
    if (typeof running === 'boolean') client.running = running;
    if (pose !== undefined) client.pose = pose;
    client.area = areaOf(client.x, client.y);

    const room = client.room ? this.rooms.get(client.room) : undefined;
    if (room) {
      room.lastActivity = Date.now();
      const zoneId = zoneIdAt(client.x, client.y);
      if (!room.visitedPlaces.has(zoneId)) {
        room.visitedPlaces.add(zoneId);
        return zoneId;
      }
    }
    return null;
  }

  distanceBetween(a: ActiveClient, b: ActiveClient): number {
    if (a.area !== b.area) return Infinity;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  getAllClients(): ActiveClient[] {
    return Array.from(this.socketMap.values());
  }

  getActiveRoomCount(): number {
    return this.rooms.size;
  }

  getConnectedPlayerCount(): number {
    let total = 0;
    for (const r of this.rooms.values()) {
      total += r.clients.size;
    }
    return total;
  }

  getRoomOccupancy(roomCode: string): {
    onlineRoles: PlayerRole[];
    players: Array<{ role: PlayerRole; name: string }>;
  } {
    const room = this.rooms.get(roomCode);
    if (!room) return { onlineRoles: [], players: [] };
    const players = Array.from(room.clients.values())
      .filter((c) => c.role && c.name)
      .map((c) => ({ role: c.role as PlayerRole, name: c.name as string }));
    return {
      onlineRoles: players.map((p) => p.role),
      players,
    };
  }
}
