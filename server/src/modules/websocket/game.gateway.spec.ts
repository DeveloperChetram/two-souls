import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import { WebSocket } from 'ws';
import { TILE_SIZE } from '../../../../shared/constants';
import { COUPLE_ACTION_BY_ID, MAP_BY_ID, MORNING_PHASE, SNOWMAN_STEPS, dayPhase } from '../../../../shared/content';
import { WS_EVENTS } from '../../../../shared/events';
import { ChatService } from '../chat/chat.service';
import { CoupleSessionsService } from '../couple-sessions/couple-sessions.service';
import { GameEventBus } from '../events/game-event-bus';
import { InventoryService } from '../inventory/inventory.service';
import { PlayersService } from '../players/players.service';
import { QuestsService } from '../quests/quests.service';
import { RoomMemoryService } from '../rooms/room-memory.service';
import { RoomsService } from '../rooms/rooms.service';
import { WorldEventsService } from '../world-events/world-events.service';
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
  let bus: GameEventBus;
  let worldEvents: WorldEventsService;
  let clock: number;
  const MIN = 60000;
  // A June time (no season) 10 minutes into a 45-minute shooting-star cycle: no stars.
  const quietJune = () => Math.floor(Date.UTC(2026, 5, 3) / (45 * MIN)) * 45 * MIN + 10 * MIN;

  beforeEach(() => {
    roomMemory = new RoomMemoryService();
    bus = new GameEventBus();
    clock = quietJune();
    worldEvents = new WorldEventsService(bus, { clock: () => clock });
    worldEvents.tick();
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
      bus,
      worldEvents,
    );
  });

  it('enforces strong room codes, secret reconnect tokens, stamps from, and validates proximity', async () => {
    const roomCode = 'a3f9-2c81-7d4b-9e01';
    const sMale = new MockSocket();
    const sDupMale = new MockSocket();
    const sMaleReconnect = new MockSocket();
    const sFemale = new MockSocket();
    const sThird = new MockSocket();

    gateway.handleConnection(sMale as unknown as WebSocket);
    gateway.handleConnection(sDupMale as unknown as WebSocket);
    gateway.handleConnection(sMaleReconnect as unknown as WebSocket);
    gateway.handleConnection(sFemale as unknown as WebSocket);
    gateway.handleConnection(sThird as unknown as WebSocket);

    // Invalid / short guessable room codes rejected
    await gateway.handleJoinRoom(sMale as unknown as WebSocket, {
      room: 'A!',
      data: { name: 'Alex', role: 'male' },
    });
    expect(sMale.sent.at(-1)?.type).toBe(WS_EVENTS.ERROR);

    await gateway.handleJoinRoom(sMale as unknown as WebSocket, {
      room: 'rose-1234',
      data: { name: 'Alex', role: 'male' },
    });
    expect(sMale.sent.at(-1)?.type).toBe(WS_EVENTS.ERROR);

    // Valid male join issues a secret reconnectToken
    await gateway.handleJoinRoom(sMale as unknown as WebSocket, {
      room: roomCode,
      data: { name: 'Alex', role: 'male' },
    });
    const maleJoined = sMale.sent.at(-1) as { type: string; data: { reconnectToken?: string } };
    expect(maleJoined.type).toBe(WS_EVENTS.PLAYER_JOINED);
    expect(typeof maleJoined.data.reconnectToken).toBe('string');
    const maleToken = maleJoined.data.reconnectToken!;

    // Attacker trying to hijack with clientId or wrong token is rejected without kicking sMale
    await gateway.handleJoinRoom(sDupMale as unknown as WebSocket, {
      room: roomCode,
      data: { name: 'Other', role: 'male', clientId: 'c1', reconnectToken: 'wrong-token-12345678901234567890' },
    });
    expect(sDupMale.sent.at(-1)).toEqual({
      type: WS_EVENTS.ROLE_TAKEN,
      data: {
        role: 'male',
        message: 'This role is already taken. Please select the other character.',
      },
    });
    expect(sMale.closed).toBe(false);

    // Legitimate player reconnecting with server-issued reconnectToken succeeds & closes old socket
    await gateway.handleJoinRoom(sMaleReconnect as unknown as WebSocket, {
      room: roomCode,
      data: { name: 'Alex', role: 'male', reconnectToken: maleToken },
    });
    const reconnected = sMaleReconnect.sent.at(-1) as { type: string; data: { reconnectToken?: string } };
    expect(reconnected.type).toBe(WS_EVENTS.PLAYER_JOINED);
    expect(sMale.closed).toBe(true);
    expect(sMale.closeCode).toBe(4002);
    expect(typeof reconnected.data.reconnectToken).toBe('string');
    expect(reconnected.data.reconnectToken).not.toBe(maleToken);

    // Female joins; partner notification never exposes reconnectToken
    await gateway.handleJoinRoom(sFemale as unknown as WebSocket, {
      room: roomCode,
      data: { name: 'Mia', role: 'female' },
    });
    expect(sFemale.sent.at(-1)?.type).toBe(WS_EVENTS.PLAYER_JOINED);
    const partnerNotice = sMaleReconnect.sent.at(-1) as { type: string; data: Record<string, unknown> };
    expect(partnerNotice.type).toBe(WS_EVENTS.PLAYER_JOINED);
    expect(partnerNotice.data.reconnectToken).toBeUndefined();

    // 3rd player gets ROOM_FULL
    await gateway.handleJoinRoom(sThird as unknown as WebSocket, {
      room: roomCode,
      data: { name: 'Third', role: 'female' },
    });
    expect(sThird.sent.at(-1)?.type).toBe(WS_EVENTS.ROOM_FULL);

    // Server stamps `from` on relayed chat message
    gateway.handleChat(sMaleReconnect as unknown as WebSocket, {
      room: roomCode,
      data: { text: 'Hello love', ts: Date.now() },
    });
    expect(sFemale.sent.at(-1)).toMatchObject({
      type: WS_EVENTS.CHAT_MESSAGE,
      room: roomCode,
      from: 'male',
      data: { text: 'Hello love' },
    });

    // Out-of-range hug is blocked by server proximity check
    gateway.handleMove(sMaleReconnect as unknown as WebSocket, {
      room: roomCode,
      data: { x: 100, y: 100, dir: 'down', moving: false, running: false },
    });
    gateway.handleMove(sFemale as unknown as WebSocket, {
      room: roomCode,
      data: { x: 800, y: 800, dir: 'down', moving: false, running: false },
    });
    const beforeLen = sFemale.sent.length;
    await gateway.handleAction(sMaleReconnect as unknown as WebSocket, {
      room: roomCode,
      data: { action: 'hug', mx: 450, my: 450, left: 'male' },
    });
    expect(sFemale.sent.length).toBe(beforeLen);

    // PING -> PONG
    gateway.handlePing(sMaleReconnect as unknown as WebSocket, { data: { t: 12345 } });
    expect(sMaleReconnect.sent.at(-1)).toEqual({ type: WS_EVENTS.PONG, data: { t: 12345 } });
  });

  it('dispatches emotes and actions through the shared content registry', async () => {
    const roomCode = 'b7c1-4e2a-9f30-6d58';
    const sMale = new MockSocket();
    const sFemale = new MockSocket();
    const male = sMale as unknown as WebSocket;
    const female = sFemale as unknown as WebSocket;
    gateway.handleConnection(male);
    gateway.handleConnection(female);
    await gateway.handleJoinRoom(male, { room: roomCode, data: { name: 'Alex', role: 'male' } });
    await gateway.handleJoinRoom(female, { room: roomCode, data: { name: 'Mia', role: 'female' } });

    gateway.handleMove(male, { room: roomCode, data: { x: 600, y: 500, dir: 'right' } });
    gateway.handleMove(female, { room: roomCode, data: { x: 630, y: 500, dir: 'left' } });

    const relayed = async (fn: () => unknown) => {
      const before = sFemale.sent.length;
      await fn();
      return sFemale.sent.slice(before);
    };

    // Known emote relays, unknown emote is dropped
    expect(await relayed(() => gateway.handleEmote(male, { data: { emote: 'wave' } }))).toEqual([
      expect.objectContaining({ type: WS_EVENTS.PLAYER_EMOTE, data: { emote: 'wave' } }),
    ]);
    expect(await relayed(() => gateway.handleEmote(male, { data: { emote: 'nope' } }))).toEqual([]);

    // Unknown action and prototype keys are dropped
    expect(await relayed(() => gateway.handleAction(male, { data: { action: 'teleport' } }))).toEqual([]);
    expect(await relayed(() => gateway.handleAction(male, { data: { action: 'toString' } }))).toEqual([]);

    // Hug in range relays with action + validated payload
    expect(
      await relayed(() =>
        gateway.handleAction(male, { data: { action: 'hug', mx: 615, my: 500, left: 'male', junk: 1 } }),
      ),
    ).toEqual([
      expect.objectContaining({
        type: WS_EVENTS.PLAYER_ACTION,
        from: 'male',
        data: { action: 'hug', mx: 615, my: 500, left: 'male' },
      }),
    ]);

    // Handler-level validation: hug with bad payload, out-of-range heart id
    expect(await relayed(() => gateway.handleAction(male, { data: { action: 'hug', mx: 'x' } }))).toEqual([]);
    expect(await relayed(() => gateway.handleAction(male, { data: { action: 'heart', id: 999 } }))).toEqual([]);

    // Picking a flower relays once, then is rejected until it regrows
    expect(await relayed(() => gateway.handleAction(male, { data: { action: 'pick', id: 3 } }))).toEqual([
      expect.objectContaining({ data: { action: 'pick', id: 3 } }),
    ]);
    expect(await relayed(() => gateway.handleAction(male, { data: { action: 'pick', id: 3 } }))).toEqual([]);

    // Partner-optional action with no extra data
    expect(await relayed(() => gateway.handleAction(male, { data: { action: 'hop' } }))).toEqual([
      expect.objectContaining({ data: { action: 'hop' } }),
    ]);
  });

  describe('couple actions', () => {
    const roomCode = 'c9d2-5f3b-8a41-7e62';
    let sMale: MockSocket;
    let sFemale: MockSocket;
    let male: WebSocket;
    let female: WebSocket;

    const lastOf = (s: MockSocket, type: string) =>
      [...s.sent].reverse().find((m) => m.type === type) as
        | { type: string; from?: string; data: Record<string, unknown> }
        | undefined;

    beforeEach(async () => {
      sMale = new MockSocket();
      sFemale = new MockSocket();
      male = sMale as unknown as WebSocket;
      female = sFemale as unknown as WebSocket;
      gateway.handleConnection(male);
      gateway.handleConnection(female);
      await gateway.handleJoinRoom(male, { room: roomCode, data: { name: 'Alex', role: 'male' } });
      await gateway.handleJoinRoom(female, { room: roomCode, data: { name: 'Mia', role: 'female' } });
      gateway.handleMove(male, { data: { x: 600, y: 500, dir: 'right' } });
      gateway.handleMove(female, { data: { x: 630, y: 500, dir: 'left' } });
    });

    afterEach(() => {
      gateway.handleDisconnect(male);
      gateway.handleDisconnect(female);
    });

    it('asks for consent, then starts on both clients with a server-computed anchor', () => {
      const started = jest.fn();
      bus.on('couple.started', started);

      gateway.handleCoupleRequest(male, { data: { action: 'cuddle' } });
      const prompt = lastOf(sFemale, WS_EVENTS.COUPLE_REQUEST)!;
      expect(prompt).toMatchObject({ from: 'male', data: { action: 'cuddle' } });
      expect(lastOf(sMale, WS_EVENTS.COUPLE_REQUEST)?.data.id).toBe(prompt.data.id);
      expect(lastOf(sFemale, WS_EVENTS.COUPLE_START)).toBeUndefined();

      // Only the asked player can answer, and only with the right id
      gateway.handleCoupleResponse(male, { data: { id: prompt.data.id, accept: true } });
      gateway.handleCoupleResponse(female, { data: { id: 'nope', accept: true } });
      expect(lastOf(sFemale, WS_EVENTS.COUPLE_START)).toBeUndefined();

      gateway.handleCoupleResponse(female, { data: { id: prompt.data.id, accept: true } });
      for (const s of [sMale, sFemale]) {
        expect(lastOf(s, WS_EVENTS.COUPLE_START)).toMatchObject({
          from: 'male',
          data: { action: 'cuddle', initiator: 'male', mx: 615, my: 500, left: 'male' },
        });
      }
      expect(started).toHaveBeenCalledWith(
        expect.objectContaining({ roomCode, action: 'cuddle', stat: 'cuddlesCount' }),
      );

      // Busy while running; either player can stop it
      gateway.handleCoupleRequest(female, { data: { action: 'slow_dance' } });
      expect(lastOf(sFemale, WS_EVENTS.COUPLE_DECLINED)?.data.reason).toBe('busy');
      gateway.handleCoupleCancel(female);
      expect(lastOf(sMale, WS_EVENTS.COUPLE_END)?.data).toMatchObject({ reason: 'cancelled', by: 'female' });
    });

    it('declines, applies a cooldown, rejects far or unknown requests, and skips consent when not required', () => {
      gateway.handleCoupleRequest(male, { data: { action: 'teleport' } });
      gateway.handleCoupleRequest(male, { data: { action: 'toString' } });
      expect(sFemale.sent.some((m) => m.type === WS_EVENTS.COUPLE_REQUEST)).toBe(false);

      gateway.handleCoupleRequest(male, { data: { action: 'cuddle' } });
      const id = lastOf(sFemale, WS_EVENTS.COUPLE_REQUEST)!.data.id;
      gateway.handleCoupleResponse(female, { data: { id, accept: false } });
      expect(lastOf(sMale, WS_EVENTS.COUPLE_DECLINED)?.data).toMatchObject({ id, reason: 'declined' });

      gateway.handleCoupleRequest(male, { data: { action: 'cuddle' } });
      expect(lastOf(sMale, WS_EVENTS.COUPLE_DECLINED)?.data.reason).toBe('cooldown');

      // Partner may ask; consent-free action starts immediately
      gateway.handleCoupleRequest(female, { data: { action: 'nuzzle' } });
      expect(lastOf(sMale, WS_EVENTS.COUPLE_START)?.data).toMatchObject({ action: 'nuzzle', initiator: 'female' });
      gateway.handleCoupleCancel(male);

      gateway.handleMove(female, { data: { x: 900, y: 500, dir: 'left' } });
      gateway.handleCoupleRequest(female, { data: { action: 'slow_dance' } });
      expect(lastOf(sFemale, WS_EVENTS.COUPLE_DECLINED)?.data.reason).toBe('too_far');
    });

    it('ends the action when players drift apart or one leaves, and lets requests expire', () => {
      gateway.handleCoupleRequest(male, { data: { action: 'nuzzle' } });
      gateway.handleMove(female, { data: { x: 900, y: 500, dir: 'left' } });
      expect(lastOf(sMale, WS_EVENTS.COUPLE_END)?.data.reason).toBe('apart');

      gateway.handleMove(female, { data: { x: 630, y: 500, dir: 'left' } });
      gateway.handleCoupleRequest(male, { data: { action: 'nuzzle' } });
      gateway.handlePlayerLeft(female);
      expect(lastOf(sMale, WS_EVENTS.COUPLE_END)?.data.reason).toBe('left');
    });

    it('expires an unanswered request', () => {
      jest.useFakeTimers();
      try {
        gateway.handleCoupleRequest(male, { data: { action: 'cuddle' } });
        jest.advanceTimersByTime(16000);
        expect(lastOf(sMale, WS_EVENTS.COUPLE_DECLINED)?.data.reason).toBe('timeout');
        expect(lastOf(sFemale, WS_EVENTS.COUPLE_DECLINED)?.data.reason).toBe('timeout');
      } finally {
        jest.useRealTimers();
      }
    });

    describe('insisting', () => {
      let now = 0;
      let spy: jest.SpyInstance;
      beforeEach(() => {
        now = Date.now();
        spy = jest.spyOn(Date, 'now').mockImplementation(() => now);
      });
      afterEach(() => spy.mockRestore());
      const tap = (who: WebSocket, push: number, id: unknown) => {
        now += 120;
        gateway.handleCoupleEffort(who, { data: { id, push } });
      };

      it('starts a basic action after enough taps, the partner pushing back a step at a time', () => {
        gateway.handleCoupleRequest(male, { data: { action: 'cuddle' } });
        const echo = lastOf(sMale, WS_EVENTS.COUPLE_REQUEST)!;
        expect(echo.data.insist).toBe(true);
        const id = echo.data.id;
        for (let i = 0; i < 5; i++) tap(male, 1, id);
        expect(lastOf(sFemale, WS_EVENTS.COUPLE_EFFORT)?.data.effort).toBeCloseTo(5 / 6, 2);
        tap(female, -1, id);
        expect(lastOf(sMale, WS_EVENTS.COUPLE_EFFORT)?.data.effort).toBeCloseTo(4 / 6, 2);
        // The wrong direction for each player, a stale id: ignored.
        tap(female, 1, id);
        tap(male, -1, id);
        tap(male, 1, 'nope');
        expect(lastOf(sMale, WS_EVENTS.COUPLE_EFFORT)?.data.effort).toBeCloseTo(4 / 6, 2);
        tap(male, 1, id);
        // A second tap right away counts once.
        gateway.handleCoupleEffort(male, { data: { id, push: 1 } });
        expect(lastOf(sMale, WS_EVENTS.COUPLE_EFFORT)?.data.effort).toBeCloseTo(5 / 6, 2);
        expect(lastOf(sFemale, WS_EVENTS.COUPLE_START)).toBeUndefined();
        tap(male, 1, id);
        expect(lastOf(sFemale, WS_EVENTS.COUPLE_START)?.data).toMatchObject({ action: 'cuddle', insisted: true });
      });

      it('still lets the partner say no while being insisted on', () => {
        gateway.handleCoupleRequest(male, { data: { action: 'cuddle' } });
        const id = lastOf(sMale, WS_EVENTS.COUPLE_REQUEST)!.data.id;
        for (let i = 0; i < 5; i++) tap(male, 1, id);
        gateway.handleCoupleResponse(female, { data: { id, accept: false } });
        expect(lastOf(sMale, WS_EVENTS.COUPLE_DECLINED)?.data.reason).toBe('declined');
        tap(male, 1, id);
        expect(lastOf(sMale, WS_EVENTS.COUPLE_START)).toBeUndefined();
      });

      it('insists on intimate actions only when the partner allowed it, with more effort', () => {
        gateway.handleCoupleRequest(male, { data: { action: 'tender_moment' } });
        let id = lastOf(sMale, WS_EVENTS.COUPLE_REQUEST)!.data.id;
        expect(lastOf(sMale, WS_EVENTS.COUPLE_REQUEST)!.data.insist).toBe(false);
        for (let i = 0; i < 20; i++) tap(male, 1, id);
        expect(lastOf(sMale, WS_EVENTS.COUPLE_EFFORT)).toBeUndefined();
        expect(lastOf(sMale, WS_EVENTS.COUPLE_START)).toBeUndefined();

        // She allows it: the waiting request learns it can be insisted on.
        gateway.handleCouplePrefs(female, { data: { insistIntimate: true } });
        expect(lastOf(sMale, WS_EVENTS.COUPLE_EFFORT)?.data).toMatchObject({ id, insist: true });
        gateway.handleCoupleCancel(male);
        now += 4000;
        gateway.handleCoupleRequest(male, { data: { action: 'tender_moment' } });
        id = lastOf(sMale, WS_EVENTS.COUPLE_REQUEST)!.data.id;
        expect(lastOf(sMale, WS_EVENTS.COUPLE_REQUEST)!.data.insist).toBe(true);
        for (let i = 0; i < 11; i++) tap(male, 1, id);
        expect(lastOf(sMale, WS_EVENTS.COUPLE_START)).toBeUndefined();
        tap(male, 1, id);
        expect(lastOf(sMale, WS_EVENTS.COUPLE_START)?.data).toMatchObject({ action: 'tender_moment', insisted: true });
      });
    });

    /** Pixel centre of tile (tx, ty) of a map. */
    const px = (map: 'solang' | 'apple_blossom_cabin', tx: number, ty: number) => {
      const o = MAP_BY_ID[map].origin as { x: number; y: number };
      return { x: (o.x + tx) * TILE_SIZE + TILE_SIZE / 2, y: (o.y + ty) * TILE_SIZE + TILE_SIZE / 2 };
    };
    const moveBoth = (p: { x: number; y: number }) => {
      gateway.handleMove(male, { data: { x: p.x - 14, y: p.y, dir: 'right' } });
      gateway.handleMove(female, { data: { x: p.x + 14, y: p.y, dir: 'left' } });
    };
    const accept = () => {
      const id = lastOf(sFemale, WS_EVENTS.COUPLE_REQUEST)!.data.id;
      gateway.handleCoupleResponse(female, { data: { id, accept: true } });
    };

    it('starts anchored actions only at their spot, centred on it', () => {
      const bed = px('apple_blossom_cabin', 8, 5);
      moveBoth(bed);

      gateway.handleCoupleRequest(male, { data: { action: 'bed_cuddle' } });
      expect(lastOf(sMale, WS_EVENTS.COUPLE_DECLINED)?.data.reason).toBe('wrong_place');
      gateway.handleCoupleRequest(male, { data: { action: 'bed_cuddle', at: { x: bed.x + 200, y: bed.y } } });
      expect(lastOf(sMale, WS_EVENTS.COUPLE_DECLINED)?.data.reason).toBe('wrong_place');
      expect(sFemale.sent.some((m) => m.type === WS_EVENTS.COUPLE_REQUEST)).toBe(false);

      gateway.handleCoupleRequest(male, { data: { action: 'bed_cuddle', at: { x: bed.x + 0.4, y: bed.y } } });
      accept();
      expect(lastOf(sFemale, WS_EVENTS.COUPLE_START)?.data).toMatchObject({
        action: 'bed_cuddle',
        mx: Math.round(bed.x + 0.4),
        my: bed.y,
      });
    });

    it('needs snow for snow angels', () => {
      gateway.handleCoupleRequest(male, { data: { action: 'snow_angels' } });
      expect(lastOf(sMale, WS_EVENTS.COUPLE_DECLINED)?.data.reason).toBe('wrong_place');

      moveBoth(px('solang', 30, 18));
      gateway.handleCoupleRequest(male, { data: { action: 'snow_angels' } });
      accept();
      expect(lastOf(sMale, WS_EVENTS.COUPLE_START)?.data.action).toBe('snow_angels');
    });

    it('keeps a carry going, however far and long, until put down', () => {
      jest.useFakeTimers();
      try {
        for (const action of ['piggyback', 'carry_arms'] as const) {
          gateway.handleCoupleRequest(male, { data: { action } });
          accept();
          const start = lastOf(sMale, WS_EVENTS.COUPLE_START)?.data;
          expect(start?.action).toBe(action);
          expect(start?.durationMs).toBe(0);
          // The carrier walks off; the rider's position lags behind (a door, a hidden tab).
          gateway.handleMove(male, { data: { x: 1400, y: 500, dir: 'right' } });
          jest.advanceTimersByTime(10 * 60 * 1000);
          gateway.handleMove(male, { data: { x: 1500, y: 500, dir: 'right' } });
          expect(lastOf(sMale, WS_EVENTS.COUPLE_END)).toBeUndefined();
          // Put down by the carrier.
          gateway.handleCoupleCancel(male);
          expect(lastOf(sMale, WS_EVENTS.COUPLE_END)?.data.reason).toBe('cancelled');
          sMale.sent.length = 0;
          sFemale.sent.length = 0;
          moveBoth({ x: 600, y: 500 });
          jest.advanceTimersByTime(4000);
        }
      } finally {
        jest.useRealTimers();
      }
    });

    it('wakes the room up in the morning after sleeping together, but not after a cancelled night', () => {
      jest.useFakeTimers();
      try {
        const bed = px('apple_blossom_cabin', 8, 5);
        moveBoth(bed);
        gateway.handleCoupleRequest(male, { data: { action: 'spend_night', at: bed } });
        accept();
        expect(lastOf(sFemale, WS_EVENTS.COUPLE_START)?.data.action).toBe('spend_night');
        gateway.handleCoupleCancel(female);
        expect(lastOf(sMale, WS_EVENTS.WORLD_CLOCK)).toBeUndefined();

        jest.advanceTimersByTime(60000);
        gateway.handleCoupleRequest(female, { data: { action: 'sleep_together', at: bed } });
        gateway.handleCoupleResponse(male, {
          data: { id: lastOf(sMale, WS_EVENTS.COUPLE_REQUEST)!.data.id, accept: true },
        });
        jest.advanceTimersByTime(COUPLE_ACTION_BY_ID.sleep_together.durationMs + 100);
        expect(lastOf(sMale, WS_EVENTS.COUPLE_END)?.data.reason).toBe('done');
        const clockMsg = lastOf(sFemale, WS_EVENTS.WORLD_CLOCK)!;
        expect(clockMsg.data.reason).toBe('morning');
        expect(dayPhase(Date.now(), clockMsg.data.offsetMs as number)).toBeCloseTo(MORNING_PHASE, 2);
      } finally {
        jest.useRealTimers();
      }
    });

    it('builds a snowman by turns', async () => {
      let now = Date.now();
      const spy = jest.spyOn(Date, 'now').mockImplementation(() => now);
      const built = jest.fn();
      bus.on('action.performed', built);
      try {
        const step = async (who: WebSocket, stage: number, site = 'solang_meadow') => {
          now += 1000;
          const before = sFemale.sent.length + sMale.sent.length;
          await gateway.handleAction(who, { data: { action: 'snowman', site, stage } });
          return sFemale.sent.length + sMale.sent.length > before;
        };
        expect(await step(male, 2)).toBe(false);
        expect(await step(male, 1, 'nowhere')).toBe(false);
        expect(await step(male, 1)).toBe(true);
        expect(await step(male, 2)).toBe(false); // not your turn
        for (let stage = 2; stage <= SNOWMAN_STEPS.length; stage++) {
          expect(await step(stage % 2 ? male : female, stage)).toBe(true);
        }
        expect(await step(male, SNOWMAN_STEPS.length + 1)).toBe(false);
        expect(built).toHaveBeenCalledWith(expect.objectContaining({ stat: 'snowmenBuilt' }));
        expect(lastOf(sFemale, WS_EVENTS.PLAYER_ACTION)?.data).toMatchObject({
          action: 'snowman',
          site: 'solang_meadow',
          stage: SNOWMAN_STEPS.length,
        });
      } finally {
        spy.mockRestore();
      }
    });
  });

  it('announces accepted actions and visited places on the event bus', async () => {
    const roomCode = 'd4e5-6f70-8192-a3b4';
    const sMale = new MockSocket();
    const male = sMale as unknown as WebSocket;
    gateway.handleConnection(male);
    await gateway.handleJoinRoom(male, { room: roomCode, data: { name: 'Alex', role: 'male' } });

    const performed = jest.fn();
    const stats = jest.fn();
    bus.on('action.performed', performed);
    bus.on('stat.changed', stats);

    await gateway.handleAction(male, { data: { action: 'photo' } });
    expect(performed).toHaveBeenCalledWith({ roomCode, role: 'male', action: 'photo', stat: 'photosTaken' });

    await gateway.handleAction(male, { data: { action: 'heart', id: 999 } });
    expect(performed).toHaveBeenCalledTimes(1);

    gateway.handleMove(male, { data: { x: 50 * 16, y: 44 * 16, dir: 'down' } });
    expect(stats).toHaveBeenCalledWith({ roomCode, stat: 'placesVisited', value: 2 });
  });

  it('broadcasts world events and accepts event actions only while their event runs', async () => {
    gateway.onModuleInit();
    try {
      const roomCode = 'e5f6-7081-92a3-b4c5';
      const sMale = new MockSocket();
      const sFemale = new MockSocket();
      const male = sMale as unknown as WebSocket;
      const female = sFemale as unknown as WebSocket;
      gateway.handleConnection(male);
      gateway.handleConnection(female);
      await gateway.handleJoinRoom(male, { room: roomCode, data: { name: 'Alex', role: 'male' } });
      await gateway.handleJoinRoom(female, { room: roomCode, data: { name: 'Mia', role: 'female' } });

      const joined = sMale.sent.find((m) => m.type === WS_EVENTS.PLAYER_JOINED) as {
        data: { hydration: { worldEvents: Array<{ id: string }> } };
      };
      expect(joined.data.hydration.worldEvents.map((e) => e.id)).not.toContain('shooting_stars');

      const performed = jest.fn();
      bus.on('action.performed', performed);
      await gateway.handleAction(male, { data: { action: 'star_wish' } });
      expect(performed).not.toHaveBeenCalled();

      // 35 minutes later the next shower starts: both players hear about it.
      clock += 35 * MIN;
      expect(worldEvents.tick()).toBe(true);
      for (const s of [sMale, sFemale]) {
        const msg = [...s.sent].reverse().find((m) => m.type === WS_EVENTS.WORLD_EVENT_STATE) as {
          data: { active: Array<{ id: string; endsAt: number }>; started: string[] };
        };
        expect(msg.data.started).toContain('shooting_stars');
        expect(msg.data.active).toContainEqual({ id: 'shooting_stars', endsAt: clock + 6 * MIN });
      }
      expect(worldEvents.tick()).toBe(false);

      await gateway.handleAction(male, { data: { action: 'star_wish' } });
      expect(performed).toHaveBeenCalledWith({ roomCode, role: 'male', action: 'star_wish', stat: 'starWishes' });
      expect([...sFemale.sent].reverse().find((m) => m.type === WS_EVENTS.PLAYER_ACTION)).toEqual(
        expect.objectContaining({ from: 'male', data: { action: 'star_wish' } }),
      );
      // A second wish right away is dropped (cooldownMs); the partner can still wish.
      await gateway.handleAction(male, { data: { action: 'star_wish' } });
      expect(performed).toHaveBeenCalledTimes(1);
      await gateway.handleAction(female, { data: { action: 'star_wish' } });
      expect(performed).toHaveBeenCalledTimes(2);
    } finally {
      gateway.onModuleDestroy();
    }
  });
});
