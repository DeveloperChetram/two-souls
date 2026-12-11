import { Injectable } from '@nestjs/common';
import { WebSocket } from 'ws';
import {
  DEFAULT_MAP_ID,
  type MapId,
  mapIdAt,
  placeAt,
  sameSpace,
  WORLD_MAX_X,
  WORLD_MAX_Y,
} from '../../../../shared/content';
import type { CoupleActionId, OutfitId, SnowmanState } from '../../../../shared/content';
import { Direction, PlayerRole, Pose } from '../../../../shared/events';
import { SPAWN_POSITIONS } from '../../utils/world-data';
import { hashReconnectToken, verifyReconnectToken } from '../../utils/auth';
import { clamp } from '../../utils/sanitize';

export interface ActiveClient {
  socket: WebSocket;
  room: string | null;
  role: PlayerRole | null;
  name: string | null;
  clientId: string;
  reconnectTokenHash: Buffer | null;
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
  /** Outfit chosen by the player (relayed in PLAYER_MOVE); null = automatic. */
  outfit: OutfitId | null;
  /** Map the player is on (derived from the position). */
  mapId: MapId;
  /** The player lets their partner insist on intimate actions (COUPLE_PREFS). */
  insistIntimate?: boolean;
}

export interface PendingCoupleRequest {
  id: string;
  action: CoupleActionId;
  from: PlayerRole;
  expiresAt: number;
  timer: NodeJS.Timeout;
  /** Spot of an anchored action (bed, bonfire...), or null. */
  at: { x: number; y: number } | null;
  /** Insisting (0..1): taps from the one who asked, minus the partner's push-backs. */
  effort: number;
  /** Last counted tap per role (COUPLE_INSIST_MIN_GAP_MS). */
  lastTap: Partial<Record<PlayerRole, number>>;
}

export interface ActiveCoupleAction {
  id: string;
  action: CoupleActionId;
  initiator: PlayerRole;
  /** Infinity for a carry (it lasts until put down). */
  endsAt: number;
  /** Ends the action when its time is up; none for a carry. */
  timer?: NodeJS.Timeout;
}

/** In-memory couple-action state (see modules/websocket/couple-actions.ts). Never persisted. */
export interface RoomCoupleState {
  pending: PendingCoupleRequest | null;
  active: ActiveCoupleAction | null;
  /** Per role: no new request before this time (after a decline). */
  cooldownUntil: Partial<Record<PlayerRole, number>>;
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
  couple: RoomCoupleState;
  /** Snowmen being built, by site (shared/content/snowman.ts). In memory only. */
  snowmen: Map<string, SnowmanState>;
  /** Added to the clock for this room's day/night cycle (moves on after a night together). */
  clockOffsetMs: number;
  chatPersistence: boolean;
  lastActivity: number;
}

export function zoneIdAt(x: number, y: number): string {
  return placeAt(x, y).id;
}

@Injectable()
export class RoomMemoryService {
  private readonly rooms = new Map<string, ActiveRoom>();
  private readonly socketMap = new Map<WebSocket, ActiveClient>();
  private readonly tokenMap = new Map<string, ActiveClient>();

  createClient(socket: WebSocket): ActiveClient {
    const client: ActiveClient = {
      socket,
      room: null,
      role: null,
      name: null,
      clientId: '',
      reconnectTokenHash: null,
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
      outfit: null,
      mapId: DEFAULT_MAP_ID,
    };
    this.socketMap.set(socket, client);
    return client;
  }

  getClient(socket: WebSocket): ActiveClient | undefined {
    return this.socketMap.get(socket);
  }

  setReconnectTokenHash(client: ActiveClient, tokenHash: Buffer): void {
    this.clearReconnectToken(client);
    client.reconnectTokenHash = tokenHash;
    this.tokenMap.set(tokenHash.toString('hex'), client);
  }

  clearReconnectToken(client: ActiveClient): void {
    if (client.reconnectTokenHash) {
      this.tokenMap.delete(client.reconnectTokenHash.toString('hex'));
      client.reconnectTokenHash = null;
    }
  }

  findClientByToken(token: string): ActiveClient | undefined {
    if (!token || token.length < 32 || token.length > 128) return undefined;
    const hex = hashReconnectToken(token).toString('hex');
    const client = this.tokenMap.get(hex);
    if (!client || client.closed || !verifyReconnectToken(token, client.reconnectTokenHash)) {
      return undefined;
    }
    return client;
  }

  removeClientRecord(socket: WebSocket): void {
    const client = this.socketMap.get(socket);
    if (client) {
      this.clearReconnectToken(client);
    }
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
        couple: { pending: null, active: null, cooldownUntil: {} },
        snowmen: new Map(),
        clockOffsetMs: 0,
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
      if (room.couple.pending) clearTimeout(room.couple.pending.timer);
      if (room.couple.active) clearTimeout(room.couple.active.timer);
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
    client.mapId = mapIdAt(client.x, client.y);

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

  /** Distance in px; Infinity when the two are in different spaces (separate maps, not one region). */
  distanceBetween(a: ActiveClient, b: ActiveClient): number {
    if (!sameSpace(a.mapId, b.mapId)) return Infinity;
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
