import {
  AWAY_FACING_POSES,
  COUPLE_ACTION_BY_ID,
  COUPLE_INSIST_TAPS,
  COUPLE_REQUEST_TIMEOUT_MS,
  type CoupleActionDef,
  type CoupleActionId,
  coupleAnchors,
  type CoupleFade,
  type CoupleOverlay,
  coupleText,
  FRONT_FACING_POSES,
  isCoupleActionId,
  MAP_BY_ID,
} from '@shared/content';
import { type PlayerRole, type Pose, WS_EVENTS } from '@shared/events';
import { HEART_COLS } from '../config';
import { addFx, burst, floatEmoji } from '../effects';
import type { Player } from '../player';
import { Sound } from '../sound';
import { addSnowAngel } from '../systems/snow-trail';
import { isNum, now, rand } from '../utils';
import type { CoupleSpot } from '../world';
import { restingAtSpot, seatsFor, SPOT_NAMES, spotAt, spotDist, spotNear } from './couple-spots';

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
  /** Moves the local player straight to (x, y), even onto furniture (a bed). */
  placeAt(p: Player, x: number, y: number): void;
  /** Steps the local player off furniture to the nearest free ground. */
  unstick(p: Player, nearX?: number, nearY?: number): void;
  bumpStat(stat: string): void;
  /** Camera flash; `save` also saves a photo of the moment. */
  flash(save: boolean): void;
}

export interface CoupleSnapshot {
  /** Request from the partner waiting for an answer; `effort` 0..1: how hard they insist. */
  incoming: {
    id: string;
    /** The action asked for (for its icon). */
    action: CoupleActionId;
    icon: string;
    text: string;
    expiresAt: number;
    timeoutMs: number;
    effort: number;
  } | null;
  /**
   * Our own request waiting for the partner. `insist`: tapping again fills the effort
   * bar (`effort` 0..1, `taps` to fill it from empty).
   */
  outgoing: { name: string; icon: string; insist: boolean; effort: number; taps: number } | null;
  /** The action we asked for and are waiting on (its buttons stay up, to tap again). */
  outgoingId: CoupleActionId | null;
  /** Couple action currently playing. */
  active: { action: CoupleActionId; name: string; icon: string; carrying: boolean } | null;
  /** Soft fade-to-black overlay for 'moment' actions. */
  momentFade: boolean;
  /** Full-screen fade of a scene step (falling asleep, the morning after). */
  scene: { fade: Exclude<CoupleFade, 'none'>; text: string; key: number } | null;
  intimateEnabled: boolean;
  /** We let the partner insist on intimate actions. */
  insistIntimate: boolean;
  /** Show tender scenes (else a fade to black while one plays, on this screen only). */
  showTender: boolean;
  /** 'Fun' is playing and this screen hides it (showTender off). */
  hideScene: boolean;
  /** 'Fun': the position (1-4) while it plays, else 0. */
  funPos: number;
}

/** What the renderer draws for the running couple action. */
export interface CoupleRender {
  overlay: { kind: CoupleOverlay; spot: CoupleSpot | null; left: PlayerRole } | null;
  carry: { carrier: PlayerRole; rider: PlayerRole; kind: 'piggyback' | 'arms' } | null;
  /** 'Fun' in bed: the position (1 = side by side, 2-4 drawn by systems/fun-scene.ts). */
  funPos: number;
}

const INTIMATE_KEY = 'twoSouls.intimateEnabled';
const INSIST_INTIMATE_KEY = 'twoSouls.insistIntimate';
const SHOW_TENDER_KEY = 'twoSouls.showTender';
/** Same reach the engine uses for hugs. */
const REQUEST_REACH = 42 + 8;

