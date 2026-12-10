import {
  COUPLE_ACTION_BY_ID,
  COUPLE_REQUEST_TIMEOUT_MS,
  type CoupleActionDef,
  type CoupleActionId,
  coupleText,
  isCoupleActionId,
} from '@shared/content';
import { type PlayerRole, type Pose, WS_EVENTS } from '@shared/events';
import { HEART_COLS } from '../config';
import { burst } from '../effects';
import type { Player } from '../player';
import { Sound } from '../sound';
import { isNum, now, rand } from '../utils';

/** What the couple controller needs from the engine. */
export interface CoupleHost {
  me(): Player | null;
  partner(): Player | null;
  myRole(): PlayerRole;
  partnerHere(): boolean;
  partnerDist(): number;
  pname(): string;
  send(type: string, data: Record<string, unknown>): void;
  toast(text: string): void;
  emit(): void;
  standUp(): void;
  tweenTo(p: Player, x: number, y: number, dur: number): void;
  bumpStat(stat: string): void;
}

export interface CoupleSnapshot {
  /** Request from the partner waiting for an answer. */
  incoming: { id: string; icon: string; text: string; expiresAt: number; timeoutMs: number } | null;
  /** Our own request waiting for the partner. */
  outgoing: { name: string; icon: string } | null;
  /** Couple action currently playing. */
  active: { action: CoupleActionId; name: string; icon: string } | null;
  /** Soft fade-to-black overlay for 'moment' actions. */
  momentFade: boolean;
  intimateEnabled: boolean;
}

const INTIMATE_KEY = 'twoSouls.intimateEnabled';
/** Same reach the engine uses for hugs. */
const REQUEST_REACH = 42 + 8;

const DECLINE_TEXT: Record<string, (name: string) => string> = {
  declined: (n) => `${n} said not right now 💭`,
  timeout: (n) => `${n} didn’t answer this time`,
  busy: () => 'You’re already sharing a moment',
  cooldown: () => 'Give it a moment before asking again',
  too_far: (n) => `Get closer to ${n} first`,
  unavailable: (n) => `${n} isn’t here right now`,
};

/**
 * Places both players for a two-person pose: they face each other around the
 * anchor (mx, my). Used by couple actions and by the classic hug / kiss.
 */
export function placeCouple(
  host: CoupleHost,
  poses: Record<PlayerRole, Pose>,
  durMs: number,
  gap: number,
  mx: number,
  my: number,
  left: PlayerRole,
): void {
  const me = host.me();
  for (const p of [me, host.partner()]) {
    if (!p) continue;
    const isLeft = p.role === left;
    if (p.pose === 'sit' && p === me) host.standUp();
    p.setPose(poses[p.role], durMs, isLeft ? 'right' : 'left');
    p.dir = isLeft ? 'right' : 'left';
    if (p === me) host.tweenTo(p, mx + (isLeft ? -gap : gap), my, 220);
  }
}

/**
 * Client side of consent-based couple actions (data: shared/content/couple-actions.ts,
 * server: server/src/modules/websocket/couple-actions.ts).
 */
export class CoupleController {
  private incoming: { id: string; action: CoupleActionId; expiresAt: number } | null = null;
  private outgoing: { id: string | null; action: CoupleActionId } | null = null;
  private active: {
    id: string;
    action: CoupleActionId;
    mx: number;
    my: number;
    until: number;
  } | null = null;
  private nextFxAt = 0;
  private intimateEnabled = readIntimatePref();

  constructor(private readonly host: CoupleHost) {}

  /** Ask the partner (or start right away for consent-free actions). */
  request(id: string): void {
    if (!isCoupleActionId(id)) return;
    const def = COUPLE_ACTION_BY_ID[id];
    const h = this.host;
    if (def.category === 'intimate' && !this.intimateEnabled) return;
    if (!h.me() || !h.partner() || !h.partnerHere()) {
      h.toast(`${h.pname()} isn’t here right now`);
      return;
    }
    if (h.partnerDist() > REQUEST_REACH) {
      h.toast(`Get closer to ${h.pname()} first ${def.icon}`);
      return;
    }
    if (this.active || this.outgoing) {
      h.toast(DECLINE_TEXT.busy(h.pname()));
      return;
    }
    if (this.incoming?.action === id) {
      // They already asked for the same thing: answering yes is the kind reply.
      this.respond(true);
      return;
    }
    this.outgoing = { id: null, action: id };
    h.send(WS_EVENTS.COUPLE_REQUEST, { action: id });
    if (def.consent) h.toast(`Asked ${h.pname()}: ${def.name} ${def.icon}`);
    h.emit();
  }

