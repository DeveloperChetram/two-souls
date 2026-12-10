import {
  isSnowmanSite,
  MAP_BY_ID,
  SNOWMAN_STEPS,
  type SnowmanSiteId,
  type SnowmanState,
} from '@shared/content';
import type { Direction, PlayerRole } from '@shared/events';
import { HEART_COLS } from '../config';
import { burst, snowSplat, throwSnowball } from '../effects';
import type { Player } from '../player';
import { Sound } from '../sound';
import { isNum, now, rand } from '../utils';
import type { SnowmanSite } from '../world';

/** What snow play needs from the engine. */
export interface SnowHost {
  me(): Player | null;
  partner(): Player | null;
  myRole(): PlayerRole;
  partnerHere(): boolean;
  pname(): string;
  sendAction(data: { action: 'snowball' | 'snowball_hit' | 'snowman' } & Record<string, unknown>): boolean;
  toast(text: string): void;
  emit(): void;
  bumpStat(stat: string): void;
}

/** Snowball fight score, shown for a while after the last throw. */
export interface SnowFightSnapshot {
  me: number;
  partner: number;
}

const THROW_RANGE = 230;
const FREE_THROW = 110;
/** A snowball hits within this many px of where it lands. */
const HIT_RADIUS = 12;
/** How long the score stays on screen after the last throw. */
const SCORE_SHOW_MS = 25000;
const DIRS: Record<Direction, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/**
 * Snow play on the Himachal maps: snowball fights (F) and snowmen built together,
 * one step each, by turns (data: shared/content/snowman.ts).
 */
export class SnowPlay {
  private score = { me: 0, partner: 0 };
  private lastFightAt = 0;
  private readonly snowmen = new Map<SnowmanSiteId, SnowmanState>();

  constructor(private readonly host: SnowHost) {}

  reset(): void {
    this.score = { me: 0, partner: 0 };
    this.lastFightAt = 0;
    this.snowmen.clear();
  }

  /** Snowman progress from the server when joining. */
  hydrate(raw: unknown): void {
    if (!raw || typeof raw !== 'object') return;
    for (const [site, v] of Object.entries(raw as Record<string, unknown>)) {
      const st = v as Partial<SnowmanState> | null;
      if (!isSnowmanSite(site) || !st || !isNum(st.stage)) continue;
      this.snowmen.set(site, {
        stage: Math.max(0, Math.min(SNOWMAN_STEPS.length, Math.trunc(st.stage))),
        last: st.last === 'male' || st.last === 'female' ? st.last : null,
        scarf: st.scarf === 'male' || st.scarf === 'female' ? st.scarf : undefined,
      });
    }
  }

  /** True when the local player stands on a snowy map (snowballs can be thrown). */
  canThrow(): boolean {
    const me = this.host.me();
    return Boolean(me && MAP_BY_ID[me.mapId].weather === 'snow' && MAP_BY_ID[me.mapId].kind === 'outdoor');
  }

  /** Scoops up snow and throws it: at the partner when they are roughly ahead, else straight on. */
  throw(): void {
    const me = this.host.me();
    if (!me || !this.canThrow()) return;
    const [vx, vy] = DIRS[me.dir];
    let tx = me.x + vx * FREE_THROW;
    let ty = me.y + vy * FREE_THROW;
    const P = this.host.partner();
    if (P && this.host.partnerHere()) {
      const dx = P.x - me.x;
      const dy = P.y - me.y;
      const d = Math.hypot(dx, dy);
      // Within range and less than ~70° off the way we face: aim at them.
      if (d > 8 && d < THROW_RANGE && (dx * vx + dy * vy) / d > 0.34) {
        tx = P.x;
        ty = P.y;
      }
    }
    if (!me.pose || me.pose === 'throw') me.setPose('throw', 320);
    this.host.sendAction({ action: 'snowball', tx: Math.round(tx), ty: Math.round(ty) });
    Sound.sfx('hop');
    throwSnowball(me.x, me.y, tx, ty, () => this.land(tx, ty));
    this.lastFightAt = now();
    this.host.emit();
  }

