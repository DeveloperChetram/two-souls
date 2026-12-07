import { COUPLE_QUESTS } from '@shared/constants';
import { type Direction, type PlayerRole, type Pose, WS_EVENTS } from '@shared/events';
import { type NetStatus, SocketClient } from '../multiplayer/socket';
import { createOrEnsureRoom, updatePlayerPreferences } from '../services/api';
import { initAmbient, updateAmbient } from './ambient';
import { cam, resizeView, sky, updateCamera, VIEW } from './camera';
import {
  CONFIG,
  EMOTES,
  EMOTE_BY_ID,
  HEART_COLS,
  PETAL_COLS,
  POEMS,
  POSE_FOR,
  TREE_LINES,
} from './config';
import { addFx, burst, EMO, floatEmoji, FX, projectile, updateFx } from './effects';
import { DIRS, physicsZ, Player, POSES } from './player';
import { drawMinimap, renderWorld } from './renderer';
import { Sound } from './sound';
import { buildGround, buildMinimap, buildSprites } from './sprites';
import { clamp, cleanText, isNum, lerp, mk, now, otherRole, pick, rand } from './utils';
import {
  ALL_PLACES,
  areaOf,
  collides,
  findFree,
  FLOWER_KINDS,
  type FlowerKindKey,
  genWorld,
  type Interactable,
  MH,
  MW,
  ROOMS,
  type SpritesBank,
  T,
  tAt,
  TS,
  WH,
  World,
  zoneAt,
  ZONES,
} from './world';

export type GamePhase = 'menu' | 'connecting' | 'waiting' | 'success' | 'play';

export interface ChatEntry {
  id: number;
  kind: 'msg' | 'sys';
  role?: PlayerRole;
  name?: string;
  text: string;
  ts: number;
}

export interface ToastItem {
  id: number;
  text: string;
  leaving: boolean;
}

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
  bigMap: boolean;
  soundEnabled: boolean;
  musicOn: boolean;
  runToggle: boolean;
  toolbarOpen: boolean;
  fadeOn: boolean;
  flashKey: number;
  isTouch: boolean;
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

const KEYMAP: Record<string, string> = {
  arrowup: 'up',
  w: 'up',
  arrowdown: 'down',
  s: 'down',
  arrowleft: 'left',
  a: 'left',
  arrowright: 'right',
  d: 'right',
};

const RELAYED = new Set<string>([
  WS_EVENTS.PLAYER_MOVE,
  WS_EVENTS.PLAYER_EMOTE,
  WS_EVENTS.PLAYER_ACTION,
  WS_EVENTS.CHAT_MESSAGE,
  WS_EVENTS.TYPING_STATUS,
  WS_EVENTS.GAME_STATE,
]);