  respond(accept: boolean): void {
    if (!this.incoming) return;
    this.host.send(WS_EVENTS.COUPLE_RESPONSE, { id: this.incoming.id, accept });
    this.incoming = null;
    this.host.emit();
  }

  /** Withdraw our request or stop the running action. */
  cancel(): void {
    if (!this.outgoing && !this.active) return;
    this.host.send(WS_EVENTS.COUPLE_CANCEL, {});
  }

  /** The local player started walking. */
  onLocalMove(): void {
    if (this.active) this.cancel();
  }

  toggleIntimate(): void {
    this.intimateEnabled = !this.intimateEnabled;
    try {
      localStorage.setItem(INTIMATE_KEY, this.intimateEnabled ? '1' : '0');
    } catch {
      // storage unavailable: keep the in-memory choice
    }
    if (!this.intimateEnabled && this.incoming && isIntimate(this.incoming.action)) this.respond(false);
    this.host.emit();
  }

  /** Handles a server COUPLE_* message. */
  handle(type: string, d: Record<string, unknown>, from?: string): void {
    switch (type) {
      case WS_EVENTS.COUPLE_REQUEST:
        this.onRequest(d, from);
        break;
      case WS_EVENTS.COUPLE_DECLINED:
        this.onDeclined(d);
        break;
      case WS_EVENTS.COUPLE_START:
        this.onStart(d);
        break;
      case WS_EVENTS.COUPLE_END:
        this.onEnd(d);
        break;
    }
  }

  /** Called a few times per second from the engine. */
  tick(tn: number): void {
    if (this.incoming && Date.now() > this.incoming.expiresAt + 2000) {
      this.incoming = null;
      this.host.emit();
    }
    const a = this.active;
    if (!a) return;
    if (tn > a.until + 1500) {
      // The end message never arrived (e.g. connection blip): stop locally.
      this.finish();
      return;
    }
    if (tn < this.nextFxAt || !this.host.partnerHere()) return;
    const def = COUPLE_ACTION_BY_ID[a.action];
    if (def.fx === 'hearts' || def.fx === 'moment') {
      burst(a.mx + rand(-6, 6), a.my - 30, 'heart', 1, HEART_COLS, 8, 20);
      this.nextFxAt = tn + 700;
    } else if (def.fx === 'notes') {
      burst(a.mx + rand(-10, 10), a.my - 30, 'note', 1, ['#b49bff', '#ff7aa2', '#7fa7d9'], 10, 30);
      this.nextFxAt = tn + 450;
    }
  }

  onPartnerLeft(): void {
    this.incoming = null;
    this.outgoing = null;
    if (this.active) this.finish();
    this.host.emit();
  }

  reset(): void {
    this.incoming = null;
    this.outgoing = null;
    this.active = null;
    this.nextFxAt = 0;
  }

  snapshot(): CoupleSnapshot {
    const inc = this.incoming ? COUPLE_ACTION_BY_ID[this.incoming.action] : null;
    const out = this.outgoing ? COUPLE_ACTION_BY_ID[this.outgoing.action] : null;
    const act = this.active ? COUPLE_ACTION_BY_ID[this.active.action] : null;
    return {
      incoming:
        this.incoming && inc
          ? {
              id: this.incoming.id,
              icon: inc.icon,
              text: coupleText(inc.text.request, this.host.pname()),
              expiresAt: this.incoming.expiresAt,
              timeoutMs: COUPLE_REQUEST_TIMEOUT_MS,
            }
          : null,
      outgoing: out ? { name: out.name, icon: out.icon } : null,
      active: this.active && act ? { action: this.active.action, name: act.name, icon: act.icon } : null,
      momentFade: Boolean(act && act.fx === 'moment'),
      intimateEnabled: this.intimateEnabled,
    };
  }

  private onRequest(d: Record<string, unknown>, from?: string): void {
    if (typeof d.id !== 'string' || !isCoupleActionId(d.action)) return;
    if (from === this.host.myRole()) {
      // Server acknowledged our request.
      if (this.outgoing?.action === d.action) this.outgoing.id = d.id;
      return;
    }
    if (isIntimate(d.action) && !this.intimateEnabled) {
      this.host.send(WS_EVENTS.COUPLE_RESPONSE, { id: d.id, accept: false });
      return;
    }
    const ms = isNum(d.expiresIn) ? d.expiresIn : COUPLE_REQUEST_TIMEOUT_MS;
    this.incoming = { id: d.id, action: d.action, expiresAt: Date.now() + ms };
    Sound.sfx('msg');
    this.host.emit();
  }