  /** The partner threw a snowball: it may hit us, unless we dodge (move or hop) in time. */
  onPartnerThrow(d: Record<string, unknown>, here: boolean): void {
    const P = this.host.partner();
    const me = this.host.me();
    if (!P || !me || !here || !isNum(d.tx) || !isNum(d.ty)) return;
    const tx = d.tx;
    const ty = d.ty;
    if (!P.pose || P.pose === 'throw') P.setPose('throw', 320);
    this.lastFightAt = now();
    throwSnowball(P.x, P.y, tx, ty, () => {
      if (Math.hypot(me.x - tx, me.y - ty) < HIT_RADIUS && me.z < 6) {
        snowSplat(me.x, me.y - 16, 12);
        if (!me.pose || me.pose === 'throw') me.setPose('shiver', 700);
        this.score.partner++;
        this.host.sendAction({ action: 'snowball_hit' });
        Sound.sfx('plop');
        if (this.score.partner % 3 === 1) this.host.toast(`${this.host.pname()} got you! ❄️`);
      } else {
        this.land(tx, ty);
      }
      this.host.emit();
    });
  }

  /** The partner says our snowball hit them. */
  onPartnerHit(): void {
    const P = this.host.partner();
    this.score.me++;
    this.lastFightAt = now();
    if (P) {
      snowSplat(P.x, P.y - 16, 12);
      if (!P.pose || P.pose === 'throw') P.setPose('shiver', 700);
    }
    Sound.sfx('pop');
    if (this.score.me % 3 === 1) this.host.toast('Direct hit! ❄️');
    this.host.emit();
  }

  /** Fresh from a snowball fight (for the snowy hug). */
  justFought(): boolean {
    return now() - this.lastFightAt < 20000 && this.score.me + this.score.partner > 0;
  }

  /** A hug right after a snowball fight shakes the snow off. */
  snowHug(x: number, y: number): void {
    burst(x, y - 20, 'spark', 10, ['#ffffff', '#e3eef8'], 30, 30);
    burst(x, y - 28, 'bigheart', 3, HEART_COLS, 20, 40);
    this.lastFightAt = 0;
  }

  fightSnapshot(): SnowFightSnapshot | null {
    if (now() - this.lastFightAt > SCORE_SHOW_MS || this.score.me + this.score.partner === 0) return null;
    return { me: this.score.me, partner: this.score.partner };
  }

  private land(x: number, y: number): void {
    snowSplat(x, y - 2, 7);
  }

  // ------------------------------------------------------------- snowmen

  state(site: SnowmanSiteId): SnowmanState {
    return this.snowmen.get(site) ?? { stage: 0, last: null };
  }

  /** What E does at a snowman site right now. */
  label(site: SnowmanSite): string {
    const st = this.state(site.id);
    if (st.stage >= SNOWMAN_STEPS.length) return 'Admire your snowman ⛄';
    const next = SNOWMAN_STEPS[st.stage];
    if (st.last === this.host.myRole()) return `${this.host.pname()}’s turn: ${next.label.toLowerCase()}`;
    return `${next.label} ⛄`;
  }

  /** E at a snowman site: do the next step, if it is our turn and the partner is with us. */
  use(site: SnowmanSite): void {
    const h = this.host;
    const me = h.me();
    const P = h.partner();
    if (!me) return;
    const st = this.state(site.id);
    if (st.stage >= SNOWMAN_STEPS.length) {
      h.toast(rand(0, 1) < 0.5 ? 'Your snowman beams at you both ⛄💕' : 'It even has your scarf. Adorable ⛄');
      return;
    }
    if (!P || !h.partnerHere() || Math.hypot(P.x - me.x, P.y - me.y) > 120) {
      h.toast(`Snowmen are built together: bring ${h.pname()} ⛄`);
      return;
    }
    if (st.last === h.myRole()) {
      h.toast(`Let ${h.pname()} do this one 💕`);
      return;
    }
    const step = SNOWMAN_STEPS[st.stage];
    const next: SnowmanState = {
      stage: st.stage + 1,
      last: h.myRole(),
      scarf: step.id === 'scarf' ? h.myRole() : st.scarf,
    };
    if (!h.sendAction({ action: 'snowman', site: site.id, stage: next.stage })) return;
    this.snowmen.set(site.id, next);
    snowSplat(site.x, site.y - 8, 6);
    Sound.sfx('pop');
    if (next.stage >= SNOWMAN_STEPS.length) this.celebrate(site);
    else h.toast(`You ${step.done}. Your turn, ${h.pname()} ⛄`);
    h.emit();
  }

