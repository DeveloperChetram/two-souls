import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { Types } from 'mongoose';
import { WebSocket } from 'ws';
import {
  COLLECTIBLE_FLOWER_COUNT,
  HIDDEN_HEART_COUNT,
  MOVEMENT_CONSTANTS,
  NETWORK_LIMITS,
  VALID_ACTIONS,
  VALID_DIRS,
  VALID_EMOTES,
  VALID_POSES,
} from '../../../../shared/constants';
import { Direction, PlayerRole, Pose, WS_EVENTS } from '../../../../shared/events';
import {
  clamp,
  cleanClientId,
  cleanName,
  cleanRoomCode,
  cleanText,
  isFiniteNumber,
  isValidRole,
  isValidRoomCode,
} from '../../utils/sanitize';
import { SPAWN_POSITIONS, VALID_FLOWER_KINDS } from '../../utils/world-data';
import { ChatService } from '../chat/chat.service';
import { CoupleSessionsService } from '../couple-sessions/couple-sessions.service';
import { InventoryService } from '../inventory/inventory.service';
import { PlayersService } from '../players/players.service';
import { QuestsService } from '../quests/quests.service';
import { ActiveClient, RoomMemoryService } from '../rooms/room-memory.service';
import { RoomsService } from '../rooms/rooms.service';

interface WsPayload {
  room?: unknown;
  data?: Record<string, unknown>;
}

const FLOWER_KIND_FALLBACK = ['rose', 'tulip', 'daisy', 'lavender'] as const;

