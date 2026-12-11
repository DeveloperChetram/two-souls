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
import { NETWORK_LIMITS } from '../../../../shared/constants';
import {
  ACTION_BY_ID,
  DEFAULT_MAP_ID,
  isActionId,
  isDirection,
  isEmoteId,
  isOutfitId,
  isPose,
} from '../../../../shared/content';
import { Direction, PlayerRole, Pose, WS_EVENTS } from '../../../../shared/events';
import {
  generateReconnectToken,
  hashReconnectToken,
  verifyReconnectToken,
} from '../../utils/auth';
import {
  clamp,
  cleanName,
  cleanRoomCode,
  cleanText,
  isFiniteNumber,
  isValidRole,
  isValidRoomCode,
} from '../../utils/sanitize';
import { SPAWN_POSITIONS } from '../../utils/world-data';
import { ChatService } from '../chat/chat.service';
import { CoupleSessionsService } from '../couple-sessions/couple-sessions.service';
import { GameEventBus } from '../events/game-event-bus';
import { InventoryService } from '../inventory/inventory.service';
import { PlayersService } from '../players/players.service';
import { QuestsService } from '../quests/quests.service';
import { ActiveClient, RoomMemoryService } from '../rooms/room-memory.service';
import { RoomsService } from '../rooms/rooms.service';
import { WorldEventsService } from '../world-events/world-events.service';
import { type ActionHandler, createActionHandlers } from './action-handlers';
import { CoupleActionManager } from './couple-actions';

interface WsPayload {
  room?: unknown;
  data?: Record<string, unknown>;
}

