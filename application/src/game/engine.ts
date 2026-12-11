import {
  ACTION_BY_ID,
  MAP_BY_ID,
  type ActionId,
  COUPLE_ACTIONS,
  type CoupleActionDef,
  coupleAnchors,
  COUPLE_QUESTS,
  EMOTE_BY_ID,
  type EmoteDef,
  type EmoteId,
  EMOTES,
  isDirection,
  isEmoteId,
  isOutfitId,
  isPose,
  isQuiltTheme,
  LYING_POSES,
  mapAt,
  mapIdAt,
  neighboursOf,
  type QuiltTheme,
  WALKING_POSES,
  placeAt,
  PLACES,
  sameSpace,
  type WorldFxId,
} from '@shared/content';
import { type Direction, type PlayerRole, type Pose, WS_EVENTS } from '@shared/events';
import { type NetStatus, SocketClient } from '../multiplayer/socket';
import { createOrEnsureRoom, updatePlayerPreferences } from '../services/api';
import { initAmbient, updateAmbient } from './ambient';
import { cam, resizeView, sky, updateCamera, VIEW } from './camera';
import { composeSelfie, type SelfiePerson } from './features/selfie';
import {
  CONFIG,
  HEART_COLS,
  PETAL_COLS,
  ROOM_RE,
  } from './config';
import { addFx, burst, EMO, floatEmoji, FX, projectile, updateFx } from './effects';
import type { GameContext } from './core/context';
import { createPartnerActionHandlers } from './features/partner-actions';
import { nearestInteractable, sitOn, useInteractable } from './features/interactions';
import { type ChatEntry, ChatSystem } from './systems/chat';
import { KeyboardInput } from './systems/input';
import { type ToastItem, ToastSystem } from './systems/toasts';
import { loadSpriteSheets } from './assets/loader';
import { registerHimachalSprites } from './assets/himachal';
import { registerProceduralSprites } from './assets/procedural';
import { setMinimapBase, walkPortalAt } from './maps/runtime';
import { CoupleController, type CoupleHost, type CoupleSnapshot, placeCouple } from './features/couple';
import { cafeItem, isCafeItem } from './features/cafe';
import { restingAtSpot, SOLO_SEAT_POSE, seatsFor, spotNear, SPOT_NAMES } from './features/couple-spots';
import { type SnowFightSnapshot, SnowPlay } from './features/snow-play';
import { physicsZ, Player } from './player';
import { drawMinimap, type RenderContextState, renderWorld } from './renderer';
import {
  type ExplorerLive,
  type ExplorerSpace,
  explorerSpaceFor,
  explorerSpaces,
} from './features/map-explorer';
import { type WorldEventChip, WorldEventsController } from './features/world-events';
import { setSnowArea, updateEventFx } from './systems/event-fx';
import { trackSnowTrail } from './systems/snow-trail';
import { Sound } from './sound';
import { buildMinimap, buildSprites } from './sprites';
import { prepareGround } from './ground';
import { clamp, cleanText, isNum, lerp, mk, now, otherRole, rand } from './utils';
import {
  ALL_PLACES,
  collides,
  findFree,
  FLOWER_KINDS,
  type FlowerKindKey,
  genWorld,
  type Interactable,
  type Portal,
  MW,
  rectDist,
  type SpritesBank,
  TS,
  WH,
  type CoupleSpot,
  World,
  zoneAt,
} from './world';

export type GamePhase = 'menu' | 'connecting' | 'waiting' | 'success' | 'play';

export type { ChatEntry } from './systems/chat';
export type { ToastItem } from './systems/toasts';

export interface HintPart {
  kbd?: string;
  text: string;
}

export interface GameSnapshot {
  phase: GamePhase;
  welcomeMsg: string;
  welcomeMsgOk: boolean;
  nudgeRole: PlayerRole | null;
  connectBusy: boolean;
  myRole: PlayerRole;
  myName: string;
  myStatus: NetStatus;
  myLatency: number;
  roomCode: string;
  inviteUrl: string;
  partnerName: string;
  partnerRole: PlayerRole;
  partnerOnline: boolean;
  partnerTyping: boolean;
  netBanner: string | null;
  zoneBanner: { id: number; name: string; discovered: boolean } | null;
  toasts: ToastItem[];
  holding: boolean;
  nearActive: boolean;
  hints: HintPart[];
  unreadCount: number;
  chatMessages: ChatEntry[];
  chatOpen: boolean;
  menuOpen: boolean;
  mapOpen: boolean;
  soundEnabled: boolean;
  musicOn: boolean;
  runToggle: boolean;
  /** The action wheel (Q / Tab, or the actions button) is open. */
  wheelOpen: boolean;
  /** The last couple selfie (a polaroid image), until dismissed. */
  selfie: { url: string; key: number; saved: boolean } | null;
  fadeOn: boolean;
  flashKey: number;
  isTouch: boolean;
  couple: CoupleSnapshot;
  /** Couple actions for the action wheel here (spot-bound ones show in `place` instead). */
  coupleBar: Array<{ id: string; icon: string; name: string; consent: boolean }>;
  /** Couple actions offered at the spot the player stands at (a bed, a fire, a table). */
  place: { title: string; actions: Array<{ id: string; icon: string; name: string }> } | null;
  snowFight: SnowFightSnapshot | null;
  cafeOpen: boolean;
  worldEvents: WorldEventChip[];
  journal: {
    partnerText: string;
    heartsFound: number;
    heartsTotal: number;
    togetherFlowers: number;
    bouquetCount: number;
    bouquetItems: Array<{ kind: FlowerKindKey; label: string; emoji: string; count: number }>;
    given: number;
    received: number;
    wishes: number;
    carvedText: string;
    visitedCount: number;
    totalPlaces: number;
    places: Array<{ id: string; name: string; visited: boolean }>;
    quests: Array<{ id: string; title: string; description: string; progress: number; target: number; done: boolean }>;
  };
}

const RELAYED = new Set<string>([
  WS_EVENTS.PLAYER_MOVE,
  WS_EVENTS.PLAYER_EMOTE,
  WS_EVENTS.PLAYER_ACTION,
  WS_EVENTS.CHAT_MESSAGE,
  WS_EVENTS.TYPING_STATUS,
  WS_EVENTS.GAME_STATE,
]);

/** True over a map where it always snows. */
const snowyAt = (x: number, y: number): boolean => mapAt(x, y)?.weather === 'snow';

/** Set while the player is in a room: a reload joins it again at once (autoJoin). */
const AUTO_KEY = 'ts_auto';

