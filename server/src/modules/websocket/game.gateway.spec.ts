import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import { WebSocket } from 'ws';
import { WS_EVENTS } from '../../../../shared/events';
import { ChatService } from '../chat/chat.service';
import { CoupleSessionsService } from '../couple-sessions/couple-sessions.service';
import { InventoryService } from '../inventory/inventory.service';
import { PlayersService } from '../players/players.service';
import { QuestsService } from '../quests/quests.service';
import { RoomMemoryService } from '../rooms/room-memory.service';
import { RoomsService } from '../rooms/rooms.service';
import { GameGateway } from './game.gateway';

class MockSocket {
  readyState: number = WebSocket.OPEN;
  sent: Array<Record<string, unknown>> = [];
  closed = false;
  closeCode?: number;
  handlers = new Map<string, Array<(...args: unknown[]) => void>>();

  on(ev: string, cb: (...args: unknown[]) => void) {
    const list = this.handlers.get(ev) || [];
    list.push(cb);
    this.handlers.set(ev, list);
    return this;
  }

  send(raw: string) {
    this.sent.push(JSON.parse(raw));
  }

  close(code?: number) {
    this.closed = true;
    this.closeCode = code;
    this.readyState = WebSocket.CLOSED;
  }

  terminate() {
    this.close(1006);
  }
}

describe('GameGateway', () => {
  let gateway: GameGateway;
  let roomMemory: RoomMemoryService;

  beforeEach(() => {
    roomMemory = new RoomMemoryService();
    const roomsService = {
      createOrGetRoom: jest.fn(async ({ roomCode }: { roomCode: string }) => ({
        roomCode,
        config: { chatPersistence: true, maxPlayers: 2 },
        worldState: {
          carved: null,
          foundHearts: [],
          visitedPlaces: ['meadow'],
          stats: { picked: 0, together: 0, wishes: 0, hearts: 0 },
        },
      })),
      recordPlayerJoin: jest.fn(async () => ({})),
      recordPlayerLeave: jest.fn(async () => undefined),
      recordVisitedPlace: jest.fn(async () => undefined),
      recordHeartFound: jest.fn(async () => undefined),
      syncHeartCount: jest.fn(async () => undefined),
      recordFlowerPicked: jest.fn(async () => undefined),
      recordCarved: jest.fn(async () => undefined),
      recordWish: jest.fn(async () => undefined),
    } as unknown as RoomsService;

    const playersService = {
      upsertPlayer: jest.fn(async () => ({ _id: new Types.ObjectId() })),
    } as unknown as PlayersService;

    const coupleSessionsService = {
      upsertMember: jest.fn(async () => ({})),
      incrementStat: jest.fn(async () => undefined),
    } as unknown as CoupleSessionsService;

    const inventoryService = {
      ensureInventory: jest.fn(async () => ({
        flowers: [],
        gifts: { given: 0, received: 0 },
      })),
      consumeAndGiftFlower: jest.fn(async () => 'rose'),
      addFlower: jest.fn(async () => undefined),
      addHeartCollectible: jest.fn(async () => undefined),
      addLocationCollectible: jest.fn(async () => undefined),
    } as unknown as InventoryService;

    const questsService = {
      ensureRoomQuests: jest.fn(async () => ({ activeQuests: [], completedQuests: [] })),
      updateQuestProgress: jest.fn(async () => null),
    } as unknown as QuestsService;

    const chatService = {
      getHistory: jest.fn(async () => []),
      saveMessage: jest.fn(async () => ({})),
    } as unknown as ChatService;

    const configService = {
      get: jest.fn(() => undefined),
    } as unknown as ConfigService;

    gateway = new GameGateway(
      roomMemory,
      roomsService,
      playersService,
      coupleSessionsService,
      inventoryService,
      questsService,
      chatService,
      configService,
    );
  });

  it('enforces two-player room roles, reconnects, stamps from, and validates proximity', async () => {
    const sMale = new MockSocket();
    const sDupMale = new MockSocket();
    const sFemale = new MockSocket();
    const sThird = new MockSocket();

    gateway.handleConnection(sMale as unknown as WebSocket);
    gateway.handleConnection(sDupMale as unknown as WebSocket);
    gateway.handleConnection(sFemale as unknown as WebSocket);
    gateway.handleConnection(sThird as unknown as WebSocket);

    // Invalid room code check
    await gateway.handleJoinRoom(sMale as unknown as WebSocket, {
      room: 'A!',
      data: { name: 'Alex', role: 'male', clientId: 'c1' },
    });
    expect(sMale.sent.at(-1)?.type).toBe(WS_EVENTS.ERROR);

    // Valid male join
    await gateway.handleJoinRoom(sMale as unknown as WebSocket, {
      room: 'rose-1234',
      data: { name: 'Alex', role: 'male', clientId: 'c1' },
    });
    expect(sMale.sent.at(-1)?.type).toBe(WS_EVENTS.PLAYER_JOINED);

    // Duplicate male role rejected with exact message
    await gateway.handleJoinRoom(sDupMale as unknown as WebSocket, {
      room: 'rose-1234',
      data: { name: 'Other', role: 'male', clientId: 'c2' },
    });
    expect(sDupMale.sent.at(-1)).toEqual({
      type: WS_EVENTS.ROLE_TAKEN,
      data: {
        role: 'male',
        message: 'This role is already taken. Please select the other character.',
      },
    });

    // Female joins
    await gateway.handleJoinRoom(sFemale as unknown as WebSocket, {
      room: 'rose-1234',
      data: { name: 'Mia', role: 'female', clientId: 'c3' },
    });
    expect(sFemale.sent.at(-1)?.type).toBe(WS_EVENTS.PLAYER_JOINED);
    expect(sMale.sent.at(-1)?.type).toBe(WS_EVENTS.PLAYER_JOINED);

    // 3rd player gets ROOM_FULL
    await gateway.handleJoinRoom(sThird as unknown as WebSocket, {
      room: 'rose-1234',
      data: { name: 'Third', role: 'female', clientId: 'c4' },
    });
    expect(sThird.sent.at(-1)?.type).toBe(WS_EVENTS.ROOM_FULL);

    // Server stamps `from` on relayed chat message
    gateway.handleChat(sMale as unknown as WebSocket, {
      room: 'rose-1234',
      data: { text: 'Hello love', ts: Date.now() },
    });
    expect(sFemale.sent.at(-1)).toMatchObject({
      type: WS_EVENTS.CHAT_MESSAGE,
      room: 'rose-1234',
      from: 'male',
      data: { text: 'Hello love' },
    });

    // Out-of-range hug is blocked by server proximity check
    gateway.handleMove(sMale as unknown as WebSocket, {
      room: 'rose-1234',
      data: { x: 100, y: 100, dir: 'down', moving: false, running: false },
    });
    gateway.handleMove(sFemale as unknown as WebSocket, {
      room: 'rose-1234',
      data: { x: 800, y: 800, dir: 'down', moving: false, running: false },
    });
    const beforeLen = sFemale.sent.length;
    await gateway.handleAction(sMale as unknown as WebSocket, {
      room: 'rose-1234',
      data: { action: 'hug', mx: 450, my: 450, left: 'male' },
    });
    expect(sFemale.sent.length).toBe(beforeLen);

    // PING -> PONG
    gateway.handlePing(sMale as unknown as WebSocket, { data: { t: 12345 } });
    expect(sMale.sent.at(-1)).toEqual({ type: WS_EVENTS.PONG, data: { t: 12345 } });
  });
});
