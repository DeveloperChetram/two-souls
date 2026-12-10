import {
  AWAY_FACING_POSES,
  EYES_CLOSED_POSES,
  FRONT_FACING_POSES,
  LYING_POSES,
  MAP_BY_ID,
  type OutfitId,
  PARTNER_FACING_POSES,
  WALKING_POSES,
} from '@shared/content';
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
    leg: '#3e4c6e',
    legD: '#2e3954',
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
    leg: '#f7d3b4',
    legD: '#e2ae8a',
  },
} as const;

type Palette = { -readonly [K in keyof (typeof PAL)['male']]: string } & {
  /** Woolly hat (winter). */
  hat?: string;
  hatD?: string;
  pom?: string;
  scarf?: string;
  scarfD?: string;
  /** Pyjama pattern colour (stripes for him, dots for her). */
  pattern?: string;
};

/** Colours an outfit puts over the default clothes (outfits: shared/content/outfits.ts). */
const OUTFIT_PALETTES: Record<OutfitId, Record<PlayerRole, Partial<Palette>>> = {
  winter: {
    male: {
      top: '#b8433f',
      topD: '#8f302e',
      topH: '#d9605a',
      bot: '#33405a',
      botD: '#262f44',
      leg: '#33405a',
      legD: '#262f44',
      shoe: '#5a3d2b',
      hat: '#3f5563',
      hatD: '#2c3d48',
      scarf: '#e8b04a',
      scarfD: '#c48f2e',
    },
    female: {
      top: '#f3e6d3',
      topD: '#d6c0a2',
      topH: '#fff7ec',
      bot: '#f3e6d3',
      botD: '#d6c0a2',
      leg: '#4a3f5c',
      legD: '#372e46',
      shoe: '#7a4a3a',
      hat: '#e86a8a',
      hatD: '#c94f70',
      pom: '#fff7fb',
      scarf: '#c8455a',
      scarfD: '#a3334a',
    },
  },
  night: {
    male: {
      top: '#8fb4dc',
      topD: '#6f94bf',
      topH: '#b8d3ef',
      bot: '#8fb4dc',
      botD: '#6f94bf',
      leg: '#8fb4dc',
      legD: '#6f94bf',
      shoe: '#efe6da',
      pattern: '#c9dcf0',
    },
    female: {
      top: '#c9b3e8',
      topD: '#a690cc',
      topH: '#e6d8f7',
      bot: '#c9b3e8',
      botD: '#a690cc',
      leg: '#c9b3e8',
      legD: '#a690cc',
      shoe: '#f6ecfa',
      pattern: '#fff8ff',
    },
  },
};

const paletteCache = new Map<string, Palette>();
export function paletteFor(role: PlayerRole, outfit?: OutfitId | null): Palette {
  const key = `${role}:${outfit ?? ''}`;
  let p = paletteCache.get(key);
  if (!p) {
    p = { ...PAL[role], ...(outfit ? OUTFIT_PALETTES[outfit][role] : {}) } as Palette;
    paletteCache.set(key, p);
  }
  return p;
}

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
  outfit?: OutfitId | null;
  /** Draw the ground shadow (default true). */
  shadow?: boolean;
}

