import { EYES_CLOSED_POSES, FRONT_FACING_POSES, PARTNER_FACING_POSES } from '@shared/content';
import type { Direction, PlayerRole, Pose } from '@shared/events';
import { ell, now } from './utils';
import { type MapId, mapIdAt } from '@shared/content';
import type { BenchObj } from './world';

export const PAL = {
  male: {
    skin: '#f3c9a1',
    skinD: '#d9a47c',
    hair: '#4b3227',
    hairH: '#6e4a37',
    top: '#6fa8dc',
    topD: '#4f86bd',
    topH: '#a3cbef',
    bot: '#3e4c6e',
    botD: '#2e3954',
    shoe: '#3b2a25',
    acc: '#ff8fab',
  },
  female: {
    skin: '#f7d3b4',
    skinD: '#e2ae8a',
    hair: '#93433a',
    hairH: '#bb6352',
    top: '#f28cb1',
    topD: '#d26a91',
    topH: '#ffbdd5',
    bot: '#f28cb1',
    botD: '#d26a91',
    shoe: '#7b3b52',
    acc: '#fff0a6',
  },
} as const;

export const EYE = '#2d1e2f';
export const BLUSH = '#f6a0ab';
export const MOUTH = '#c4636b';
export const TEAR = '#7cc7ff';

export interface CharRenderState {
  dir?: Direction;
  moving?: boolean;
  running?: boolean;
  t: number;
  pose?: Pose | null;
  poseT?: number;
  face?: 'left' | 'right' | null;
  z?: number;
  blink?: boolean;
}