const DECLINE_TEXT: Record<string, (name: string) => string> = {
  declined: (n) => `${n} said not right now 💭`,
  timeout: (n) => `${n} didn’t answer this time`,
  busy: () => 'You’re already sharing a moment',
  cooldown: () => 'Give it a moment before asking again',
  too_far: (n) => `Get closer to ${n} first`,
  wrong_place: (n) => `You both need to be there, ${n} too`,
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

interface ActiveAction {
  id: string;
  action: CoupleActionId;
  initiator: PlayerRole;
  left: PlayerRole;
  mx: number;
  my: number;
  startedAt: number;
  until: number;
  spot: CoupleSpot | null;
  /** Scene steps applied so far. */
  step: number;
  fade: CoupleFade;
  caption: string;
  flashed: boolean;
}

/**
 * Client side of consent-based couple actions (data: shared/content/couple-actions.ts,
 * server: server/src/modules/websocket/couple-actions.ts).
 */
export class CoupleController {
  private incoming: { id: string; action: CoupleActionId; expiresAt: number; effort: number } | null = null;
  private outgoing: { id: string | null; action: CoupleActionId; insist: boolean; effort: number } | null = null;
  private active: ActiveAction | null = null;
  private nextFxAt = 0;
  private sceneKey = 0;
  private intimateEnabled = readIntimatePref();

  private insistIntimate = readPref(INSIST_INTIMATE_KEY, import.meta.env.DEV);
  private showTender = readPref(SHOW_TENDER_KEY, true);
  /** 'Fun' position while it plays (1-4). */
  private funPos = 1;

  constructor(private readonly host: CoupleHost) {}

  /** Can this action be asked for right now (place-wise)? Returns why not, or null. */
  whyNot(id: CoupleActionId): string | null {
    const def = COUPLE_ACTION_BY_ID[id];
    const h = this.host;
    const me = h.me();
    if (!me) return '…';
    if (def.place?.snow && MAP_BY_ID[me.mapId].weather !== 'snow') return `${def.name} needs snow ❄️`;
    const kinds = coupleAnchors(def);
    if (kinds.length && !spotNear(kinds, me.x, me.y)) {
      return `Find ${kinds.map((k) => SPOT_NAMES[k]).join(' or ')} first ${def.icon}`;
    }
    return null;
  }

  /** Ask the partner (or start right away for consent-free actions). */
  request(id: string): void {
    if (!isCoupleActionId(id)) return;
    const def = COUPLE_ACTION_BY_ID[id];
    const h = this.host;
    const me = h.me();
    if (def.category === 'intimate' && !this.intimateEnabled) return;
    if (!me || !h.partner() || !h.partnerHere()) {
      h.toast(`${h.pname()} isn’t here right now`);
      return;
    }
    const why = this.whyNot(id);
    if (why) {
      h.toast(why);
      return;
    }
    const spot = coupleAnchors(def).length ? spotNear(coupleAnchors(def), me.x, me.y) : null;
    const P = h.partner()!;
    if (!spot && (restingAtSpot(me) || restingAtSpot(P))) {
      // A cuddle, a carry...: both need to be up (not lying in bed or seated at a spot).
      h.toast(restingAtSpot(me) ? 'Get up first (E) 💤' : `${h.pname()} is lying down: join them (E) or use the bed’s buttons 💕`);
      return;
    }
    if (spot ? spotDist(spot, P.x, P.y) > 64 || Math.hypot(P.x - spot.x, P.y - spot.y) > 68 : h.partnerDist() > REQUEST_REACH) {
      h.toast(spot ? `Wait for ${h.pname()} to join you ${def.icon}` : `Get closer to ${h.pname()} first ${def.icon}`);
      return;
    }
    // Extra taps on the moment already playing (e.g. right after insisting won): nothing to do.
    if (this.active?.action === id) return;
    if (this.incoming?.action === id) {
      // They already asked for the same thing: answering yes is the kind reply.
      this.respond(true);
      return;
    }
    if (this.incoming) {
      h.toast(`${h.pname()} is asking you something, answer first 💌`);
      return;
    }
    if (this.active || this.outgoing) {
      h.toast(DECLINE_TEXT.busy(h.pname()));
      return;
    }
    this.outgoing = { id: null, action: id, insist: false, effort: 0 };
    h.send(WS_EVENTS.COUPLE_REQUEST, spot ? { action: id, at: { x: spot.x, y: spot.y } } : { action: id });
    if (def.consent) h.toast(`Asked ${h.pname()}: ${def.name} ${def.icon}`);
    h.emit();
  }

  /** Is our request for this action waiting for an answer? */
  waitingFor(id: string): boolean {
    return this.outgoing?.action === id;
  }

  /** Another tap on our pending request: the server fills the effort bar a step. */
  insist(): void {
    const o = this.outgoing;
    if (!o || !o.id) return;
    if (!o.insist) {
      this.host.toast(`${this.host.pname()} hasn’t turned on insisting for tender moments`);
      return;
    }
    this.host.send(WS_EVENTS.COUPLE_EFFORT, { id: o.id, push: 1 });
  }

  /** Pushing back against the partner's insisting. */
  pushBack(): void {
    if (!this.incoming) return;
    this.host.send(WS_EVENTS.COUPLE_EFFORT, { id: this.incoming.id, push: -1 });
  }

  /** Tells the server what we let the partner insist on. */
  sendPrefs(): void {
    this.host.send(WS_EVENTS.COUPLE_PREFS, { insistIntimate: this.insistIntimate && this.intimateEnabled });
  }

  /** 'Fun' is playing. */
  funActive(): boolean {
    return this.active?.action === 'bed_fun';
  }

  /** Switch the 'Fun' position (1-4); `send`: tell the partner. */
  setFunPos(pos: number, send: boolean): void {
    if (!this.funActive() || !Number.isInteger(pos) || pos < 1 || pos > 4 || pos === this.funPos) return;
    this.funPos = pos;
    if (send) this.host.send(WS_EVENTS.PLAYER_ACTION, { action: 'funpos', pos });
    this.host.emit();
  }

  toggleShowTender(): void {
    this.showTender = !this.showTender;
    try {
      localStorage.setItem(SHOW_TENDER_KEY, this.showTender ? '1' : '0');
    } catch {
      // storage unavailable: keep the in-memory choice
    }
    this.host.emit();
  }

  toggleInsistIntimate(): void {
    this.insistIntimate = !this.insistIntimate;
    try {
      localStorage.setItem(INSIST_INTIMATE_KEY, this.insistIntimate ? '1' : '0');
    } catch {
      // storage unavailable: keep the in-memory choice
    }
    this.sendPrefs();
    this.host.emit();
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

  isActive(): boolean {
    return Boolean(this.active);
  }

  /**
   * The local player started walking. Moving stops the action, except for the one
   * doing the carrying, who is meant to walk.
   */
  onLocalMove(): void {
    if (!this.active) return;
    const c = this.carry();
    if (c && c.carrier === this.host.myRole()) return;
    this.cancel();
  }

  /** The running carry, if any: who carries whom. */
  carry(): CoupleRender['carry'] {
    const a = this.active;
    if (!a) return null;
    const def = COUPLE_ACTION_BY_ID[a.action];
    if (def.arrange !== 'carry') return null;
    const rider: PlayerRole = a.initiator === 'male' ? 'female' : 'male';
    return { carrier: a.initiator, rider, kind: def.poses.partner === 'ride' ? 'piggyback' : 'arms' };
  }

  render(): CoupleRender | null {
    const a = this.active;
    if (!a) return null;
    const def = COUPLE_ACTION_BY_ID[a.action];
    return {
      overlay: def.overlay ? { kind: def.overlay, spot: a.spot, left: a.left } : null,
      carry: this.carry(),
      funPos: a.action === 'bed_fun' ? this.funPos : 0,
    };
  }

  toggleIntimate(): void {
    this.intimateEnabled = !this.intimateEnabled;
    try {
      localStorage.setItem(INTIMATE_KEY, this.intimateEnabled ? '1' : '0');
    } catch {
      // storage unavailable: keep the in-memory choice
    }
    if (!this.intimateEnabled && this.incoming && isIntimate(this.incoming.action)) this.respond(false);
    if (!this.intimateEnabled && this.active && isIntimate(this.active.action)) this.cancel();
    this.sendPrefs();
    this.host.emit();
  }

  get intimate(): boolean {
    return this.intimateEnabled;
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
      case WS_EVENTS.COUPLE_EFFORT:
        this.onEffort(d);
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
      this.finish(false);
      return;
    }
    const def = COUPLE_ACTION_BY_ID[a.action];
    this.runScene(a, def, tn);
    if (def.fx === 'flash' && !a.flashed && tn - a.startedAt > 1700) {
      a.flashed = true;
      Sound.sfx('photo');
      this.host.flash(a.initiator === this.host.myRole());
    }
    if (tn < this.nextFxAt || !this.host.partnerHere() || a.fade === 'black' || a.fade === 'night') return;
    this.ambientFx(def, a, tn);
  }

  onPartnerLeft(): void {
    this.incoming = null;
    this.outgoing = null;
    if (this.active) this.finish(false);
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
    const a = this.active;
    const act = a ? COUPLE_ACTION_BY_ID[a.action] : null;
    return {
      incoming:
        this.incoming && inc
          ? {
              id: this.incoming.id,
              action: this.incoming.action,
              icon: inc.icon,
              text: coupleText(inc.text.request, this.host.pname()),
              expiresAt: this.incoming.expiresAt,
              timeoutMs: COUPLE_REQUEST_TIMEOUT_MS,
              effort: this.incoming.effort,
            }
          : null,
      outgoing:
        out && this.outgoing
          ? {
              name: out.name,
              icon: out.icon,
              insist: this.outgoing.insist,
              effort: this.outgoing.effort,
              taps: COUPLE_INSIST_TAPS[out.category],
            }
          : null,
      active:
        a && act
          ? {
              action: a.action,
              name: act.name,
              icon: act.icon,
              carrying: act.arrange === 'carry' && a.initiator === this.host.myRole(),
            }
          : null,
      momentFade: Boolean(act && act.fx === 'moment' && !act.scene),
      scene: a && a.fade !== 'none' ? { fade: a.fade, text: a.caption, key: this.sceneKey } : null,
      outgoingId: this.outgoing?.action ?? null,
      showTender: this.showTender,
      hideScene: this.funActive() && !this.showTender,
      funPos: this.funActive() ? this.funPos : 0,
      intimateEnabled: this.intimateEnabled,
      insistIntimate: this.insistIntimate,
    };
  }

  /** The effort bar moved (an insisting tap or a push-back), or insisting was allowed. */
  private onEffort(d: Record<string, unknown>): void {
    const effort = isNum(d.effort) ? Math.min(1, Math.max(0, d.effort)) : null;
    const o = this.outgoing;
    if (o && d.id === o.id) {
      if (typeof d.insist === 'boolean') o.insist = d.insist;
      if (effort !== null) {
        if (effort > o.effort) Sound.sfx('pop');
        o.effort = effort;
      }
    }
    const inc = this.incoming;
    if (inc && d.id === inc.id && effort !== null) {
      if (effort > inc.effort) Sound.sfx('pop');
      inc.effort = effort;
      if (isNum(d.expiresIn)) inc.expiresAt = Date.now() + d.expiresIn;
    }
    this.host.emit();
  }

  private onRequest(d: Record<string, unknown>, from?: string): void {
    if (typeof d.id !== 'string' || !isCoupleActionId(d.action)) return;
    if (from === this.host.myRole()) {
      // Server acknowledged our request.
      if (this.outgoing?.action === d.action) {
        this.outgoing.id = d.id;
        this.outgoing.insist = d.insist === true;
        this.host.emit();
      }
      return;
    }
    if (isIntimate(d.action) && !this.intimateEnabled) {
      this.host.send(WS_EVENTS.COUPLE_RESPONSE, { id: d.id, accept: false });
      return;
    }
    const ms = isNum(d.expiresIn) ? d.expiresIn : COUPLE_REQUEST_TIMEOUT_MS;
    this.incoming = { id: d.id, action: d.action, expiresAt: Date.now() + ms, effort: 0 };
    Sound.sfx('msg');
    this.host.emit();
  }

  private onDeclined(d: Record<string, unknown>): void {
    const reason = typeof d.reason === 'string' ? d.reason : 'declined';
    if (this.incoming && d.id === this.incoming.id) {
      this.incoming = null;
      if (reason === 'withdrawn') this.host.toast(`${this.host.pname()} changed their mind`);
    }
    // A 'busy' / 'cooldown' reply to a repeated request is about that request only:
    // our own pending one (which has an id) keeps going.
    const aboutRepeat = !d.id && (reason === 'busy' || reason === 'cooldown') && Boolean(this.outgoing?.id);
    if (this.outgoing && !aboutRepeat && (d.id === this.outgoing.id || (!d.id && d.action === this.outgoing.action))) {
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
    // 0: until put down (a carry).
    const dur = isNum(d.durationMs) ? d.durationMs || Infinity : def.durationMs;
    const kinds = coupleAnchors(def);
    const spot = kinds.length ? spotAt(kinds, d.mx, d.my) : null;
    this.funPos = 1;
    this.active = {
      id: d.id,
      action: d.action,
      initiator: d.initiator,
      left: d.left,
      mx: d.mx,
      my: d.my,
      startedAt: now(),
      until: now() + dur,
      spot,
      step: 0,
      fade: 'none',
      caption: '',
      flashed: false,
    };
    this.nextFxAt = now() + 400;
    if (def.stat) h.bumpStat(def.stat);

    const poses = posesFor(def.poses, d.initiator);
    const close = Boolean(me && Math.hypot(d.mx - me.x, d.my - me.y) < 90 && h.partnerHere());
    if (close) {
      this.arrange(def, poses, dur, d.mx, d.my, d.left, spot);
      this.startFx(def, d.mx, d.my);
    } else {
      const P = h.partner();
      P?.setPose(poses[P.role], dur, d.left === P.role ? 'right' : 'left');
    }
    const mine = d.initiator === h.myRole();
    const started = coupleText(mine && def.text.initiator ? def.text.initiator : def.text.started, h.pname());
    if (d.insisted === true) {
      // Won over by insisting.
      h.toast(mine ? `Your effort paid off 💪 ${started}` : `${h.pname()} wouldn’t give up 💞 ${started}`);
    } else {
      h.toast(started);
    }
    h.emit();
  }

  /** Puts both players in place for the action's arrangement. */
  private arrange(
    def: CoupleActionDef,
    poses: Record<PlayerRole, Pose>,
    dur: number,
    mx: number,
    my: number,
    left: PlayerRole,
    spot: CoupleSpot | null,
  ): void {
    const h = this.host;
    const me = h.me();
    const arrange = def.arrange ?? 'face';
    if (arrange === 'face') {
      placeCouple(h, poses, dur, def.gap, mx, my, left);
      return;
    }
    for (const p of [me, h.partner()]) {
      if (!p) continue;
      const isLeft = p.role === left;
      const pose = poses[p.role];
      if (p === me && p.pose === 'sit') h.standUp();
      p.setPose(pose, dur, isLeft ? 'right' : 'left');
      if (FRONT_FACING_POSES.has(pose)) p.dir = 'down';
      else if (AWAY_FACING_POSES.has(pose)) p.dir = 'up';
      else if (arrange !== 'carry') p.dir = isLeft ? 'right' : 'left';
      if (p !== me || arrange === 'carry') continue;
      if (arrange === 'seats' && spot) {
        const seat = seatsFor(spot, pose)[isLeft ? 0 : 1];
        h.placeAt(p, seat.x, seat.y);
      } else {
        h.tweenTo(p, mx + (isLeft ? -def.gap : def.gap), my, 220);
      }
    }
  }

  /** Applies the scene steps that are due (poses, fades, captions). */
  private runScene(a: ActiveAction, def: CoupleActionDef, tn: number): void {
    const scene = def.scene;
    if (!scene) return;
    const t = tn - a.startedAt;
    let changed = false;
    while (a.step < scene.length && scene[a.step].at <= t) {
      const s = scene[a.step++];
      if (s.fade) {
        a.fade = s.fade;
        a.caption = s.text ? coupleText(s.text, this.host.pname()) : '';
        this.sceneKey++;
        if (s.fade === 'morning') Sound.sfx('chime');
      }
      if (s.poses) {
        const poses = posesFor(s.poses, a.initiator);
        for (const p of [this.host.me(), this.host.partner()]) {
          if (p && p.pose) p.setPose(poses[p.role], Math.max(1000, a.until - tn), p.face);
        }
      }
      changed = true;
    }
    if (changed) this.host.emit();
  }

  private ambientFx(def: CoupleActionDef, a: ActiveAction, tn: number): void {
    const me = this.host.me();
    const P = this.host.partner();
    switch (def.fx) {
      case 'hearts':
      case 'moment': {
        const c = this.center(a);
        burst(c.x + rand(-6, 6), c.y - 30, 'heart', 1, HEART_COLS, 8, 20);
        this.nextFxAt = tn + (def.arrange === 'carry' ? 1600 : 700);
        break;
      }
      case 'notes':
        burst(a.mx + rand(-10, 10), a.my - 30, 'note', 1, ['#b49bff', '#ff7aa2', '#7fa7d9'], 10, 30);
        this.nextFxAt = tn + 450;
        break;
      case 'snow':
        for (const p of [me, P]) {
          if (p) burst(p.x + rand(-8, 8), p.y - 4, 'spark', 2, ['#ffffff', '#e3eef8'], 18, 20);
        }
        this.nextFxAt = tn + 260;
        break;
      case 'embers':
        if (a.spot) {
          addFx({
            type: 'p',
            kind: 'spark',
            x: a.spot.x + rand(-5, 5),
            y: a.spot.y - 10,
            vx: rand(-6, 6),
            vy: rand(-26, -14),
            g: 0,
            life: 1.1,
            col: Math.random() < 0.5 ? '#f5c542' : '#f39c34',
          });
        }
        this.nextFxAt = tn + 180;
        break;
      case 'zzz':
        for (const p of [me, P]) if (p && p.pose === 'sleep') floatEmoji(p, '💤');
        this.nextFxAt = tn + 2600;
        break;
      case 'kiss':
      case 'flash':
        this.nextFxAt = tn + 100000;
        break;
    }
  }

  /** Where the effects of the action rise from. */
  private center(a: ActiveAction): { x: number; y: number } {
    const c = this.carry();
    if (c) {
      const carrier = this.byRole(c.carrier);
      if (carrier) return { x: carrier.x, y: carrier.y - 8 };
    }
    if (a.spot) return { x: a.spot.x, y: a.spot.kind === 'bed' ? a.spot.y + 10 : a.spot.y };
    return { x: a.mx, y: a.my };
  }

  private byRole(role: PlayerRole): Player | null {
    const me = this.host.me();
    return me && me.role === role ? me : this.host.partner();
  }

  private onEnd(d: Record<string, unknown>): void {
    if (!this.active || d.id !== this.active.id) return;
    const reason = d.reason;
    const def = COUPLE_ACTION_BY_ID[this.active.action];
    this.finish(reason === 'done');
    if (reason === 'apart') this.host.toast('You drifted apart');
    else if (reason === 'cancelled' && d.by && d.by !== this.host.myRole()) {
      this.host.toast(`${this.host.pname()} ended the ${def.name.toLowerCase()}`);
    }
    this.host.emit();
  }

  /** Clears the couple poses on both players and the active state. */
  private finish(completed: boolean): void {
    const a = this.active;
    this.active = null;
    if (!a) return;
    const def = COUPLE_ACTION_BY_ID[a.action];
    const posesUsed = new Set<string>([def.poses.initiator, def.poses.partner]);
    for (const s of def.scene ?? []) {
      if (s.poses) {
        posesUsed.add(s.poses.initiator);
        posesUsed.add(s.poses.partner);
      }
    }
    const me = this.host.me();
    const carry = def.arrange === 'carry';
    for (const p of [me, this.host.partner()]) {
      if (!p) continue;
      if (completed && def.place?.snow && p.pose === 'angel') addSnowAngel(p.x, p.y);
      if (p.pose && posesUsed.has(p.pose)) p.clearPose();
    }
    if (me) {
      const carrier = carry ? this.byRole(a.initiator) : null;
      if (carrier && carrier !== me) this.host.unstick(me, carrier.x + 12, carrier.y + 4);
      else this.host.unstick(me);
    }
    if (completed && def.morning) this.host.toast(`Waking up next to ${this.host.pname()} 💗`);
    this.host.emit();
  }

  private startFx(def: CoupleActionDef, mx: number, my: number): void {
    if (def.sfx) Sound.sfx(def.sfx);
    if (def.fx === 'kiss') {
      setTimeout(() => {
        burst(mx, my - 24, 'bigheart', 3, ['#ff5c8a'], 6, 40);
        burst(mx, my - 24, 'heart', 6, HEART_COLS, 24, 40);
      }, 260);
    } else if (def.fx === 'snow' || def.fx === 'embers' || def.fx === 'flash' || def.fx === 'zzz') {
      burst(mx, my - 24, 'heart', 3, HEART_COLS, 16, 30);
    } else {
      burst(mx, my - 28, 'bigheart', def.fx === 'moment' ? 8 : 4, HEART_COLS, 22, 40);
    }
  }
}

function posesFor(p: { initiator: Pose; partner: Pose }, initiator: PlayerRole): Record<PlayerRole, Pose> {
  const other: PlayerRole = initiator === 'male' ? 'female' : 'male';
  return { [initiator]: p.initiator, [other]: p.partner } as Record<PlayerRole, Pose>;
}

function isIntimate(id: CoupleActionId): boolean {
  return COUPLE_ACTION_BY_ID[id].category === 'intimate';
}

function readPref(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

function readIntimatePref(): boolean {
  // try {
  //   return localStorage.getItem(INTIMATE_KEY) !== '0';
  // } catch {
  //   return true;
  // }
  return true; 
}