export class GameEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private spr!: SpritesBank;
  private ground!: HTMLCanvasElement;
  private miniBase!: HTMLCanvasElement;
  private booted = false;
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
  visited = new Set<string>();
  zone: { id: string; name: string } | null = null;
  near: Interactable | null = null;
  lastSent: Record<string, unknown> | null = null;
  lastSendT = 0;
  menuOpen = false;
  chatOpen = false;
  bigMap = false;
  toolbarOpen = false;
  fadeOn = false;
  flashKey = 0;
  freezeUntil = 0;
  cool: Record<string, number> = {};
  sitTogether = false;
  fadeFlash = 0;
  keys: Record<string, boolean> = {};
  joy = { x: 0, y: 0, run: false, id: null as number | null, ox: 0, oy: 0 };
  runToggle = false;
  lastCheck = 0;
  lastMini = 0;
  skyNow = sky();
  isTouch =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;

  private ac: AbortController | null = null;
  private welcomeMsg = '';
  private welcomeMsgOk = false;
  private nudgeRole: PlayerRole | null = null;
  private connectBusy = false;
  private netBanner: string | null = null;
  private zoneBanner: { id: number; name: string; discovered: boolean } | null = null;
  private zoneSeq = 0;
  private toasts: ToastItem[] = [];
  private toastSeq = 0;
  private chatMessages: ChatEntry[] = [];
  private chatSeq = 0;
  private unreadCount = 0;
  private partnerTyping = false;
  private typingTimeout: ReturnType<typeof setTimeout> | null = null;
  private localTyping = false;
  private localTypingTimer: ReturnType<typeof setTimeout> | null = null;
  private successTimer: ReturnType<typeof setTimeout> | null = null;
  private lastHintKey = '';
  private currentHints: HintPart[] = [];
  private selectedUiRole: PlayerRole = 'male';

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
      onConnectionLost: (msg) => this.leaveToMenu(msg),
    });
  }

  boot(): void {
    if (this.booted) return;
    this.booted = true;
    this.spr = buildSprites();
    genWorld(this.spr);
    this.ground = buildGround();
    this.miniBase = buildMinimap();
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

    this.lastT = now();
    const loop = (tn: number) => {
      this.rafId = requestAnimationFrame(loop);
      this.frame(tn);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  destroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.ac) {
      this.ac.abort();
      this.ac = null;
    }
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
    if (canvas && this.booted && this.me) {
      drawMinimap(canvas, this.miniBase, now(), this.me, this.partner);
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
        emoji: FLOWER_KINDS[k].e,
        count: counts.get(k) || 0,
      }));

    const places = [...ZONES, ...ROOMS].map((z) => ({
      id: z.id,
      name: z.name,
      visited: this.visited.has(z.id),
    }));

    const questProg: Record<string, number> = {
      explore_world: this.visited.size,
      find_hearts: this.stats.hearts,
      gather_bouquet: this.stats.together,
      carve_initials: this.carved ? 1 : 0,
      fountain_wish: this.stats.wishes,
    };

    const quests = COUPLE_QUESTS.map((q) => {
      const progress = Math.min(q.target, questProg[q.id] ?? 0);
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
      partnerTyping: this.partnerTyping,
      netBanner: this.netBanner,
      zoneBanner: this.zoneBanner,
      toasts: [...this.toasts],
      holding: this.holding,
      nearActive: Boolean(this.near),
      hints: this.currentHints,
      unreadCount: this.unreadCount,
      chatMessages: [...this.chatMessages],
      chatOpen: this.chatOpen,
      menuOpen: this.menuOpen,
      bigMap: this.bigMap,
      soundEnabled: Sound.enabled,
      musicOn: Sound.musicOn,
      runToggle: this.runToggle,
      toolbarOpen: this.toolbarOpen,
      fadeOn: this.fadeOn,
      flashKey: this.flashKey,
      isTouch: this.isTouch,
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
    this.chatOpen = false;
    this.bigMap = false;
    this.toolbarOpen = false;
    this.partnerTyping = false;
    this.stats = { picked: 0, together: 0, given: 0, received: 0, wishes: 0, hearts: 0 };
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
        this.partner.area === this.me.area,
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
    this.net.start(url, room, name, role);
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

  leaveToMenu(msg = ''): void {
    if (this.successTimer) {
      clearTimeout(this.successTimer);
      this.successTimer = null;
    }
    this.net.stop();
    if (this.ac) {
      this.ac.abort();
      this.ac = null;
    }
    this.chatOpen = false;
    this.menuOpen = false;
    this.netBanner = null;
    this.bigMap = false;
    this.toolbarOpen = false;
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
      case WS_EVENTS.CHAT_MESSAGE:
        this.onChat(d);
        break;
      case WS_EVENTS.TYPING_STATUS:
        this.onPartnerTyping(Boolean(d.typing));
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
      this.addSysChat('Reconnected to the room.');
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
    if (h.stats && typeof h.stats === 'object') {
      const st = h.stats as Record<string, unknown>;
      if (isNum(st.picked)) this.stats.picked = st.picked;
      if (isNum(st.together)) this.stats.together = st.together;
      if (isNum(st.wishes)) this.stats.wishes = st.wishes;
      if (isNum(st.given)) this.stats.given = st.given;
      if (isNum(st.received)) this.stats.received = st.received;
    }
    if (Array.isArray(h.chatHistory)) {
      this.chatMessages = [];
      for (const row of h.chatHistory) {
        if (!row || typeof row !== 'object') continue;
        const r = row as { role?: PlayerRole; name?: string; text?: string; ts?: number };
        if (r.role && r.name && r.text) {
          this.chatMessages.push({
            id: ++this.chatSeq,
            kind: 'msg',
            role: r.role,
            name: r.name,
            text: r.text,
            ts: isNum(r.ts) ? r.ts : Date.now(),
          });
        }
      }
    }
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
      this.addSysChat(`${this.partner.name} ${known ? 'reconnected' : 'joined'}.`);
      Sound.sfx('join');
    }
  }

  private onPartnerLeft(d: Record<string, unknown>): void {
    if (!this.partner || (d.role && d.role !== this.partner.role)) return;
    if (!this.partner.online) return;
    this.partner.online = false;
    this.holding = false;
    this.partnerTyping = false;
    if (this.phase === 'play') {
      this.toast(`${this.partner.name} left the world… waiting for them 🕊️`);
      this.addSysChat(`${this.partner.name} disconnected.`);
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
      this.net.stop();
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
    if (this.chatMessages.length === 0) {
      this.addSysChat(`Room “${this.net.room}”. Be gentle with each other 💕`);
    } else {
      this.addSysChat(`Rejoined room “${this.net.room}” 💕`);
    }
    if (this.partner && !this.partner.online) {
      this.addSysChat(`${this.partner.name} is offline for now.`);
    }
    this.unreadCount = 0;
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
    if (typeof d.dir === 'string' && DIRS.has(d.dir)) P.dir = d.dir as Direction;
    if (typeof d.pose === 'string' && POSES.has(d.pose)) {
      P.setPose(d.pose as Pose, isNum(d.pl) && d.pl > 0 ? d.pl : 0);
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
      dir: (typeof d.dir === 'string' && DIRS.has(d.dir) ? d.dir : P.dir) as Direction,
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
    const pose = typeof d.pose === 'string' && POSES.has(d.pose) ? (d.pose as Pose) : null;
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
    P.moving = (last.moving || moved) && !P.pose;
    P.t += dt;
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
    return this.phase === 'play' && !this.menuOpen && now() > this.freezeUntil && !isInput;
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
    let ix = 0;
    let iy = 0;
    let run = false;
    if (this.inputEnabled()) {
      const k = this.keys;
      ix = (k.right ? 1 : 0) - (k.left ? 1 : 0) + this.joy.x;
      iy = (k.down ? 1 : 0) - (k.up ? 1 : 0) + this.joy.y;
      run = Boolean(k.shift || this.joy.run || this.runToggle);
    }
    const mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
    }
    let moving = mag > 0.2;
    if (p.tween) {
      const k = clamp((tn - p.tween.t0) / p.tween.dur, 0, 1);
      p.x = lerp(p.tween.x0, p.tween.x1, k);
      p.y = lerp(p.tween.y0, p.tween.y1, k);
      if (k >= 1) p.tween = null;
      moving = false;
    } else if (moving) {
      if (p.pose === 'sit') this.standUp();
      else if (p.pose) p.clearPose();
      const sp = (run ? CONFIG.RUN : CONFIG.WALK) * dt;
      this.moveAxis(p, ix * sp, 0);
      this.moveAxis(p, 0, iy * sp);
      p.dir =
        Math.abs(ix) > Math.abs(iy) ? (ix < 0 ? 'left' : 'right') : iy < 0 ? 'up' : 'down';

      if (p.dir === 'up') {
        const it = World.interact.find(
          (i) => i.type === 'door' && Math.abs(p.x - i.x) < 9 && p.y - i.y < 8 && p.y - i.y > -10,
        );
        if (it && it.room !== undefined) this.enterRoom(it.room);
      }
      if (p.dir === 'down' && tAt(Math.floor(p.x / TS), Math.floor((p.y - 2) / TS)) === T.MAT) {
        const R = World.rooms[p.area];
        if (R && p.y > R.inside.y - 2) this.exitRoom(p.area);
      }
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
    }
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
      p.clearPose();
      p.tween = null;
      p.x = x;
      p.y = y;
      p.dir = dir;
      p.tpPending = true;
      cam.snap = true;
      this.checkZone(true);
      this.fadeOn = false;
      this.emit();
    }, 190);
  }

  private enterRoom(i: number): void {
    if (!this.cooldown('door', 800)) return;
    const R = World.rooms[i];
    if (!R) return;
    this.teleport(R.inside.x, R.inside.y - 4, 'up');
    Sound.sfx('step');
  }

  private exitRoom(i: number): void {
    if (!this.cooldown('door', 800)) return;
    const R = World.rooms[i];
    if (!R) return;
    this.teleport(R.door.x, R.door.y + 6, 'down');
    Sound.sfx('step');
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
    for (const h of World.hearts) {
      if (!h.found && Math.hypot(h.x - p.x, h.y - 4 - p.y) < 13) {
        this.foundHeart(h.id, true);
        this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'heart', id: h.id });
      }
    }
    for (const f of World.flowers) {
      if (f.picked && f.regrowAt && tn > f.regrowAt) {
        f.picked = false;
        f.regrowAt = 0;
      }
    }
    const prevNear = this.near;
    this.near = this.nearestInteractable();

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
      this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'hands', on: false });
      this.toast('You let go of each other’s hands');
      this.emit();
    }
    const hintsChanged = this.updateHints();
    if (hintsChanged || Boolean(prevNear) !== Boolean(this.near)) {
      this.emit();
    }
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
    const p = this.me;
    if (!p) return null;
    const area = p.area;
    let best: Interactable | null = null;
    let bd = Infinity;
    const consider = (it: Interactable, d: number, r: number) => {
      if (d < r && d < bd) {
        bd = d;
        best = it;
      }
    };
    for (const it of World.interact) {
      if (areaOf(it.x, it.y) !== area) continue;
      if (it.type === 'exit' && p.y < it.y - 18) continue;
      consider(it, Math.hypot(it.x - p.x, it.y - p.y), it.r || 20);
    }
    if (area < 0) {
      for (const f of World.flowers) {
        if (!f.picked) {
          consider(
            { type: 'flower', f, x: f.x, y: f.y, h: 18, label: 'Pick the ' + FLOWER_KINDS[f.kind].name },
            Math.hypot(f.x - p.x, f.y - p.y) * 0.8,
            16,
          );
        }
      }
      for (const t of World.trees) {
        if (Math.abs(t.x - p.x) > 14) continue;
        const dy = p.y - t.y;
        if (dy > -3 && dy < 16) {
          consider(
            { type: 'tree', t, x: t.x, y: t.y, h: 40, label: 'Look up at the tree' },
            Math.abs(t.x - p.x) + Math.abs(dy) * 0.5 + 4,
            18,
          );
        }
      }
      if (!best) {
        const vMap: Record<Direction, [number, number]> = {
          up: [0, -1],
          down: [0, 1],
          left: [-1, 0],
          right: [1, 0],
        };
        const v = vMap[p.dir];
        const wx = p.x + v[0] * 14;
        const wy = p.y - 3 + v[1] * 12;
        if (tAt(Math.floor(wx / TS), Math.floor(wy / TS)) === T.WATER) {
          best = { type: 'water', x: wx, y: wy + 6, h: 16, label: 'Skip a stone' };
        }
      }
    }
    if (best && best.type === 'bench' && p.pose === 'sit') best = { ...best, label: 'Stand up' };
    if (best && best.type === 'carve' && this.carved) best = { ...best, label: 'Look at your initials' };
    return best;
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
    const it = this.near;
    if (!it || !this.cooldown('use', 350)) return;
    const p = this.me;
    const duo = this.partnerHere() && this.partnerDist() < 60;

    switch (it.type) {
      case 'bench':
        if (it.bench) this.sitOn(it.bench);
        break;
      case 'door':
        if (it.room !== undefined) this.enterRoom(it.room);
        break;
      case 'exit':
        if (it.room !== undefined) this.exitRoom(it.room);
        break;
      case 'flower': {
        const f = it.f;
        if (!f || f.picked) return;
        f.picked = true;
        f.regrowAt = now() + 120000;
        this.inventory.push(f.kind);
        this.stats.picked++;
        this.stats.together++;
        this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'pick', id: f.id, kind: f.kind });
        burst(f.x, f.y - 8, 'petal', 8, PETAL_COLS);
        Sound.sfx('pop');
        this.toast(
          `Picked a ${FLOWER_KINDS[f.kind].name} ${FLOWER_KINDS[f.kind].e}: ${this.inventory.length} in your bouquet`,
        );
        this.bouquetMilestone();
        this.emit();
        break;
      }
      case 'tree':
        if (it.t) {
          this.say(pick(TREE_LINES));
          burst(
            it.t.x,
            it.t.y - 34,
            'petal',
            5,
            it.t.kind === 'sakura' ? PETAL_COLS : ['#93cc8b', '#76b77b'],
            18,
            4,
          );
        }
        break;
      case 'water': {
        const hops = 1 + Math.floor(Math.random() * 6);
        this.say(duo ? 'The water mirrors you both 💞' : `You skip a stone: ${hops} hop${hops > 1 ? 's' : ''}! 🪨`);
        this.skipStone(it.x, it.y - 6, hops);
        this.net.send(WS_EVENTS.PLAYER_ACTION, {
          action: 'skip',
          x: Math.round(it.x),
          y: Math.round(it.y - 6),
          hops,
        });
        break;
      }
      case 'wish':
        this.say(
          pick([
            'You toss a coin and wish for forever 💫',
            'You wish for many more days like this ✨',
            'You make a secret wish… 🤫💗',
          ]),
        );
        this.stats.wishes++;
        this.wishFx();
        this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'wish' });
        this.emit();
        break;
      case 'carve':
        if (this.carved) {
          this.say(`“${this.carved.a} ♥ ${this.carved.b}”, carved here forever 💕`);
          break;
        }
        if (!this.partner) {
          this.say('Wait for your partner, then carve your initials together 💕');
          break;
        }
        this.carved = this.carveNames();
        this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'carve' });
        if (World.loveTree) {
          burst(World.loveTree.x, World.loveTree.y - 20, 'bigheart', 8, HEART_COLS, 30, 50);
        }
        Sound.sfx('heart');
        this.toast(`You carved “${this.carved.a} ♥ ${this.carved.b}” into the Love Tree 💕`);
        this.emit();
        break;
      case 'spot':
        if (it.piano) {
          this.playPiano(p);
          this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'piano' });
          this.say('You play a tender little melody 🎹');
        } else {
          this.say(it.poem ? pick(POEMS) : (duo && it.duo) || it.say || '');
        }
        break;
    }
  }

  private sitOn(b: { x: number; y: number; seats: [number, number] }): void {
    const p = this.me;
    const P = this.partner;
    if (!p) return;
    let seat = b.seats[0];
    if (
      this.partnerHere() &&
      P &&
      P.pose === 'sit' &&
      Math.abs(P.y - (b.y - 1)) < 3 &&
      Math.abs(P.x - b.seats[0]) < 4
    ) {
      seat = b.seats[1];
    } else if (Math.abs(p.x - b.seats[1]) < Math.abs(p.x - b.seats[0])) {
      seat = b.seats[1];
    }
    p.tween = null;
    p.x = seat;
    p.y = b.y - 1;
    p.dir = 'down';
    p.setPose('sit', 0);
    p.sitBench = b as typeof p.sitBench;
    Sound.sfx('pop');
  }

  private bouquetMilestone(): void {
    const n = this.stats.together;
    if ([5, 10, 20].includes(n)) {
      this.toast(`Together you have gathered ${n} flowers 💐`);
    }
  }

  private skipStone(x: number, y: number, hops: number): void {
    Sound.sfx('plop');
    const dirLeft = this.me && this.me.dir === 'left';
    const dirUp = this.me && this.me.dir === 'up';
    for (let i = 0; i < hops; i++) {
      setTimeout(() => {
        addFx({
          type: 'ripple',
          x: x + i * 7 * (dirLeft ? -1 : 1),
          y: y + (dirUp ? -i * 4 : 0),
          life: 1.1,
        });
      }, i * 140);
    }
  }

  private wishFx(): void {
    const f = World.fountain;
    if (!f) return;
    Sound.sfx('wish');
    burst(f.x, f.y - 30, 'spark', 10, ['#fff', '#fff1a8', '#ffd1dc'], 26, 40);
    burst(f.x, f.y - 20, 'coin', 1, ['#f5c542'], 4, 50);
  }

  private playPiano(p: Player): void {
    Sound.sfx('piano');
    for (let i = 0; i < 8; i++) {
      setTimeout(() => {
        burst(p.x + rand(-10, 10), p.y - 30, 'note', 1, ['#b49bff', '#ff7aa2', '#7fa7d9'], 10, 30);
      }, i * 220);
    }
  }

  doEmote(id: string): void {
    if (this.phase !== 'play' || !this.me || !this.cooldown('emote', 300)) return;
    const em = EMOTE_BY_ID[id];
    const p = this.me;
    if (!em) return;
    if (p.pose === 'sit' && id !== 'heart' && id !== 'love' && id !== 'smile' && id !== 'laugh' && id !== 'cry') {
      this.standUp();
    }
    floatEmoji(p, em.e);
    this.net.send(WS_EVENTS.PLAYER_EMOTE, { emote: id });
    Sound.sfx('pop');
    if (POSE_FOR[id] && p.pose !== 'sit') p.setPose(...POSE_FOR[id]);
    if (id === 'heart' || id === 'love') burst(p.x, p.y - 26, 'heart', 4, HEART_COLS, 14, 30);

    const d = this.partnerDist();
    if (id === 'hug') {
      if (d < CONFIG.NEAR + 8) this.startCouple('hug');
      else this.toast(`Get closer to ${this.pname()} to hug 🫂`);
    }
    if (id === 'kiss') {
      if (d < CONFIG.NEAR + 8) this.startCouple('kiss');
      else if (this.partnerHere() && this.partner) {
        const P = this.partner;
        projectile(p, P, 'kiss', () => burst(P.x, P.y - 24, 'heart', 5, HEART_COLS));
        this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'blowkiss' });
        Sound.sfx('kiss');
      }
    }
    if (id === 'rose') this.giveFlower();
    if (id === 'dance') this.startDance();
  }

  primaryAction(): void {
    if (!this.inputEnabled() || !this.me) return;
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
    this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'hop' });
  }

  private startCouple(kind: 'hug' | 'kiss'): void {
    if (!this.me || !this.partner) return;
    const a = this.me;
    const b = this.partner;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const left = a.x <= b.x ? a.role : b.role;
    this.net.send(WS_EVENTS.PLAYER_ACTION, {
      action: kind,
      mx: Math.round(mx),
      my: Math.round(my),
      left,
    });
    this.applyCouple(kind, mx, my, left);
  }

  private applyCouple(kind: 'hug' | 'kiss', mx: number, my: number, left: PlayerRole): void {
    const dur = kind === 'hug' ? 2800 : 2000;
    const gap = kind === 'hug' ? 5 : 5.5;
    for (const p of [this.me, this.partner]) {
      if (!p) continue;
      const isLeft = p.role === left;
      if (p.pose === 'sit' && p === this.me) this.standUp();
      p.setPose(kind, dur, isLeft ? 'right' : 'left');
      p.dir = isLeft ? 'right' : 'left';
      if (p === this.me) this.tweenTo(p, mx + (isLeft ? -gap : gap), my, 220);
    }
    if (kind === 'hug') {
      burst(mx, my - 28, 'bigheart', 5, HEART_COLS, 22, 40);
      Sound.sfx('heart');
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
    this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'dance', couple });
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
    this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'rose', kind });
    const P = this.partner;
    projectile(this.me, P, kind, () => {
      burst(P.x, P.y - 22, 'petal', 12, PETAL_COLS, 26, 30);
      burst(P.x, P.y - 26, 'heart', 3, HEART_COLS);
    });
    Sound.sfx('chime');
    this.emit();
  }

  toggleHands(): void {
    if (this.phase !== 'play' || !this.me) return;
    if (this.holding) {
      this.holding = false;
      this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'hands', on: false });
      this.emit();
      return;
    }
    if (!this.partner || this.partnerDist() > CONFIG.NEAR + 16) {
      this.toast(`Walk up to ${this.pname()} to hold hands 🤝`);
      return;
    }
    this.holding = true;
    this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'hands', on: true });
    burst((this.me.x + this.partner.x) / 2, this.me.y - 14, 'heart', 4, HEART_COLS);
    Sound.sfx('kiss');
    this.emit();
  }

  private onEmote(d: Record<string, unknown>): void {
    if (!this.partner || typeof d.emote !== 'string') return;
    const em = EMOTE_BY_ID[d.emote];
    if (!em) return;
    const P = this.partner;
    floatEmoji(P, em.e);
    if (POSE_FOR[d.emote] && P.pose !== 'sit') P.setPose(...POSE_FOR[d.emote]);
    if (d.emote === 'heart' || d.emote === 'love') burst(P.x, P.y - 26, 'heart', 4, HEART_COLS, 14, 30);
    if (this.partnerHere()) Sound.sfx('pop');
  }

  private onAction(d: Record<string, unknown>): void {
    const P = this.partner;
    if (!P || !this.me) return;
    const here = this.partnerHere();
    switch (d.action) {
      case 'hug':
      case 'kiss': {
        if (!isNum(d.mx) || !isNum(d.my) || (d.left !== 'male' && d.left !== 'female')) return;
        if (here && Math.hypot(d.mx - this.me.x, d.my - this.me.y) < 80) {
          this.applyCouple(d.action, d.mx, d.my, d.left);
        } else {
          P.setPose(d.action, d.action === 'hug' ? 2800 : 2000, d.left === P.role ? 'right' : 'left');
        }
        if (here) this.toast(d.action === 'hug' ? `${P.name} hugs you 🫂` : `${P.name} kisses you 😘`);
        break;
      }
      case 'blowkiss':
        if (here) {
          const me = this.me;
          projectile(P, me, 'kiss', () => {
            burst(me.x, me.y - 24, 'heart', 6, HEART_COLS);
            this.toast(`${P.name} blew you a kiss 😘`);
          });
          Sound.sfx('kiss');
        }
        break;
      case 'hands':
        this.holding = Boolean(d.on) && here;
        if (d.on && here) {
          this.toast(`${P.name} takes your hand 🤝`);
          Sound.sfx('kiss');
        }
        this.emit();
        break;
      case 'dance':
        P.setPose('dance', 6000);
        if (d.couple && here && this.partnerDist() < CONFIG.NEAR_FAR + 30 && !this.me.moving) {
          if (this.me.pose === 'sit') this.standUp();
          this.me.setPose('dance', 6000);
        }
        if (here) this.danceFx(Boolean(d.couple));
        break;
      case 'rose': {
        const kind: FlowerKindKey =
          typeof d.kind === 'string' && d.kind in FLOWER_KINDS ? (d.kind as FlowerKindKey) : 'rose';
        this.stats.received++;
        const me = this.me;
        const land = () => {
          burst(me.x, me.y - 22, 'petal', 12, PETAL_COLS, 26, 30);
          this.toast(`${P.name} gave you a ${FLOWER_KINDS[kind].name} ${FLOWER_KINDS[kind].e}`);
          Sound.sfx('chime');
        };
        if (here) projectile(P, me, kind, land);
        else land();
        this.emit();
        break;
      }
      case 'hop':
        P.vz = 150;
        break;
      case 'heart':
        if (isNum(d.id)) this.foundHeart((d.id as number) | 0, false);
        break;
      case 'pick': {
        const f = World.flowers[(d.id as number) | 0];
        if (f && !f.picked) {
          f.picked = true;
          f.regrowAt = now() + 120000;
          this.stats.together++;
          if (here) burst(f.x, f.y - 8, 'petal', 6, PETAL_COLS);
          this.bouquetMilestone();
          this.emit();
        }
        break;
      }
      case 'carve':
        if (!this.carved) {
          this.carved = this.carveNames();
          this.toast(`${P.name} carved “${this.carved.a} ♥ ${this.carved.b}” into the Love Tree 💕`);
          Sound.sfx('heart');
          this.emit();
        }
        break;
      case 'skip':
        if (isNum(d.x) && isNum(d.y) && here) {
          const hops = clamp((d.hops as number) | 0, 1, 6);
          Sound.sfx('plop');
          for (let i = 0; i < hops; i++) {
            setTimeout(() => {
              addFx({ type: 'ripple', x: (d.x as number) + i * 7, y: d.y as number, life: 1.1 });
            }, i * 140);
          }
        }
        break;
      case 'wish':
        if (here) this.wishFx();
        this.stats.wishes++;
        this.toast(`${P.name} made a wish at the fountain ✨`);
        this.emit();
        break;
      case 'piano':
        if (here) this.playPiano(P);
        break;
      case 'photo':
        this.toast(`${P.name} took a photo of you two 📸`);
        if (here) {
          this.flashKey++;
          this.emit();
        }
        break;
    }
  }

  private addSysChat(text: string): void {
    this.chatMessages.push({
      id: ++this.chatSeq,
      kind: 'sys',
      text,
      ts: Date.now(),
    });
    if (this.chatMessages.length > 200) this.chatMessages.shift();
  }

  sendChat(raw: string): void {
    const text = cleanText(raw, 200);
    if (!text || !this.me) return;
    const ts = Date.now();
    this.net.send(WS_EVENTS.CHAT_MESSAGE, { text, ts });
    this.sendTyping(false);
    this.chatMessages.push({
      id: ++this.chatSeq,
      kind: 'msg',
      role: this.net.role,
      name: this.net.name,
      text,
      ts,
    });
    if (this.chatMessages.length > 200) this.chatMessages.shift();
    this.me.bubble = { text, until: now() + 5000 };
    this.emit();
  }

  sendTyping(typing: boolean): void {
    if (this.phase !== 'play') return;
    if (this.localTypingTimer) {
      clearTimeout(this.localTypingTimer);
      this.localTypingTimer = null;
    }
    if (typing) {
      if (!this.localTyping) {
        this.localTyping = true;
        this.net.send(WS_EVENTS.TYPING_STATUS, { typing: true });
      }
      this.localTypingTimer = setTimeout(() => this.sendTyping(false), 2000);
    } else if (this.localTyping) {
      this.localTyping = false;
      this.net.send(WS_EVENTS.TYPING_STATUS, { typing: false });
    }
  }

  private onPartnerTyping(typing: boolean): void {
    if (this.typingTimeout) clearTimeout(this.typingTimeout);
    this.partnerTyping = typing;
    if (typing) {
      this.typingTimeout = setTimeout(() => {
        this.partnerTyping = false;
        this.emit();
      }, 3000);
    }
    this.emit();
  }

  private onChat(d: Record<string, unknown>): void {
    if (!this.partner) return;
    const text = cleanText(d.text, 240);
    if (!text) return;
    const ts = isNum(d.ts) && Math.abs(d.ts - Date.now()) < 864e5 ? d.ts : Date.now();
    this.partnerTyping = false;
    this.chatMessages.push({
      id: ++this.chatSeq,
      kind: 'msg',
      role: this.partner.role,
      name: this.partner.name,
      text,
      ts,
    });
    if (this.chatMessages.length > 200) this.chatMessages.shift();
    this.partner.bubble = { text, until: now() + 5000 };
    if (!this.chatOpen) this.unreadCount++;
    Sound.sfx('msg');
    this.emit();
  }

  openChat(): void {
    if (this.phase !== 'play') return;
    this.chatOpen = true;
    this.keys = {};
    this.unreadCount = 0;
    this.emit();
  }

  closeChat(): void {
    this.chatOpen = false;
    this.sendTyping(false);
    this.emit();
  }

  toggleChat(): void {
    if (this.chatOpen) this.closeChat();
    else this.openChat();
  }

  openMenu(): void {
    if (this.phase !== 'play') return;
    this.menuOpen = true;
    this.keys = {};
    this.emit();
  }

  closeMenu(): void {
    this.menuOpen = false;
    this.emit();
  }

  toggleMap(): void {
    this.bigMap = !this.bigMap;
    this.emit();
  }

  toggleSound(): void {
    Sound.init();
    Sound.setEnabled(!Sound.enabled);
    if (this.playerId) void updatePlayerPreferences(this.playerId, { sound: Sound.enabled });
    this.emit();
  }

  toggleMusic(): void {
    Sound.setMusic(!Sound.musicOn);
    if (this.playerId) void updatePlayerPreferences(this.playerId, { music: Sound.musicOn });
    this.emit();
  }

  toggleRun(): void {
    this.runToggle = !this.runToggle;
    this.emit();
  }

  toggleMobileToolbar(): void {
    this.toolbarOpen = !this.toolbarOpen;
    this.emit();
  }

  setJoystick(x: number, y: number, run: boolean): void {
    this.joy.x = x;
    this.joy.y = y;
    this.joy.run = run;
  }

  takePhoto(): void {
    if (this.phase !== 'play' || !this.canvas || !this.ctx || !this.cooldown('photo', 1500)) return;
    renderWorld(this.ctx, now(), {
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
      ground: this.ground,
      spr: this.spr,
    });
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
        `Two Souls · ${this.zone ? this.zone.name : ''} · ${new Date().toLocaleDateString()}`,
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
    this.toast('📸 Photo saved');
    this.net.send(WS_EVENTS.PLAYER_ACTION, { action: 'photo' });
    this.emit();
  }

  private toast(text: string): void {
    const id = ++this.toastSeq;
    this.toasts.push({ id, text, leaving: false });
    if (this.toasts.length > 4) this.toasts.shift();
    this.emit();
    setTimeout(() => {
      const target = this.toasts.find((t) => t.id === id);
      if (target) {
        target.leaving = true;
        this.emit();
      }
      setTimeout(() => {
        this.toasts = this.toasts.filter((t) => t.id !== id);
        this.emit();
      }, 320);
    }, 3400);
  }

  private updateHints(): boolean {
    const parts: HintPart[] = [];
    if (this.near) {
      parts.push({ kbd: 'E', text: this.near.label });
    } else {
      parts.push({ kbd: 'WASD', text: 'move' }, { kbd: 'Shift', text: 'run' });
    }
    const d = this.partnerDist();
    parts.push({ kbd: 'Space', text: d < CONFIG.NEAR + 8 ? 'hug' : 'hop' });
    if (this.holding) parts.push({ kbd: 'H', text: 'let go' });
    else if (d < CONFIG.NEAR + 16) parts.push({ kbd: 'H', text: 'hold hands' });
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
    if (this.ac) this.ac.abort();
    this.ac = new AbortController();
    const opt = { signal: this.ac.signal };

    window.addEventListener(
      'keydown',
      (e) => {
        const k = e.key;
        const lk = k.toLowerCase();
        const active = document.activeElement;
        const typing = Boolean(active && active.tagName === 'INPUT');
        if (typing) {
          if (k === 'Escape') {
            e.preventDefault();
            this.closeChat();
          }
          return;
        }
        if (k === 'Escape') {
          e.preventDefault();
          if (this.chatOpen) this.closeChat();
          else if (this.bigMap) this.toggleMap();
          else if (this.menuOpen) this.closeMenu();
          else this.openMenu();
          return;
        }
        if (this.menuOpen) return;
        if (k === 'Enter') {
          e.preventDefault();
          this.openChat();
          return;
        }
        if (KEYMAP[lk]) {
          this.keys[KEYMAP[lk]] = true;
          e.preventDefault();
        }
        if (k === 'Shift') this.keys.shift = true;
        if (k === ' ') e.preventDefault();
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (lk === 'e') this.interact();
        else if (k === ' ') this.primaryAction();
        else if (lk === 'h') this.toggleHands();
        else if (lk === 'm') this.toggleMap();
        else if (lk === 'p') this.takePhoto();
        else if (/^[0-9]$/.test(k)) {
          this.doEmote(EMOTES[(+k + 9) % 10].id);
        }
      },
      opt,
    );

    window.addEventListener(
      'keyup',
      (e) => {
        const lk = e.key.toLowerCase();
        if (KEYMAP[lk]) this.keys[KEYMAP[lk]] = false;
        if (e.key === 'Shift') this.keys.shift = false;
      },
      opt,
    );

    window.addEventListener(
      'blur',
      () => {
        this.keys = {};
      },
      opt,
    );

    window.addEventListener('online', () => this.net.reconnectNow(), opt);
  }

  private frame(tn: number): void {
    let dt = (tn - this.lastT) / 1000;
    this.lastT = tn;
    if (dt > 0.1) dt = 0.1;
    if (dt <= 0) return;

    this.skyNow = sky();
    if (this.phase === 'play' && this.me) {
      this.updateLocal(dt, tn);
      if (this.partner && this.partner.online) this.updateRemote(this.partner, dt, tn);
      this.netTick(tn);
      if (tn - this.lastCheck > 120) {
        this.lastCheck = tn;
        this.periodic(tn);
        this.checkZone(false);
      }
      if (tn - this.lastMini > 100 && this.minimapCanvas) {
        this.lastMini = tn;
        drawMinimap(this.minimapCanvas, this.miniBase, tn, this.me, this.partner);
      }
    }

    updateFx(dt, tn);
    updateAmbient(dt, tn, !this.me || this.me.area < 0 || this.phase !== 'play');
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
      renderWorld(this.ctx, tn, {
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
        ground: this.ground,
        spr: this.spr,
      });
    }
    Sound.music();
  }
}

export const gameEngine = new GameEngine();