export function drawChar(
  c: CanvasRenderingContext2D,
  X: number,
  Y: number,
  role: PlayerRole,
  st: CharRenderState,
): void {
  const P = PAL[role];
  const fem = role === 'female';
  const pose = st.pose || null;
  const pt = st.poseT || 0;
  let dir: Direction = st.dir || 'down';
  if (pose && FRONT_FACING_POSES.has(pose)) dir = 'down';
  if (pose && PARTNER_FACING_POSES.has(pose) && st.face) dir = st.face;
  const side = dir === 'left' || dir === 'right';
  const flip = dir === 'right';
  const back = dir === 'up';
  const moving = !!st.moving && !pose;
  const z = st.z || 0;
  const f = moving ? Math.floor(st.t * (st.running ? 11 : 7.5)) % 4 : 0;
  let b = moving && (f === 1 || f === 3) ? -1 : 0;
  let ox = Math.round(X);
  const oy = Math.round(Y - z);
  let armsUp = 0;

  if (pose === 'dance') {
    const ph = Math.floor(pt * 4) % 4;
    ox += [0, 1, 0, -1][ph];
    b = ph % 2 ? -1 : 0;
    armsUp = [3, 1, 3, 2][ph];
  }
  if (pose === 'laugh') b = Math.floor(pt * 9) % 2 ? -1 : 0;
  if (pose === 'wave') armsUp = 2;
  if (pose === 'kiss') ox += flip ? 1 : -1;
  if (pose === 'cuddle') {
    // Breathe slowly while holding each other.
    b = Math.floor(pt * 1.4) % 2 ? -1 : 0;
  }
  if (pose === 'nuzzle') {
    ox += flip ? 1 : -1;
    b = Math.floor(pt * 3) % 2 ? -1 : 0;
  }
  if (pose === 'slowdance') {
    // Both partners start together, so they sway in step.
    const ph = Math.floor(pt * 1.5) % 4;
    ox += [0, 1, 0, -1][ph];
    b = ph % 2 ? -1 : 0;
  }
  const sit = pose === 'sit';
  if (sit) b += 2;

  ell(c, Math.round(X), Math.round(Y), Math.max(3, 6 - Math.round(z / 6)), 2, 'rgba(60,30,70,.22)');
  const R = (dx: number, dy: number, w: number, h: number, col: string) => {
    c.fillStyle = col;
    c.fillRect(flip ? ox - dx - w : ox + dx, oy + dy, w, h);
  };
  const closed = st.blink || (pose !== null && EYES_CLOSED_POSES.has(pose));
  const hy = -22 + b;
  const armCol = fem ? P.skin : P.top;

  if (!side) {
    if (sit) {
      const lc = fem ? P.skin : P.bot;
      R(-4, -3, 3, 2, lc);
      R(1, -3, 3, 2, lc);
      R(-4, -1, 3, 1, P.shoe);
      R(1, -1, 3, 1, P.shoe);
    } else {
      const lift = st.running ? 2 : 1;
      const lL = moving && f === 1 ? -lift : 0;
      const rL = moving && f === 3 ? -lift : 0;
      if (fem) {
        R(-3, -5 + lL, 2, 3, P.skin);
        R(1, -5 + rL, 2, 3, P.skin);
        R(-3, -2 + lL, 2, 2, P.shoe);
        R(1, -2 + rL, 2, 2, P.shoe);
      } else {
        R(-4, -6 + lL, 3, 4, P.bot);
        R(1, -6 + rL, 3, 4, P.bot);
        R(-4, -2 + lL, 3, 2, P.shoe);
        R(1, -2 + rL, 3, 2, P.shoe);
      }
    }
    if (fem) {
      R(-4, -13 + b, 8, 4, P.top);
      R(-5, -9 + b, 10, 3, P.top);
      R(-6, -6 + b, 12, 2, P.top);
      R(-6, -5 + b, 12, 1, P.topD);
      R(-4, -10 + b, 8, 1, P.topD);
      if (!back) {
        R(-1, -13 + b, 2, 1, P.skin);
        R(-3, -12 + b, 1, 2, P.topH);
      }
    } else {
      R(-5, -13 + b, 10, 8, P.top);
      R(-5, -6 + b, 10, 1, P.botD);
      if (!back) {
        R(-1, -13 + b, 2, 2, P.skin);
        R(-4, -12 + b, 1, 4, P.topH);
      } else {
        R(-5, -13 + b, 10, 1, P.topD);
      }
    }
    const sw = moving ? (f === 1 ? 1 : f === 3 ? -1 : 0) * (st.running ? 2 : 1) : 0;
    const ax = fem ? 6 : 7;
    const arm = (s: number, up: boolean, swing: number) => {
      const x = s < 0 ? -ax : ax - 2;
      if (up) {
        const wv = pose === 'wave' && s > 0 ? Math.floor(pt * 8) % 2 : 0;
        R(x + wv, -19 + b, 2, 6, armCol);
        R(x + wv, -21 + b, 2, 2, P.skin);
      } else {
        R(x, -12 + b + swing, 2, 5, armCol);
        R(x, -7 + b + swing, 2, 2, P.skin);
        if (fem) R(x, -12 + b + swing, 2, 2, P.topH);
      }
    };
    arm(-1, armsUp === 1 || armsUp === 3, sw);
    arm(1, armsUp === 2 || armsUp === 3, -sw);
    if (back) {
      if (fem) {
        R(-6, hy - 2, 12, 15, P.hair);
        R(-2, hy, 1, 10, P.hairH);
        R(3, hy - 3, 3, 3, P.acc);
      } else {
        R(-6, hy - 2, 12, 11, P.hair);
        R(-2, hy - 1, 4, 1, P.hairH);
        R(-2, hy + 9, 4, 1, P.skinD);
      }
    } else {
      R(-5, hy, 10, 9, P.skin);
      R(-4, hy + 8, 8, 1, P.skinD);
      if (fem) {
        R(-6, hy - 2, 12, 4, P.hair);
        R(-6, hy + 2, 2, 10, P.hair);
        R(4, hy + 2, 2, 10, P.hair);
        R(-4, hy + 2, 3, 1, P.hair);
        R(1, hy + 2, 3, 1, P.hair);
        R(-3, hy - 2, 3, 1, P.hairH);
        R(3, hy - 3, 3, 3, P.acc);
        R(4, hy - 2, 1, 1, '#ff8fab');
      } else {
        R(-6, hy - 2, 12, 4, P.hair);
        R(-6, hy + 2, 2, 3, P.hair);
        R(4, hy + 2, 2, 3, P.hair);
        R(-4, hy + 2, 3, 1, P.hair);
        R(-3, hy - 2, 4, 1, P.hairH);
      }
      if (closed) {
        R(-3, hy + 5, 2, 1, EYE);
        R(1, hy + 5, 2, 1, EYE);
      } else {
        R(-3, hy + 4, 1, 2, EYE);
        R(2, hy + 4, 1, 2, EYE);
        if (fem) {
          R(-4, hy + 4, 1, 1, EYE);
          R(3, hy + 4, 1, 1, EYE);
        }
      }
      R(-4, hy + 6, 2, 1, BLUSH);
      R(2, hy + 6, 2, 1, BLUSH);
      if (pose === 'laugh') R(-1, hy + 7, 2, 2, MOUTH);
      else if (pose !== 'cry') R(-1, hy + 7, 2, 1, MOUTH);
      if (pose === 'cry') {
        const k = Math.floor(pt * 6) % 4;
        R(-3, hy + 6 + k, 1, 1, TEAR);
        R(2, hy + 6 + ((k + 2) % 4), 1, 1, TEAR);
        R(-1, hy + 7, 2, 1, EYE);
      }
    }
  } else {
    const s2 = moving ? Math.round([0, 2, 0, -2][f] * (st.running ? 1.5 : 1)) : 0;
    if (fem) {
      R(-1 + s2, -5, 2, 3, P.skinD);
      R(-2 + s2, -2, 3, 2, P.shoe);
      R(-1 - s2, -5, 2, 3, P.skin);
      R(-2 - s2, -2, 3, 2, P.shoe);
      R(-3, -13 + b, 6, 4, P.top);
      R(-4, -9 + b, 8, 3, P.top);
      R(-5, -6 + b, 10, 2, P.top);
      R(-5, -5 + b, 10, 1, P.topD);
      R(-3, -10 + b, 6, 1, P.topD);
    } else {
      R(-1 + s2, -6, 3, 4, P.botD);
      R(-2 + s2, -2, 4, 2, P.shoe);
      R(-1 - s2, -6, 3, 4, P.bot);
      R(-2 - s2, -2, 4, 2, P.shoe);
      R(-3, -13 + b, 7, 8, P.top);
      R(-3, -6 + b, 7, 1, P.botD);
      R(-3, -12 + b, 1, 5, P.topH);
    }
    R(-5, hy, 9, 9, P.skin);
    R(-6, hy + 5, 1, 1, P.skin);
    R(-4, hy + 8, 7, 1, P.skinD);
    if (fem) {
      R(-5, hy - 2, 10, 3, P.hair);
      R(-1, hy + 1, 6, 11, P.hair);
      R(-5, hy + 1, 3, 1, P.hair);
      R(-3, hy - 2, 3, 1, P.hairH);
      R(2, hy - 3, 3, 3, P.acc);
    } else {
      R(-5, hy - 2, 10, 3, P.hair);
      R(0, hy + 1, 5, 5, P.hair);
      R(-5, hy + 1, 3, 1, P.hair);
      R(-3, hy - 2, 3, 1, P.hairH);
      R(1, hy + 5, 1, 2, P.skinD);
    }
    if (closed) R(-4, hy + 5, 2, 1, EYE);
    else R(-3, hy + 4, 1, 2, EYE);
    R(-4, hy + 6, 2, 1, BLUSH);
    if (pose === 'cuddle' || pose === 'nuzzle') R(-5, hy + 6, 3, 1, BLUSH);
    if (pose === 'hug') {
      R(-8, -12 + b, 6, 2, armCol);
      R(-10, -12 + b, 2, 2, P.skin);
    } else if (pose === 'cuddle') {
      // Both arms wrapped around the partner.
      R(-8, -12 + b, 6, 2, armCol);
      R(-10, -12 + b, 2, 2, P.skin);
      R(-7, -9 + b, 5, 2, armCol);
      R(-9, -9 + b, 2, 2, P.skin);
    } else if (pose === 'slowdance') {
      // One hand on the partner's shoulder, one at the waist.
      R(-7, -13 + b, 5, 2, armCol);
      R(-9, -14 + b, 2, 2, P.skin);
      R(-6, -10 + b, 4, 2, armCol);
      R(-8, -10 + b, 2, 2, P.skin);
    } else {
      const s = moving ? Math.round([0, 2, 0, -2][f] * (st.running ? 1.4 : 1)) : 0;
      R(-s, -12 + b, 2, 5, armCol);
      R(-s, -7 + b, 2, 2, P.skin);
      if (fem) R(-s, -12 + b, 2, 2, P.topH);
    }
  }
}

