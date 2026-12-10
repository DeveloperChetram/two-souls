import { WS_EVENTS } from '@shared/events';
import type { PlayerRole } from '@shared/events';
import { CONFIG } from '../game/config';
import { now, rand } from '../game/utils';

export type NetStatus = 'idle' | 'connecting' | 'joined' | 'reconnecting' | 'offline';

export interface NetCallbacks {
  onStatusChange: (status: NetStatus, latency: number) => void;
  onMessage: (msg: { type: string; room?: string; from?: string; data?: Record<string, unknown> }) => void;
  onConnectFailed: (msg: string) => void;
  onReconnecting: (attempt: number, delayMs: number) => void;
  onConnectionLost: (msg: string) => void;
}

export class SocketClient {
  ws: WebSocket | null = null;
  url = '';
  room = '';
  name = '';
  role: PlayerRole = 'male';
  reconnectToken = '';
  status: NetStatus = 'idle';
  everJoined = false;
  wantOpen = false;
  noReply = false;
  attempts = 0;
  latency = 0;
  awaitingPong = false;
  pingSentAt = 0;
  pingTimer: ReturnType<typeof setInterval> | null = null;
  joinTimer: ReturnType<typeof setTimeout> | null = null;
  retryTimer: ReturnType<typeof setTimeout> | null = null;
  private cb: NetCallbacks;

  constructor(cb: NetCallbacks) {
    this.cb = cb;
  }

  private tokenKey(): string {
    return `ts_rt_${this.room}_${this.role}`;
  }

  setReconnectToken(token: string): void {
    this.reconnectToken = token;
    if (this.room && token) {
      sessionStorage.setItem(this.tokenKey(), token);
    }
  }

  clearReconnectToken(): void {
    if (this.room) {
      sessionStorage.removeItem(this.tokenKey());
    }
    this.reconnectToken = '';
  }

  start(url: string, room: string, name: string, role: PlayerRole): void {
    this.url = url;
    this.room = room;
    this.name = name;
    this.role = role;
    this.everJoined = false;
    this.attempts = 0;
    this.wantOpen = true;
    this.noReply = false;
    this.reconnectToken = sessionStorage.getItem(this.tokenKey()) || '';
    this.open();
  }

  open(): void {
    this.dropSocket();
    this.setStatus(this.everJoined ? 'reconnecting' : 'connecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.wantOpen = false;
      this.setStatus('idle');
      this.cb.onConnectFailed('That WebSocket URL is not valid.');
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (ws !== this.ws) return;
      this.send(WS_EVENTS.JOIN_ROOM, {
        name: this.name,
        role: this.role,
        ...(this.reconnectToken ? { reconnectToken: this.reconnectToken } : {}),
        version: CONFIG.PROTOCOL_VERSION,
      });
      this.joinTimer = setTimeout(() => {
        if (ws === this.ws && this.status !== 'joined') {
          this.noReply = true;
          ws.close(4000, 'join timeout');
        }
      }, CONFIG.JOIN_TIMEOUT_MS);
    };

    ws.onmessage = (ev) => {
      if (ws !== this.ws || typeof ev.data !== 'string' || ev.data.length > 65536) return;
      let msg: { type?: unknown; room?: string; from?: string; data?: Record<string, unknown> };
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;
      try {
        this.cb.onMessage(msg as { type: string; room?: string; from?: string; data?: Record<string, unknown> });
      } catch (err) {
        console.warn('bad message', msg.type, err);
      }
    };

    ws.onerror = () => {
      // handled in onclose
    };

    ws.onclose = () => {
      if (ws === this.ws) this.onClosed();
    };
  }

  dropSocket(): void {
    if (this.joinTimer) clearTimeout(this.joinTimer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.joinTimer = null;
    this.pingTimer = null;
    this.retryTimer = null;
    if (this.ws) {
      const w = this.ws;
      this.ws = null;
      w.onopen = w.onmessage = w.onclose = w.onerror = null;
      try {
        w.close(1000, 'bye');
      } catch {
        // ignore
      }
    }
  }

  onJoined(): void {
    this.everJoined = true;
    this.attempts = 0;
    this.noReply = false;
    if (this.joinTimer) {
      clearTimeout(this.joinTimer);
      this.joinTimer = null;
    }
    this.setStatus('joined');
    this.awaitingPong = false;
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => {
      const t = now();
      if (this.awaitingPong && t - this.pingSentAt > CONFIG.PONG_TIMEOUT_MS) {
        if (this.ws) this.ws.close(4001, 'ping timeout');
        return;
      }
      if (!this.awaitingPong) {
        this.awaitingPong = true;
        this.pingSentAt = t;
        this.send(WS_EVENTS.PING, { t: Math.round(t) });
      }
    }, CONFIG.PING_MS);
  }

  onPong(): void {
    if (this.awaitingPong) {
      this.latency = Math.round(now() - this.pingSentAt);
      this.awaitingPong = false;
      this.cb.onStatusChange(this.status, this.latency);
    }
  }

  private onClosed(): void {
    if (this.joinTimer) clearTimeout(this.joinTimer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.joinTimer = null;
    this.pingTimer = null;
    this.ws = null;

    if (!this.wantOpen) {
      this.setStatus('idle');
      return;
    }
    if (!this.everJoined) {
      if (this.attempts < 1 && !this.noReply) {
        this.attempts++;
        this.retryTimer = setTimeout(() => this.open(), 700);
        return;
      }
      this.wantOpen = false;
      this.setStatus('idle');
      this.cb.onConnectFailed(
        this.noReply
          ? 'The server answered but never accepted JOIN_ROOM. Is it a Two Souls relay?'
          : `Couldn't reach the relay at ${this.url}. Is it running?`,
      );
      return;
    }
    if (this.attempts >= CONFIG.MAX_RECONNECT) {
      this.wantOpen = false;
      this.setStatus('offline');
      this.cb.onConnectionLost('Connection lost. Please reconnect.');
      return;
    }
    const delay = Math.min(10000, 600 * 2 ** this.attempts) * rand(0.8, 1.2);
    this.attempts++;
    this.setStatus('reconnecting');
    this.cb.onReconnecting(this.attempts, delay);
    this.retryTimer = setTimeout(() => this.open(), delay);
  }

  reconnectNow(): void {
    if (this.wantOpen && this.status === 'reconnecting') {
      if (this.retryTimer) {
        clearTimeout(this.retryTimer);
        this.retryTimer = null;
      }
      this.open();
    }
  }

  send(type: string, data?: Record<string, unknown>): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, room: this.room, data: data || {} }));
      return true;
    }
    return false;
  }

  stop(): void {
    this.wantOpen = false;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.status === 'joined') {
      this.send(WS_EVENTS.PLAYER_LEFT, {});
    }
    this.clearReconnectToken();
    this.dropSocket();
    this.setStatus('idle');
  }

  setStatus(s: NetStatus): void {
    this.status = s;
    this.cb.onStatusChange(s, this.latency);
  }
}
