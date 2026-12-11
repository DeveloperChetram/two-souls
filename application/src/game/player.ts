import {
  AWAY_FACING_POSES,
  FRONT_FACING_POSES,
  LYING_POSES,
  MAP_BY_ID,
  type OutfitId,
  PARTNER_FACING_POSES,
  WALKING_POSES,
} from '@shared/content';
import type { Direction, PlayerRole, Pose } from '@shared/events';
import { drawHd, FUN_FRAMES_PER_S, type HdMode } from './char-hd';
import { IS_ADULT_ACTIVATED } from './config';
import { now } from './utils';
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
  /** Distance walked (px), for the walk cycle; without it the cycle follows `t`. */
  stride?: number;
  /** Drawn for the selfie photo: the selfie arm reaches toward the camera (char-hd.ts). */
  photo?: boolean;
  /** Carried in arms ('cradled'): how the carrier is seen (couple-scene.ts drawCarry). */
  carryView?: 'front' | 'back' | 'side';
}

/** Ground covered by one full walk / run cycle (two steps), in px. */
const WALK_CYCLE = 32;
const RUN_CYCLE = 42;

export function drawChar(
  c: CanvasRenderingContext2D,
  X: number,
  Y: number,
  role: PlayerRole,
  st: CharRenderState,
): void {
  const P = paletteFor(role, st.outfit);
  const pose = st.pose || null;
  const pt = st.poseT || 0;
  const base = { role, outfit: st.outfit ?? null, pal: P, blink: Boolean(st.blink) };
  /** Breathing in (1) or out (0), for poses held still. */
  const breathe = st.t % 2.8 < 1.3 ? 1 : 0;
  let dir: Direction = st.dir || 'down';
  if (!pose) {
    // Standing, walking, running.
    const mode = st.moving ? (st.running ? 'run' : 'walk') : 'idle';
    const frame = mode === 'idle' ? breathe : walkFrame(st);
    drawHd(c, X, Y, st.z || 0, { ...base, dir, mode, frame }, st.shadow !== false);
    return;
  }
  if (LYING_POSES.has(pose) && pose !== 'angel') {
    // In bed: (X, Y) is where the head rests on the pillow; the quilt covers the rest
    // (renderer, drawBedQuilt). Cuddling: turned toward the partner.
    const turned = pose === 'bedcuddle' || pose === 'bedfun';
    const face = st.face ?? 'left';
    // Rocking together: 4 frames, in time with the quilt (systems/couple-scene.ts).
    const frame = pose === 'bedfun' ? Math.floor(pt * FUN_FRAMES_PER_S) % 4 : Math.floor(pt * 0.7) % 2;
    drawHd(
      c,
      X + (turned ? (face === 'right' ? 1 : -1) : 0),
      Y,
      0,
      { ...base, dir: turned ? face : 'down', mode: 'idle', frame, pose, adult: IS_ADULT_ACTIVATED },
      false,
    );
    return;
  }
  if (pose === 'cradled' && st.carryView) {
    // The bridal carry: drawn across the carrier, (X, Y) at the carrier's feet.
    drawHd(
      c,
      X,
      Y,
      st.z || 0,
      { ...base, dir, mode: 'idle', frame: 0, pose, carryView: st.carryView },
      false,
    );
    return;
  }
  if (FRONT_FACING_POSES.has(pose)) dir = 'down';
  if (AWAY_FACING_POSES.has(pose)) dir = 'up';
  if (PARTNER_FACING_POSES.has(pose) && st.face) dir = st.face;
  const side = dir === 'left' || dir === 'right';
  let mode: HdMode = 'idle';
  let frame = 0;
  /** Drawn a little off where the character is (a sway, a shiver, leaning in), world px. */
  let dx = 0;
  if (WALKING_POSES.has(pose) && st.moving) {
    // Carrying someone: the walk goes on.
    mode = st.running ? 'run' : 'walk';
    frame = walkFrame(st);
  } else {
    switch (pose) {
      case 'hug':
        frame = Math.floor(pt * 1.6) % 2;
        break;
      case 'cuddle':
        frame = Math.floor(pt * 1.4) % 2;
        break;
      case 'nuzzle':
        frame = Math.floor(pt * 3) % 2;
        break;
      case 'kiss':
        frame = pt < 0.3 ? 0 : 1;
        break;
      case 'slowdance':
        // Both partners start together, so they sway in step.
        frame = Math.floor(pt * 1.5) % 4;
        dx = [0, 1, 0, -1][frame];
        break;
      case 'dance':
        frame = Math.floor(pt * 4) % 4;
        dx = [0, 1, 0, -1][frame];
        break;
      case 'wave':
        frame = Math.floor(pt * 8) % 2;
        break;
      case 'laugh':
        frame = Math.floor(pt * 9) % 2;
        break;
      case 'cry':
        frame = Math.floor(pt * 6) % 4;
        break;
      case 'shiver':
        frame = Math.floor(pt * 22) % 2;
        dx = frame ? 0.5 : -0.5;
        break;
      case 'warmhands':
        // Swaying gently, rubbing the hands now and then.
        frame = (Math.floor(pt * 1.2) % 2) * 2 + (Math.floor(pt * 3) % 3 === 0 ? 1 : 0);
        break;
      case 'angel':
        frame = Math.floor(pt * 2.2) % 2;
        break;
      case 'cafesit':
        // A sip now and then.
        frame = side && pt % 5 > 4 ? 1 : 0;
        break;
      case 'lean':
        dx = st.face === 'left' ? -1 : 1;
        break;
      case 'sit':
      case 'blanket':
      case 'cradled':
      case 'ride':
      case 'carry':
      case 'liftcarry':
        frame = breathe;
        break;
    }
  }
  if (side && COUPLE_GAP[pose]) {
    // Partners stand only a few px apart: drawn a touch further back, so their faces
    // meet instead of covering each other (where they really are does not change).
    dx += dir === 'left' ? COUPLE_GAP[pose] : -COUPLE_GAP[pose];
  }
  drawHd(
    c,
    X + dx,
    Y,
    st.z || 0,
    { ...base, dir, mode, frame, pose, side: st.face ?? null, cam: Boolean(st.photo) },
    st.shadow !== false && pose !== 'angel',
  );
}

/** How far back each partner is drawn in a face-to-face pose (world px). */
const COUPLE_GAP: Partial<Record<Pose, number>> = { hug: 1, kiss: 1, cuddle: 1.5, nuzzle: 1.5, slowdance: 1 };

/** Walk / run frame (0..7) from the distance walked. */
function walkFrame(st: CharRenderState): number {
  const dist = st.stride ?? st.t * (st.running ? 112 : 62);
  const cycle = st.running ? RUN_CYCLE : WALK_CYCLE;
  return ((Math.floor((dist / cycle) * 8) % 8) + 8) % 8;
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
  /** Distance walked (px): drives the walk cycle, so steps match the ground covered. */
  stride = 0;
  /** Local player's velocity (px/s), eased toward the input. */
  vx = 0;
  vy = 0;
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
    this.vx = this.vy = 0;
    this.buf.length = 0;
  }

  charState(tn: number): CharRenderState {
    return {
      dir: this.dir,
      moving: this.moving,
      running: this.running,
      t: this.t,
      stride: this.stride,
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