export interface MoveSample {
  x: number;
  y: number;
  dir: Direction;
  moving: boolean;
  running: boolean;
  rt: number;
}

export class Player {
  role: PlayerRole;
  name: string;
  local: boolean;
  x = 0;
  y = 0;
  dir: Direction = 'down';
  moving = false;
  running = false;
  pose: Pose | null = null;
  poseUntil = 0;
  poseStart = 0;
  face: 'left' | 'right' | null = null;
  t = Math.random() * 3;
  z = 0;
  vz = 0;
  bubble: { text: string; until: number; lines?: string[] } | null = null;
  online: boolean;
  hasPos: boolean;
  buf: MoveSample[] = [];
  tween: { x0: number; y0: number; x1: number; y1: number; t0: number; dur: number } | null = null;
  sitBench: BenchObj | null = null;
  tpPending = false;

  constructor(role: PlayerRole, name: string, local: boolean) {
    this.role = role;
    this.name = name;
    this.local = local;
    this.online = !!local;
    this.hasPos = !!local;
  }

  setPose(p: Pose, durMs?: number, face?: 'left' | 'right' | null): void {
    if (this.pose !== p) this.poseStart = now();
    this.pose = p;
    this.poseUntil = durMs ? now() + durMs : Infinity;
    if (face) this.face = face;
  }

  clearPose(): void {
    this.pose = null;
    this.sitBench = null;
  }

  /** The map this player is on (from the position, see shared/content/maps.ts). */
  get mapId(): MapId {
    return mapIdAt(this.x, this.y);
  }

  snapTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.buf.length = 0;
  }

  charState(tn: number): CharRenderState {
    return {
      dir: this.dir,
      moving: this.moving,
      running: this.running,
      t: this.t,
      pose: this.pose,
      poseT: (tn - this.poseStart) / 1000,
      face: this.face,
      z: this.z,
      blink: ((tn + (this.role === 'male' ? 0 : 1700)) % 4200) < 130,
    };
  }

  sortY(): number {
    return this.pose === 'sit' ? this.y + 3 : this.y;
  }
}

export function physicsZ(p: Player, dt: number): void {
  if (p.z > 0 || p.vz > 0) {
    p.vz -= 560 * dt;
    p.z += p.vz * dt;
    if (p.z <= 0) {
      p.z = 0;
      p.vz = 0;
    }
  }
}
