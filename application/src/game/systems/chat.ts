import type { PlayerRole } from '@shared/events';
import { WS_EVENTS } from '@shared/events';
import type { Player } from '../player';
import { Sound } from '../sound';
import { cleanText, isNum, now } from '../utils';

export interface ChatEntry {
  id: number;
  kind: 'msg' | 'sys';
  role?: PlayerRole;
  name?: string;
  text: string;
  ts: number;
}

export interface ChatHost {
  inPlay(): boolean;
  me(): Player | null;
  partner(): Player | null;
  myRole(): PlayerRole;
  myName(): string;
  send(type: string, data: Record<string, unknown>): void;
  /** Releases held movement keys (the chat input takes the keyboard). */
  releaseKeys(): void;
  emit(): void;
}

const MAX_MESSAGES = 200;

/** Chat log, unread counter and typing indicators. */
export class ChatSystem {
  messages: ChatEntry[] = [];
  open = false;
  unread = 0;
  partnerTyping = false;
  private seq = 0;
  private typingTimeout: ReturnType<typeof setTimeout> | null = null;
  private localTyping = false;
  private localTypingTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly host: ChatHost) {}

  addSys(text: string): void {
    this.push({ kind: 'sys', text, ts: Date.now() });
  }

  /** Replaces the log with server history. */
  loadHistory(rows: unknown[]): void {
    this.messages = [];
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const r = row as { role?: PlayerRole; name?: string; text?: string; ts?: number };
      if (r.role && r.name && r.text) {
        this.push({ kind: 'msg', role: r.role, name: r.name, text: r.text, ts: isNum(r.ts) ? r.ts : Date.now() });
      }
    }
  }

  send(raw: string): void {
    const me = this.host.me();
    const text = cleanText(raw, 200);
    if (!text || !me) return;
    const ts = Date.now();
    this.host.send(WS_EVENTS.CHAT_MESSAGE, { text, ts });
    this.sendTyping(false);
    this.push({ kind: 'msg', role: this.host.myRole(), name: this.host.myName(), text, ts });
    me.bubble = { text, until: now() + 5000 };
    this.host.emit();
  }

  sendTyping(typing: boolean): void {
    if (!this.host.inPlay()) return;
    if (this.localTypingTimer) {
      clearTimeout(this.localTypingTimer);
      this.localTypingTimer = null;
    }
    if (typing) {
      if (!this.localTyping) {
        this.localTyping = true;
        this.host.send(WS_EVENTS.TYPING_STATUS, { typing: true });
      }
      this.localTypingTimer = setTimeout(() => this.sendTyping(false), 2000);
    } else if (this.localTyping) {
      this.localTyping = false;
      this.host.send(WS_EVENTS.TYPING_STATUS, { typing: false });
    }
  }

  onPartnerTyping(typing: boolean): void {
    if (this.typingTimeout) clearTimeout(this.typingTimeout);
    this.partnerTyping = typing;
    if (typing) {
      this.typingTimeout = setTimeout(() => {
        this.partnerTyping = false;
        this.host.emit();
      }, 3000);
    }
    this.host.emit();
  }

  onPartnerMessage(d: Record<string, unknown>): void {
    const partner = this.host.partner();
    if (!partner) return;
    const text = cleanText(d.text, 240);
    if (!text) return;
    const ts = isNum(d.ts) && Math.abs(d.ts - Date.now()) < 864e5 ? d.ts : Date.now();
    this.partnerTyping = false;
    this.push({ kind: 'msg', role: partner.role, name: partner.name, text, ts });
    partner.bubble = { text, until: now() + 5000 };
    if (!this.open) this.unread++;
    Sound.sfx('msg');
    this.host.emit();
  }

  openPanel(): void {
    if (!this.host.inPlay()) return;
    this.open = true;
    this.host.releaseKeys();
    this.unread = 0;
    this.host.emit();
  }

  closePanel(): void {
    this.open = false;
    this.sendTyping(false);
    this.host.emit();
  }

  togglePanel(): void {
    if (this.open) this.closePanel();
    else this.openPanel();
  }

  private push(entry: Omit<ChatEntry, 'id'>): void {
    this.messages.push({ id: ++this.seq, ...entry });
    if (this.messages.length > MAX_MESSAGES) this.messages.shift();
  }
}