  /** The partner did a step (the server's word on who did it wins). */
  onPartnerStep(d: Record<string, unknown>, sites: readonly SnowmanSite[]): void {
    if (!isSnowmanSite(d.site) || !isNum(d.stage)) return;
    const h = this.host;
    const stage = Math.max(0, Math.min(SNOWMAN_STEPS.length, Math.trunc(d.stage)));
    const prev = this.state(d.site);
    const last: PlayerRole = d.last === 'male' || d.last === 'female' ? d.last : h.myRole() === 'male' ? 'female' : 'male';
    const scarf = d.scarf === 'male' || d.scarf === 'female' ? d.scarf : prev.scarf;
    this.snowmen.set(d.site, { stage, last, scarf });
    const site = sites.find((s) => s.id === d.site);
    if (site && h.partnerHere()) snowSplat(site.x, site.y - 8, 6);
    if (stage >= SNOWMAN_STEPS.length) {
      if (site) this.celebrate(site);
    } else if (stage > prev.stage) {
      h.toast(`${h.pname()} ${SNOWMAN_STEPS[stage - 1].done}. Your turn ⛄`);
    }
    h.emit();
  }

  private celebrate(site: SnowmanSite): void {
    burst(site.x, site.y - 30, 'bigheart', 8, HEART_COLS, 30, 50);
    burst(site.x, site.y - 20, 'spark', 10, ['#ffffff', '#fff1a8'], 30, 40);
    Sound.sfx('wish');
    this.host.bumpStat('snowmenBuilt');
    this.host.toast('You built a snowman together! ⛄💕');
  }
}

/** Draws a snowman at its stage (0 = trampled snow, 7 = scarf and hat). `scarf` = whose colours. */
export function drawSnowman(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  stage: number,
  scarf: PlayerRole | undefined,
  tn: number,
): void {
  const F = (col: string, dx: number, dy: number, w: number, h: number) => {
    c.fillStyle = col;
    c.fillRect(x + dx, y + dy, w, h);
  };
  const ball = (cy: number, rx: number, ry: number) => {
    c.fillStyle = '#d6e1ee';
    c.beginPath();
    c.ellipse(x + 1, y + cy + 1, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#f6f9fc';
    c.beginPath();
    c.ellipse(x, y + cy, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
    F('#ffffff', -rx + 3, cy - ry + 2, Math.max(2, rx - 2), 1);
  };
  // A trampled patch, so the site is easy to spot.
  c.fillStyle = 'rgba(184,198,216,.6)';
  c.beginPath();
  c.ellipse(x, y, 13, 4, 0, 0, Math.PI * 2);
  c.fill();
  if (stage <= 0) {
    // A little hand-made sign: "build me!"
    F('#8a5636', 9, -12, 1, 12);
    F('#b8834f', 5, -15, 9, 5);
    F('#f4ece2', 6, -14, 7, 3);
    return;
  }
  c.fillStyle = 'rgba(40,50,70,.22)';
  c.beginPath();
  c.ellipse(x, y, 10, 3, 0, 0, Math.PI * 2);
  c.fill();
  ball(-7, 9, 7);
  if (stage >= 2) ball(-18, 7, 5);
  if (stage >= 3) ball(-27, 5, 4);
  if (stage >= 4) {
    F('#3c3a44', -2, -29, 1, 1);
    F('#3c3a44', 1, -29, 1, 1);
    F('#3c3a44', -2, -25, 4, 1);
    F('#3c3a44', -3, -26, 1, 1);
    F('#3c3a44', 2, -26, 1, 1);
    F('#3c3a44', 0, -19, 1, 1);
    F('#3c3a44', 0, -15, 1, 1);
    // stick arms
    F('#6e4a34', -12, -19, 5, 1);
    F('#6e4a34', -13, -21, 1, 2);
    F('#6e4a34', 7, -19, 5, 1);
    F('#6e4a34', 12, -21, 1, 2);
  }
  if (stage >= 5) {
    F('#f39c34', 0, -27, 4, 1);
    F('#e8822a', 0, -26, 2, 1);
  }
  if (stage >= 6) {
    const [main, dark] = scarf === 'female' ? ['#c8455a', '#a3334a'] : ['#e8b04a', '#c48f2e'];
    const flutter = Math.floor(tn / 400) % 2;
    F(main, -5, -23, 10, 2);
    F(dark, 2, -21, 2, 4 + flutter);
  }
  if (stage >= 7) {
    F('#3f5563', -4, -34, 8, 3);
    F('#2c3d48', -5, -31, 10, 1);
    F('#fff7fb', -1, -36, 2, 2);
  }
}