export function drawChar(
  c: CanvasRenderingContext2D,
  X: number,
  Y: number,
  role: PlayerRole,
  st: CharRenderState,
): void {
  const P = paletteFor(role, st.outfit);
  const fem = role === 'female';
  const pose = st.pose || null;
  const pt = st.poseT || 0;
  if (pose && LYING_POSES.has(pose) && pose !== 'angel') {
    drawLying(c, X, Y, role, P, pose, pt, st);
    return;
  }
  let dir: Direction = st.dir || 'down';
  if (pose && FRONT_FACING_POSES.has(pose)) dir = 'down';
  if (pose && AWAY_FACING_POSES.has(pose)) dir = 'up';
  if (pose && PARTNER_FACING_POSES.has(pose) && st.face) dir = st.face;
  const side = dir === 'left' || dir === 'right';
  const flip = dir === 'right';
  const back = dir === 'up';
  const moving = !!st.moving && (!pose || WALKING_POSES.has(pose));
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
  if (pose === 'shiver') ox += Math.floor(pt * 22) % 2 ? 1 : -1;
  if (pose === 'warmhands') b = Math.floor(pt * 1.2) % 2 ? -1 : 0;
  if (pose === 'lean') ox += st.face === 'left' ? -1 : 1;
  const sit = pose === 'sit' || pose === 'blanket';
  const sideSit = pose === 'cafesit';
  if (sit) b += 2;
  if (sideSit) b += 3;
  /** Arm angle while making a snow angel: sweeps up and down. */
  const sweep = pose === 'angel' ? Math.floor(pt * 2.2) % 2 : 0;
  if (pose === 'angel') armsUp = sweep ? 3 : 0;
  if (pose === 'throw' && !side) armsUp = 2;

  if (st.shadow !== false && pose !== 'angel') {
    ell(c, Math.round(X), Math.round(Y), Math.max(3, 6 - Math.round(z / 6)), 2, 'rgba(60,30,70,.22)');
  }
  const R = (dx: number, dy: number, w: number, h: number, col: string) => {
    c.fillStyle = col;
    c.fillRect(flip ? ox - dx - w : ox + dx, oy + dy, w, h);
  };
  const closed = st.blink || (pose !== null && EYES_CLOSED_POSES.has(pose));
  const hy = -22 + b;
  const armCol = fem ? P.skin : P.top;

  if (!side) {
    if (pose === 'angel') {
      // Legs sweep open and shut, like the arms.
      const lc = fem ? P.leg : P.bot;
      const sp = sweep ? 2 : 0;
      R(-4 - sp, -6, 3, 4, lc);
      R(1 + sp, -6, 3, 4, lc);
      R(-4 - sp, -2, 3, 2, P.shoe);
      R(1 + sp, -2, 3, 2, P.shoe);
    } else if (sit) {
      const lc = fem ? P.leg : P.bot;
      R(-4, -3, 3, 2, lc);
      R(1, -3, 3, 2, lc);
      R(-4, -1, 3, 1, P.shoe);
      R(1, -1, 3, 1, P.shoe);
    } else {
      const lift = st.running ? 2 : 1;
      const lL = moving && f === 1 ? -lift : 0;
      const rL = moving && f === 3 ? -lift : 0;
      if (fem) {
        R(-3, -5 + lL, 2, 3, P.leg);
        R(1, -5 + rL, 2, 3, P.leg);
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
    if (P.hat && !fem) {
      // Quilted puffer jacket.
      R(-5, -10 + b, 10, 1, P.topD);
      R(-5, -8 + b, 10, 1, P.topD);
    }
    if (P.pattern) {
      if (fem) {
        R(-3, -11 + b, 1, 1, P.pattern);
        R(2, -9 + b, 1, 1, P.pattern);
        R(-1, -7 + b, 1, 1, P.pattern);
        R(-4, -6 + b, 1, 1, P.pattern);
        R(3, -6 + b, 1, 1, P.pattern);
      } else {
        R(-5, -11 + b, 10, 1, P.pattern);
        R(-5, -8 + b, 10, 1, P.pattern);
      }
    }
    const sw = moving ? (f === 1 ? 1 : f === 3 ? -1 : 0) * (st.running ? 2 : 1) : 0;
    const ax = fem ? 6 : 7;
    const arm = (s: number, up: boolean, swing: number) => {
      const x = s < 0 ? -ax : ax - 2;
      if (pose === 'warmhands') {
        // Both hands held out to the fire, rubbing now and then.
        const rub = Math.floor(pt * 3) % 3 === 0 ? (s < 0 ? 1 : -1) : 0;
        R(x + (s < 0 ? 2 : -2) + rub, -16 + b, 2, 5, armCol);
        return;
      }
      if (pose === 'blanket' || pose === 'cradled') return;
      if (pose === 'angel' && !up) {
        R(s < 0 ? x - 4 : x + 2, -12 + b, 4, 2, armCol);
        R(s < 0 ? x - 6 : x + 6, -12 + b, 2, 2, P.skin);
        return;
      }
      if (pose === 'carry') {
        // Hands hooked behind, under the rider's knees.
        R(x + (s < 0 ? -1 : 1), -12 + b + swing, 2, 4, armCol);
        R(x + (s < 0 ? -1 : 1), -8 + b + swing, 2, 1, P.skin);
        return;
      }
      if (pose === 'liftcarry') {
        R(s < 0 ? x : x - 3, -11 + b, 5, 2, armCol);
        return;
      }
      const inner = st.face === 'left' ? -1 : 1;
      if (pose === 'selfie') {
        if (s === -inner) {
          // Phone held up high, at arm's length.
          R(x, -21 + b, 2, 9, armCol);
          R(x - 1, -26 + b, 4, 5, '#2d2a3a');
          R(x, -25 + b, 2, 3, '#9fd3ff');
        } else {
          R(s < 0 ? x - 3 : x, -12 + b, 5, 2, armCol);
        }
        return;
      }
      if (pose === 'lean' && s === -inner) {
        // A little peace sign next to the face.
        R(x, -18 + b, 2, 6, armCol);
        R(x, -21 + b, 1, 3, P.skin);
        R(x + 1, -20 + b, 1, 2, P.skin);
        return;
      }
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
      if (pose === 'selfie' || pose === 'lean') R(-2, hy + 7, 4, 1, MOUTH);
      if (pose === 'shiver') {
        R(-4, hy - 3, 3, 1, '#ffffff');
        R(1, hy - 2, 3, 1, '#ffffff');
      }
    }
    if (P.scarf) {
      R(-4, -14 + b, 8, 2, P.scarf);
      if (!back) R(1, -12 + b, 2, 4, P.scarfD!);
    }
    if (P.hat) {
      R(-6, hy - 3, 12, 4, P.hat);
      R(-6, hy, 12, 1, P.hatD!);
      if (P.pom) R(-1, hy - 5, 3, 2, P.pom);
    }
  } else {
    const s2 = moving ? Math.round([0, 2, 0, -2][f] * (st.running ? 1.5 : 1)) : 0;
    if (sideSit) {
      // Seated: thighs forward, shins down.
      const lc = fem ? P.leg : P.bot;
      R(-6, -4, 7, 2, lc);
      R(-6, -2, 2, 2, lc);
      R(-7, 0, 3, 1, P.shoe);
    } else if (fem) {
      R(-1 + s2, -5, 2, 3, P.legD);
      R(-2 + s2, -2, 3, 2, P.shoe);
      R(-1 - s2, -5, 2, 3, P.leg);
      R(-2 - s2, -2, 3, 2, P.shoe);
      R(-3, -13 + b, 6, 4, P.top);
      R(-4, -9 + b, 8, 3, P.top);
      R(-5, -6 + b, 10, 2, P.top);
      R(-5, -5 + b, 10, 1, P.topD);
      R(-3, -10 + b, 6, 1, P.topD);
    } else {
      if (!sideSit) {
        R(-1 + s2, -6, 3, 4, P.botD);
        R(-2 + s2, -2, 4, 2, P.shoe);
        R(-1 - s2, -6, 3, 4, P.bot);
        R(-2 - s2, -2, 4, 2, P.shoe);
      }
      R(-3, -13 + b, 7, 8, P.top);
      R(-3, -6 + b, 7, 1, P.botD);
      R(-3, -12 + b, 1, 5, P.topH);
      if (P.hat) R(-3, -9 + b, 7, 1, P.topD);
      if (P.pattern) {
        R(-3, -11 + b, 7, 1, P.pattern);
        R(-3, -8 + b, 7, 1, P.pattern);
      }
    }
    if (fem && P.pattern) {
      R(-2, -11 + b, 1, 1, P.pattern);
      R(1, -8 + b, 1, 1, P.pattern);
      R(-3, -6 + b, 1, 1, P.pattern);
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
    if (P.scarf) {
      R(-3, -14 + b, 6, 2, P.scarf);
      R(2, -13 + b, 2, 4, P.scarfD!);
    }
    if (P.hat) {
      R(-5, hy - 3, 10, 4, P.hat);
      R(-5, hy, 10, 1, P.hatD!);
      if (P.pom) R(0, hy - 5, 3, 2, P.pom);
    }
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
    } else if (pose === 'cafesit') {
      // Holding a warm cup; a sip now and then.
      const sip = (pt % 5) > 4;
      if (sip) {
        R(-5, -16 + b, 2, 5, armCol);
        R(-7, -18 + b, 3, 3, '#fff7ee');
      } else {
        R(-7, -10 + b, 5, 2, armCol);
        R(-9, -12 + b, 3, 3, '#fff7ee');
        R(-9, -12 + b, 3, 1, '#c48a5c');
      }
    } else if (pose === 'carry') {
      // Arm reaching back under the rider's knee.
      R(0, -11 + b, 5, 2, armCol);
      R(5, -11 + b, 2, 2, P.skin);
    } else if (pose === 'liftcarry') {
      R(-8, -12 + b, 6, 2, armCol);
      R(-8, -9 + b, 6, 2, armCol);
    } else if (pose === 'ride') {
      // Arm over the carrier's shoulder.
      R(-7, -14 + b, 5, 2, armCol);
      R(-9, -14 + b, 2, 2, P.skin);
    } else if (pose === 'throw') {
      R(1, -21 + b, 2, 7, armCol);
      R(1, -23 + b, 3, 3, '#ffffff');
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

/**
 * A character lying in bed: (X, Y) is where the head rests on the pillow. Only the
 * head and shoulders are drawn; the quilt (renderer, `drawBedQuilt`) covers the rest.
 */
function drawLying(
  c: CanvasRenderingContext2D,
  X: number,
  Y: number,
  role: PlayerRole,
  P: Palette,
  pose: Pose,
  pt: number,
  st: CharRenderState,
): void {
  const fem = role === 'female';
  const profile = pose === 'bedcuddle';
  const flip = profile && st.face === 'right';
  const ox = Math.round(X) + (profile ? (flip ? 1 : -1) : 0);
  const oy = Math.round(Y);
  const R = (dx: number, dy: number, w: number, h: number, col: string) => {
    c.fillStyle = col;
    c.fillRect(flip ? ox - dx - w : ox + dx, oy + dy, w, h);
  };
  const breathe = Math.floor(pt * 0.7) % 2;
  const closed = pose !== 'awake' || Boolean(st.blink);
  // Shoulders peek out above the quilt.
  R(-6, 1 - breathe, 12, 3, P.top);
  R(-6, 1 - breathe, 12, 1, P.topH);
  if (P.pattern && !fem) R(-6, 3 - breathe, 12, 1, P.pattern);
  if (profile) {
    // Turned towards the partner, foreheads close.
    if (fem) R(-1, -10, 8, 11, P.hair);
    R(-5, -9, 9, 9, P.skin);
    R(-6, -4, 1, 1, P.skin);
    R(-4, -1, 7, 1, P.skinD);
    R(-5, -11, 10, 3, P.hair);
    R(0, -8, 5, fem ? 9 : 5, P.hair);
    R(-3, -11, 3, 1, P.hairH);
    if (fem) R(2, -12, 3, 3, P.acc);
    R(-4, -5, 2, 1, EYE);
    R(-5, -3, 3, 1, BLUSH);
    return;
  }
  if (fem) {
    // Long hair fanned out over the pillow.
    R(-8, -11, 16, 5, P.hair);
    R(-8, -6, 3, 7, P.hair);
    R(5, -6, 3, 7, P.hair);
  }
  R(-5, -9, 10, 9, P.skin);
  R(-4, -1, 8, 1, P.skinD);
  R(-6, -11, 12, 4, P.hair);
  R(-6, -7, 2, fem ? 6 : 3, P.hair);
  R(4, -7, 2, fem ? 6 : 3, P.hair);
  R(-3, -11, 4, 1, P.hairH);
  if (fem) R(3, -12, 3, 3, P.acc);
  if (closed) {
    R(-3, -4, 2, 1, EYE);
    R(1, -4, 2, 1, EYE);
  } else {
    R(-3, -5, 1, 2, EYE);
    R(2, -5, 1, 2, EYE);
  }
  R(-4, -3, 2, 1, BLUSH);
  R(2, -3, 2, 1, BLUSH);
  if (pose === 'awake') R(-2, -2, 4, 1, MOUTH);
  else R(-1, -2, 2, 1, MOUTH);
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
  /** Outfit chosen by the player (nightwear...); null = whatever suits the map. */
  outfit: OutfitId | null = null;
  /** Café order in hand (features/cafe.ts), drawn next to the character. */
  held: string | null = null;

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
      outfit: this.wearing(),
    };
  }

  /** The outfit to draw: the chosen one, or a winter coat outdoors in the snow. */
  wearing(): OutfitId | null {
    if (this.outfit) return this.outfit;
    const map = MAP_BY_ID[this.mapId];
    return map.weather === 'snow' && map.kind === 'outdoor' ? 'winter' : null;
  }

  sortY(): number {
    if (this.pose === 'sit' || this.pose === 'blanket') return this.y + 3;
    // In bed: just after the bed itself, under its quilt (systems/couple-scene.ts).
    if (this.pose && LYING_POSES.has(this.pose) && this.pose !== 'angel') return this.y + 33.5;
    return this.y;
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