export class GameEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private spr!: SpritesBank;
  private miniBase!: HTMLCanvasElement;
  private booted = false;
  /** Resolves once sprite sheets are loaded and the world is generated. */
  private worldReady: Promise<void> = Promise.resolve();
  private worldBuilt = false;
  private rafId = 0;
  private lastT = now();

  private net: SocketClient;
  private playerId = '';

  phase: GamePhase = 'menu';
  me: Player | null = null;
  partner: Player | null = null;
  holding = false;
  carved: { a: string; b: string } | null = null;
  inventory: FlowerKindKey[] = [];
  stats = { picked: 0, together: 0, given: 0, received: 0, wishes: 0, hearts: 0 };
  /** Couple stats (server: couple session `stats`); drives quests that track action stats. */
  coupleStats: Record<string, number> = {};
  visited = new Set<string>();
  zone: { id: string; name: string } | null = null;
  near: Interactable | null = null;
  lastSent: Record<string, unknown> | null = null;
  lastSendT = 0;
  menuOpen = false;
  mapOpen = false;
  /** Where "Show the way" on the map explorer points, until the player gets there. */
  private navTarget: { x: number; y: number; name: string } | null = null;
  wheelOpen = false;
  /** Joining again by itself after a reload (autoJoin): skip the "entering your world" intro. */
  private quickJoin = false;
  /** The last couple selfie, shown as a polaroid on both screens (features/selfie.ts). */
  selfie: { url: string; key: number; saved: boolean } | null = null;
  private selfieSeq = 0;
  /** Last time the local player's position was saved (see savePosition). */
  private lastPosSave = 0;
  fadeOn = false;
  flashKey = 0;
  freezeUntil = 0;
  cool: Record<string, number> = {};
  sitTogether = false;
  fadeFlash = 0;
  /** The café menu is open. */
  cafeOpen = false;
  /** Homestay quilt theme, shared by both players (PLAYER_ACTION `decor`). */
  quilt: QuiltTheme = 'rose';
  /** This room's day/night clock offset (moves on after a night together). */
  private clockOffsetMs = 0;
  private place: GameSnapshot['place'] = null;
  private placeKey = '';
  private readonly input = new KeyboardInput();
  joy = { x: 0, y: 0, run: false, id: null as number | null, ox: 0, oy: 0 };
  runToggle = false;
  lastCheck = 0;
  lastMini = 0;
  skyNow = sky();
  isTouch =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;

  private welcomeMsg = '';
  private welcomeMsgOk = false;
  private nudgeRole: PlayerRole | null = null;
  private connectBusy = false;
  private netBanner: string | null = null;
  private zoneBanner: { id: number; name: string; discovered: boolean } | null = null;
  private zoneSeq = 0;
  private readonly toasts = new ToastSystem(() => this.emit());
  private readonly chat = new ChatSystem({
    inPlay: () => this.phase === 'play',
    me: () => this.me,
    partner: () => this.partner,
    myRole: () => this.net.role as PlayerRole,
    myName: () => this.net.name,
    send: (type, data) => {
      this.net.send(type, data);
    },
    releaseKeys: () => {
      this.input.release();
    },
    emit: () => this.emit(),
  });
  private successTimer: ReturnType<typeof setTimeout> | null = null;
  private lastHintKey = '';
  private currentHints: HintPart[] = [];
  private selectedUiRole: PlayerRole = 'male';

  private readonly coupleHost: CoupleHost = {
    me: () => this.me,
    partner: () => this.partner,
    myRole: () => this.net.role as PlayerRole,
    partnerHere: () => this.partnerHere(),
    partnerDist: () => this.partnerDist(),
    pname: () => this.pname(),
    send: (type, data) => {
      this.net.send(type, data);
    },
    toast: (text) => this.toast(text),
    emit: () => this.emit(),
    standUp: () => this.standUp(),
    tweenTo: (p, x, y, dur) => this.tweenTo(p, x, y, dur),
    placeAt: (p, x, y) => {
      p.tween = null;
      p.x = x;
      p.y = y;
      // The partner sees us there at once, not sliding across the bed.
      p.tpPending = true;
    },
    unstick: (p, nx, ny) => this.unstick(p, nx, ny),
    bumpStat: (stat) => this.bumpStat(stat),
    flash: (save) => this.takeSelfie(save),
  };
  private readonly couple = new CoupleController(this.coupleHost);
  private readonly snow = new SnowPlay({
    me: () => this.me,
    partner: () => this.partner,
    myRole: () => this.net.role as PlayerRole,
    partnerHere: () => this.partnerHere(),
    pname: () => this.pname(),
    sendAction: (data) => this.sendAction(data),
    toast: (text) => this.toast(text),
    emit: () => this.emit(),
    bumpStat: (stat) => this.bumpStat(stat),
  });
  private readonly worldEvents = new WorldEventsController({
    toast: (text) => this.toast(text),
    emit: () => this.emit(),
  });
  private readonly game: GameContext = this.createContext();
  private readonly actionHandlers = createPartnerActionHandlers(this.game);

  private listeners = new Set<(snap: GameSnapshot) => void>();
  private snapshotCache: GameSnapshot | null = null;

  constructor() {
    this.net = new SocketClient({
      onStatusChange: () => {
        this.emit();
      },
      onMessage: (msg) => this.onNetMessage(msg),
      onConnectFailed: (msg) => this.onConnectFailed(msg),
      onReconnecting: (attempt) => this.onReconnecting(attempt),
      // Lost the server: keep auto-join, so a reload tries the room again.
      onConnectionLost: (msg) => this.leaveToMenu(msg, false),
    });
  }

  boot(): void {
    if (this.booted) return;
    this.booted = true;
    this.spr = buildSprites();
    registerProceduralSprites(this.spr);
    registerHimachalSprites();
    // Image sheets first: map layouts use them when the world is built.
    this.worldReady = loadSpriteSheets().then(() => {
      genWorld(this.spr);
      prepareGround();
      this.miniBase = buildMinimap();
      setMinimapBase('valley', this.miniBase);
      this.worldBuilt = true;
    });
    initAmbient();
    if (this.isTouch) document.body.classList.add('touch');
    window.addEventListener(
      'touchstart',
      () => {
        this.isTouch = true;
        document.body.classList.add('touch');
        this.emit();
      },
      { once: true, passive: true },
    );
    window.addEventListener('pointerdown', () => Sound.init(), { once: true });
    window.addEventListener('beforeunload', () => this.net.stop());
    // Keep where we are for the next visit (a reload, a closed tab).
    window.addEventListener('pagehide', () => this.savePosition());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.savePosition();
    });

    this.lastT = now();
    const loop = (tn: number) => {
      this.rafId = requestAnimationFrame(loop);
      this.frame(tn);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  destroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.input.unbind();
    this.net.stop();
  }

  attachCanvas(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
    if (!canvas) {
      this.ctx = null;
      return;
    }
    this.ctx = canvas.getContext('2d', { alpha: false });
    if (this.ctx) {
      resizeView(canvas, this.ctx);
    }
  }

  attachMinimap(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
    if (canvas && this.worldBuilt && this.me) {
      drawMinimap(canvas, now(), this.me, this.partner);
    }
  }

  handleResize(): void {
    if (this.canvas && this.ctx) {
      resizeView(this.canvas, this.ctx);
    }
  }

  subscribe(fn: (snap: GameSnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  getSnapshot(): GameSnapshot {
    if (!this.snapshotCache) {
      this.snapshotCache = this.buildSnapshot();
    }
    return this.snapshotCache;
  }

  private emit(): void {
    this.snapshotCache = this.buildSnapshot();
    for (const fn of this.listeners) {
      fn(this.snapshotCache);
    }
  }

  /** The engine as seen by gameplay features (see core/context.ts). */
  private renderState(): RenderContextState {
    return {
      phase: this.phase,
      me: this.me,
      partner: this.partner,
      holding: this.holding,
      carved: this.carved,
      near: this.near,
      fadeFlash: this.fadeFlash,
      skyNow: this.skyNow,
      isTouch: this.isTouch,
      emo: EMO,
      spr: this.spr,
      eventFx: this.eventFx(),
      nav: this.navTarget,
      couple: this.couple.render(),
      quilt: this.quilt,
      snowman: (id) => this.snow.state(id),
    };
  }

  /** Effects of the world events running on the local player's map, plus its own weather. */
  private eventFx(): WorldFxId[] {
    if (!this.me || this.phase !== 'play') return [];
    const fx = this.worldEvents.fxOn(this.me.mapId);
    // Snowy weather: on a snowy map or next to one (it falls only over the snowy maps).
    if (!fx.includes('snow')) {
      const here = this.me.mapId;
      if ([MAP_BY_ID[here], ...neighboursOf(here)].some((m) => m.weather === 'snow')) {
        fx.push('snow');
        setSnowArea(snowyAt);
      }
    } else {
      setSnowArea(null);
    }
    return fx;
  }

  private createContext(): GameContext {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const e = this;
    return {
      get me() {
        return e.me;
      },
      get partner() {
        return e.partner;
      },
      get stats() {
        return e.stats;
      },
      get inventory() {
        return e.inventory;
      },
      get carved() {
        return e.carved;
      },
      set carved(v) {
        e.carved = v;
      },
      get holding() {
        return e.holding;
      },
      set holding(v) {
        e.holding = v;
      },
      partnerHere: () => e.partnerHere(),
      partnerDist: () => e.partnerDist(),
      pname: () => e.pname(),
      carveNames: () => e.carveNames(),
      sendAction: (data) => e.sendAction(data),
      say: (text) => e.say(text),
      toast: (text) => e.toast(text),
      emit: () => e.emit(),
      flash: () => {
        e.flashKey++;
        e.emit();
      },
      standUp: () => e.standUp(),
      sitOn: (b) => sitOn(e.game, b),
      usePortal: (portal) => e.usePortal(portal),
      applyCouple: (kind, mx, my, left) => e.applyCouple(kind, mx, my, left),
      danceFx: (couple) => e.danceFx(couple),
      foundHeart: (id, mine) => e.foundHeart(id, mine),
      eventInteraction: () => (e.me ? e.worldEvents.interactionOn(e.me.mapId) : null),
      get snow() {
        return e.snow;
      },
      coupleActive: () => e.couple.isActive(),
      takeSeat: (spot) => e.takeSeat(spot),
      openCafe: () => e.openCafe(),
      changeClothes: () => e.changeClothes(),
      setQuilt: (theme, by) => e.setQuilt(theme, by),
      setFunPos: (pos, by) => e.couple.setFunPos(pos, by === 'me'),
      get quilt() {
        return e.quilt;
      },
    };
  }

  private buildSnapshot(): GameSnapshot {
    const myRole: PlayerRole = (this.net.role as PlayerRole) || this.selectedUiRole || 'male';
    const pRole = otherRole(myRole);
    const counts = new Map<FlowerKindKey, number>();
    for (const k of this.inventory) counts.set(k, (counts.get(k) || 0) + 1);
    const bouquetItems = (Object.keys(FLOWER_KINDS) as FlowerKindKey[])
      .filter((k) => (counts.get(k) || 0) > 0)
      .map((k) => ({
        kind: k,
        label: FLOWER_KINDS[k].name,
        emoji: FLOWER_KINDS[k].icon,
        count: counts.get(k) || 0,
      }));

    const places = PLACES.map((z) => ({
      id: z.id,
      name: z.name,
      visited: this.visited.has(z.id),
    }));

    // Built-in stats come from live world state; every other stat (e.g. from
    // couple actions) comes from the couple stats counters.
    const builtInStats: Record<string, number> = {
      placesVisited: this.visited.size,
      heartsFound: this.stats.hearts,
      flowersTogether: this.stats.together,
      initialsCarved: this.carved ? 1 : 0,
      wishesMade: this.stats.wishes,
    };

    const quests = COUPLE_QUESTS.map((q) => {
      const progress = Math.min(q.target, builtInStats[q.stat] ?? this.coupleStats[q.stat] ?? 0);
      return {
        id: q.id,
        title: q.title,
        description: q.description,
        progress,
        target: q.target,
        done: progress >= q.target,
      };
    });

    return {
      phase: this.phase,
      welcomeMsg: this.welcomeMsg,
      welcomeMsgOk: this.welcomeMsgOk,
      nudgeRole: this.nudgeRole,
      connectBusy: this.connectBusy,
      myRole,
      myName: this.net.name || '',
      myStatus: this.net.status,
      myLatency: this.net.latency,
      roomCode: this.net.room,
      inviteUrl: this.inviteLink(),
      partnerName: this.partner ? this.partner.name : 'Waiting…',
      partnerRole: pRole,
      partnerOnline: Boolean(this.partner && this.partner.online),
      partnerTyping: this.chat.partnerTyping,
      netBanner: this.netBanner,
      zoneBanner: this.zoneBanner,
      toasts: this.toasts.list(),
      holding: this.holding,
      nearActive: Boolean(this.near),
      hints: this.currentHints,
      unreadCount: this.chat.unread,
      chatMessages: [...this.chat.messages],
      chatOpen: this.chat.open,
      menuOpen: this.menuOpen,
      mapOpen: this.mapOpen,
      soundEnabled: Sound.enabled,
      musicOn: Sound.musicOn,
      runToggle: this.runToggle,
      wheelOpen: this.wheelOpen,
      selfie: this.selfie,
      fadeOn: this.fadeOn,
      flashKey: this.flashKey,
      isTouch: this.isTouch,
      couple: this.couple.snapshot(),
      coupleBar: this.coupleBar(),
      place: this.place,
      snowFight: this.snow.fightSnapshot(),
      cafeOpen: this.cafeOpen,
      worldEvents: this.worldEvents.chips(),
      journal: {
        partnerText: this.partner
          ? `${this.partner.name} ${this.partner.online ? '(online)' : '(offline)'}`
          : '—',
        heartsFound: this.stats.hearts,
        heartsTotal: World.hearts.length,
        togetherFlowers: this.stats.together,
        bouquetCount: this.inventory.length,
        bouquetItems,
        given: this.stats.given,
        received: this.stats.received,
        wishes: this.stats.wishes,
        carvedText: this.carved ? `${this.carved.a} ♥ ${this.carved.b}` : 'not yet (Sakura Hill)',
        visitedCount: this.visited.size,
        totalPlaces: ALL_PLACES,
        places,
        quests,
      },
    };
  }

  private resetWorldState(): void {
    for (const h of World.hearts) h.found = false;
    for (const f of World.flowers) {
      f.picked = false;
      f.regrowAt = 0;
    }
    this.me = null;
    this.partner = null;
    this.holding = false;
    this.carved = null;
    this.inventory = [];
    this.visited = new Set();
    this.zone = null;
    this.near = null;
    this.lastSent = null;
    this.sitTogether = false;
    this.menuOpen = false;
    this.chat.open = false;
    this.mapOpen = false;
    this.navTarget = null;
    this.wheelOpen = false;
    this.chat.partnerTyping = false;
    this.stats = { picked: 0, together: 0, given: 0, received: 0, wishes: 0, hearts: 0 };
    this.coupleStats = {};
    this.couple.reset();
    this.snow.reset();
    this.cafeOpen = false;
    this.quilt = 'rose';
    this.clockOffsetMs = 0;
    this.place = null;
    this.placeKey = '';
    FX.length = 0;
    EMO.length = 0;
  }

  private cooldown(k: string, ms: number): boolean {
    const t = now();
    if ((this.cool[k] || 0) > t) return false;
    this.cool[k] = t + ms;
    return true;
  }

  private partnerHere(): boolean {
    return Boolean(
      this.partner &&
        this.partner.online &&
        this.partner.hasPos &&
        this.me &&
        sameSpace(this.partner.mapId, this.me.mapId),
    );
  }

  private partnerDist(): number {
    return this.partnerHere() && this.me && this.partner
      ? Math.hypot(this.partner.x - this.me.x, this.partner.y - this.me.y)
      : Infinity;
  }

  private pname(): string {
    return (this.partner && this.partner.name) || 'your partner';
  }

  setWelcomeMessage(msg: string, ok = false): void {
    this.welcomeMsg = msg;
    this.welcomeMsgOk = ok;
    this.nudgeRole = null;
    this.emit();
  }

  async connect(name: string, role: PlayerRole, room: string, wsUrl: string): Promise<void> {
    this.selectedUiRole = role;
    const url = wsUrl.trim() || CONFIG.DEFAULT_WS_URL;
    if (!/^wss?:\/\//i.test(url)) {
      this.setWelcomeMessage('The relay URL must start with ws:// or wss://');
      return;
    }
    if (window.location.protocol === 'https:' && /^ws:/i.test(url)) {
      this.setWelcomeMessage('This page is served over https, so the relay must use wss://');
      return;
    }
    Sound.init();
    localStorage.setItem('ts_name', name);
    localStorage.setItem('ts_room', room);
    localStorage.setItem('ts_ws', url);
    localStorage.setItem('ts_role', role);

    this.resetWorldState();
    this.phase = 'connecting';
    this.welcomeMsg = 'Connecting…';
    this.welcomeMsgOk = true;
    this.connectBusy = true;
    this.nudgeRole = null;
    this.emit();

    void createOrEnsureRoom(room);
    await this.worldReady;
    this.net.start(url, room, name, role);
  }

  /**
   * After a reload: if we were in a room (and did not leave it), join it again at once
   * with the saved name and role, without the welcome screen's Connect button. A link to
   * a different room shows the welcome screen instead.
   */
  autoJoin(): boolean {
    if (this.phase !== 'menu') return false;
    let name = '';
    let role = '';
    let room = '';
    let ws = '';
    try {
      if (localStorage.getItem(AUTO_KEY) !== '1') return false;
      name = localStorage.getItem('ts_name') || '';
      role = localStorage.getItem('ts_role') || '';
      room = localStorage.getItem('ts_room') || '';
      ws = localStorage.getItem('ts_ws') || '';
    } catch {
      return false;
    }
    const qs = new URLSearchParams(window.location.search);
    const linked = qs.get('room') || new URLSearchParams(window.location.hash.slice(1)).get('room');
    if (linked && linked.toLowerCase() !== room) return false;
    if (!name || (role !== 'male' && role !== 'female') || !ROOM_RE.test(room)) return false;
    const served = /^https?:$/.test(window.location.protocol);
    const url = qs.get('ws') || (served ? CONFIG.DEFAULT_WS_URL : ws) || CONFIG.DEFAULT_WS_URL;
    this.quickJoin = true;
    void this.connect(name, role, room, url);
    return true;
  }

  inviteLink(): string {
    if (typeof window === 'undefined' || !this.net.room) return '';
    const u = new URL(window.location.href);
    u.hash = '';
    u.search = '';
    u.searchParams.set('room', this.net.room);
    if (this.net.url) u.searchParams.set('ws', this.net.url);
    return u.toString();
  }

  /**
   * Back to the welcome screen. `forget`: the player chose to leave (or could not join),
   * so a reload shows the welcome screen instead of coming straight back in.
   */
  leaveToMenu(msg = '', forget = true): void {
    this.quickJoin = false;
    if (forget) {
      try {
        localStorage.removeItem(AUTO_KEY);
      } catch {
        // storage unavailable
      }
    }
    if (this.successTimer) {
      clearTimeout(this.successTimer);
      this.successTimer = null;
    }
    this.net.stop();
    this.input.unbind();
    this.chat.open = false;
    this.menuOpen = false;
    this.netBanner = null;
    this.mapOpen = false;
    this.navTarget = null;
    this.wheelOpen = false;
    this.resetWorldState();
    this.phase = 'menu';
    cam.snap = true;
    this.welcomeMsg = msg;
    this.welcomeMsgOk = false;
    this.connectBusy = false;
    this.nudgeRole = null;
    this.emit();
  }

  private onNetMessage(msg: {
    type: string;
    room?: string;
    from?: string;
    data?: Record<string, unknown>;
  }): void {
    const d = msg.data && typeof msg.data === 'object' ? msg.data : {};
    switch (msg.type) {
      case WS_EVENTS.PLAYER_JOINED:
        if (d.self) {
          if (typeof d.reconnectToken === 'string') {
            this.net.setReconnectToken(d.reconnectToken);
          }
          this.net.onJoined();
          this.onSelfJoined(d);
        } else {
          this.onPartnerJoined(d);
        }
        return;
      case WS_EVENTS.PLAYER_LEFT:
      case WS_EVENTS.PLAYER_DISCONNECTED:
        this.onPartnerLeft(d);
        return;
      case WS_EVENTS.ROLE_TAKEN:
        this.onRejected('role', d);
        return;
      case WS_EVENTS.ROOM_FULL:
        this.onRejected('full', d);
        return;
      case WS_EVENTS.ERROR:
        this.onRejected('error', d);
        return;
      case WS_EVENTS.PONG:
        this.net.onPong();
        return;
      case WS_EVENTS.PING:
        this.net.send(WS_EVENTS.PONG, d);
        return;
      case WS_EVENTS.COUPLE_REQUEST:
      case WS_EVENTS.COUPLE_DECLINED:
      case WS_EVENTS.COUPLE_START:
      case WS_EVENTS.COUPLE_END:
      case WS_EVENTS.COUPLE_EFFORT:
        // Sent by the server itself (to one or both players), not relayed.
        if (this.me) this.couple.handle(msg.type, d, msg.from);
        return;
      case WS_EVENTS.WORLD_CLOCK:
        if (isNum(d.offsetMs)) this.clockOffsetMs = d.offsetMs;
        return;
    }

    if (!RELAYED.has(msg.type)) return;
    if (!this.me || !this.partner || msg.from !== this.partner.role || msg.from === this.net.role) {
      return;
    }
    if (!this.partner.online) {
      this.partner.online = true;
      this.emit();
    }
    switch (msg.type) {
      case WS_EVENTS.PLAYER_MOVE:
        this.onMove(d);
        break;
      case WS_EVENTS.PLAYER_EMOTE:
        this.onEmote(d);
        break;
      case WS_EVENTS.PLAYER_ACTION:
        this.onAction(d);
        break;
      case WS_EVENTS.WORLD_EVENT_STATE:
        this.worldEvents.apply(d, this.phase === 'play');
        break;
      case WS_EVENTS.CHAT_MESSAGE:
        this.chat.onPartnerMessage(d);
        break;
      case WS_EVENTS.TYPING_STATUS:
        this.chat.onPartnerTyping(Boolean(d.typing));
        break;
      case WS_EVENTS.GAME_STATE:
        this.onGameState(d);
        break;
    }
  }

  private onSelfJoined(d: Record<string, unknown>): void {
    if (typeof d.playerId === 'string') {
      this.playerId = d.playerId;
    }
    // What we let the partner insist on (the server keeps it per connection).
    this.couple.sendPrefs();
    const players = Array.isArray(d.players) ? d.players : [];
    const other = players.find(
      (p): p is { role: PlayerRole; name: string } =>
        Boolean(p && typeof p === 'object' && (p as { role?: string }).role === otherRole(this.net.role)),
    );

    if (this.phase === 'connecting') {
      this.me = new Player(this.net.role, this.net.name, true);
      const sp = World.spawn[this.net.role];
      this.me.x = sp.x;
      this.me.y = sp.y;
      this.me.dir = 'down';
      // Back where we were last time in this room (a reload, a closed tab), if we can be.
      if (this.restorePosition(this.me)) cam.snap = true;
      // In the room: a reload comes straight back in (see autoJoin).
      try {
        localStorage.setItem(AUTO_KEY, '1');
      } catch {
        // storage unavailable: the welcome screen shows on reload
      }
      this.applyHydration(d.hydration as Record<string, unknown> | undefined);

      if (other) {
        this.setPartner(other);
        this.sendGameState();
        this.startSuccess();
      } else {
        this.phase = 'waiting';
        this.connectBusy = false;
        this.emit();
      }
    } else {
      this.netBanner = null;
      this.toast('Reconnected 💞');
      this.chat.addSys('Reconnected to the room.');
      if (other) {
        this.setPartner(other);
        this.sendGameState();
      } else if (this.partner) {
        this.partner.online = false;
        this.holding = false;
      }
      this.emit();
    }
  }

  private applyHydration(h?: Record<string, unknown>): void {
    if (!h || typeof h !== 'object') return;
    if (Array.isArray(h.hearts)) {
      for (const id of h.hearts) {
        const heart = World.hearts[Number(id)];
        if (heart) heart.found = true;
      }
      this.stats.hearts = World.hearts.filter((x) => x.found).length;
    }
    if (h.carved && typeof h.carved === 'object') {
      const cv = h.carved as { a?: string; b?: string };
      if (cv.a && cv.b) this.carved = { a: cv.a, b: cv.b };
    }
    if (Array.isArray(h.visited)) {
      for (const z of h.visited) {
        if (typeof z === 'string') this.visited.add(z);
      }
    }
    if (Array.isArray(h.inventory)) {
      this.inventory = h.inventory.filter(
        (k): k is FlowerKindKey => typeof k === 'string' && k in FLOWER_KINDS,
      );
    }
    if (h.coupleStats && typeof h.coupleStats === 'object') {
      this.coupleStats = {};
      for (const [k, v] of Object.entries(h.coupleStats as Record<string, unknown>)) {
        if (isNum(v)) this.coupleStats[k] = v;
      }
    }
    if (h.stats && typeof h.stats === 'object') {
      const st = h.stats as Record<string, unknown>;
      if (isNum(st.picked)) this.stats.picked = st.picked;
      if (isNum(st.together)) this.stats.together = st.together;
      if (isNum(st.wishes)) this.stats.wishes = st.wishes;
      if (isNum(st.given)) this.stats.given = st.given;
      if (isNum(st.received)) this.stats.received = st.received;
    }
    if (Array.isArray(h.chatHistory)) this.chat.loadHistory(h.chatHistory);
    // Not announced: on join, running events show in the HUD instead of a toast each.
    if (Array.isArray(h.worldEvents)) this.worldEvents.apply({ active: h.worldEvents }, false);
    this.snow.hydrate(h.snowmen);
    if (isNum(h.clockOffsetMs)) this.clockOffsetMs = h.clockOffsetMs;
  }

  private setPartner(info: { name?: unknown }): void {
    const name = cleanText(info.name, 16) || 'Partner';
    const role = otherRole(this.net.role);
    if (!this.partner) this.partner = new Player(role, name, false);
    const P = this.partner;
    const was = P.online;
    P.name = name;
    P.online = true;
    if (!was) {
      P.hasPos = false;
      P.buf.length = 0;
      const sp = World.spawn[role];
      P.x = sp.x;
      P.y = sp.y;
      P.clearPose();
    }
    this.emit();
  }

  private onPartnerJoined(d: Record<string, unknown>): void {
    if (d.role !== otherRole(this.net.role) || !this.me) return;
    const known = Boolean(this.partner);
    const wasOnline = known && Boolean(this.partner?.online);
    this.setPartner(d);
    this.sendGameState();
    if (this.phase === 'waiting') {
      this.startSuccess();
    } else if (this.phase === 'play' && !wasOnline && this.partner) {
      this.toast(known ? `${this.partner.name} is back 💞` : `${this.partner.name} joined you 💞`);
      this.chat.addSys(`${this.partner.name} ${known ? 'reconnected' : 'joined'}.`);
      Sound.sfx('join');
    }
  }

  private onPartnerLeft(d: Record<string, unknown>): void {
    if (!this.partner || (d.role && d.role !== this.partner.role)) return;
    if (!this.partner.online) return;
    this.partner.online = false;
    this.holding = false;
    this.chat.partnerTyping = false;
    this.couple.onPartnerLeft();
    if (this.phase === 'play') {
      this.toast(`${this.partner.name} left the world… waiting for them 🕊️`);
      this.chat.addSys(`${this.partner.name} disconnected.`);
      Sound.sfx('leave');
    }
    this.emit();
  }

  private onRejected(kind: 'role' | 'full' | 'error', d: Record<string, unknown>): void {
    const text =
      kind === 'role'
        ? 'This role is already taken. Please select the other character.'
        : kind === 'full'
          ? 'This room is full: two souls are already together here. Try another room code.'
          : typeof d.message === 'string'
            ? cleanText(d.message, 160)
            : 'The relay rejected the request.';
    if (this.phase === 'connecting') {
      this.net.clearReconnectToken();
      this.net.stop();
      // Could not join: no coming straight back on the next reload.
      this.quickJoin = false;
      try {
        localStorage.removeItem(AUTO_KEY);
      } catch {
        // storage unavailable
      }
      this.phase = 'menu';
      this.welcomeMsg = text;
      this.welcomeMsgOk = false;
      this.connectBusy = false;
      this.nudgeRole = kind === 'role' ? otherRole(this.selectedUiRole) : null;
      Sound.sfx('error');
      this.emit();
    } else if (this.phase !== 'menu') {
      this.leaveToMenu(text);
    }
  }

  private onConnectFailed(text: string): void {
    this.phase = 'menu';
    this.welcomeMsg = text;
    this.welcomeMsgOk = false;
    this.connectBusy = false;
    this.emit();
  }

  private onReconnecting(n: number): void {
    if (this.phase === 'menu') return;
    this.netBanner = `Connection lost: reconnecting (attempt ${n})…`;
    if (this.partner) {
      this.partner.online = false;
      this.holding = false;
    }
    this.emit();
  }

  private startSuccess(): void {
    this.phase = 'success';
    this.connectBusy = false;
    if (this.quickJoin) {
      // Rejoined by itself after a reload: straight into the world, no intro.
      this.quickJoin = false;
      this.enterPlay();
      return;
    }
    cam.snap = true;
    Sound.sfx('join');
    this.emit();
    if (this.successTimer) clearTimeout(this.successTimer);
    this.successTimer = setTimeout(() => this.enterPlay(), 2400);
  }

  private enterPlay(): void {
    if (this.phase !== 'success') return;
    this.phase = 'play';
    cam.snap = true;
    this.bindGameInput();
    if (this.chat.messages.length === 0) {
      this.chat.addSys(`Room “${this.net.room}”. Be gentle with each other 💕`);
    } else {
      this.chat.addSys(`Rejoined room “${this.net.room}” 💕`);
    }
    if (this.partner && !this.partner.online) {
      this.chat.addSys(`${this.partner.name} is offline for now.`);
    }
    this.chat.unread = 0;
    this.checkZone(true);
    this.updateHints();
    this.emit();
  }

  private sendGameState(): void {
    if (!this.me) return;
    const tn = now();
    this.net.send(WS_EVENTS.GAME_STATE, {
      x: +this.me.x.toFixed(1),
      y: +this.me.y.toFixed(1),
      dir: this.me.dir,
      pose: this.me.pose,
      pl: this.me.pose && isFinite(this.me.poseUntil) ? Math.round(this.me.poseUntil - tn) : 0,
      hearts: World.hearts.filter((h) => h.found).map((h) => h.id),
      picked: World.flowers.filter((f) => f.picked).map((f) => f.id),
      carved: Boolean(this.carved),
      holding: this.holding,
      outfit: this.me.outfit,
      held: this.me.held,
      quilt: this.quilt,
    });
    this.lastSent = null;
  }

  private onGameState(d: Record<string, unknown>): void {
    const P = this.partner;
    if (!P) return;
    if (isNum(d.x) && isNum(d.y)) {
      P.snapTo(clamp(d.x, 0, MW * TS), clamp(d.y, 0, WH * TS));
      P.hasPos = true;
    }
    if (isDirection(d.dir)) P.dir = d.dir;
    if (isPose(d.pose)) {
      P.setPose(d.pose, isNum(d.pl) && d.pl > 0 ? d.pl : 0);
    } else {
      P.clearPose();
    }
    if (Array.isArray(d.hearts)) {
      for (const id of d.hearts) {
        const h = World.hearts[(id as number) | 0];
        if (h && !h.found) h.found = true;
      }
    }
    this.stats.hearts = World.hearts.filter((h) => h.found).length;
    if (Array.isArray(d.picked)) {
      for (const id of d.picked) {
        const f = World.flowers[(id as number) | 0];
        if (f && !f.picked) {
          f.picked = true;
          f.regrowAt = now() + 120000;
        }
      }
    }
    if (d.carved && !this.carved) this.carved = this.carveNames();
    if (d.holding === false) this.holding = false;
    P.outfit = isOutfitId(d.outfit) ? d.outfit : null;
    P.held = isCafeItem(d.held) ? d.held : null;
    if (isQuiltTheme(d.quilt)) this.quilt = d.quilt;
    this.emit();
  }

  private carveNames(): { a: string; b: string } {
    const m = this.net.role === 'male' ? this.net.name : this.pname();
    const f = this.net.role === 'female' ? this.net.name : this.pname();
    return { a: m.slice(0, 10), b: f.slice(0, 10) };
  }

  private onMove(d: Record<string, unknown>): void {
    const P = this.partner;
    if (!P || !isNum(d.x) || !isNum(d.y)) return;
    const s = {
      x: clamp(d.x, 0, MW * TS),
      y: clamp(d.y, 0, WH * TS),
      dir: isDirection(d.dir) ? d.dir : P.dir,
      moving: Boolean(d.moving),
      running: Boolean(d.running),
      rt: now(),
    };
    if (!P.hasPos || d.tp || Math.hypot(s.x - P.x, s.y - P.y) > 200) {
      P.snapTo(s.x, s.y);
      P.hasPos = true;
    }
    P.buf.push(s);
    if (P.buf.length > 30) P.buf.shift();
    const outfit = isOutfitId(d.outfit) ? d.outfit : null;
    if (outfit !== P.outfit) {
      if (outfit === 'night' && this.partnerHere()) this.toast(`${P.name} changed into cozy nightwear 🌙`);
      P.outfit = outfit;
    }
    const pose: Pose | null = isPose(d.pose) ? d.pose : null;
    if (pose !== P.pose) {
      if (pose) {
        P.setPose(
          pose,
          isNum(d.pl) && d.pl > 0 ? d.pl : 0,
          d.face === 'left' || d.face === 'right' ? d.face : null,
        );
      } else {
        P.clearPose();
      }
    }
  }

  private updateRemote(P: Player, dt: number, tn: number): void {
    if (P.pose && tn > P.poseUntil) P.clearPose();
    physicsZ(P, dt);
    const b = P.buf;
    if (!b.length) return;
    const rt = tn - CONFIG.INTERP_DELAY;
    while (b.length >= 2 && b[1].rt <= rt) b.shift();
    let tx: number;
    let ty: number;
    if (b.length >= 2 && b[0].rt <= rt) {
      const k = clamp((rt - b[0].rt) / (b[1].rt - b[0].rt || 1), 0, 1);
      tx = lerp(b[0].x, b[1].x, k);
      ty = lerp(b[0].y, b[1].y, k);
    } else {
      tx = b[0].x;
      ty = b[0].y;
    }
    const ox = P.x;
    const oy = P.y;
    const k = 1 - Math.exp(-dt * 18);
    P.x = lerp(P.x, tx, k);
    P.y = lerp(P.y, ty, k);
    const last = b[b.length - 1];
    const moved = Math.hypot(P.x - ox, P.y - oy) > dt * 8;
    P.dir = (b.length >= 2 ? b[1] : b[0]).dir;
    P.running = last.running;
    P.moving = (last.moving || moved) && (!P.pose || WALKING_POSES.has(P.pose));
    P.t += dt;
    P.stride += Math.min(Math.hypot(P.x - ox, P.y - oy), 20);
    if (P.running && P.moving && Math.random() < dt * 8) {
      addFx({ type: 'p', kind: 'dust', x: P.x + rand(-3, 3), y: P.y, vx: 0, vy: -4, g: 0, life: 0.5 });
    }
  }

  private netTick(tn: number): void {
    if (!this.me || !this.partner || !this.partner.online || this.net.status !== 'joined') return;
    const m = this.me;
    const s: Record<string, unknown> = {
      x: +m.x.toFixed(1),
      y: +m.y.toFixed(1),
      dir: m.dir,
      moving: m.moving,
      running: m.running,
      pose: m.pose || null,
      pl: m.pose && isFinite(m.poseUntil) ? Math.round(m.poseUntil - tn) : 0,
      face: m.face || null,
      outfit: m.outfit,
    };
    if (m.tpPending) s.tp = 1;
    const L = this.lastSent;
    const changed =
      !L ||
      Math.abs((L.x as number) - (s.x as number)) > 0.4 ||
      Math.abs((L.y as number) - (s.y as number)) > 0.4 ||
      L.dir !== s.dir ||
      L.moving !== s.moving ||
      L.running !== s.running ||
      L.pose !== s.pose ||
      L.outfit !== s.outfit ||
      Boolean(s.tp);
    if (
      (changed && tn - this.lastSendT >= CONFIG.MOVE_SEND_MS) ||
      tn - this.lastSendT > CONFIG.KEEPALIVE_MOVE_MS ||
      Boolean(s.tp)
    ) {
      if (this.net.send(WS_EVENTS.PLAYER_MOVE, s)) {
        this.lastSent = s;
        this.lastSendT = tn;
        m.tpPending = false;
      }
    }
  }

  private inputEnabled(): boolean {
    const active = document.activeElement;
    const isInput = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
    return this.phase === 'play' && !this.menuOpen && !this.mapOpen && now() > this.freezeUntil && !isInput;
  }

  private moveAxis(p: Player, dx: number, dy: number): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
    const sx = dx / steps;
    const sy = dy / steps;
    for (let i = 0; i < steps; i++) {
      if (!collides(p.x + sx, p.y + sy)) {
        p.x += sx;
        p.y += sy;
        continue;
      }
      for (let n = 1; n <= 5; n++) {
        if (sx) {
          if (!collides(p.x + sx, p.y - n)) {
            if (!collides(p.x, p.y - 0.8)) p.y -= 0.8;
            break;
          }
          if (!collides(p.x + sx, p.y + n)) {
            if (!collides(p.x, p.y + 0.8)) p.y += 0.8;
            break;
          }
        } else {
          if (!collides(p.x - n, p.y + sy)) {
            if (!collides(p.x - 0.8, p.y)) p.x -= 0.8;
            break;
          }
          if (!collides(p.x + n, p.y + sy)) {
            if (!collides(p.x + 0.8, p.y)) p.x += 0.8;
            break;
          }
        }
      }
      break;
    }
  }

  private updateLocal(dt: number, tn: number): void {
    const p = this.me;
    if (!p) return;
    if (p.pose && tn > p.poseUntil) p.clearPose();
    const carry = this.couple.carry();
    // Carried: stay with the carrier wherever they go (through doors too).
    if (carry && carry.rider === p.role && this.partner && this.partner.online && this.partner.hasPos) {
      this.rideAlong(p, this.partner, dt);
      return;
    }
    let ix = 0;
    let iy = 0;
    let run = false;
    if (this.inputEnabled()) {
      const k = this.input.keys;
      ix = (k.right ? 1 : 0) - (k.left ? 1 : 0) + this.joy.x;
      iy = (k.down ? 1 : 0) - (k.up ? 1 : 0) + this.joy.y;
      run = Boolean(k.shift || this.joy.run || this.runToggle);
    }
    const mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
    }
    const input = mag > 0.2;
    let moving = input;
    const x0 = p.x;
    const y0 = p.y;
    if (p.tween) {
      const k = clamp((tn - p.tween.t0) / p.tween.dur, 0, 1);
      p.x = lerp(p.tween.x0, p.tween.x1, k);
      p.y = lerp(p.tween.y0, p.tween.y1, k);
      if (k >= 1) p.tween = null;
      moving = false;
      p.vx = p.vy = 0;
    } else if (input || Math.hypot(p.vx, p.vy) > 1) {
      if (input) {
        this.couple.onLocalMove();
        if (p.pose === 'sit') this.standUp();
        else if (p.pose && !(carry && WALKING_POSES.has(p.pose))) p.clearPose();
        // Got up from a bed or a cushion: step off the furniture first.
        if (collides(p.x, p.y)) this.unstick(p);
      }
      // Ease into and out of a walk (a few hundredths of a second), so starting and
      // stopping feel soft but never sluggish. Carrying someone is a little slower.
      const speed = (run ? CONFIG.RUN : CONFIG.WALK) * (carry ? 0.78 : 1);
      const k = 1 - Math.exp(-dt * (input ? 22 : 26));
      p.vx += (ix * speed - p.vx) * k;
      p.vy += (iy * speed - p.vy) * k;
      if (!input && Math.hypot(p.vx, p.vy) < 6) p.vx = p.vy = 0;
      const bx = p.x;
      this.moveAxis(p, p.vx * dt, 0);
      // Walked into something: lose that part of the speed instead of pushing on.
      if (Math.abs(p.x - bx) < Math.abs(p.vx * dt) * 0.3) p.vx *= 0.5;
      const by = p.y;
      this.moveAxis(p, 0, p.vy * dt);
      if (Math.abs(p.y - by) < Math.abs(p.vy * dt) * 0.3) p.vy *= 0.5;
      if (input) {
        p.dir = Math.abs(ix) > Math.abs(iy) ? (ix < 0 ? 'left' : 'right') : iy < 0 ? 'up' : 'down';
      }
      // Still gliding to a stop: keep the walk going until the feet settle.
      moving = input || Math.hypot(p.vx, p.vy) > 14;

      const portal = walkPortalAt(p);
      if (portal) this.usePortal(portal);
      if (run && Math.random() < dt * 9) {
        addFx({
          type: 'p',
          kind: 'dust',
          x: p.x + rand(-3, 3),
          y: p.y,
          vx: -ix * 10,
          vy: -4,
          g: 0,
          life: 0.5,
        });
      }
    }
    p.moving = moving;
    p.running = run && moving;
    p.t += dt;
    // The walk cycle follows the distance walked, so feet never slide.
    if (!p.tween) p.stride += Math.hypot(p.x - x0, p.y - y0);
    physicsZ(p, dt);
  }

  private standUp(): void {
    if (!this.me) return;
    const p = this.me;
    const b = p.sitBench;
    p.clearPose();
    if (b) {
      const f = findFree(p.x, b.y + 10, 40);
      p.x = f.x;
      p.y = f.y;
      p.tpPending = true;
    }
  }

  /** Steps off furniture (a bed, a cushion) to free ground, near (nx, ny) if given. */
  private unstick(p: Player, nx = p.x, ny = p.y): void {
    // Out of a bed: step out in front of it, or off the side nearest to (nx, ny), never
    // behind the headboard.
    const bed = World.spots.find((s) => s.foot && rectDist(s.foot, p.x, p.y) === 0);
    if (bed?.foot) {
      const f = bed.foot;
      const side = nx < f.x + f.w / 2 ? -1 : 1;
      const tries: Array<[number, number]> = [
        [clamp(nx, f.x + 4, f.x + f.w - 4), f.y + f.h + 7],
        [side < 0 ? f.x - 7 : f.x + f.w + 7, f.y + f.h * 0.65],
        [side < 0 ? f.x + f.w + 7 : f.x - 7, f.y + f.h * 0.65],
        [f.x + f.w / 2, f.y + f.h + 7],
      ];
      for (const [tx, ty] of tries) {
        if (!collides(tx, ty)) {
          p.x = tx;
          p.y = ty;
          p.tpPending = true;
          return;
        }
      }
      const free = findFree(f.x + f.w / 2, f.y + f.h + 7, 64);
      p.x = free.x;
      p.y = free.y;
      p.tpPending = true;
      return;
    }
    if (!collides(nx, ny) && (nx !== p.x || ny !== p.y)) {
      p.x = nx;
      p.y = ny;
      p.tpPending = true;
      return;
    }
    if (!collides(p.x, p.y)) return;
    const f = findFree(nx, ny + 10, 64);
    p.x = f.x;
    p.y = f.y;
    // Stepping off furniture: the partner sees it at once (no standing inside the bed).
    p.tpPending = true;
  }

  /** Being carried: stay with the carrier; any movement key means "let me down". */
  private rideAlong(p: Player, carrier: Player, dt: number): void {
    const jump = Math.hypot(carrier.x - p.x, carrier.y - p.y) > 120;
    p.x = carrier.x;
    p.y = carrier.y;
    p.dir = carrier.dir;
    p.moving = false;
    p.running = false;
    p.t += dt;
    if (jump) {
      p.tpPending = true;
      cam.snap = true;
      this.checkZone(true);
    }
    if (this.inputEnabled()) {
      const k = this.input.keys;
      if (k.up || k.down || k.left || k.right || Math.hypot(this.joy.x, this.joy.y) > 0.4) {
        if (this.cooldown('getdown', 600)) this.couple.cancel();
      }
    }
  }

  /** Sit or lie down alone at a spot (E at a bed, café cushion or fireside). */
  private takeSeat(spot: CoupleSpot): void {
    const p = this.me;
    const pose = SOLO_SEAT_POSE[spot.kind];
    if (!p || !pose) return;
    const seats = seatsFor(spot, pose);
    let i = Math.abs(p.x - seats[0].x) <= Math.abs(p.x - seats[1].x) ? 0 : 1;
    const P = this.partner;
    if (P && this.partnerHere() && Math.hypot(P.x - seats[i].x, P.y - seats[i].y) < 6) i = 1 - i;
    if (p.pose === 'sit') this.standUp();
    p.tween = null;
    p.x = seats[i].x;
    p.y = seats[i].y;
    // Into the seat at once on the partner's screen too (not lying on the floor first).
    p.tpPending = true;
    p.vx = p.vy = 0;
    p.setPose(pose, 0, i === 0 ? 'right' : 'left');
    p.dir = pose === 'warmhands' ? 'up' : i === 0 ? 'right' : 'left';
    Sound.sfx('pop');
    const lines: Partial<Record<CoupleSpot['kind'], string>> = {
      bed: 'You snuggle under the quilt 💤',
      table: 'You sink into a soft floor cushion ☕',
      hearth: 'You hold your hands out to the crackling fire 🔥',
    };
    const line = lines[spot.kind];
    if (line) this.say(line);
  }

  /** True while sitting or lying alone at a spot (E or moving gets up). */
  private seated(): boolean {
    const p = this.me;
    return Boolean(p && p.pose && !this.couple.isActive() && (p.pose === 'cafesit' || p.pose === 'warmhands' || LYING_POSES.has(p.pose)) && p.pose !== 'angel');
  }

  private getUp(): void {
    const p = this.me;
    if (!p) return;
    p.clearPose();
    this.unstick(p);
  }

  private openCafe(): void {
    this.cafeOpen = true;
    this.input.release();
    this.emit();
  }

  closeCafe(): void {
    if (!this.cafeOpen) return;
    this.cafeOpen = false;
    this.emit();
  }

  /** Orders from the café menu: the order goes into the local player's hand. */
  orderCafe(id: string): void {
    const p = this.me;
    if (!p || !isCafeItem(id)) return;
    const item = cafeItem(id);
    p.held = id;
    this.sendAction({ action: 'order', item: id });
    Sound.sfx('chime');
    this.toast(`${item.name} ${item.icon}, fresh and warm. Find a table for two 💕`);
    this.cafeOpen = false;
    this.emit();
  }

  private changeClothes(): void {
    const p = this.me;
    if (!p) return;
    p.outfit = p.outfit === 'night' ? null : 'night';
    burst(p.x, p.y - 16, 'spark', 8, ['#ffffff', '#e6d8f7'], 16, 30);
    Sound.sfx('pop');
    this.toast(p.outfit ? 'You changed into cozy nightwear 🌙' : 'Back in your day clothes ✨');
    this.emit();
  }

  private setQuilt(theme: QuiltTheme, by: 'me' | 'partner' | null): void {
    if (this.quilt === theme && by !== 'me') return;
    this.quilt = theme;
    const names: Record<QuiltTheme, string> = {
      rose: 'the rose patchwork',
      pine: 'the forest-green quilt',
      sky: 'the sky-blue quilt',
      honey: 'the honey-gold quilt',
    };
    if (by === 'me') {
      this.sendAction({ action: 'decor', theme });
      this.toast(`You spread ${names[theme]} over the bed 🛏️`);
      Sound.sfx('pop');
    } else if (by === 'partner') {
      this.toast(`${this.pname()} changed the quilt to ${names[theme]} 🛏️`);
    }
  }

  /** Couple actions for the toolbar: those without a spot, and snow ones only on snow. */
  private coupleBar(): GameSnapshot['coupleBar'] {
    const snowy = Boolean(this.me && MAP_BY_ID[this.me.mapId].weather === 'snow');
    return (COUPLE_ACTIONS as readonly CoupleActionDef[])
      .filter(
        (a) =>
          !coupleAnchors(a).length &&
          (a.category !== 'intimate' || this.couple.intimate) &&
          (!a.place?.snow || snowy),
      )
      .map((a) => ({ id: a.id, icon: a.icon, name: a.name, consent: a.consent }));
  }

  /** Which spot-bound couple actions to offer where the player stands. */
  private updatePlace(): boolean {
    const p = this.me;
    let next: GameSnapshot['place'] = null;
    if (p && this.partnerHere() && !this.couple.isActive()) {
      const spot = spotNear(['bed', 'bonfire', 'bench', 'table', 'hearth'], p.x, p.y, 46);
      if (spot) {
        const actions = COUPLE_ACTIONS.filter(
          (a) => coupleAnchors(a).includes(spot.kind) && (a.category !== 'intimate' || this.couple.intimate),
        ).map((a) => ({ id: a.id, icon: a.icon, name: a.name }));
        if (actions.length) {
          const title = `At ${SPOT_NAMES[spot.kind]} with ${this.pname()}`;
          next = { title, actions };
        }
      }
    }
    const key = next ? next.title + next.actions.map((a) => a.id).join() : '';
    if (key === this.placeKey) return false;
    this.placeKey = key;
    this.place = next;
    return true;
  }

  private tweenTo(p: Player, x: number, y: number, dur: number): void {
    if (collides(x, y)) return;
    p.tween = { x0: p.x, y0: p.y, x1: x, y1: y, t0: now(), dur };
  }

  private teleport(x: number, y: number, dir: Direction): void {
    this.freezeUntil = now() + 380;
    this.fadeOn = true;
    this.holding = false;
    this.emit();
    setTimeout(() => {
      const p = this.me;
      if (!p) return;
      // Carrying the partner through a door: keep holding them.
      if (!this.couple.carry()) p.clearPose();
      p.tween = null;
      p.x = x;
      p.y = y;
      p.vx = p.vy = 0;
      p.dir = dir;
      p.tpPending = true;
      cam.snap = true;
      this.checkZone(true);
      this.fadeOn = false;
      this.emit();
    }, 190);
  }

  /** Doors, exits, the boat...: fade out and arrive at the portal's destination. */
  private usePortal(portal: Portal): void {
    if (!this.cooldown('door', 800)) return;
    this.teleport(portal.to.x, portal.to.y, portal.to.dir);
    Sound.sfx(portal.sfx ?? 'step');
  }

  private checkZone(force: boolean): void {
    if (!this.me) return;
    const z = zoneAt(this.me.x, this.me.y);
    if (!force && this.zone && this.zone.id === z.id) return;
    this.zone = z;
    const first = !this.visited.has(z.id);
    this.visited.add(z.id);
    this.zoneBanner = { id: ++this.zoneSeq, name: z.name, discovered: first };
    if (first && this.visited.size > 1) {
      Sound.sfx('chime');
      if (this.visited.size === ALL_PLACES) {
        this.toast('You have visited every corner of this world 🗺️💕');
      }
    }
    this.emit();
  }

  private periodic(tn: number): void {
    const p = this.me;
    if (!p) return;
    this.worldEvents.prune(Date.now());
    this.checkNavArrival();
    for (const h of World.hearts) {
      if (!h.found && Math.hypot(h.x - p.x, h.y - 4 - p.y) < 13) {
        this.foundHeart(h.id, true);
        this.sendAction({ action: 'heart', id: h.id });
      }
    }
    for (const f of World.flowers) {
      if (f.picked && f.regrowAt && tn > f.regrowAt) {
        f.picked = false;
        f.regrowAt = 0;
      }
    }
    if (tn - this.lastPosSave > 1000) {
      this.lastPosSave = tn;
      this.savePosition();
    }
    const prevNear = this.near;
    // Lying in bed, seated at a spot or sharing a moment: E only gets up / does nothing,
    // so no prompt for things around (no "Lie down" while already lying down).
    this.near = this.couple.isActive() || restingAtSpot(p) ? null : this.nearestInteractable();

    if (
      this.partnerHere() &&
      this.partner &&
      p.pose === 'sit' &&
      this.partner.pose === 'sit' &&
      Math.hypot(this.partner.x - p.x, this.partner.y - p.y) < 20
    ) {
      if (!this.sitTogether) {
        this.sitTogether = true;
        this.toast(`Sitting together with ${this.pname()} 💕`);
      }
      if (Math.random() < 0.25) {
        burst((p.x + this.partner.x) / 2, p.y - 26, 'heart', 1, HEART_COLS, 8, 20);
      }
    } else {
      this.sitTogether = false;
    } 

    if (this.holding && (!this.partnerHere() || this.partnerDist() > 110)) {
      this.holding = false;
      this.sendAction({ action: 'hands', on: false });
      this.toast('You let go of each other’s hands');
      this.emit();
    }
    this.couple.tick(tn);
    this.tidyOutfits();
    const placeChanged = this.updatePlace();
    const hintsChanged = this.updateHints();
    if (hintsChanged || placeChanged || Boolean(prevNear) !== Boolean(this.near)) {
      this.emit();
    }
  }

  /** Where the local player's last position is kept, per room and role. */
  private posKey(): string {
    return `twoSouls.pos.${this.net.room}.${this.net.role}`;
  }

  /** Saves where the local player stands (in play), for the next visit to this room. */
  private savePosition(): void {
    const p = this.me;
    if (!p || this.phase !== 'play' || !this.net.room) return;
    try {
      localStorage.setItem(
        this.posKey(),
        JSON.stringify({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, dir: p.dir, at: Date.now() }),
      );
    } catch {
      // storage unavailable or full: start from the spawn next time
    }
  }

  /**
   * Puts the player back where they were last time in this room. Out of furniture (a
   * bed they were lying in) onto free ground; false when there is nothing usable saved.
   */
  private restorePosition(p: Player): boolean {
    let saved: { x?: unknown; y?: unknown; dir?: unknown; at?: unknown } | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(this.posKey()) || 'null');
    } catch {
      saved = null;
    }
    if (!saved || !isNum(saved.x) || !isNum(saved.y)) return false;
    // Older than 60 days: the world may have changed since; start fresh.
    if (isNum(saved.at) && Date.now() - saved.at > 60 * 24 * 3600 * 1000) return false;
    const x = saved.x;
    const y = saved.y;
    if (x < TS || y < TS || x > (MW - 1) * TS || y > (WH - 1) * TS || !mapAt(x, y)) return false;
    p.x = x;
    p.y = y;
    if (isDirection(saved.dir)) p.dir = saved.dir;
    if (collides(p.x, p.y)) this.unstick(p);
    if (collides(p.x, p.y)) {
      const f = findFree(p.x, p.y, 96);
      p.x = f.x;
      p.y = f.y;
    }
    p.vx = p.vy = 0;
    p.tpPending = true;
    return true;
  }

  /**
   * Café orders stay in the café, nightwear stays indoors: leaving puts them away
   * (each client tidies its own player; the partner's copy follows from PLAYER_MOVE).
   */
  private tidyOutfits(): void {
    const p = this.me;
    if (!p) return;
    const map = MAP_BY_ID[p.mapId];
    let changed = false;
    if (p.held && map.id !== 'cushion_cafe') {
      p.held = null;
      changed = true;
    }
    if (p.outfit === 'night' && map.kind === 'outdoor') {
      p.outfit = null;
      changed = true;
    }
    const P = this.partner;
    if (P && P.held && MAP_BY_ID[P.mapId].id !== 'cushion_cafe') P.held = null;
    if (this.cafeOpen && map.id !== 'cushion_cafe') {
      this.cafeOpen = false;
      changed = true;
    }
    if (changed) this.emit();
  }

  private foundHeart(id: number, mine: boolean): void {
    const h = World.hearts[id];
    if (!h || h.found) return;
    h.found = true;
    this.stats.hearts = World.hearts.filter((x) => x.found).length;
    burst(h.x, h.y - 8, 'bigheart', 6, HEART_COLS, 28, 50);
    burst(h.x, h.y - 8, 'spark', 6, ['#fff', '#fff1a8'], 30, 40);
    Sound.sfx('heart');
    this.toast(
      `${mine ? 'You' : this.pname()} found a hidden heart 💖 (${this.stats.hearts}/${World.hearts.length})`,
    );
    if (this.stats.hearts === World.hearts.length && this.me) {
      setTimeout(() => {
        this.toast('Every hidden heart found, together 💞✨');
        for (let i = 0; i < 5; i++) {
          setTimeout(() => {
            if (this.me) burst(this.me.x + rand(-30, 30), this.me.y - 30, 'bigheart', 8, HEART_COLS, 40, 70);
          }, i * 250);
        }
        Sound.sfx('wish');
      }, 600);
    }
    this.emit();
  }

  private nearestInteractable(): Interactable | null {
    return nearestInteractable(this.game);
  }

  private say(text: string): void {
    if (this.me) this.me.bubble = { text, until: now() + 3600 };
  }

  interact(): void {
    if (!this.inputEnabled() || !this.me) return;
    if (this.me.pose === 'sit') {
      this.standUp();
      return;
    }
    if (this.seated()) {
      this.getUp();
      return;
    }
    if (this.couple.isActive()) return;
    const it = this.near;
    if (!it || !this.cooldown('use', 350)) return;
    useInteractable(this.game, it);
  }

  /**
   * Local behaviour for emotes beyond the floating icon / pose / heart burst that
   * every emote gets from its definition in shared/content/emotes.ts.
   **/
  private readonly emoteExtras: Partial<Record<EmoteId, () => void>> = {
    hug: () => {
      if (this.couple.isActive() || this.restingBlocks()) return;
      if (this.partnerDist() < CONFIG.NEAR + 8) this.startCouple('hug');
      else this.toast(`Get closer to ${this.pname()} to hug 🫂`);
    },
    kiss: () => {
      if (this.couple.isActive()) return;
      if (this.partnerDist() < CONFIG.NEAR + 8) {
        if (!this.restingBlocks()) this.startCouple('kiss');
      } else if (this.partnerHere() && this.partner && this.me) {
        const P = this.partner;
        projectile(this.me, P, 'kiss', () => burst(P.x, P.y - 24, 'heart', 5, HEART_COLS));
        this.sendAction({ action: 'blowkiss' });
        Sound.sfx('kiss');
      }
    },
    rose: () => this.giveFlower(),
    dance: () => this.startDance(),
  };

  doEmote(id: string): void {
    if (this.phase !== 'play' || !this.me || !this.cooldown('emote', 300)) return;
    if (!isEmoteId(id)) return;
    const em = EMOTE_BY_ID[id];
    const p = this.me;
    if (p.pose === 'sit' && !em.allowWhileSitting) this.standUp();
    this.showEmote(p, em);
    this.net.send(WS_EVENTS.PLAYER_EMOTE, { emote: id });
    Sound.sfx('pop');
    this.emoteExtras[id]?.();
  }

  private showEmote(p: Player, em: EmoteDef): void {
    floatEmoji(p, em.icon);
    // Lying in bed or seated at a spot: the emoji floats up, but nobody stands up in the bed.
    if (em.pose && p.pose !== 'sit' && !restingAtSpot(p) && !this.couple.isActive()) p.setPose(em.pose.id, em.pose.ms);
    if (em.heartBurst) burst(p.x, p.y - 26, 'heart', 4, HEART_COLS, 14, 30);
  }

  primaryAction(): void {
    if (!this.inputEnabled() || !this.me || this.couple.isActive()) return;
    if (this.seated()) {
      this.getUp();
      return;
    }
    if (this.partnerDist() < CONFIG.NEAR + 8) {
      this.doEmote('hug');
      return;
    }
    if (this.me.pose === 'sit') {
      this.standUp();
      return;
    }
    if (this.me.z > 0 || !this.cooldown('hop', 350)) return;
    this.me.vz = 150;
    Sound.sfx('hop');
    this.sendAction({ action: 'hop' });
  }

  private startCouple(kind: 'hug' | 'kiss'): void {
    if (!this.me || !this.partner) return;
    const a = this.me;
    const b = this.partner;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const left = a.x <= b.x ? a.role : b.role;
    this.sendAction({
      action: kind,
      mx: Math.round(mx),
      my: Math.round(my),
      left,
    });
    this.applyCouple(kind, mx, my, left);
  }

  /**
   * Hugs and kisses need both standing: lying in bed or seated at a spot, they would pull
   * someone up inside the furniture. Says why, and returns true, when that is the case.
   */
  private restingBlocks(): boolean {
    const me = this.me;
    const P = this.partner;
    if (me && restingAtSpot(me)) {
      this.toast('Get up first (E) 💤');
      return true;
    }
    if (P && restingAtSpot(P)) {
      this.toast(`${this.pname()} is lying down: join them (E) or use the bed’s buttons 💕`);
      return true;
    }
    return false;
  }

  private applyCouple(kind: 'hug' | 'kiss', mx: number, my: number, left: PlayerRole): void {
    // Never pulled into a standing hug from a bed or a seat (an old client might ask).
    if ((this.me && restingAtSpot(this.me)) || (this.partner && restingAtSpot(this.partner))) return;
    const dur = kind === 'hug' ? 2800 : 2000;
    const gap = kind === 'hug' ? 5 : 5.5;
    placeCouple(this.coupleHost, { male: kind, female: kind }, dur, gap, mx, my, left);
    if (kind === 'hug') {
      burst(mx, my - 28, 'bigheart', 5, HEART_COLS, 22, 40);
      Sound.sfx('heart');
      if (this.snow.justFought()) {
        this.snow.snowHug(mx, my);
        this.toast('A snowy hug after the fight ❄️🫂');
      }
    } else {
      setTimeout(() => {
        burst(mx, my - 24, 'bigheart', 3, ['#ff5c8a'], 6, 40);
        burst(mx, my - 24, 'heart', 6, HEART_COLS, 24, 40);
      }, 260);
      Sound.sfx('kiss');
    }
  }

  private startDance(): void {
    if (!this.me) return;
    const couple = this.partnerDist() < CONFIG.NEAR_FAR;
    if (this.me.pose === 'sit') this.standUp();
    this.me.setPose('dance', 6000);
    if (couple && this.partner && this.partner.pose !== 'sit') {
      this.partner.setPose('dance', 6000);
    }
    this.sendAction({ action: 'dance', couple });
    this.danceFx(couple);
  }

  private danceFx(couple: boolean): void {
    Sound.sfx('dance');
    if (couple) this.toast('A dance for two 💃🕺');
    for (let i = 0; i < 14; i++) {
      setTimeout(() => {
        for (const p of [this.me, this.partner]) {
          if (p && p.pose === 'dance' && (p.local || this.partnerHere())) {
            burst(p.x + rand(-8, 8), p.y - 28, 'note', 1, ['#b49bff', '#ff7aa2', '#7fa7d9'], 10, 30);
          }
        }
      }, i * 400);
    }
  }

  private giveFlower(): void {
    if (!this.me || !this.partnerHere() || !this.partner || this.partnerDist() > CONFIG.NEAR_FAR) {
      this.toast(`Get closer to ${this.pname()} to give a flower 🌹`);
      return;
    }
    const kind = this.inventory.length ? this.inventory.pop()! : 'rose';
    this.stats.given++;
    this.sendAction({ action: 'rose', kind });
    const P = this.partner;
    projectile(this.me, P, kind, () => {
      burst(P.x, P.y - 22, 'petal', 12, PETAL_COLS, 26, 30);
      burst(P.x, P.y - 26, 'heart', 3, HEART_COLS);
    });
    Sound.sfx('chime');
    this.emit();
  }

  /** Ask the partner for a couple action (shared/content/couple-actions.ts). */
  requestCouple(id: string): void {
    if (this.phase !== 'play' || !this.me) return;
    // Tapping the same action again while waiting: insisting (quick taps count).
    if (this.couple.waitingFor(id)) {
      this.insistCouple();
      return;
    }
    if (!this.cooldown('couple', 400)) return;
    this.couple.request(id);
  }

  /** Another tap on our pending request: fills the effort bar. */
  insistCouple(): void {
    if (this.phase !== 'play' || !this.cooldown('insist', 90)) return;
    this.couple.insist();
  }

  /** Pushing back against the partner's insisting: empties the bar a step. */
  pushBackCouple(): void {
    if (!this.cooldown('pushback', 90)) return;
    this.couple.pushBack();
  }

  respondCouple(accept: boolean): void {
    this.couple.respond(accept);
  }

  toggleInsistIntimate(): void {
    this.couple.toggleInsistIntimate();
  }

  /** Withdraw a pending request or stop the running couple action. */
  cancelCouple(): void {
    this.couple.cancel();
  }

  toggleIntimate(): void {
    this.couple.toggleIntimate();
  }

  /** Sends a PLAYER_ACTION and counts its stat locally (the server counts the real one). */
  private sendAction(data: { action: ActionId } & Record<string, unknown>): boolean {
    const sent = this.net.send(WS_EVENTS.PLAYER_ACTION, data);
    const stat = ACTION_BY_ID[data.action]?.stat;
    if (sent && stat) this.bumpStat(stat);
    return sent;
  }

  private bumpStat(stat: string): void {
    this.coupleStats[stat] = (this.coupleStats[stat] ?? 0) + 1;
  }

  /** F: throw a snowball (snowy maps only). */
  throwSnowball(): void {
    if (!this.inputEnabled() || !this.me || this.couple.isActive() || this.seated()) return;
    if (!this.snow.canThrow() || !this.cooldown('snowball', 480)) return;
    if (this.me.pose === 'sit') this.standUp();
    this.snow.throw();
  }

  toggleHands(): void {
    if (this.phase !== 'play' || !this.me) return;
    if (this.holding) {
      this.holding = false;
      this.sendAction({ action: 'hands', on: false });
      this.emit();
      return;
    }
    if (!this.partner || this.partnerDist() > CONFIG.NEAR + 16) {
      this.toast(`Walk up to ${this.pname()} to hold hands 🤝`);
      return;
    }
    this.holding = true;
    this.sendAction({ action: 'hands', on: true });
    burst((this.me.x + this.partner.x) / 2, this.me.y - 14, 'heart', 4, HEART_COLS);
    Sound.sfx('kiss');
    this.emit();
  }

  private onEmote(d: Record<string, unknown>): void {
    if (!this.partner || !isEmoteId(d.emote)) return;
    this.showEmote(this.partner, EMOTE_BY_ID[d.emote]);
    if (this.partnerHere()) Sound.sfx('pop');
  }

  private onAction(d: Record<string, unknown>): void {
    const P = this.partner;
    const me = this.me;
    if (!P || !me || typeof d.action !== 'string') return;
    const handler = this.actionHandlers[d.action as ActionId];
    if (!handler) return;
    handler({ d, P, me, here: this.partnerHere() });
    const stat = ACTION_BY_ID[d.action as ActionId].stat;
    if (stat) this.bumpStat(stat);
  }

  sendChat(raw: string): void {
    this.chat.send(raw);
  }

  sendTyping(typing: boolean): void {
    this.chat.sendTyping(typing);
  }

  openChat(): void {
    this.chat.openPanel();
  }

  closeChat(): void {
    this.chat.closePanel();
  }

  toggleChat(): void {
    this.chat.togglePanel();
  }

  openMenu(): void {
    if (this.phase !== 'play') return;
    this.menuOpen = true;
    this.input.release();
    this.emit();
  }

  closeMenu(): void {
    this.menuOpen = false;
    this.emit();
  }

  toggleMap(): void {
    if (this.phase !== 'play' && !this.mapOpen) return;
    this.mapOpen = !this.mapOpen;
    this.input.release();
    this.emit();
  }

  closeMap(): void {
    if (!this.mapOpen) return;
    this.mapOpen = false;
    this.emit();
  }

  /** What the map explorer needs: spaces and where the player is (it draws the ground itself, see ground.ts). */
  explorerData(): {
    spaces: ExplorerSpace[];
    current: ExplorerSpace;
    place: string;
    coords: string;
  } | null {
    if (!this.worldBuilt || !this.me) return null;
    const spaces = explorerSpaces();
    const me = this.me;
    const m = MAP_BY_ID[me.mapId];
    const tx = Math.floor(me.x / TS) - m.origin.x;
    const ty = Math.floor(me.y / TS) - m.origin.y;
    return {
      spaces,
      current: explorerSpaceFor(me.mapId, spaces),
      place: placeAt(me.x, me.y).name,
      coords: `${m.name} · ${tx}, ${ty}`,
    };
  }

  /** Live state for the map explorer (read every frame while it is open). */
  explorerLive(): Omit<ExplorerLive, 'selected'> {
    return { me: this.me, partner: this.partner, visited: this.visited, nav: this.navTarget };
  }

  /** Points the on-screen guide arrow at a place (null to stop). Never moves the player. */
  setNavTarget(target: { x: number; y: number; name: string } | null): void {
    this.navTarget = target;
    if (target) this.toast(`🧭 Showing the way to ${target.name}`);
    this.emit();
  }

  /** Clears the guide once the player arrives. */
  private checkNavArrival(): void {
    const t = this.navTarget;
    const p = this.me;
    if (!t || !p) return;
    if (sameSpace(mapIdAt(t.x, t.y), p.mapId) && Math.hypot(t.x - p.x, t.y - p.y) < 40) {
      this.navTarget = null;
      this.toast(`📍 You've arrived: ${t.name}`);
      Sound.sfx('chime');
    }
  }

  toggleSound(): void {
    Sound.init();
    Sound.setEnabled(!Sound.enabled);
    if (this.playerId && this.net.reconnectToken) {
      void updatePlayerPreferences(this.playerId, { sound: Sound.enabled }, this.net.reconnectToken);
    }
    this.emit();
  }

  toggleMusic(): void {
    Sound.setMusic(!Sound.musicOn);
    if (this.playerId && this.net.reconnectToken) {
      void updatePlayerPreferences(this.playerId, { music: Sound.musicOn }, this.net.reconnectToken);
    }
    this.emit();
  }

  toggleRun(): void {
    this.runToggle = !this.runToggle;
    this.emit();
  }

  /** Opens / closes the action wheel (Q or Tab, the actions button, the mobile button). */
  toggleWheel(): void {
    if (this.phase !== 'play') return;
    this.wheelOpen = !this.wheelOpen;
    this.emit();
  }

  closeWheel(): void {
    if (!this.wheelOpen) return;
    this.wheelOpen = false;
    this.emit();
  }

  setJoystick(x: number, y: number, run: boolean): void {
    this.joy.x = x;
    this.joy.y = y;
    this.joy.run = run;
  }

  /**
   * The couple selfie's photo (both clients, at the flash): their faces close up, the
   * scene behind blurred. The one who took it keeps a copy (as before); both see it.
   */
  private takeSelfie(save: boolean): void {
    this.flashKey++;
    const me = this.me;
    const P = this.partner;
    if (!me || !P || !this.partnerHere() || !this.canvas || !this.ctx) {
      this.emit();
      return;
    }
    // The scene behind them, without them, cut out before the next frame redraws it.
    renderWorld(this.ctx, now(), { ...this.renderState(), portrait: true });
    const s = VIEW.s;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const mx = (me.x + P.x) / 2;
    const my = Math.max(me.y, P.y) - 13;
    const w = Math.min(cw, 38 * s);
    const h = Math.min(ch, 27 * s);
    const x = clamp(mx * s - Math.round(cam.x * s) - w / 2, 0, cw - w);
    const y = clamp(my * s - Math.round(cam.y * s) - h / 2, 0, ch - h);
    const scene = mk(w, h, (c) => c.drawImage(this.canvas!, x, y, w, h, 0, 0, w, h));
    const taker = save ? me : P;
    const person = (p: Player): SelfiePerson => ({
      role: p.role,
      name: p.name,
      outfit: p.wearing(),
      pose: p.pose === 'selfie' || p.pose === 'lean' ? p.pose : p === taker ? 'selfie' : 'lean',
    });
    const [L, R] = me.x <= P.x ? [me, P] : [P, me];
    const photo = composeSelfie({
      scene,
      crop: { x: 0, y: 0, w, h },
      left: person(L),
      right: person(R),
      place: this.zone ? this.zone.name : MAP_BY_ID[me.mapId].name,
      date: new Date(),
    });
    this.selfie = { url: photo.toDataURL('image/png'), key: ++this.selfieSeq, saved: false };
    if (save) {
      this.downloadSelfie();
      this.toast('📸 A selfie together, saved');
      this.sendAction({ action: 'photo' });
    }
    this.emit();
  }

  /** Saves the selfie on screen as a PNG file. */
  saveSelfie(): void {
    if (!this.selfie || this.selfie.saved) return;
    this.downloadSelfie();
    this.toast('📸 Selfie saved');
    this.emit();
  }

  dismissSelfie(key?: number): void {
    if (!this.selfie || (key !== undefined && this.selfie.key !== key)) return;
    this.selfie = null;
    this.emit();
  }

  private downloadSelfie(): void {
    const sf = this.selfie;
    if (!sf) return;
    const a = document.createElement('a');
    a.href = sf.url;
    a.download = `two-souls-selfie-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    this.selfie = { ...sf, saved: true };
  }

  /** 'Fun' in bed: switch position (the on-screen 1-4 buttons). */
  setFunPos(pos: number): void {
    this.couple.setFunPos(pos, true);
  }

  toggleShowTender(): void {
    this.couple.toggleShowTender();
  }

  takePhoto(title = ''): void {
    if (this.couple.funActive()) {
      this.toast('No photos during tender moments 💞');
      return;
    }
    if (this.phase !== 'play' || !this.canvas || !this.ctx || !this.cooldown('photo', 1500)) return;
    renderWorld(this.ctx, now(), this.renderState());
    const W = this.canvas.width;
    const H = this.canvas.height;
    const pad = Math.round(Math.min(W, H) * 0.03);
    const cap = Math.round(pad * 2.4);
    const male = this.net.role === 'male' ? this.net.name : this.pname();
    const fem = this.net.role === 'female' ? this.net.name : this.pname();
    const out = mk(W + pad * 2, H + pad * 2 + cap, (c) => {
      c.fillStyle = '#fff7ee';
      c.fillRect(0, 0, W + pad * 2, H + pad * 2 + cap);
      c.drawImage(this.canvas!, pad, pad);
      c.fillStyle = '#4a2c4a';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 ${Math.round(cap * 0.38)}px ui-rounded, "Segoe UI", system-ui, sans-serif`;
      c.fillText(`${male} ♥ ${fem}`, (W + pad * 2) / 2, H + pad + cap * 0.45);
      c.font = `600 ${Math.round(cap * 0.2)}px ui-rounded, "Segoe UI", system-ui, sans-serif`;
      c.fillStyle = '#7a5a78';
      c.fillText(
        `Two Souls · ${title ? `${title} · ` : ''}${this.zone ? this.zone.name : ''} · ${new Date().toLocaleDateString()}`,
        (W + pad * 2) / 2,
        H + pad + cap * 0.82,
      );
    });
    out.toBlob((b) => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `two-souls-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    });
    this.flashKey++;
    Sound.sfx('photo');
    this.toast(title ? `📸 ${title}, saved` : '📸 Photo saved');
    this.sendAction({ action: 'photo' });
    this.emit();
  }

  private toast(text: string): void {
    this.toasts.push(text);
  }

  private updateHints(): boolean {
    const parts: HintPart[] = [];
    if (this.near) {
      parts.push({ kbd: 'E', text: this.near.label });
    } else {
      parts.push({ kbd: 'WASD', text: 'move' }, { kbd: 'Shift', text: 'run' });
    }
    const d = this.partnerDist();
    if (this.seated()) parts.push({ kbd: 'E', text: 'get up' });
    parts.push({ kbd: 'Space', text: d < CONFIG.NEAR + 8 ? 'hug' : 'hop' });
    if (this.snow.canThrow()) parts.push({ kbd: 'F', text: 'snowball' });
    if (this.holding) parts.push({ kbd: 'H', text: 'let go' });
    else if (d < CONFIG.NEAR + 16) parts.push({ kbd: 'H', text: 'hold hands' });
    const c = this.couple.snapshot();
    if (c.outgoing?.insist && !c.active) parts.push({ kbd: 'Tab', text: 'insist' });
    if (c.funPos) parts.push({ kbd: '1-4', text: 'position' });
    if (c.active || c.outgoing) parts.push({ kbd: 'X', text: c.active?.carrying ? 'put down' : c.active ? 'stop' : 'take back' });
    else parts.push({ kbd: 'Q', text: 'actions' });
    parts.push({ kbd: 'Enter', text: 'chat' });
    const key = parts.map((p) => `${p.kbd}:${p.text}`).join('|');
    if (key !== this.lastHintKey) {
      this.lastHintKey = key;
      this.currentHints = parts;
      return true;
    }
    return false;
  }

  private bindGameInput(): void {
    this.input.bind({
      back: () => {
        if (this.wheelOpen) this.closeWheel();
        else if (this.chat.open) this.closeChat();
        else if (this.cafeOpen) this.closeCafe();
        else if (this.mapOpen) this.toggleMap();
        else if (this.menuOpen) this.closeMenu();
        else this.openMenu();
      },
      isMenuOpen: () => this.menuOpen || this.mapOpen || this.cafeOpen,
      isMapOpen: () => this.mapOpen,
      openChat: () => this.openChat(),
      closeChat: () => this.closeChat(),
      answerCouple: (accept) => {
        if (!this.couple.snapshot().incoming) return false;
        this.respondCouple(accept);
        return true;
      },
      interact: () => this.interact(),
      primaryAction: () => this.primaryAction(),
      toggleHands: () => this.toggleHands(),
      toggleMap: () => this.toggleMap(),
      takePhoto: () => this.takePhoto(),
      throwSnowball: () => this.throwSnowball(),
      emoteSlot: (slot) => {
        // 'Fun' in bed: 1-4 switch position.
        if (this.couple.funActive() && slot <= 3) {
          this.couple.setFunPos(slot + 1, true);
          return;
        }
        const em = EMOTES[slot];
        if (em) this.doEmote(em.id);
      },
      toggleWheel: () => this.toggleWheel(),
      tabKey: () => {
        const c = this.couple.snapshot();
        if (c.outgoing?.insist && !this.wheelOpen) this.insistCouple();
        else if (c.incoming && c.incoming.effort > 0 && !this.wheelOpen) this.pushBackCouple();
        else this.toggleWheel();
      },
      cancelAction: () => {
        // X: stop the moment (put them down, step back) or take back our request, at once.
        const c = this.couple.snapshot();
        if (c.active || c.outgoing) this.cancelCouple();
      },
      reconnect: () => this.net.reconnectNow(),
    });
  }

  private frame(tn: number): void {
    let dt = (tn - this.lastT) / 1000;
    this.lastT = tn;
    if (dt > 0.1) dt = 0.1;
    if (dt <= 0) return;

    this.skyNow = sky(this.clockOffsetMs);
    if (!this.worldBuilt) return;
    if (this.phase === 'play' && this.me) {
      this.updateLocal(dt, tn);
      if (this.partner && this.partner.online) this.updateRemote(this.partner, dt, tn);
      if (this.me) trackSnowTrail(this.me, tn);
      if (this.partner && this.partner.online) trackSnowTrail(this.partner, tn);
      this.netTick(tn);
      if (tn - this.lastCheck > 120) {
        this.lastCheck = tn;
        this.periodic(tn);
        this.checkZone(false);
      }
      if (tn - this.lastMini > 100 && this.minimapCanvas) {
        this.lastMini = tn;
        drawMinimap(this.minimapCanvas, tn, this.me, this.partner);
      }
    }

    updateFx(dt, tn);
    updateEventFx(dt, this.eventFx());
    updateAmbient(dt, tn, !this.me || MAP_BY_ID[this.me.mapId].kind === 'outdoor' || this.phase !== 'play');
    for (const h of World.houses) {
      h.smokeT = (h.smokeT || 0) - dt;
      if (h.smokeT < 0) {
        h.smokeT = 1.3;
        addFx({
          type: 'p',
          kind: 'smoke',
          x: h.chimney.x,
          y: h.chimney.y,
          vx: rand(2, 6),
          vy: -9,
          g: 0,
          life: 2.6,
        });
      }
    }
    if (Math.random() < dt * 5 && World.fountain) {
      const f = World.fountain;
      addFx({
        type: 'p',
        kind: 'drop',
        x: f.x + rand(-6, 6),
        y: f.y - 30,
        vx: rand(-14, 14),
        vy: rand(-22, -10),
        g: 60,
        life: 0.55,
      });
    }
    updateCamera(dt, tn, this.phase, this.me);

    if (this.ctx) {
      renderWorld(this.ctx, tn, this.renderState());
    }
    Sound.music();
  }
}

export const gameEngine = new GameEngine();