  private onDeclined(d: Record<string, unknown>): void {
    const reason = typeof d.reason === 'string' ? d.reason : 'declined';
    if (this.incoming && d.id === this.incoming.id) {
      this.incoming = null;
      if (reason === 'withdrawn') this.host.toast(`${this.host.pname()} changed their mind`);
    }
    if (this.outgoing && (d.id === this.outgoing.id || (!d.id && d.action === this.outgoing.action))) {
      this.outgoing = null;
      if (reason !== 'withdrawn') {
        const text = DECLINE_TEXT[reason] ?? DECLINE_TEXT.declined;
        this.host.toast(text(this.host.pname()));
      }
    }
    this.host.emit();
  }

  private onStart(d: Record<string, unknown>): void {
    if (
      typeof d.id !== 'string' ||
      !isCoupleActionId(d.action) ||
      !isNum(d.mx) ||
      !isNum(d.my) ||
      (d.left !== 'male' && d.left !== 'female') ||
      (d.initiator !== 'male' && d.initiator !== 'female')
    ) {
      return;
    }
    const def = COUPLE_ACTION_BY_ID[d.action];
    const h = this.host;
    const me = h.me();
    this.incoming = null;
    this.outgoing = null;
    const dur = isNum(d.durationMs) ? d.durationMs : def.durationMs;
    this.active = { id: d.id, action: d.action, mx: d.mx, my: d.my, until: now() + dur };
    this.nextFxAt = now() + 400;
    if (def.stat) h.bumpStat(def.stat);

    const initiator = d.initiator;
    const other: PlayerRole = initiator === 'male' ? 'female' : 'male';
    const poses = { [initiator]: def.poses.initiator, [other]: def.poses.partner } as Record<
      PlayerRole,
      Pose
    >;
    const close = Boolean(me && Math.hypot(d.mx - me.x, d.my - me.y) < 80 && h.partnerHere());
    if (close) {
      placeCouple(h, poses, dur, def.gap, d.mx, d.my, d.left);
      this.startFx(def, d.mx, d.my);
    } else {
      const P = h.partner();
      P?.setPose(poses[P.role], dur, d.left === P.role ? 'right' : 'left');
    }
    h.toast(coupleText(def.text.started, h.pname()));
    h.emit();
  }

  private onEnd(d: Record<string, unknown>): void {
    if (!this.active || d.id !== this.active.id) return;
    const reason = d.reason;
    const def = COUPLE_ACTION_BY_ID[this.active.action];
    this.finish();
    if (reason === 'apart') this.host.toast('You drifted apart');
    else if (reason === 'cancelled' && d.by && d.by !== this.host.myRole()) {
      this.host.toast(`${this.host.pname()} ended the ${def.name.toLowerCase()}`);
    }
    this.host.emit();
  }

  /** Clears the couple poses on both players and the active state. */
  private finish(): void {
    const a = this.active;
    this.active = null;
    if (!a) return;
    const def = COUPLE_ACTION_BY_ID[a.action];
    const posesUsed = new Set<string>([def.poses.initiator, def.poses.partner]);
    for (const p of [this.host.me(), this.host.partner()]) {
      if (p && p.pose && posesUsed.has(p.pose)) p.clearPose();
    }
    this.host.emit();
  }

  private startFx(def: CoupleActionDef, mx: number, my: number): void {
    if (def.sfx) Sound.sfx(def.sfx);
    if (def.fx === 'kiss') {
      setTimeout(() => {
        burst(mx, my - 24, 'bigheart', 3, ['#ff5c8a'], 6, 40);
        burst(mx, my - 24, 'heart', 6, HEART_COLS, 24, 40);
      }, 260);
    } else {
      burst(mx, my - 28, 'bigheart', def.fx === 'moment' ? 8 : 4, HEART_COLS, 22, 40);
    }
  }
}

function isIntimate(id: CoupleActionId): boolean {
  return COUPLE_ACTION_BY_ID[id].category === 'intimate';
}

function readIntimatePref(): boolean {
  try {
    return localStorage.getItem(INTIMATE_KEY) !== '0';
  } catch {
    return true;
  }
}