@Injectable()
@WebSocketGateway({ maxPayload: NETWORK_LIMITS.MAX_MSG_BYTES })
export class GameGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(GameGateway.name);
  private readonly maxPerSec: number;
  private readonly idleTimeoutMs: number;
  private idleInterval?: NodeJS.Timeout;

  constructor(
    private readonly roomMemory: RoomMemoryService,
    private readonly roomsService: RoomsService,
    private readonly playersService: PlayersService,
    private readonly coupleSessionsService: CoupleSessionsService,
    private readonly inventoryService: InventoryService,
    private readonly questsService: QuestsService,
    private readonly chatService: ChatService,
    private readonly configService: ConfigService,
  ) {
    this.maxPerSec =
      this.configService.get<number>('app.wsMaxMsgPerSec') ?? NETWORK_LIMITS.MAX_MSG_PER_SEC;
    this.idleTimeoutMs =
      this.configService.get<number>('app.wsIdleTimeoutMs') ?? NETWORK_LIMITS.IDLE_TIMEOUT_MS;
  }

  onModuleInit(): void {
    this.idleInterval = setInterval(() => {
      const now = Date.now();
      for (const client of this.roomMemory.getAllClients()) {
        if (client.room && now - client.seen > this.idleTimeoutMs) {
          this.logger.warn(`Idle timeout closing ${client.room} ${client.role}`);
          try {
            client.socket.terminate();
          } catch {
            // ignore
          }
        }
      }
    }, 15000);
    this.idleInterval.unref?.();
  }

  onModuleDestroy(): void {
    if (this.idleInterval) clearInterval(this.idleInterval);
  }

  handleConnection(socket: WebSocket): void {
    const client = this.roomMemory.createClient(socket);
    socket.on('pong', () => {
      client.seen = Date.now();
    });
  }

  handleDisconnect(socket: WebSocket): void {
    const client = this.roomMemory.getClient(socket);
    if (!client) return;
    this.roomMemory.removeClientRecord(socket);
    this.dropClient(client);
  }

  private consumeQuota(socket: WebSocket): ActiveClient | null {
    const client = this.roomMemory.getClient(socket);
    if (!client || client.closed) return null;
    const now = Date.now();
    client.seen = now;
    if (now - client.win > 1000) {
      client.win = now;
      client.count = 0;
    }
    client.count += 1;
    if (client.count > this.maxPerSec) {
      return null;
    }
    return client;
  }

  private send(client: ActiveClient, type: string, data: Record<string, unknown>, room?: string, from?: PlayerRole): void {
    if (client.closed || client.socket.readyState !== WebSocket.OPEN) return;
    const payload: Record<string, unknown> = { type, data };
    if (room) payload.room = room;
    if (from) payload.from = from;
    try {
      client.socket.send(JSON.stringify(payload));
    } catch (err) {
      this.logger.warn(`Send failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private dropClient(client: ActiveClient): void {
    client.closed = true;
    const roomCode = client.room;
    const role = client.role;
    if (!roomCode || !role) return;
    client.room = null;

    const room = this.roomMemory.getRoom(roomCode);
    if (!room || room.clients.get(role) !== client) {
      return;
    }

    room.clients.delete(role);
    room.holding = false;

    for (const partner of room.clients.values()) {
      this.send(
        partner,
        WS_EVENTS.PLAYER_LEFT,
        { role, name: client.name },
        roomCode,
      );
    }

    const remainingCount = room.clients.size;
    this.roomMemory.deleteRoomIfEmpty(roomCode);
    void this.roomsService
      .recordPlayerLeave(roomCode, role, remainingCount)
      .catch((err) => this.logger.error('recordPlayerLeave failed', err));

    this.logger.log(`leave ${roomCode} ${role} "${client.name}"`);
  }

  @SubscribeMessage(WS_EVENTS.PING)
  handlePing(@ConnectedSocket() socket: WebSocket, @MessageBody() payload: WsPayload): void {
    const client = this.consumeQuota(socket);
    if (!client) return;
    this.send(client, WS_EVENTS.PONG, { t: payload?.data?.t });
  }

  @SubscribeMessage(WS_EVENTS.PLAYER_LEFT)
  handlePlayerLeft(@ConnectedSocket() socket: WebSocket): void {
    const client = this.roomMemory.getClient(socket);
    if (!client) return;
    try {
      socket.close(1000, 'bye');
    } catch {
      // ignore
    }
    this.dropClient(client);
  }

  @SubscribeMessage(WS_EVENTS.JOIN_ROOM)
  async handleJoinRoom(
    @ConnectedSocket() socket: WebSocket,
    @MessageBody() payload: WsPayload,
  ): Promise<void> {
    const client = this.consumeQuota(socket);
    if (!client) return;

    if (client.room) {
      this.send(client, WS_EVENTS.ERROR, { message: 'Already joined.' });
      return;
    }

    const d = payload?.data ?? {};
    const roomCode = cleanRoomCode(payload?.room);
    const name = cleanName(d.name);
    const role = d.role;
    const clientId = cleanClientId(d.clientId);

    if (!isValidRoomCode(roomCode)) {
      this.send(client, WS_EVENTS.ERROR, { message: 'Invalid room code.' });
      return;
    }
    if (!name) {
      this.send(client, WS_EVENTS.ERROR, { message: 'Please enter a name.' });
      return;
    }
    if (!isValidRole(role)) {
      this.send(client, WS_EVENTS.ERROR, { message: 'Invalid role.' });
      return;
    }

    let dbRoom;
    try {
      dbRoom = await this.roomsService.createOrGetRoom({ roomCode });
    } catch (err) {
      this.logger.error('createOrGetRoom error', err);
      this.send(client, WS_EVENTS.ERROR, { message: 'Database unavailable while joining room.' });
      return;
    }

    const activeRoom = this.roomMemory.getOrCreateRoom(
      roomCode,
      dbRoom.config?.chatPersistence ?? true,
    );

    // Hydrate persistent room progress into memory if freshly loaded
    if (dbRoom.worldState) {
      if (dbRoom.worldState.carved && !activeRoom.carved) {
        activeRoom.carved = dbRoom.worldState.carved;
      }
      for (const hid of dbRoom.worldState.foundHearts || []) {
        activeRoom.foundHearts.add(hid);
      }
      for (const zid of dbRoom.worldState.visitedPlaces || []) {
        activeRoom.visitedPlaces.add(zid);
      }
      activeRoom.stats = {
        picked: dbRoom.worldState.stats?.picked ?? activeRoom.stats.picked,
        together: dbRoom.worldState.stats?.together ?? activeRoom.stats.together,
        wishes: dbRoom.worldState.stats?.wishes ?? activeRoom.stats.wishes,
        hearts: activeRoom.foundHearts.size,
      };
    }

    const holder = activeRoom.clients.get(role);
    if (holder && clientId && holder.clientId === clientId) {
      activeRoom.clients.delete(role);
      holder.closed = true;
      holder.room = null;
      try {
        holder.socket.close(4002, 'reconnected');
      } catch {
        // ignore
      }
    } else if (activeRoom.clients.size >= 2) {
      this.send(client, WS_EVENTS.ROOM_FULL, {
        message: 'This room already has two players.',
      });
      return;
    } else if (holder) {
      this.send(client, WS_EVENTS.ROLE_TAKEN, {
        role,
        message: 'This role is already taken. Please select the other character.',
      });
      return;
    }

    client.room = roomCode;
    client.role = role;
    client.name = name;
    client.clientId = clientId;
    client.x = SPAWN_POSITIONS[role].x;
    client.y = SPAWN_POSITIONS[role].y;
    client.dir = 'down';
    client.area = -1;
    activeRoom.clients.set(role, client);
    activeRoom.lastActivity = Date.now();

    let playerId: Types.ObjectId | undefined;
    let chatHistory: Array<{
      role: PlayerRole;
      name: string;
      text: string;
      ts: number;
    }> = [];
    let playerInventoryFlowers: string[] = [];
    let playerGiftStats = { given: 0, received: 0 };
    let quests: unknown = null;

    try {
      const playerDoc = await this.playersService.upsertPlayer({
        name,
        role,
        roomCode,
        clientId,
      });
      playerId = playerDoc._id;
      client.playerId = String(playerDoc._id);

      await Promise.all([
        this.roomsService.recordPlayerJoin(
          roomCode,
          role,
          name,
          clientId,
          activeRoom.clients.size,
        ),
        this.coupleSessionsService.upsertMember(roomCode, role, name, playerDoc._id),
        this.inventoryService
          .ensureInventory(roomCode, role, playerDoc._id)
          .then((inv) => {
            playerInventoryFlowers = inv.flowers || [];
            playerGiftStats = {
              given: inv.gifts?.given ?? 0,
              received: inv.gifts?.received ?? 0,
            };
          }),
        this.questsService.ensureRoomQuests(roomCode, playerDoc._id).then((q) => {
          quests = q;
        }),
      ]);

      if (activeRoom.chatPersistence) {
        const rows = await this.chatService.getHistory(roomCode, 50);
        chatHistory = rows.map((r) => ({
          role: r.senderRole,
          name: r.senderName,
          text: r.message,
          ts: new Date(r.timestamp).getTime(),
        }));
      }
    } catch (err) {
      this.logger.error('Failed persisting join metadata', err);
    }

    const players = Array.from(activeRoom.clients.values()).map((p) => ({
      role: p.role,
      name: p.name,
    }));

    this.send(
      client,
      WS_EVENTS.PLAYER_JOINED,
      {
        self: true,
        role,
        name,
        playerId: playerId ? String(playerId) : undefined,
        players,
        hydration: {
          carved: activeRoom.carved,
          hearts: Array.from(activeRoom.foundHearts),
          visited: Array.from(activeRoom.visitedPlaces),
          stats: {
            ...activeRoom.stats,
            given: playerGiftStats.given,
            received: playerGiftStats.received,
          },
          inventory: playerInventoryFlowers,
          chatPersistence: activeRoom.chatPersistence,
          chatHistory,
          quests,
        },
      },
      roomCode,
    );

    const partner = this.roomMemory.getPartner(client);
    if (partner) {
      this.send(
        partner,
        WS_EVENTS.PLAYER_JOINED,
        { self: false, role, name },
        roomCode,
      );
    }

    this.logger.log(`join ${roomCode} ${role} "${name}" (${activeRoom.clients.size}/2)`);
  }

  @SubscribeMessage(WS_EVENTS.PLAYER_MOVE)
  handleMove(@ConnectedSocket() socket: WebSocket, @MessageBody() payload: WsPayload): void {
    const client = this.consumeQuota(socket);
    if (!client || !client.room || !client.role) return;

    const d = payload?.data ?? {};
    if (!isFiniteNumber(d.x) || !isFiniteNumber(d.y)) return;

    const dir: Direction =
      typeof d.dir === 'string' && VALID_DIRS.has(d.dir) ? (d.dir as Direction) : client.dir;
    const pose: Pose | null =
      typeof d.pose === 'string' && VALID_POSES.has(d.pose) ? (d.pose as Pose) : null;
    const moving = Boolean(d.moving);
    const running = Boolean(d.running);

    const newlyVisited = this.roomMemory.updatePosition(
      client,
      d.x,
      d.y,
      dir,
      moving,
      running,
      pose,
    );

    if (newlyVisited) {
      const roomCode = client.room;
      const room = this.roomMemory.getRoom(roomCode);
      const count = room ? room.visitedPlaces.size : 1;
      void Promise.all([
        this.roomsService.recordVisitedPlace(roomCode, newlyVisited),
        this.inventoryService.addLocationCollectible(roomCode, client.role, newlyVisited),
        this.questsService.updateQuestProgress(roomCode, 'explore_world', count),
      ]).catch((err) => this.logger.error('Failed saving visited zone', err));
    }

    const partner = this.roomMemory.getPartner(client);
    if (partner) {
      const out = {
        x: client.x,
        y: client.y,
        dir: client.dir,
        moving,
        running,
        pose,
        pl: isFiniteNumber(d.pl) ? clamp(Math.round(d.pl), 0, 30000) : 0,
        face: d.face === 'left' || d.face === 'right' ? d.face : null,
        ...(d.tp ? { tp: 1 } : {}),
      };
      this.send(partner, WS_EVENTS.PLAYER_MOVE, out, client.room, client.role);
    }
  }

  @SubscribeMessage(WS_EVENTS.PLAYER_EMOTE)
  handleEmote(@ConnectedSocket() socket: WebSocket, @MessageBody() payload: WsPayload): void {
    const client = this.consumeQuota(socket);
    if (!client || !client.room || !client.role) return;

    const emote = payload?.data?.emote;
    if (typeof emote !== 'string' || !VALID_EMOTES.has(emote)) return;

    const partner = this.roomMemory.getPartner(client);
    if (partner) {
      this.send(partner, WS_EVENTS.PLAYER_EMOTE, { emote }, client.room, client.role);
    }
  }

  @SubscribeMessage(WS_EVENTS.PLAYER_ACTION)
  async handleAction(
    @ConnectedSocket() socket: WebSocket,
    @MessageBody() payload: WsPayload,
  ): Promise<void> {
    const client = this.consumeQuota(socket);
    if (!client || !client.room || !client.role) return;

    const d = payload?.data ?? {};
    const action = d.action;
    if (typeof action !== 'string' || !VALID_ACTIONS.has(action)) return;

    const roomCode = client.room;
    const room = this.roomMemory.getRoom(roomCode);
    if (!room) return;
    room.lastActivity = Date.now();

    const partner = this.roomMemory.getPartner(client);
    const dist = partner ? this.roomMemory.distanceBetween(client, partner) : Infinity;
    let out: Record<string, unknown> = { action };

    switch (action) {
      case 'hug':
      case 'kiss': {
        if (!partner || dist > MOVEMENT_CONSTANTS.NEAR_DIST + 48) return;
        if (!isFiniteNumber(d.mx) || !isFiniteNumber(d.my)) return;
        if (d.left !== 'male' && d.left !== 'female') return;
        out = { action, mx: d.mx, my: d.my, left: d.left };
        void this.coupleSessionsService
          .incrementStat(roomCode, action === 'hug' ? 'hugsCount' : 'kissesCount')
          .catch(() => undefined);
        break;
      }
      case 'hands': {
        const on = Boolean(d.on);
        if (on && (!partner || dist > MOVEMENT_CONSTANTS.NEAR_DIST + 56)) return;
        room.holding = on && Boolean(partner);
        out = { action: 'hands', on };
        break;
      }
      case 'dance': {
        const couple = Boolean(d.couple) && Boolean(partner) && dist <= MOVEMENT_CONSTANTS.NEAR_FAR_DIST + 50;
        out = { action: 'dance', couple };
        void this.coupleSessionsService.incrementStat(roomCode, 'dancesCount').catch(() => undefined);
        break;
      }
      case 'rose': {
        if (!partner || dist > MOVEMENT_CONSTANTS.NEAR_FAR_DIST + 50) return;
        let kind =
          typeof d.kind === 'string' && VALID_FLOWER_KINDS.has(d.kind) ? d.kind : 'rose';
        try {
          kind = await this.inventoryService.consumeAndGiftFlower(
            roomCode,
            client.role,
            partner.role!,
          );
        } catch (err) {
          this.logger.error('Failed flower gift persistence', err);
        }
        out = { action: 'rose', kind };
        break;
      }
      case 'heart': {
        if (!isFiniteNumber(d.id)) return;
        const id = Math.trunc(d.id);
        if (id < 0 || id >= HIDDEN_HEART_COUNT) return;
        if (!room.foundHearts.has(id)) {
          room.foundHearts.add(id);
          room.stats.hearts = room.foundHearts.size;
          void Promise.all([
            this.roomsService.recordHeartFound(roomCode, id),
            this.roomsService.syncHeartCount(roomCode, room.foundHearts.size),
            this.inventoryService.addHeartCollectible(roomCode, client.role, id),
            this.coupleSessionsService.incrementStat(roomCode, 'heartsFound'),
            this.questsService.updateQuestProgress(
              roomCode,
              'find_hearts',
              room.foundHearts.size,
            ),
          ]).catch((err) => this.logger.error('Failed heart persistence', err));
        }
        out = { action: 'heart', id };
        break;
      }
      case 'pick': {
        if (!isFiniteNumber(d.id)) return;
        const id = Math.trunc(d.id);
        if (id < 0 || id >= COLLECTIBLE_FLOWER_COUNT) return;
        const now = Date.now();
        const regrowAt = room.pickedFlowers.get(id) ?? 0;
        if (regrowAt > now) return;
        room.pickedFlowers.set(id, now + 120000);
        room.stats.picked += 1;
        room.stats.together += 1;
        const kind =
          typeof d.kind === 'string' && VALID_FLOWER_KINDS.has(d.kind)
            ? d.kind
            : FLOWER_KIND_FALLBACK[id % FLOWER_KIND_FALLBACK.length];
        void Promise.all([
          this.inventoryService.addFlower(roomCode, client.role, kind),
          this.roomsService.recordFlowerPicked(roomCode),
          this.coupleSessionsService.incrementStat(roomCode, 'flowersTogether'),
          this.questsService.updateQuestProgress(roomCode, 'gather_bouquet', room.stats.together),
        ]).catch((err) => this.logger.error('Failed flower pick persistence', err));
        out = { action: 'pick', id };
        break;
      }
      case 'carve': {
        if (!room.carved) {
          const maleClient = room.clients.get('male');
          const femaleClient = room.clients.get('female');
          const maleName = maleClient?.name || (client.role === 'male' ? client.name : 'Him');
          const femaleName = femaleClient?.name || (client.role === 'female' ? client.name : 'Her');
          room.carved = {
            a: (maleName || 'Him').slice(0, 10),
            b: (femaleName || 'Her').slice(0, 10),
          };
          void Promise.all([
            this.roomsService.recordCarved(roomCode, room.carved),
            this.questsService.updateQuestProgress(roomCode, 'carve_initials', 1),
          ]).catch((err) => this.logger.error('Failed carve persistence', err));
        }
        out = { action: 'carve' };
        break;
      }
      case 'wish': {
        room.stats.wishes += 1;
        void Promise.all([
          this.roomsService.recordWish(roomCode),
          this.coupleSessionsService.incrementStat(roomCode, 'wishesMade'),
          this.questsService.updateQuestProgress(roomCode, 'fountain_wish', 1),
        ]).catch((err) => this.logger.error('Failed wish persistence', err));
        out = { action: 'wish' };
        break;
      }
      case 'skip': {
        if (!isFiniteNumber(d.x) || !isFiniteNumber(d.y)) return;
        out = {
          action: 'skip',
          x: Math.round(d.x),
          y: Math.round(d.y),
          hops: isFiniteNumber(d.hops) ? clamp(Math.trunc(d.hops), 1, 6) : 1,
        };
        break;
      }
      case 'photo': {
        void this.coupleSessionsService.incrementStat(roomCode, 'photosTaken').catch(() => undefined);
        out = { action: 'photo' };
        break;
      }
      case 'blowkiss':
      case 'hop':
      case 'piano': {
        out = { action };
        break;
      }
    }

    if (partner) {
      this.send(partner, WS_EVENTS.PLAYER_ACTION, out, roomCode, client.role);
    }
  }

  @SubscribeMessage(WS_EVENTS.CHAT_MESSAGE)
  handleChat(@ConnectedSocket() socket: WebSocket, @MessageBody() payload: WsPayload): void {
    const client = this.consumeQuota(socket);
    if (!client || !client.room || !client.role || !client.name) return;

    const d = payload?.data ?? {};
    const text = cleanText(d.text, 240);
    if (!text) return;
    const ts =
      isFiniteNumber(d.ts) && Math.abs(d.ts - Date.now()) < 864e5 ? d.ts : Date.now();

    const room = this.roomMemory.getRoom(client.room);
    if (room) {
      room.lastActivity = Date.now();
      if (room.chatPersistence) {
        void this.chatService
          .saveMessage({
            roomCode: client.room,
            senderId: client.playerId ? new Types.ObjectId(client.playerId) : undefined,
            senderRole: client.role,
            senderName: client.name,
            message: text,
            timestamp: new Date(ts),
          })
          .catch((err) => this.logger.error('Failed saving chat message', err));
      }
    }

    const partner = this.roomMemory.getPartner(client);
    if (partner) {
      this.send(partner, WS_EVENTS.CHAT_MESSAGE, { text, ts }, client.room, client.role);
    }
  }

  @SubscribeMessage(WS_EVENTS.TYPING_STATUS)
  handleTyping(@ConnectedSocket() socket: WebSocket, @MessageBody() payload: WsPayload): void {
    const client = this.consumeQuota(socket);
    if (!client || !client.room || !client.role) return;

    const partner = this.roomMemory.getPartner(client);
    if (partner) {
      this.send(
        partner,
        WS_EVENTS.TYPING_STATUS,
        { typing: Boolean(payload?.data?.typing) },
        client.room,
        client.role,
      );
    }
  }

  @SubscribeMessage(WS_EVENTS.GAME_STATE)
  handleGameState(@ConnectedSocket() socket: WebSocket, @MessageBody() payload: WsPayload): void {
    const client = this.consumeQuota(socket);
    if (!client || !client.room || !client.role) return;

    const d = payload?.data ?? {};
    if (isFiniteNumber(d.x) && isFiniteNumber(d.y)) {
      const dir =
        typeof d.dir === 'string' && VALID_DIRS.has(d.dir) ? (d.dir as Direction) : client.dir;
      const pose =
        typeof d.pose === 'string' && VALID_POSES.has(d.pose) ? (d.pose as Pose) : null;
      this.roomMemory.updatePosition(client, d.x, d.y, dir, false, false, pose);
    }

    const partner = this.roomMemory.getPartner(client);
    if (partner) {
      this.send(partner, WS_EVENTS.GAME_STATE, d, client.room, client.role);
    }
  }
}