@Injectable()
@WebSocketGateway({ maxPayload: NETWORK_LIMITS.MAX_MSG_BYTES })
export class GameGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(GameGateway.name);
  private readonly maxPerSec: number;
  private readonly idleTimeoutMs: number;
  private idleInterval?: NodeJS.Timeout;
  private unsubscribeWorldEvents?: () => void;
  /** Last time each client performed each action with a `cooldownMs`. */
  private readonly actionCooldowns = new WeakMap<ActiveClient, Map<string, number>>();
  private readonly actionHandlers: Record<string, ActionHandler>;
  private readonly coupleActions: CoupleActionManager;

  constructor(
    private readonly roomMemory: RoomMemoryService,
    private readonly roomsService: RoomsService,
    private readonly playersService: PlayersService,
    private readonly coupleSessionsService: CoupleSessionsService,
    private readonly inventoryService: InventoryService,
    private readonly questsService: QuestsService,
    private readonly chatService: ChatService,
    private readonly configService: ConfigService,
    private readonly bus: GameEventBus,
    private readonly worldEvents: WorldEventsService,
  ) {
    this.maxPerSec =
      this.configService.get<number>('app.wsMaxMsgPerSec') ?? NETWORK_LIMITS.MAX_MSG_PER_SEC;
    this.idleTimeoutMs =
      this.configService.get<number>('app.wsIdleTimeoutMs') ?? NETWORK_LIMITS.IDLE_TIMEOUT_MS;
    this.actionHandlers = createActionHandlers({
      roomsService,
      inventoryService,
      coupleSessionsService,
      bus,
      logger: this.logger,
    });
    this.coupleActions = new CoupleActionManager({
      roomMemory,
      bus,
      send: (client, type, data, room, from) => this.send(client, type, data, room, from),
      logger: this.logger,
    });
  }

  onModuleInit(): void {
    this.unsubscribeWorldEvents = this.bus.on('world.events.changed', ({ active, started }) => {
      for (const client of this.roomMemory.getAllClients()) {
        if (client.room && client.role) {
          this.send(client, WS_EVENTS.WORLD_EVENT_STATE, { active, started }, client.room);
        }
      }
    });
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
    this.unsubscribeWorldEvents?.();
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
    this.roomMemory.clearReconnectToken(client);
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
    this.coupleActions.onPlayerLeft(room, role);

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
    const reconnectTokenInput = typeof d.reconnectToken === 'string' ? d.reconnectToken : '';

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
    if (holder && verifyReconnectToken(reconnectTokenInput, holder.reconnectTokenHash)) {
      activeRoom.clients.delete(role);
      this.coupleActions.onPlayerLeft(activeRoom, role);
      this.roomMemory.clearReconnectToken(holder);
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

    const reconnectToken = generateReconnectToken();
    client.room = roomCode;
    client.role = role;
    client.name = name;
    client.clientId = '';
    this.roomMemory.setReconnectTokenHash(client, hashReconnectToken(reconnectToken));
    client.x = SPAWN_POSITIONS[role].x;
    client.y = SPAWN_POSITIONS[role].y;
    client.dir = 'down';
    client.mapId = DEFAULT_MAP_ID;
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
    let coupleStats: Record<string, number> = {};
    let quests: unknown = null;

    try {
      const playerDoc = await this.playersService.upsertPlayer({
        name,
        role,
        roomCode,
      });
      playerId = playerDoc._id;
      client.playerId = String(playerDoc._id);

      await Promise.all([
        this.roomsService.recordPlayerJoin(
          roomCode,
          role,
          name,
          '',
          activeRoom.clients.size,
        ),
        this.coupleSessionsService
          .upsertMember(roomCode, role, name, playerDoc._id)
          .then((session) => {
            coupleStats = numericStats(session?.stats);
          }),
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
        reconnectToken,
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
          coupleStats,
          chatPersistence: activeRoom.chatPersistence,
          chatHistory,
          quests,
          worldEvents: this.worldEvents.current(),
          snowmen: Object.fromEntries(activeRoom.snowmen),
          clockOffsetMs: activeRoom.clockOffsetMs,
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

    const dir: Direction = isDirection(d.dir) ? d.dir : client.dir;
    const pose: Pose | null = isPose(d.pose) ? d.pose : null;
    const moving = Boolean(d.moving);
    const running = Boolean(d.running);
    client.outfit = isOutfitId(d.outfit) ? d.outfit : null;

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
      ]).catch((err) => this.logger.error('Failed saving visited zone', err));
      this.bus.emit('stat.changed', { roomCode, stat: 'placesVisited', value: count });
    }
    this.coupleActions.checkDistance(client);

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
        outfit: client.outfit,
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
    if (!isEmoteId(emote)) return;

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
    if (!isActionId(action)) return;
    const def = ACTION_BY_ID[action];
    if (def.event && !this.worldEvents.isActive(def.event)) return;
    if (def.cooldownMs && !this.takeActionCooldown(client, action, def.cooldownMs)) return;

    const roomCode = client.room;
    const room = this.roomMemory.getRoom(roomCode);
    if (!room) return;
    room.lastActivity = Date.now();

    const partner = this.roomMemory.getPartner(client);
    const dist = partner ? this.roomMemory.distanceBetween(client, partner) : Infinity;
    if (def.requiresPartner && (!partner || dist > (def.maxPartnerDist ?? Infinity))) return;

    const out = await this.actionHandlers[action]({
      def,
      data: d,
      client: client as ActiveClient & { room: string; role: PlayerRole },
      room,
      partner: partner ?? null,
      dist,
    });
    if (!out) return;

    if (partner) {
      this.send(partner, WS_EVENTS.PLAYER_ACTION, { ...out, action }, roomCode, client.role);
    }
    this.bus.emit('action.performed', { roomCode, role: client.role, action, stat: def.stat });
  }

  /** True (and starts the cooldown) when the client may perform the action now. */
  private takeActionCooldown(client: ActiveClient, action: string, cooldownMs: number): boolean {
    let last = this.actionCooldowns.get(client);
    if (!last) {
      last = new Map();
      this.actionCooldowns.set(client, last);
    }
    const t = Date.now();
    if (t - (last.get(action) ?? -Infinity) < cooldownMs) return false;
    last.set(action, t);
    return true;
  }

  @SubscribeMessage(WS_EVENTS.COUPLE_REQUEST)
  handleCoupleRequest(@ConnectedSocket() socket: WebSocket, @MessageBody() payload: WsPayload): void {
    const client = this.consumeQuota(socket);
    if (client) this.coupleActions.request(client, payload?.data ?? {});
  }

  @SubscribeMessage(WS_EVENTS.COUPLE_RESPONSE)
  handleCoupleResponse(@ConnectedSocket() socket: WebSocket, @MessageBody() payload: WsPayload): void {
    const client = this.consumeQuota(socket);
    if (client) this.coupleActions.respond(client, payload?.data ?? {});
  }

  @SubscribeMessage(WS_EVENTS.COUPLE_EFFORT)
  handleCoupleEffort(@ConnectedSocket() socket: WebSocket, @MessageBody() payload: WsPayload): void {
    const client = this.consumeQuota(socket);
    if (client) this.coupleActions.effort(client, payload?.data ?? {});
  }

  @SubscribeMessage(WS_EVENTS.COUPLE_PREFS)
  handleCouplePrefs(@ConnectedSocket() socket: WebSocket, @MessageBody() payload: WsPayload): void {
    const client = this.consumeQuota(socket);
    if (client) this.coupleActions.prefs(client, payload?.data ?? {});
  }

  @SubscribeMessage(WS_EVENTS.COUPLE_CANCEL)
  handleCoupleCancel(@ConnectedSocket() socket: WebSocket): void {
    const client = this.consumeQuota(socket);
    if (client) this.coupleActions.cancel(client);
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
      const dir = isDirection(d.dir) ? d.dir : client.dir;
      const pose = isPose(d.pose) ? d.pose : null;
      this.roomMemory.updatePosition(client, d.x, d.y, dir, false, false, pose);
    }

    const partner = this.roomMemory.getPartner(client);
    if (partner) {
      this.send(partner, WS_EVENTS.GAME_STATE, d, client.room, client.role);
    }
  }
}

/** Couple stats as plain numbers, safe to send to the client. */
function numericStats(stats: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (stats && typeof stats === 'object') {
    for (const [k, v] of Object.entries(stats)) {
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    }
  }
  return out;
}
