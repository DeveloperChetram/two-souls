import type { OutfitId } from '@shared/content';
import type { Direction, PlayerRole, Pose } from '@shared/events';
import { mk } from './utils';

/**
 * Characters, drawn with twice the detail of the world's pixels (each art pixel is half
 * a world pixel): real eyes with a shine, lashes, hair strands, clothing folds and soft
 * shading, still in the game's pixel style. Standing, walking, running and every pose
 * (sitting, dancing, hugging, carrying, lying in bed...) are drawn here.
 *
 * Every frame is drawn once and kept (a few KB each), so a character costs one image
 * copy per frame on screen.
 *
 * Coordinates below are art pixels, x across (0 = the middle) and y up from the feet
 * (0 = the ground, negative is up). Side views are drawn facing left and mirrored.
 */

/** The colours a character is drawn with (player.ts paletteFor). */
export interface HdPalette {
  skin: string;
  skinD: string;
  hair: string;
  hairH: string;
  top: string;
  topD: string;
  topH: string;
  bot: string;
  botD: string;
  shoe: string;
  acc: string;
  leg: string;
  legD: string;
  hat?: string;
  hatD?: string;
  pom?: string;
  scarf?: string;
  scarfD?: string;
  pattern?: string;
}

export type HdMode = 'idle' | 'walk' | 'run';

/** Couple poses held face to face (side view, toward the partner). */
const COUPLE: ReadonlySet<string> = new Set(['hug', 'kiss', 'cuddle', 'nuzzle', 'slowdance']);
/** Frames per second of the 'bedfun' rocking (4 frames a cycle): heads, and the quilt over them. */
export const FUN_FRAMES_PER_S = 6.4;

/** In bed: only the head and shoulders, the quilt covers the rest; drawn around the pillow. */
const IN_BED: ReadonlySet<string> = new Set(['sleep', 'awake', 'bedcuddle', 'bedfun']);

export interface HdFrame {
  role: PlayerRole;
  /** For the cache key (the palette follows from role + outfit). */
  outfit: OutfitId | null;
  pal: HdPalette;
  dir: Direction;
  mode: HdMode;
  /** Walk / run: 0..7 around the stride. Idle: 0 (breathe out) or 1 (in). Poses: their own frames. */
  frame: number;
  blink: boolean;
  /** The pose, if any (a walking pose such as 'carry' keeps `mode` 'walk'). */
  pose?: Pose | null;
  /** Front-facing poses taken with the partner (selfie, lean): which side they are on. */
  side?: 'left' | 'right' | null;
  /**
   * Drawn for the selfie photo (features/selfie.ts): the phone is the camera, so the
   * selfie arm reaches out toward the viewer and the phone itself is not drawn.
   */
  cam?: boolean;
  /** Carried in arms ('cradled'): seen from the front, from behind, or from the side. */
  carryView?: 'front' | 'back' | 'side' | null;
  /** Grown-up look (in bed, config IS_ADULT_ACTIVATED): adult face and proportions. */
  adult?: boolean;
}

/** Sprite size in art pixels, and where the feet are. Even numbers keep it pixel-aligned. */
const W = 64;
const H = 64;
const AX = 32;
const AY = 60;
/** In bed the anchor is the pillow, where the head rests: the shoulders show below it. */
const AY_BED = 40;

const EYE = '#2d1e2f';
const SHINE = '#ffffff';
const BLUSH = '#f6a0ab';
const MOUTH = '#c4636b';
const TEAR = '#7cc7ff';

const shadeCache = new Map<string, string>();
/** A colour made darker (k < 0) or lighter (k > 0), towards a soft purple shadow / white. */
function shade(hex: string, k: number): string {
  const key = hex + k;
  let out = shadeCache.get(key);
  if (!out) {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const to = k < 0 ? [58, 30, 70] : [255, 255, 255];
    const a = Math.abs(k);
    out = '#' + ch.map((v, i) => Math.round(v + (to[i] - v) * a).toString(16).padStart(2, '0')).join('');
    shadeCache.set(key, out);
  }
  return out;
}

const cache = new Map<string, HTMLCanvasElement>();

/** The frame's sprite (W x H art pixels, feet at AX, AY), drawn on first use. */
function sprite(f: HdFrame): HTMLCanvasElement {
  const key = `${f.role}|${f.outfit ?? ''}|${f.dir}|${f.mode}|${f.frame}|${f.blink ? 1 : 0}|${f.pose ?? ''}|${f.side ?? ''}|${f.cam ? 1 : 0}|${f.carryView ?? ''}|${f.adult ? 1 : 0}`;
  let s = cache.get(key);
  if (!s) {
    s = mk(W, H, (c) => paint(c, f));
    cache.set(key, s);
  }
  return s;
}

/** How many character frames are drawn so far (for checks). */
export function hdCacheSize(): number {
  return cache.size;
}

/**
 * Draws a character at world (x, y) (its feet), `z` px above the ground. The position is
 * snapped to the screen's pixels, not the world's, so characters glide smoothly.
 */
export function drawHd(c: CanvasRenderingContext2D, x: number, y: number, z: number, f: HdFrame, shadow: boolean): void {
  const m = c.getTransform();
  // The scale, even when turned (a partner carried in arms is drawn on their side).
  const s = Math.hypot(m.a, m.b) || 1;
  // Screen-pixel aligned position (the renderer's translation is whole screen pixels).
  const px = Math.round(x * s) / s;
  const py = Math.round((y - z) * s) / s;
  if (shadow) {
    // A soft round shadow that shrinks as the character hops.
    const k = Math.max(0.45, 1 - z / 30);
    c.fillStyle = `rgba(60,30,70,${(0.24 * k).toFixed(3)})`;
    c.beginPath();
    c.ellipse(px, Math.round(y * s) / s, 6.5 * k, 2.2 * k, 0, 0, Math.PI * 2);
    c.fill();
  }
  const ay = f.pose && IN_BED.has(f.pose) ? AY_BED : AY;
  c.drawImage(sprite(f), px - AX / 2, py - ay / 2, W / 2, H / 2);
}

// ---------------------------------------------------------------- painting

interface Ctx {
  /** Rect in art px; mirrored for right-facing side views. */
  R(x: number, y: number, w: number, h: number, col: string): void;
  P(x: number, y: number, col: string): void;
}

function paint(c: CanvasRenderingContext2D, f: HdFrame): void {
  const flip = f.dir === 'right';
  const bed = Boolean(f.pose && IN_BED.has(f.pose));
  const ay = bed ? AY_BED : AY;
  const g: Ctx = {
    R(x, y, w, h, col) {
      if (w <= 0 || h <= 0) return;
      c.fillStyle = col;
      c.fillRect(flip ? AX - x - w : AX + x, ay + y, w, h);
    },
    P(x, y, col) {
      c.fillStyle = col;
      c.fillRect(flip ? AX - x - 1 : AX + x, ay + y, 1, 1);
    },
  };
  const a = anim(f);
  if (f.pose === 'cradled' && f.carryView) paintCarried(g, f, f.carryView);
  else if (bed) paintInBed(g, f);
  else if (f.dir === 'left' || f.dir === 'right') paintSide(g, f, a);
  else paintFront(g, f, a, f.dir === 'up');
}

/** A line `w` art px thick (a square brush) through (x0, y0) - (x1, y1): limbs, a body lying across. */
function thick(g: Ctx, x0: number, y0: number, x1: number, y1: number, col: string, w: number): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  const o = Math.floor(w / 2);
  for (let i = 0; i <= n; i++) {
    g.R(Math.round(x0 + ((x1 - x0) * i) / n) - o, Math.round(y0 + ((y1 - y0) * i) / n) - o, w, w, col);
  }
}

/**
 * Carried in arms ('cradled'), the bridal carry, drawn across the carrier (the sprite's
 * anchor is the carrier's feet): back over one of their arms, knees over the other,
 * lower legs hanging, an arm round their neck, the head at their shoulder (low enough
 * that the carrier's face shows). Facing-left convention: the legs point to -x.
 * - front: across the carrier's chest, seen from the front (drawn over the carrier);
 * - back: the same from behind (drawn under the carrier: head and legs show either side);
 * - side: held out in front of the chest, head at the chest, legs forward.
 */
function paintCarried(g: Ctx, f: HdFrame, view: 'front' | 'back' | 'side'): void {
  if (view === 'side') {
    paintCarriedSide(g, f);
    return;
  }
  const P = f.pal;
  const fem = f.role === 'female';
  const hairD = shade(P.hair, -0.3);
  const legCol = fem ? P.leg : P.bot;
  const legD = fem ? P.legD : P.botD;
  // Head (centre x, top), shoulders, hips, knees, feet.
  const Hd = { x: 15, t: -29 };
  const S = { x: 7, y: -13 };
  const Hp = { x: -6, y: -13 };
  const K = { x: -16, y: -15 };
  const Ft = { x: -18, y: -4 };

  // Lower legs hanging from the knees (the far one darker, a step behind), shoes.
  const shin = (dx: number, near: boolean) => {
    thick(g, K.x + dx, K.y + 1, Ft.x + dx, Ft.y - 2, near ? legCol : legD, fem ? 3 : 4);
    g.R(Ft.x + dx - 3, Ft.y - 2, 5, 3, near ? P.shoe : shade(P.shoe, -0.3));
    g.R(Ft.x + dx - 3, Ft.y, 5, 1, shade(P.shoe, -0.45));
    if (near) g.R(Ft.x + dx - 2, Ft.y - 2, 2, 1, shade(P.shoe, 0.25));
  };
  shin(2, false);
  shin(0, true);
  // Thighs, hips to knees.
  thick(g, Hp.x, Hp.y + 1, K.x, K.y + 1, legD, 6);
  thick(g, Hp.x, Hp.y, K.x, K.y, legCol, 5);

  // Body: a shirt, or a dress whose skirt falls over the thighs to the knee.
  thick(g, S.x, S.y + 1, Hp.x, Hp.y + 1, P.topD, 11);
  thick(g, S.x, S.y, Hp.x, Hp.y, P.top, 10);
  thick(g, S.x, S.y - 4, Hp.x, Hp.y - 4, P.topH, 1);
  if (fem) {
    thick(g, Hp.x + 2, Hp.y + 1, K.x + 3, K.y + 2, P.topD, 9);
    thick(g, Hp.x + 2, Hp.y, K.x + 3, K.y + 1, P.top, 8);
    thick(g, Hp.x, Hp.y - 3, K.x + 3, K.y - 2, P.topH, 1);
    thick(g, Hp.x + 3, Hp.y - 4, Hp.x + 3, Hp.y + 4, P.topD, 2); // waist ribbon
  } else {
    thick(g, Hp.x + 1, Hp.y - 4, Hp.x + 1, Hp.y + 4, P.botD, 2); // waistband
  }
  if (P.pattern) {
    for (const k of [0.25, 0.5, 0.75]) {
      const px = Math.round(S.x + (Hp.x - S.x) * k);
      const py = Math.round(S.y + (Hp.y - S.y) * k);
      if (fem) g.P(px, py - 1, P.pattern);
      else thick(g, px, py - 3, px, py + 3, P.pattern, 1);
    }
  }

  // An arm round the carrier's neck (hidden from behind).
  if (view === 'front') limb(g, f, S.x + 1, S.y - 3, 3, -25, -6, -27);

  if (P.scarf) g.R(Hd.x - 6, Hd.t + 15, 12, 3, P.scarf);
  if (view === 'back') {
    // From behind: the back of the head, long hair hanging down.
    const hg = shift(g, Hd.x, 0);
    if (fem) {
      hg.R(2, Hd.t + 12, 9, 13, P.hair);
      hg.R(9, Hd.t + 12, 2, 13, hairD);
    }
    headBack(hg, f, Hd.t);
    return;
  }
  // Turned to the carrier, looking up at their face, blushing (a profile; the carrier is
  // to her left, -x).
  headSide(g, f, Hd.x, Hd.t - 1, false, false, true, true);
}

/**
 * Carried in arms, seen from the side: she lies across the carrier's arms pointing into
 * the screen, so what shows is the top and back of her head in front of their chest,
 * her hair falling, her arm round their neck, and her lower legs hanging beneath.
 */
function paintCarriedSide(g: Ctx, f: HdFrame): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const legCol = fem ? P.leg : P.bot;
  const legD = fem ? P.legD : P.botD;
  const hx = -9; // in front of the carrier's chest (they face -x)
  const ht = -33;
  // The back and top of her head, hair falling (the face is turned to their chest).
  headBack(shift(g, hx, 0), f, ht);
  // Below it, her dress (her body goes away from us across their arms)...
  const by = ht + 17;
  g.R(hx - 8, by, 16, 8, P.topD);
  g.R(hx - 7, by, 14, 6, P.top);
  g.R(hx - 7, by, 14, 1, P.topH);
  if (fem) {
    g.R(hx - 9, by + 5, 18, 3, P.top);
    g.R(hx - 9, by + 7, 18, 1, P.topD);
  }
  // ...and her lower legs hanging beneath their arms, shoes.
  for (const [dx, near] of [[hx - 4, false], [hx + 1, true]] as Array<[number, boolean]>) {
    // Off the ground: the feet dangle well above it.
    thick(g, dx, by + 8, dx - 1, -9, near ? legCol : legD, fem ? 3 : 4);
    g.R(dx - 3, -9, 5, 3, near ? P.shoe : shade(P.shoe, -0.3));
    g.R(dx - 3, -7, 5, 1, shade(P.shoe, -0.45));
  }
  // Her arm round the carrier's neck, the hand on their chest.
  limb(g, f, hx + 6, ht + 16, hx + 11, ht + 10, hx + 14, ht + 6);
}


/** The same drawing, moved by (dx, dy) art px (a head tilted, legs apart). */
function shift(g: Ctx, dx: number, dy: number): Ctx {
  if (!dx && !dy) return g;
  return {
    R: (x, y, w, h, col) => g.R(x + dx, y + dy, w, h, col),
    P: (x, y, col) => g.P(x + dx, y + dy, col),
  };
}

/** A line 3 art px thick through (x0, y0) - (x1, y1) (its middle); `w` 1 for an edge. */
function stroke(g: Ctx, x0: number, y0: number, x1: number, y1: number, col: string, w = 3): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  const o = w === 3 ? 1 : 0;
  for (let i = 0; i <= n; i++) {
    g.R(Math.round(x0 + ((x1 - x0) * i) / n) - o, Math.round(y0 + ((y1 - y0) * i) / n) - o, w, w, col);
  }
}

/**
 * An arm through shoulder (sx, sy), elbow (ex, ey) and hand (hx, hy): sleeve or bare
 * skin, a shaded edge, a hand. `part` draws only the upper arm or only the forearm and
 * hand, so a head or scarf can sit between them.
 */
function limb(
  g: Ctx,
  f: HdFrame,
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  hx: number,
  hy: number,
  far = false,
  part: 'all' | 'upper' | 'lower' = 'all',
): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const bare = fem && !P.hat && !P.pattern;
  const sleeve = far ? P.topD : P.top;
  const skin = far ? P.skinD : P.skin;
  const col = bare ? skin : sleeve;
  const edge = bare ? (far ? shade(P.skinD, -0.15) : P.skinD) : far ? shade(P.topD, -0.15) : P.topD;
  if (part !== 'lower') {
    stroke(g, sx, sy, ex, ey, col);
    stroke(g, sx + 1, sy + 1, ex + 1, ey + 1, edge, 1);
    // Her puff sleeve at the shoulder.
    if (fem) g.R(sx - 2, sy - 1, 4, 4, sleeve);
    else if (!far) g.P(sx - 1, sy - 1, P.topH);
  }
  if (part !== 'upper') {
    stroke(g, ex, ey, hx, hy, col);
    stroke(g, ex + 1, ey + 1, hx + 1, hy + 1, edge, 1);
    g.R(hx - 1, hy - 1, 3, 3, skin);
    g.P(hx + 1, hy + 1, P.skinD);
  }
}

/** What a frame's pose is: body bob, leg stride, arm swing (art px). */
interface Anim {
  bob: number;
  /** Side view: forward offset of the near leg (the far leg is opposite). */
  stride: number;
  /** How high each foot is lifted (near / left, far / right). */
  liftA: number;
  liftB: number;
  /** Arm swing (near arm forward when positive). */
  swing: number;
  /** Running: leaning into it. */
  lean: number;
  run: boolean;
}

function anim(f: HdFrame): Anim {
  if (f.mode === 'idle') {
    // A pose's frames are its own (see frontLook / poseLook), not breathing.
    const bob = f.pose ? 0 : -f.frame;
    return { bob, stride: 0, liftA: 0, liftB: 0, swing: 0, lean: 0, run: false };
  }
  const run = f.mode === 'run';
  const t = (f.frame / 8) * Math.PI * 2;
  const s = Math.sin(t);
  const co = Math.cos(t);
  // Highest when the legs pass each other, lowest when they are apart.
  const bob = -Math.round((1 - Math.abs(s)) * (run ? 2 : 1));
  return {
    bob,
    stride: Math.round(s * (run ? 6 : 4)),
    liftA: Math.round(Math.max(0, co) * (run ? 3 : 2)),
    liftB: Math.round(Math.max(0, -co) * (run ? 3 : 2)),
    swing: Math.round(-s * (run ? 4 : 3)),
    lean: run ? 1 : 0,
    run,
  };
}

/** A rect with its corners cut by `r` px (r = 1 or 2): heads, hats, hair caps. */
function rounded(g: Ctx, x: number, y: number, w: number, h: number, col: string, r = 2): void {
  g.R(x + r, y, w - 2 * r, 1, col);
  if (r > 1) g.R(x + 1, y + 1, w - 2, 1, col);
  g.R(x, y + r, w, h - 2 * r, col);
  if (r > 1) g.R(x + 1, y + h - 2, w - 2, 1, col);
  g.R(x + r, y + h - 1, w - 2 * r, 1, col);
}

// ---------------------------------------------------------------- front and back

/** A face: eyes, mouth, tears and a blush. */
interface Face {
  eyes: 'open' | 'closed' | 'happy' | 'squeeze' | 'wink';
  mouth: 'smile' | 'grin' | 'laugh' | 'frown' | 'chatter';
  /** Tears running (0..3, a frame), or -1. */
  tears: number;
  /** Brows tilted up in the middle. */
  sad: boolean;
  /** A warmer, wider blush. */
  blush: boolean;
}

const FACE: Face = { eyes: 'open', mouth: 'smile', tears: -1, sad: false, blush: false };

/** How a pose holds the body, seen from the front or back (art px). */
interface FrontLook {
  bob: number;
  liftA: number;
  liftB: number;
  /** Legs apart (a snow angel), each side. */
  spread: number;
  /** Sitting: legs folded toward the viewer. */
  sit: boolean;
  /** No legs: a rider's legs wrap round the carrier (couple-scene.ts draws them). */
  noLegs: boolean;
  headDx: number;
  face: Face;
}

function frontLook(f: HdFrame): FrontLook {
  const k = f.frame;
  const look: FrontLook = { bob: 0, liftA: 0, liftB: 0, spread: 0, sit: false, noLegs: false, headDx: 0, face: FACE };
  const inner = f.side === 'left' ? -1 : 1;
  switch (f.pose) {
    case 'sit':
    case 'blanket':
    case 'cafesit':
      return { ...look, sit: true, bob: 4 - k };
    case 'dance':
      return {
        ...look,
        bob: k % 2 ? -2 : 0,
        liftA: k === 1 ? 2 : 0,
        liftB: k === 3 ? 2 : 0,
        face: { ...FACE, eyes: 'happy', mouth: 'grin' },
      };
    case 'wave':
      return { ...look, face: { ...FACE, mouth: 'grin' } };
    case 'laugh':
      return { ...look, bob: k ? -2 : 0, face: { ...FACE, eyes: 'happy', mouth: 'laugh', blush: true } };
    case 'cry':
      return { ...look, face: { ...FACE, eyes: 'squeeze', mouth: 'frown', tears: k, sad: true } };
    case 'selfie':
      return { ...look, headDx: inner, face: { ...FACE, eyes: 'wink', mouth: 'grin', blush: true } };
    case 'lean':
      return { ...look, headDx: inner, face: { ...FACE, eyes: 'happy', mouth: 'grin', blush: true } };
    case 'shiver':
      return { ...look, bob: 1, face: { ...FACE, eyes: 'squeeze', mouth: 'chatter', sad: true } };
    case 'cradled':
      return { ...look, bob: -k, face: { ...FACE, eyes: 'closed', blush: true } };
    case 'angel':
      return { ...look, spread: k ? 3 : 0, face: { ...FACE, eyes: 'closed', mouth: 'grin', blush: true } };
    case 'warmhands':
      return { ...look, bob: -(k >> 1) };
    case 'ride':
      return { ...look, noLegs: true, bob: -k, face: { ...FACE, mouth: 'grin', blush: true } };
    case 'carry':
    case 'liftcarry':
      return { ...look, bob: f.mode === 'idle' ? -k : 0, face: { ...FACE, blush: true } };
    case 'throw':
      return { ...look, face: { ...FACE, mouth: 'grin' } };
    default:
      // A couple pose seen from the front (no partner side known): eyes closed, blushing.
      return f.pose && COUPLE.has(f.pose) ? { ...look, face: { ...FACE, eyes: 'closed', blush: true } } : look;
  }
}

/** Poses whose arms reach in front of a body seen from behind: hidden behind it. */
const ARMS_BEHIND_BACK: ReadonlySet<string> = new Set(['warmhands', 'liftcarry', 'ride']);

function paintFront(g: Ctx, f: HdFrame, a: Anim, back: boolean): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const look = frontLook(f);
  const bob = a.bob + look.bob;
  const top = -27 + bob; // torso top
  const ht = -45 + bob; // head top (skin)
  const hairD = shade(P.hair, -0.3);
  const hg = shift(g, look.headDx, 0);
  const posed = Boolean(f.pose);
  const hidden = back && posed && ARMS_BEHIND_BACK.has(f.pose!);

  // Long hair falls behind the shoulders (front view: drawn first, the body covers it).
  if (fem && !back) {
    hg.R(-12, ht + 3, 24, 21, P.hair);
    hg.R(-12, ht + 20, 3, 4, hairD);
    hg.R(9, ht + 20, 3, 4, hairD);
  }

  // Arms reaching forward, seen from behind: only the elbows show past the body.
  if (hidden) poseArmsFront(g, f, top, ht, 'all');

  // Legs and shoes: the foot stepping forward lifts a little.
  if (!look.noLegs) legsFront(g, f, { ...a, liftA: a.liftA + look.liftA, liftB: a.liftB + look.liftB }, look);

  // Body.
  if (fem) dressFront(g, f, top, back);
  else shirtFront(g, f, top, back);

  // Arms: at the sides, swinging; a pose's upper arms go under the head and scarf.
  if (!posed) armsFront(g, f, top, a);
  else if (!hidden) poseArmsFront(g, f, top, ht, 'upper');

  if (back) {
    headBack(hg, f, ht);
  } else {
    headFront(hg, f, ht, look.face, f.blink);
  }

  if (P.scarf) {
    const sc = P.scarf;
    const scD = P.scarfD ?? shade(sc, -0.25);
    g.R(-9, top - 1, 18, 4, sc);
    g.R(-9, top + 2, 18, 1, scD);
    g.R(-6, top, 2, 2, scD);
    g.R(2, top, 2, 2, scD);
    if (!back) {
      // The tail hangs down the front, with a fringe.
      g.R(3, top + 3, 4, 8, sc);
      g.R(6, top + 3, 1, 8, scD);
      g.R(3, top + 6, 4, 1, scD);
      for (let i = 0; i < 4; i += 2) g.R(3 + i, top + 11, 1, 2, scD);
    } else {
      g.R(-2, top + 3, 4, 3, scD);
    }
  }

  // Forearms and hands last: over the scarf, by the face, holding the phone up.
  if (posed && !hidden) poseArmsFront(g, f, top, ht, 'lower');
  if (posed) frontExtras(g, f, top, ht, look);
}

/** Arms in a pose, seen from the front (or the back: the same arms, mirrored by nothing). */
function poseArmsFront(g: Ctx, f: HdFrame, top: number, ht: number, part: 'all' | 'upper' | 'lower'): void {
  const k = f.frame;
  const sy = top + 2;
  const L = -12;
  const Rx = 11;
  /** Left / right arm: elbow and hand, from the shoulder. */
  const left = (ex: number, ey: number, hx: number, hy: number) => limb(g, f, L, sy, ex, ey, hx, hy, false, part);
  const right = (ex: number, ey: number, hx: number, hy: number) => limb(g, f, Rx, sy, ex, ey, hx, hy, false, part);
  const down = (s: number) => (s < 0 ? left(-13, top + 7, -13, top + 12) : right(12, top + 7, 12, top + 12));
  const up = (s: number) => (s < 0 ? left(-15, top - 4, -13, top - 10) : right(14, top - 4, 12, top - 10));
  const inner = f.side === 'left' ? -1 : 1;
  const arm = (s: number, ex: number, ey: number, hx: number, hy: number) =>
    s < 0 ? left(-ex, ey, -hx, hy) : right(ex - 1, ey, hx - 1, hy);
  switch (f.pose) {
    case 'sit':
    case 'blanket':
    case 'cafesit':
      // Hands resting in the lap.
      left(-12, top + 8, -7, top + 11);
      right(11, top + 8, 6, top + 11);
      return;
    case 'dance': {
      const ups = [3, 1, 3, 2][k];
      if (ups & 1) up(-1);
      else down(-1);
      if (ups & 2) up(1);
      else down(1);
      return;
    }
    case 'wave':
      down(-1);
      right(15, top - 3, 14 + k * 2, top - 11);
      return;
    case 'laugh':
      // Holding the tummy.
      left(-13, top + 8, -7, top + 10);
      right(12, top + 8, 6, top + 10);
      return;
    case 'cry':
      // Wiping an eye with the back of the hand.
      left(-15, top + 5, -7, top - 7 + (k % 2));
      down(1);
      return;
    case 'selfie':
      if (f.cam) {
        // In the photo: the arm stretched out toward the camera, off the bottom corner.
        arm(-inner, 17, top + 8, 21, top + 19);
      } else {
        // The phone held up at arm's length on the far side.
        arm(-inner, 15, top - 4, 13, top - 11);
      }
      // The other arm round the partner.
      arm(inner, 16, top + 4, 21, top + 3);
      return;
    case 'lean':
      // A peace sign by the face; the other arm round the partner's waist.
      arm(-inner, 15, top + 3, 12, top - 6);
      arm(inner, 14, top + 6, 17, top + 9);
      return;
    case 'shiver':
      // Arms wrapped round, hugging warmth in.
      left(-11, top + 9, 4, top + 7);
      right(10, top + 8, -5, top + 5);
      return;
    case 'cradled':
      // Hands folded on the chest.
      left(-11, top + 8, -3, top + 7);
      right(10, top + 9, 2, top + 8);
      return;
    case 'angel':
      if (k) {
        left(-17, top - 2, -19, top - 8);
        right(16, top - 2, 18, top - 8);
      } else {
        left(-16, top + 7, -19, top + 11);
        right(15, top + 7, 18, top + 11);
      }
      return;
    case 'warmhands': {
      // Seen from behind: elbows out, hands held to the fire (rubbing now and then).
      const rub = k & 1;
      left(-15 - rub, top + 6, -8 + rub, top + 2);
      right(14 + rub, top + 6, 7 - rub, top + 2);
      return;
    }
    case 'carry':
      // Hands hooked back, under the rider's knees.
      left(-15, top + 7, -14, top + 12);
      right(14, top + 7, 13, top + 12);
      return;
    case 'liftcarry':
      // The bridal carry (couple-scene.ts): one arm under the partner's knees, the other
      // under their back; they lie across, over both.
      left(-16, top + 8, -16, top + 13);
      right(14, top + 8, 9, top + 14);
      return;
    case 'ride':
      // Hands down onto the carrier's shoulders.
      left(-12, top + 8, -10, top + 13);
      right(11, top + 8, 9, top + 13);
      return;
    case 'throw':
      down(-1);
      right(14, top - 4, 13, top - 11);
      return;
    default:
      down(-1);
      down(1);
  }
}

/** Things a pose holds or shows: a phone, a snowball, two fingers, a shiver. */
function frontExtras(g: Ctx, f: HdFrame, top: number, ht: number, look: FrontLook): void {
  const P = f.pal;
  const inner = f.side === 'left' ? -1 : 1;
  const side = (s: number, x: number) => (s < 0 ? -x : x - 1);
  switch (f.pose) {
    case 'selfie': {
      if (f.cam) return; // the phone is the camera
      // The phone, just above the hand: dark case, a bright screen with a glint.
      const x = side(-inner, 13);
      g.R(x - 2, top - 21, 5, 9, '#2d2a3a');
      g.R(x - 1, top - 20, 3, 6, '#9fd3ff');
      g.P(x - 1, top - 20, '#e6f5ff');
      g.R(x - 1, top - 12, 3, 2, P.skin);
      return;
    }
    case 'lean': {
      // Two fingers up.
      const x = side(-inner, 12);
      g.R(x - 1, top - 10, 1, 3, P.skin);
      g.R(x + 1, top - 10, 1, 3, P.skin);
      g.P(x + 1, top - 8, P.skinD);
      return;
    }
    case 'throw': {
      const x = 12;
      rounded(g, x - 2, top - 17, 6, 6, '#ffffff', 1);
      g.R(x + 1, top - 14, 2, 2, '#d8e8f5');
      return;
    }
    case 'shiver': {
      // Little shake marks either side of the head.
      const k = f.frame;
      g.R(-16, ht + 6 + k, 1, 3, '#ffffff');
      g.R(-18, ht + 9 - k, 1, 2, '#ffffff');
      g.R(15, ht + 7 - k, 1, 3, '#ffffff');
      g.R(17, ht + 9 + k, 1, 2, '#ffffff');
      return;
    }
    case 'wave':
      // Motion ticks beside the waving hand.
      g.R(18 + f.frame * 2, top - 14, 1, 2, '#ffffff');
      g.R(19 + f.frame * 2, top - 10, 2, 1, '#ffffff');
      return;
    default:
      void look;
  }
}

function legsFront(g: Ctx, f: HdFrame, a: Anim, look: FrontLook): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const shoeH = shade(P.shoe, 0.25);
  const shoeD = shade(P.shoe, -0.3);
  const col = fem ? P.leg : P.bot;
  const colD = fem ? P.legD : P.botD;
  if (look.sit) {
    // Seated, knees toward the viewer: short legs, a lit knee, shoes side by side.
    const y0 = (fem ? -11 : -12) + a.bob + look.bob;
    const leg = (x: number, w: number) => {
      g.R(x, y0, w, -3 - y0, col);
      g.R(x, y0, w, 2, shade(col, 0.18));
      g.R(x + w - 1, y0 + 2, 1, -5 - y0, colD);
      g.R(x - 1, -4, w + 2, 4, P.shoe);
      g.R(x, -4, w, 1, shoeH);
      g.R(x - 1, -1, w + 2, 1, shoeD);
    };
    if (fem) {
      leg(-6, 4);
      leg(2, 4);
    } else {
      leg(-7, 5);
      leg(2, 5);
    }
    return;
  }
  const leg = (x: number, w: number, lift: number, inner: number) => {
    const y0 = (fem ? -11 : -12) + a.bob + look.bob;
    g.R(x, y0, w, -3 - lift - y0, col);
    g.R(inner, y0, 1, -3 - lift - y0, colD);
    // Shoe: a highlight on top, a darker sole.
    const sx = x - 1;
    const sw = w + 2;
    g.R(sx, -4 - lift, sw, 4, P.shoe);
    g.R(sx + 1, -4 - lift, sw - 3, 1, shoeH);
    g.R(sx, -1 - lift, sw, 1, shoeD);
    if (fem) g.R(sx, -3 - lift, sw, 1, shoeD); // Mary-jane strap
  };
  const sp = look.spread;
  if (fem) {
    leg(-6 - sp, 3, a.liftA, -4 - sp);
    leg(3 + sp, 3, a.liftB, 3 + sp);
  } else {
    leg(-7 - sp, 5, a.liftA, -3 - sp);
    leg(2 + sp, 5, a.liftB, 2 + sp);
  }
}

function shirtFront(g: Ctx, f: HdFrame, top: number, back: boolean): void {
  const P = f.pal;
  const puffer = Boolean(P.hat);
  g.R(-9, top, 18, 1, P.top);
  g.R(-10, top + 1, 20, 14, P.top);
  // Light from the top left: a lit edge, a shaded right side and a fold.
  g.R(-10, top + 1, 1, 13, P.topH);
  g.R(-9, top, 6, 1, P.topH);
  g.R(7, top + 1, 3, 14, P.topD);
  g.R(-1, top + 9, 1, 5, P.topD);
  // Waistband.
  g.R(-10, top + 14, 20, 2, P.botD);
  g.R(-2, top + 14, 3, 2, shade(P.botD, 0.25));
  if (puffer) {
    for (const y of [4, 8, 12]) g.R(-10, top + y, 20, 1, P.topD);
    g.R(0, top + 1, 1, 13, P.topD);
  } else if (!back) {
    // Collar opening.
    g.R(-3, top, 6, 2, P.skin);
    g.R(-2, top + 2, 4, 1, P.skin);
    g.P(-1, top + 3, P.skin);
    g.R(-4, top, 1, 3, P.topH);
    g.R(3, top, 1, 3, P.topD);
  } else {
    g.R(-9, top, 18, 1, P.topD);
  }
  if (P.pattern) for (const y of [3, 6, 9, 12]) g.R(-10, top + y, 20, 1, P.pattern);
}

function dressFront(g: Ctx, f: HdFrame, top: number, back: boolean): void {
  const P = f.pal;
  // Bodice.
  g.R(-7, top, 14, 1, P.top);
  g.R(-8, top + 1, 16, 7, P.top);
  g.R(-8, top + 1, 1, 6, P.topH);
  g.R(5, top + 1, 3, 7, P.topD);
  if (!back) {
    g.R(-3, top, 6, 2, P.skin);
    g.R(-2, top + 2, 4, 1, P.skin);
    g.R(-4, top + 2, 2, 1, P.topH);
    g.R(2, top + 2, 2, 1, P.topH);
  }
  // Waist ribbon, with a little bow in front.
  g.R(-8, top + 8, 16, 2, P.topD);
  if (!back) {
    g.R(-2, top + 8, 4, 2, P.acc);
    g.P(0, top + 9, shade(P.acc, -0.25));
  }
  // Skirt flaring out, with pleats and a hem.
  for (let i = 0; i < 9; i++) {
    const hw = 8 + Math.floor((i + 1) / 2);
    g.R(-hw, top + 10 + i, hw * 2, 1, P.top);
    g.P(-hw, top + 10 + i, P.topH);
    g.R(hw - 3, top + 10 + i, 3, 1, P.topD);
  }
  for (const x of [-5, -1, 3]) g.R(x, top + 12, 1, 6, P.topD);
  g.R(-12, top + 18, 24, 1, P.topD);
  g.R(-11, top + 17, 22, 1, P.topH);
  if (P.pattern) {
    for (const [x, y] of [
      [-5, 2],
      [3, 4],
      [-2, 6],
      [-7, 12],
      [1, 11],
      [6, 14],
      [-3, 15],
      [4, 17],
    ]) {
      g.P(x, top + y, P.pattern);
    }
  }
}

function armsFront(g: Ctx, f: HdFrame, top: number, a: Anim): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const sleeve = P.top;
  const arm = (x: number, swing: number, outer: number) => {
    // A forward swing shortens the arm a touch, a backward one lengthens it.
    const len = 10 + Math.round(swing / 2);
    if (fem) {
      // Puff sleeve, then a bare arm (or a coat sleeve in winter).
      const bare = !P.hat && !P.pattern;
      g.R(x, top + 1, 3, 4, sleeve);
      g.P(outer, top + 1, P.topH);
      g.R(x, top + 5, 3, len - 4, bare ? P.skin : sleeve);
      g.R(outer, top + 5, 1, len - 4, bare ? P.skinD : P.topD);
    } else {
      g.R(x, top + 1, 3, len, sleeve);
      g.R(outer, top + 2, 1, len - 1, P.topD);
      g.P(x === -13 ? x + 2 : x, top + 1, P.topH);
    }
    g.R(x, top + 1 + len, 3, 3, P.skin);
    g.R(x, top + 3 + len, 3, 1, P.skinD);
  };
  arm(-13, a.swing, -13);
  arm(10, -a.swing, 12);
}

function headFront(g: Ctx, f: HdFrame, ht: number, face: Face = FACE, blink = false, hat = true): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const hairD = shade(P.hair, -0.3);
  // Neck, then the face.
  g.R(-3, ht + 17, 6, 2, P.skinD);
  rounded(g, -10, ht, 20, 18, P.skin, 2);
  g.R(8, ht + 3, 1, 12, P.skinD);
  g.R(-6, ht + 17, 12, 1, P.skinD);
  // Ears.
  g.R(-11, ht + 9, 1, 3, P.skin);
  g.R(10, ht + 9, 1, 3, P.skinD);

  // Eyes: a dark oval with a shine; lashes for her; closed is a soft curve.
  const eye = (x: number, kind: Face['eyes']) => {
    // x: the eye's left column (its 2 px oval); m: toward the outer corner.
    const m = x < 0 ? -1 : 1;
    const o = x < 0 ? x - 1 : x + 2; // outer corner
    switch (kind) {
      case 'open':
        g.R(x, ht + 9, 2, 3, EYE);
        g.P(x, ht + 9, SHINE);
        if (fem) {
          g.P(o, ht + 9, EYE);
          g.P(o, ht + 8, EYE);
        }
        return;
      case 'closed':
        // Resting: a curve dipping in the middle, lashes at the outer end.
        g.P(x - 1, ht + 10, EYE);
        g.R(x, ht + 11, 2, 1, EYE);
        g.P(x + 2, ht + 10, EYE);
        if (fem) g.P(o + m, ht + 10, EYE);
        return;
      case 'happy':
        // Smiling eyes: an arch.
        g.P(x - 1, ht + 11, EYE);
        g.R(x, ht + 10, 2, 1, EYE);
        g.P(x + 2, ht + 11, EYE);
        if (fem) g.P(o + m, ht + 10, EYE);
        return;
      case 'squeeze':
        // Screwed shut: > and <.
        g.P(o, ht + 9, EYE);
        g.R(x, ht + 10, 2, 1, EYE);
        g.P(o, ht + 11, EYE);
        return;
      case 'wink':
        return;
    }
  };
  const shut = blink && face.eyes === 'open' ? 'closed' : face.eyes;
  if (shut === 'wink') {
    eye(-6, blink ? 'closed' : 'open');
    eye(4, 'happy');
  } else {
    eye(-6, shut);
    eye(4, shut);
  }
  // Brows (tilted up in the middle when sad), nose, blush.
  if (face.sad) {
    g.P(-7, ht + 8, hairD);
    g.R(-6, ht + 7, 2, 1, hairD);
    g.R(4, ht + 7, 2, 1, hairD);
    g.P(6, ht + 8, hairD);
  } else {
    g.R(-7, ht + 7, 3, 1, hairD);
    g.R(4, ht + 7, 3, 1, hairD);
  }
  g.P(0, ht + 12, P.skinD);
  g.R(-8, ht + 13, 3, 1, BLUSH);
  g.R(5, ht + 13, 3, 1, BLUSH);
  if (face.blush) {
    g.R(-9, ht + 12, 4, 1, shade(BLUSH, 0.35));
    g.R(5, ht + 12, 4, 1, shade(BLUSH, 0.35));
    g.R(-9, ht + 13, 1, 1, BLUSH);
    g.R(8, ht + 13, 1, 1, BLUSH);
  }
  // Mouth.
  const lip = fem ? shade(MOUTH, 0.1) : MOUTH;
  switch (face.mouth) {
    case 'smile':
      g.R(-1, ht + 15, 2, 1, lip);
      g.P(-2, ht + 14, P.skinD);
      g.P(1, ht + 14, P.skinD);
      break;
    case 'grin':
      // A wide smile, a hint of teeth.
      g.P(-3, ht + 14, lip);
      g.P(2, ht + 14, lip);
      g.R(-2, ht + 14, 4, 2, lip);
      g.R(-2, ht + 14, 4, 1, '#fff7f2');
      break;
    case 'laugh':
      // Wide open: lips, a dark inside, the tongue.
      g.R(-2, ht + 14, 4, 3, '#7a2f3a');
      g.R(-2, ht + 14, 4, 1, lip);
      g.P(-3, ht + 14, lip);
      g.P(2, ht + 14, lip);
      g.R(-1, ht + 16, 2, 1, '#f08a96');
      break;
    case 'frown':
      g.R(-1, ht + 14, 2, 1, lip);
      g.P(-2, ht + 15, lip);
      g.P(1, ht + 15, lip);
      break;
    case 'chatter':
      // Teeth chattering: a little zigzag.
      for (let i = 0; i < 6; i++) g.P(-3 + i, ht + 14 + (i % 2 ? 0 : 1), lip);
      break;
  }
  if (face.tears >= 0) {
    // A tear running down each cheek, a wet streak behind it.
    const t = face.tears;
    const t2 = (t + 2) % 4;
    g.R(-6, ht + 12, 1, t + 1, shade(TEAR, 0.5));
    g.R(-6, ht + 12 + t, 1, 2, TEAR);
    g.R(5, ht + 12, 1, t2 + 1, shade(TEAR, 0.5));
    g.R(5, ht + 12 + t2, 1, 2, TEAR);
  }

  if (fem) hairFrontFem(g, f, ht, hat);
  else hairFrontMale(g, f, ht);
  if (P.hat && hat) hatFront(g, f, ht);
}

function hairFrontMale(g: Ctx, f: HdFrame, ht: number): void {
  const P = f.pal;
  const hairD = shade(P.hair, -0.3);
  // Cap of hair.
  g.R(-7, ht - 4, 14, 1, P.hair);
  g.R(-9, ht - 3, 18, 1, P.hair);
  g.R(-11, ht - 2, 22, 8, P.hair);
  // Fringe: strands of different lengths over the forehead.
  const fringe: Array<[number, number, number]> = [
    [-11, 3, 10],
    [-8, 3, 8],
    [-5, 3, 7],
    [-2, 2, 8],
    [0, 3, 6],
    [3, 3, 7],
    [6, 2, 6],
    [8, 3, 9],
  ];
  for (const [x, w, d] of fringe) {
    g.R(x, ht + 5, w, d - 5, P.hair);
    g.P(x + w - 1, ht + d - 1, hairD);
  }
  // Sideburns over the top of the ears.
  g.R(-11, ht + 5, 2, 4, P.hair);
  g.R(9, ht + 5, 2, 4, hairD);
  // Shine.
  g.R(-6, ht - 3, 7, 1, P.hairH);
  g.R(-8, ht - 2, 3, 1, P.hairH);
  g.P(-4, ht + 1, P.hairH);
  g.P(-1, ht + 2, P.hairH);
  g.R(7, ht - 1, 3, 5, hairD);
}

function hairFrontFem(g: Ctx, f: HdFrame, ht: number, hat = true): void {
  const P = f.pal;
  const hairD = shade(P.hair, -0.3);
  g.R(-8, ht - 4, 16, 1, P.hair);
  g.R(-10, ht - 3, 20, 1, P.hair);
  g.R(-12, ht - 2, 24, 7, P.hair);
  // Side-swept bangs, parted on the left.
  const fringe: Array<[number, number, number]> = [
    [-12, 3, 9],
    [-9, 2, 6],
    [-7, 4, 5],
    [-3, 3, 7],
    [0, 3, 7],
    [3, 3, 6],
    [6, 3, 8],
  ];
  for (const [x, w, d] of fringe) {
    g.R(x, ht + 5, w, d - 4, P.hair);
    g.P(x, ht + d, hairD);
  }
  // Locks framing the face, over the shoulders.
  g.R(-12, ht + 5, 3, 18, P.hair);
  g.R(9, ht + 5, 3, 18, P.hair);
  g.R(-12, ht + 8, 1, 14, P.hairH);
  g.R(11, ht + 6, 1, 16, hairD);
  g.P(-11, ht + 23, P.hair);
  g.P(10, ht + 23, P.hair);
  // Shine.
  g.R(-7, ht - 3, 6, 1, P.hairH);
  g.R(-9, ht - 2, 3, 1, P.hairH);
  g.R(1, ht - 1, 4, 1, P.hairH);
  // The bow, unless a hat is on.
  if (!P.hat || !hat) bow(g, f, 5, ht - 6);
}

function bow(g: Ctx, f: HdFrame, x: number, y: number): void {
  const c = f.pal.acc;
  const d = shade(c, -0.3);
  g.R(x, y + 1, 3, 4, c);
  g.R(x + 4, y + 1, 3, 4, c);
  g.R(x + 3, y + 2, 1, 2, d);
  g.P(x, y + 1, shade(c, 0.4));
  g.P(x + 4, y + 1, shade(c, 0.4));
  g.P(x + 2, y + 4, d);
  g.P(x + 6, y + 4, d);
}

function hatFront(g: Ctx, f: HdFrame, ht: number): void {
  const P = f.pal;
  const hat = P.hat!;
  const hatD = P.hatD ?? shade(hat, -0.25);
  rounded(g, -11, ht - 6, 22, 9, hat, 2);
  g.R(-8, ht - 5, 5, 1, shade(hat, 0.25));
  g.R(6, ht - 4, 3, 5, hatD);
  // Ribbed band.
  g.R(-12, ht + 2, 24, 3, hatD);
  for (let x = -11; x < 12; x += 3) g.R(x, ht + 2, 1, 3, shade(hatD, -0.2));
  // Pom-pom.
  const pom = P.pom ?? shade(hat, 0.35);
  rounded(g, -3, ht - 10, 6, 5, pom, 1);
  g.P(-2, ht - 9, SHINE);
}

function headBack(g: Ctx, f: HdFrame, ht: number): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const hairD = shade(P.hair, -0.3);
  g.R(-3, ht + 16, 6, 3, P.skinD);
  g.R(-11, ht + 9, 1, 3, P.skin);
  g.R(10, ht + 9, 1, 3, P.skinD);
  if (fem) {
    // Long hair down the back, ending in soft points.
    g.R(-8, ht - 4, 16, 1, P.hair);
    g.R(-10, ht - 3, 20, 1, P.hair);
    g.R(-12, ht - 2, 24, 24, P.hair);
    for (let x = -12; x < 12; x += 4) g.R(x + 1, ht + 22, 2, 2, P.hair);
    g.R(-12, ht + 4, 1, 16, P.hairH);
    g.R(9, ht, 3, 22, hairD);
    for (const x of [-6, -1, 4]) g.R(x, ht + 6, 1, 14, hairD);
    g.R(-6, ht - 3, 6, 1, P.hairH);
    if (!P.hat) bow(g, f, 4, ht - 6);
  } else {
    g.R(-7, ht - 4, 14, 1, P.hair);
    g.R(-9, ht - 3, 18, 1, P.hair);
    g.R(-11, ht - 2, 22, 17, P.hair);
    g.R(-9, ht + 15, 18, 1, P.hair);
    // Short strands at the nape, a crown swirl, shading on the right.
    for (let x = -8; x < 9; x += 3) g.P(x, ht + 16, P.hair);
    g.R(7, ht, 4, 14, hairD);
    g.R(-3, ht - 1, 4, 1, P.hairH);
    g.R(-5, ht, 2, 1, P.hairH);
    g.P(1, ht + 1, P.hairH);
  }
  if (P.hat) {
    const hat = P.hat;
    const hatD = P.hatD ?? shade(hat, -0.25);
    rounded(g, -11, ht - 6, 22, 9, hat, 2);
    g.R(5, ht - 4, 4, 5, hatD);
    g.R(-12, ht + 2, 24, 3, hatD);
    for (let x = -11; x < 12; x += 3) g.R(x, ht + 2, 1, 3, shade(hatD, -0.2));
    rounded(g, -3, ht - 10, 6, 5, P.pom ?? shade(hat, 0.35), 1);
  }
}

// ---------------------------------------------------------------- side (facing left)

function paintSide(g: Ctx, f: HdFrame, a: Anim): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const look = poseLook(f);
  const lean = -a.lean - look.lean;
  const bob = a.bob + look.bob;
  const top = -27 + bob;
  const ht = -45 + bob + look.headDy;
  const legCol = fem ? P.leg : P.bot;
  const legD = fem ? P.legD : P.botD;
  const shoeH = shade(P.shoe, 0.25);
  const shoeD = shade(P.shoe, -0.3);

  // Far arm (behind the body, in shadow), swinging opposite the near one.
  if (f.pose) poseArm(g, f, top, lean, true);
  else sideArm(g, f, top, lean, -a.swing, true, a.run);

  // Legs: the far one darker, then the near one; toes point left.
  const sideLeg = (off: number, lift: number, near: boolean) => {
    const y0 = (fem ? -11 : -12) + bob;
    const w = fem ? 3 : 5;
    const x = -2 + off - (fem ? 0 : 1);
    g.R(x, y0, w, -3 - lift - y0, near ? legCol : legD);
    if (near && !fem) g.R(x + w - 1, y0, 1, -3 - lift - y0, legD);
    const sx = x - 3;
    g.R(sx, -4 - lift, w + 4, 4, near ? P.shoe : shoeD);
    if (near) g.R(sx + 1, -4 - lift, w + 1, 1, shoeH);
    g.R(sx, -1 - lift, w + 4, 1, shade(P.shoe, -0.45));
    // On tiptoe: heel up, toes still on the ground.
    if (look.tiptoe) g.R(sx, -1, 3, 1, shade(P.shoe, -0.45));
  };
  if (look.seated) {
    // On a chair: thighs forward, shins down, toes on the floor.
    const seatLeg = (dx: number, near: boolean) => {
      const c0 = near ? legCol : legD;
      g.R(-13 + dx, -10, 13, 4, c0);
      if (near) g.R(-13 + dx, -10, 13, 1, shade(legCol, 0.18));
      if (look.dangle) {
        // Shins hanging, toes pointing down a little.
        g.R(-13 + dx, -6, 4, 3, c0);
        g.R(-14 + dx, -4, 5, 4, near ? P.shoe : shoeD);
        if (near) g.R(-13 + dx, -4, 3, 1, shoeH);
        g.R(-15 + dx, -1, 5, 1, shade(P.shoe, -0.45));
        return;
      }
      g.R(-13 + dx, -6, 4, 3, c0);
      g.R(-16 + dx, -4, 7, 4, near ? P.shoe : shoeD);
      if (near) g.R(-15 + dx, -4, 5, 1, shoeH);
      g.R(-16 + dx, -1, 7, 1, shade(P.shoe, -0.45));
    };
    seatLeg(1, false);
    seatLeg(0, true);
  } else if (!look.noLegs) {
    sideLeg(-a.stride, a.liftB + look.liftB + (look.tiptoe ? 1 : 0), false);
    sideLeg(a.stride, a.liftA + look.liftA + (look.tiptoe ? 1 : 0), true);
  }

  // Body.
  if (fem) {
    g.R(-6 + lean, top, 12, 1, P.top);
    g.R(-6 + lean, top + 1, 12, 7, P.top);
    g.R(-6 + lean, top + 1, 1, 6, P.topH);
    g.R(3 + lean, top + 1, 3, 7, P.topD);
    g.R(-6 + lean, top + 8, 12, 2, P.topD);
    for (let i = 0; i < 9; i++) {
      const l = 6 + Math.floor((i + 1) / 2);
      const r = 6 + Math.floor((i + 2) / 3);
      g.R(-l + lean, top + 10 + i, l + r, 1, P.top);
      g.P(-l + lean, top + 10 + i, P.topH);
      g.R(r - 3 + lean, top + 10 + i, 3, 1, P.topD);
    }
    g.R(-3 + lean, top + 12, 1, 6, P.topD);
    g.R(1 + lean, top + 12, 1, 6, P.topD);
    g.R(-10 + lean, top + 18, 19, 1, P.topD);
    g.R(-9 + lean, top + 17, 17, 1, P.topH);
    if (P.pattern) {
      for (const [x, y] of [
        [-3, 3],
        [2, 6],
        [-6, 12],
        [0, 14],
        [4, 16],
      ]) {
        g.P(x + lean, top + y, P.pattern);
      }
    }
  } else {
    g.R(-6 + lean, top, 13, 1, P.top);
    g.R(-7 + lean, top + 1, 14, 14, P.top);
    g.R(-7 + lean, top + 1, 1, 13, P.topH);
    g.R(4 + lean, top + 1, 3, 14, P.topD);
    g.R(-7 + lean, top + 14, 14, 2, P.botD);
    if (P.hat) for (const y of [4, 8, 12]) g.R(-7 + lean, top + y, 14, 1, P.topD);
    if (P.pattern) for (const y of [3, 6, 9, 12]) g.R(-7 + lean, top + y, 14, 1, P.pattern);
  }

  // Head in profile.
  headSide(g, f, lean + look.headDx, ht, Boolean(f.blink || look.closed), look.kiss, look.blush, true);

  if (P.scarf) {
    const sc = P.scarf;
    const scD = P.scarfD ?? shade(sc, -0.25);
    g.R(-6 + lean, top - 1, 12, 4, sc);
    g.R(-6 + lean, top + 2, 12, 1, scD);
    // The tail flies back a little when moving.
    const fly = a.bob < 0 ? 1 : 0;
    g.R(5 + lean + fly, top + 1, 3, 8, sc);
    g.R(7 + lean + fly, top + 1, 1, 8, scD);
    g.R(5 + lean + fly, top + 9, 1, 2, scD);
    g.R(7 + lean + fly, top + 9, 1, 2, scD);
  }

  // Near arm, in front of the body.
  if (f.pose) poseArm(g, f, top, lean, false);
  else sideArm(g, f, top, lean, a.swing, false, a.run);
}

/** A head in profile, facing left; `hx` moves it across. */
function headSide(g: Ctx, f: HdFrame, hx: number, ht: number, closed: boolean, kiss: boolean, blush: boolean, hat: boolean): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const hairD = shade(P.hair, -0.3);
  g.R(-2 + hx, ht + 16, 5, 3, P.skinD);
  rounded(g, -9 + hx, ht, 18, 18, P.skin, 2);
  g.R(-11 + hx, ht + 10, 2, 3, P.skin); // nose
  g.P(-11 + hx, ht + 12, P.skinD);
  g.R(-8 + hx, ht + 17, 10, 1, P.skinD);
  g.R(-9 + hx, ht + 15, 1, 2, P.skin); // chin
  if (closed) {
    // Closed: a soft downward curve (with lashes for her).
    g.R(-7 + hx, ht + 11, 3, 1, EYE);
    g.P(-8 + hx, ht + 10, EYE);
    if (fem) g.P(-8 + hx, ht + 11, EYE);
  } else {
    g.R(-6 + hx, ht + 9, 2, 3, EYE);
    g.P(-5 + hx, ht + 9, SHINE);
    if (fem) {
      g.P(-7 + hx, ht + 8, EYE);
      g.P(-7 + hx, ht + 9, EYE);
    }
  }
  g.R(-7 + hx, ht + 7, 3, 1, hairD);
  g.R(-6 + hx, ht + 13, 3, 1, BLUSH);
  if (blush) {
    // Blushing: a warmer, wider glow.
    g.R(-7 + hx, ht + 12, 4, 1, shade(BLUSH, 0.35));
    g.R(-7 + hx, ht + 13, 5, 1, BLUSH);
  }
  if (kiss) {
    g.R(-10 + hx, ht + 14, 2, 2, MOUTH);
    g.P(-10 + hx, ht + 14, shade(MOUTH, 0.3));
  } else {
    g.R(-9 + hx, ht + 15, 2, 1, MOUTH);
  }
  // Ear.
  g.R(2 + hx, ht + 9, 2, 4, P.skin);
  g.P(3 + hx, ht + 10, P.skinD);
  g.P(3 + hx, ht + 11, P.skinD);

  // Hair.
  g.R(-6 + hx, ht - 4, 13, 1, P.hair);
  g.R(-8 + hx, ht - 3, 17, 1, P.hair);
  g.R(-10 + hx, ht - 2, 20, 7, P.hair);
  if (fem) {
    // Long hair down the back, over the shoulders.
    g.R(4 + hx, ht + 5, 6, 19, P.hair);
    g.R(2 + hx, ht + 5, 2, 3, P.hair);
    g.R(5 + hx, ht + 21, 2, 4, P.hair);
    g.R(8 + hx, ht + 4, 2, 19, hairD);
    g.R(5 + hx, ht + 8, 1, 12, P.hairH);
    g.R(-10 + hx, ht + 5, 3, 3, P.hair);
    g.R(-7 + hx, ht + 5, 3, 2, P.hair);
    g.P(-10 + hx, ht + 8, hairD);
  } else {
    g.R(4 + hx, ht + 5, 6, 9, P.hair);
    g.R(4 + hx, ht + 5, 1, 3, P.hair);
    g.R(8 + hx, ht + 2, 2, 11, hairD);
    // Fringe spikes over the brow.
    g.R(-10 + hx, ht + 5, 3, 3, P.hair);
    g.R(-7 + hx, ht + 5, 2, 2, P.hair);
    g.R(-5 + hx, ht + 5, 2, 1, P.hair);
    g.P(-10 + hx, ht + 7, hairD);
  }
  g.R(-5 + hx, ht - 3, 7, 1, P.hairH);
  g.R(-7 + hx, ht - 2, 3, 1, P.hairH);
  g.P(-2 + hx, ht + 1, P.hairH);

  if (P.hat && hat) {
    const hat = P.hat;
    const hatD = P.hatD ?? shade(hat, -0.25);
    rounded(g, -10 + hx, ht - 6, 21, 9, hat, 2);
    g.R(-7 + hx, ht - 5, 5, 1, shade(hat, 0.25));
    g.R(-11 + hx, ht + 2, 23, 3, hatD);
    for (let x = -10; x < 12; x += 3) g.R(x + hx, ht + 2, 1, 3, shade(hatD, -0.2));
    rounded(g, 1 + hx, ht - 10, 6, 5, P.pom ?? shade(hat, 0.35), 1);
  } else if (fem) {
    bow(g, f, 4 + hx, ht - 6);
  }
}

/** How a pose holds the body from the side: leaning in, head tilted, eyes closed, on tiptoe. */
interface PoseLook {
  lean: number;
  bob: number;
  headDx: number;
  headDy: number;
  liftA: number;
  liftB: number;
  closed: boolean;
  kiss: boolean;
  tiptoe: boolean;
  /** On a chair (café). */
  seated: boolean;
  /** Seated with nothing under the feet (carried): toes point down. */
  dangle?: boolean;
  /** No legs: a rider's legs wrap round the carrier (couple-scene.ts draws them). */
  noLegs: boolean;
  blush: boolean;
}

function poseLook(f: HdFrame): PoseLook {
  const k = f.frame;
  const none: PoseLook = {
    lean: 0,
    bob: 0,
    headDx: 0,
    headDy: 0,
    liftA: 0,
    liftB: 0,
    closed: false,
    kiss: false,
    tiptoe: false,
    seated: false,
    noLegs: false,
    blush: Boolean(f.pose && COUPLE.has(f.pose)),
  };
  switch (f.pose) {
    case 'hug':
      // Holding on tight, with a little squeeze now and then.
      return { ...none, lean: k, closed: true };
    case 'cuddle':
      // Leaning in close, breathing slowly together.
      return { ...none, lean: 1, bob: -k, headDy: 1, closed: true };
    case 'nuzzle':
      // Cheek to cheek, rubbing softly.
      return { ...none, lean: 1, headDx: -k, headDy: 1, closed: true };
    case 'kiss':
      // Leaning in, then up on tiptoe for the kiss.
      return k
        ? { ...none, lean: 1, bob: -1, headDx: -1, closed: true, kiss: true, tiptoe: true }
        : { ...none, kiss: true, closed: true };
    case 'slowdance':
      // Swaying in step: weight from foot to foot.
      return { ...none, bob: k % 2 ? -1 : 0, liftA: k === 1 ? 2 : 0, liftB: k === 3 ? 2 : 0 };
    case 'cafesit':
      // Seated at the table; frame 1 is a sip, eyes closed.
      return { ...none, seated: true, bob: 6, closed: k === 1, blush: true };
    case 'ride':
      return { ...none, noLegs: true, blush: true };
    case 'carry':
    case 'liftcarry':
      return { ...none, blush: true, bob: f.mode === 'idle' ? -k : 0 };
    case 'sit':
    case 'blanket':
      return { ...none, seated: true, bob: 6 };
    case 'cradled':
      // Carried in arms: sitting across them, leaning back, head on the carrier's
      // shoulder, legs hanging over their arm.
      return { ...none, seated: true, dangle: true, bob: 6 - k, lean: -1, headDx: 2, headDy: 1, closed: true, blush: true };
    default:
      return none;
  }
}

/** Arms in a couple pose: reaching around or onto the partner (facing left, toward them). */
function poseArm(g: Ctx, f: HdFrame, top: number, lean: number, far: boolean): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const bare = fem && !P.hat && !P.pattern;
  const sleeve = far ? P.topD : P.top;
  const sleeveD = far ? shade(P.topD, -0.15) : P.topD;
  const skin = far ? P.skinD : P.skin;
  const armCol = bare ? skin : sleeve;
  const armD = bare ? P.skinD : sleeveD;
  const x0 = -1 + lean;
  /** An arm held out toward the partner at height `y` (from the shoulders), `len` px long. */
  const reach = (y: number, len: number) => {
    // Shoulder, down to the arm's height, then across.
    g.R(x0, top + 1, 3, fem ? 4 : y + 1, sleeve);
    if (fem) g.R(x0, top + 5, 3, Math.max(0, y - 3), armCol);
    g.R(x0 - len + 3, top + y, len, 3, armCol);
    g.R(x0 - len + 3, top + y + 2, len, 1, armD);
    if (!bare) g.R(x0 - len + 3, top + y, 1, 3, armD); // cuff
    g.R(x0 - len, top + y, 3, 3, skin);
    g.P(x0 - len, top + y + 2, P.skinD);
  };
  switch (f.pose) {
    case 'hug':
      reach(far ? 4 : 7, far ? 17 : 16);
      return;
    case 'cuddle':
      reach(far ? 5 : 9, far ? 16 : 15);
      return;
    case 'nuzzle':
      if (far) sideArm(g, f, top, lean, 0, true, false);
      else reach(9, 12);
      return;
    case 'kiss':
      reach(far ? 6 : 8, 12);
      return;
    case 'slowdance':
      if (far) {
        // Up on the partner's shoulder.
        g.R(x0, top + 1, 3, 3, sleeve);
        g.R(x0 - 5, top, 7, 3, armCol);
        g.R(x0 - 11, top - 2, 7, 3, armCol);
        g.R(x0 - 11, top, 7, 1, armD);
        g.R(x0 - 14, top - 3, 3, 3, skin);
      } else {
        // At the partner's waist.
        reach(9, 13);
      }
      return;
    case 'cafesit': {
      const sx = x0 + 1;
      if (far) {
        // Resting on the table.
        limb(g, f, sx, top + 2, sx, top + 9, sx - 7, top + 9, true);
      } else if (f.frame === 1) {
        // A sip: the cup up at the lips.
        limb(g, f, sx, top + 2, sx + 1, top + 9, sx - 7, top - 1);
        cup(g, sx - 12, top - 7, true);
      } else {
        limb(g, f, sx, top + 2, sx + 1, top + 9, sx - 7, top + 8);
        cup(g, sx - 12, top + 3, false);
      }
      return;
    }
    case 'carry': {
      // Reaching back under the rider's knees.
      const sx = x0 + 1;
      limb(g, f, sx, top + 2, sx + (far ? 2 : 3), top + 8, sx + (far ? 6 : 7), top + (far ? 9 : 10), far);
      return;
    }
    case 'liftcarry': {
      // Both arms out in front, under the partner lying across them.
      const sx = x0 + 1;
      if (far) limb(g, f, sx, top + 2, sx - 4, top + 10, sx - 13, top + 13, true);
      else limb(g, f, sx, top + 2, sx - 4, top + 12, sx - 14, top + 16);
      return;
    }
    case 'ride': {
      // Arms over the carrier's shoulders.
      const sx = x0 + 1;
      if (far) limb(g, f, sx, top + 2, sx - 4, top + 2, sx - 10, top + 2, true);
      else limb(g, f, sx, top + 2, sx - 5, top + 3, sx - 11, top + 4);
      return;
    }
    case 'throw': {
      const sx = x0 + 1;
      if (far) {
        sideArm(g, f, top, lean, 2, true, false);
      } else {
        // Arm cocked back over the head, the snowball in hand.
        limb(g, f, sx, top + 2, sx + 5, top - 3, sx + 3, top - 10);
        rounded(g, sx + 1, top - 16, 6, 6, '#ffffff', 1);
        g.R(sx + 4, top - 13, 2, 2, '#d8e8f5');
      }
      return;
    }
    case 'cradled': {
      const sx = x0 + 1;
      if (far) {
        // Resting in the lap.
        limb(g, f, sx, top + 2, sx + 1, top + 9, sx - 6, top + 11, true);
      } else {
        // Round the carrier's neck (they are behind, at +x).
        limb(g, f, sx, top + 2, sx + 4, top - 2, sx + 9, top - 6);
      }
      return;
    }
    case 'sit':
    case 'blanket': {
      // Hands in the lap.
      const sx = x0 + 1;
      limb(g, f, sx, top + 2, sx + 1, top + 9, sx - 5, top + 11, far);
      return;
    }
    default:
      sideArm(g, f, top, lean, 0, far, false);
  }
}

/** A warm cup (left side x), steam rising when it is on the table. */
function cup(g: Ctx, x: number, y: number, sip: boolean): void {
  const c = '#fff7ee';
  const d = '#e2d3c2';
  g.R(x, y, 5, 6, c);
  g.R(x + 4, y, 1, 6, d);
  g.R(x, y + 5, 5, 1, d);
  g.R(x + 5, y + 1, 2, 1, c); // handle
  g.R(x + 6, y + 1, 1, 3, c);
  g.R(x + 5, y + 3, 2, 1, c);
  if (!sip) {
    g.R(x + 1, y, 3, 1, '#c48a5c');
    g.P(x + 1, y - 3, '#ffffff');
    g.P(x + 2, y - 4, '#ffffff');
    g.P(x + 3, y - 2, '#ffffff');
  }
}

/** In bed: head on the pillow (0, 0), shoulders above the quilt, breathing slowly. */
function paintInBed(g0: Ctx, f: HdFrame): void {
  const P = f.pal;
  const fem = f.role === 'female';
  // Having fun: head and shoulders rock up and down (frames 0..3, with the quilt).
  const fun = f.pose === 'bedfun';
  const br = fun ? 0 : f.frame;
  const g = fun ? shift(g0, 0, [0, -2, -3, -2][f.frame % 4]) : g0;
  const hairD = shade(P.hair, -0.3);
  // Shoulders, peeking out above the quilt (broader for him, narrower for her, grown up).
  const sw = f.adult ? (fem ? 11 : 14) : 12;
  g.R(-sw, 2 - br, sw * 2, 7, P.top);
  g.R(-sw, 2 - br, sw * 2, 1, P.topH);
  g.R(sw - 4, 3 - br, 4, 6, P.topD);
  if (P.pattern && !fem) g.R(-12, 5 - br, 24, 1, P.pattern);
  if (P.pattern && fem) for (const x of [-8, -2, 5]) g.P(x, 5 - br, P.pattern);
  if (f.pose === 'bedcuddle' || fun) {
    // Turned toward the partner, foreheads close.
    if (f.adult) {
      headSideAdult(g, f, 0, -20, true, true);
      return;
    }
    if (fem) {
      g.R(0, -15, 12, 20, P.hair);
      g.R(8, -14, 3, 18, hairD);
    }
    headSide(g, f, 0, -18, true, false, true, false);
    if (fun) {
      // Flushed cheeks.
      g.R(-8, -6, 4, 1, shade(BLUSH, 0.2));
      g.R(-8, -5, 5, 1, BLUSH);
    }
    return;
  }
  if (fem) {
    // Long hair fanned out over the pillow.
    g.R(-16, -21, 32, 10, P.hair);
    g.R(-16, -11, 5, 14, P.hair);
    g.R(11, -11, 5, 14, P.hair);
    g.R(-16, -11, 1, 13, P.hairH);
    g.R(14, -11, 2, 14, hairD);
    g.P(-15, 3, P.hair);
    g.P(14, 3, hairD);
  }
  const awake = f.pose === 'awake';
  if (f.adult) {
    headFrontAdult(g, f, -20, awake ? { ...FACE, mouth: 'smile', blush: true } : { ...FACE, eyes: 'closed' }, f.blink);
    return;
  }
  headFront(
    g,
    f,
    -18,
    awake ? { ...FACE, mouth: 'grin', blush: true } : { ...FACE, eyes: 'closed' },
    f.blink,
    false,
  );
}

// ---------------------------------------------------------------- grown-up heads

/**
 * A grown-up face from the front (config IS_ADULT_ACTIVATED): a longer face with a
 * jaw and chin, smaller eyes with whites and brows, a nose, lips; neat hair for him,
 * long hair for her. `ht` is the top of the face (skin), the neck reaches ht + 22.
 */
function headFrontAdult(g: Ctx, f: HdFrame, ht: number, face: Face, blink = false): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const hairD = shade(P.hair, -0.3);
  if (fem) {
    // Long hair behind the face, down to the shoulders.
    g.R(-10, ht + 2, 20, 21, P.hair);
    g.R(7, ht + 4, 3, 19, hairD);
  }
  // Neck, face, jaw narrowing to the chin.
  g.R(-3, ht + 18, 6, 4, P.skinD);
  g.R(-2, ht + 18, 3, 4, P.skin);
  rounded(g, -8, ht, 16, 15, P.skin, 2);
  g.R(-7, ht + 15, 14, 1, P.skin);
  g.R(-6, ht + 16, 12, 1, P.skin);
  g.R(-4, ht + 17, 8, 1, P.skin);
  g.R(-2, ht + 18, 4, 1, P.skinD);
  g.R(6, ht + 3, 1, 12, P.skinD);
  g.P(5, ht + 16, P.skinD);
  g.R(-9, ht + 7, 1, 4, P.skin);
  g.R(8, ht + 7, 1, 4, P.skinD);
  // Eyes (whites and irises), lashes for her; closed: a soft line.
  const shut = blink && face.eyes === 'open' ? 'closed' : face.eyes;
  for (const x of [-6, 3]) {
    if (shut === 'open') {
      g.R(x, ht + 9, 3, 1, '#fff8f4');
      g.R(x + (x < 0 ? 1 : 0), ht + 9, 2, 1, EYE);
      g.R(x, ht + 8, 3, 1, shade(P.skinD, -0.1));
      if (fem) g.P(x < 0 ? x - 1 : x + 3, ht + 8, EYE);
    } else if (shut === 'happy') {
      g.P(x, ht + 10, EYE);
      g.P(x + 1, ht + 9, EYE);
      g.P(x + 2, ht + 10, EYE);
    } else {
      g.R(x, ht + 10, 3, 1, EYE);
      if (fem) g.P(x < 0 ? x - 1 : x + 3, ht + 9, EYE);
    }
  }
  g.R(-6, ht + 6, 3, 1, hairD);
  g.R(3, ht + 6, 3, 1, hairD);
  // Nose, cheeks, lips.
  g.P(0, ht + 11, P.skinD);
  g.P(0, ht + 12, P.skinD);
  g.R(-1, ht + 13, 2, 1, P.skinD);
  if (face.blush || fem) {
    g.R(-6, ht + 12, 2, 1, BLUSH);
    g.R(4, ht + 12, 2, 1, BLUSH);
  }
  if (fem) {
    g.R(-2, ht + 15, 4, 1, shade(MOUTH, -0.08));
    g.R(-1, ht + 16, 2, 1, shade(MOUTH, 0.18));
  } else {
    g.R(-2, ht + 15, 4, 1, shade(P.skinD, -0.2));
  }
  if (face.mouth !== 'smile' || face.blush) {
    g.P(-3, ht + 14, P.skinD);
    g.P(2, ht + 14, P.skinD);
  }
  // Hair.
  if (fem) {
    g.R(-8, ht - 4, 16, 1, P.hair);
    g.R(-9, ht - 3, 18, 4, P.hair);
    g.R(-10, ht, 3, 20, P.hair);
    g.R(7, ht, 3, 20, P.hair);
    g.R(-8, ht + 1, 7, 3, P.hair);
    g.R(2, ht + 1, 5, 2, P.hair);
    g.R(-7, ht - 3, 6, 1, P.hairH);
    g.R(-10, ht + 3, 1, 15, P.hairH);
    g.R(9, ht + 2, 1, 18, hairD);
  } else {
    g.R(-7, ht - 4, 14, 1, P.hair);
    g.R(-8, ht - 3, 16, 4, P.hair);
    g.R(-9, ht - 1, 2, 8, P.hair);
    g.R(7, ht - 1, 2, 8, hairD);
    g.R(-8, ht + 1, 10, 2, P.hair);
    g.R(2, ht + 1, 4, 1, P.hair);
    g.R(-5, ht - 3, 5, 1, P.hairH);
    g.P(-3, ht - 1, P.hairH);
  }
}

/** A grown-up face in profile, facing left (`hx` moves it across). */
function headSideAdult(g: Ctx, f: HdFrame, hx: number, ht: number, closed: boolean, blush: boolean): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const hairD = shade(P.hair, -0.3);
  if (fem) {
    g.R(hx + 1, ht + 2, 8, 21, P.hair);
    g.R(hx + 7, ht + 3, 2, 20, hairD);
  }
  g.R(hx - 1, ht + 16, 5, 6, P.skinD);
  rounded(g, hx - 7, ht, 14, 16, P.skin, 2);
  g.R(hx - 6, ht + 16, 9, 1, P.skin);
  g.R(hx - 7, ht + 14, 3, 3, P.skin); // chin
  g.R(hx - 9, ht + 8, 2, 4, P.skin); // nose
  g.P(hx - 9, ht + 11, P.skinD);
  g.R(hx - 5, ht + 17, 7, 1, P.skinD);
  g.R(hx - 8, ht + 13, 2, 1, fem ? shade(MOUTH, 0.05) : shade(P.skinD, -0.2)); // lips
  if (closed) g.R(hx - 6, ht + 9, 3, 1, EYE);
  else {
    g.R(hx - 6, ht + 8, 2, 1, '#fff8f4');
    g.P(hx - 6, ht + 8, EYE);
  }
  if (fem) g.P(hx - 7, ht + 8, EYE);
  g.R(hx - 6, ht + 6, 3, 1, hairD);
  if (blush || fem) g.R(hx - 5, ht + 11, 3, 1, BLUSH);
  g.R(hx + 2, ht + 7, 2, 4, P.skin); // ear
  g.P(hx + 3, ht + 8, P.skinD);
  if (fem) {
    g.R(hx - 6, ht - 4, 13, 1, P.hair);
    g.R(hx - 7, ht - 3, 16, 4, P.hair);
    g.R(hx + 2, ht + 1, 7, 20, P.hair);
    g.R(hx - 7, ht + 1, 5, 3, P.hair);
    g.R(hx - 4, ht - 3, 6, 1, P.hairH);
  } else {
    g.R(hx - 6, ht - 4, 12, 1, P.hair);
    g.R(hx - 7, ht - 3, 15, 4, P.hair);
    g.R(hx + 1, ht + 1, 7, 7, P.hair);
    g.R(hx - 7, ht + 1, 4, 2, P.hair);
    g.R(hx + 5, ht, 3, 8, hairD);
    g.R(hx - 4, ht - 3, 5, 1, P.hairH);
  }
}

// ---------------------------------------------------------------- 'Fun' positions 2-4

export interface FunPerson {
  role: PlayerRole;
  outfit: OutfitId | null;
  pal: HdPalette;
}

/**
 * The two in bed for 'Fun' positions 2-4 (systems/fun-scene.ts draws the quilt over
 * them; only heads, shoulders and nightwear show above it). Anchor: the pillow line.
 * 2: he leans over her, she lies on her back; 3: sitting up together against the
 * headboard; 4: she sits on his lap facing him, the quilt round them to the shoulders.
 */
export interface FunFigures {
  pos: 2 | 3 | 4;
  frame: number;
  adult: boolean;
  him: FunPerson;
  her: FunPerson;
  /** He is on the left of the bed (seat 0). */
  himLeft: boolean;
}

const FW = 96;
const FH = 84;
const FAX = 48;
const FAY = 60;
const funCache = new Map<string, HTMLCanvasElement>();

/** Draws the figures of a 'Fun' position at world (x, y) = the bed's pillow line. */
export function drawFunFigures(c: CanvasRenderingContext2D, x: number, y: number, o: FunFigures): void {
  const key = `${o.pos}|${o.frame}|${o.adult ? 1 : 0}|${o.him.role}${o.him.outfit ?? ''}|${o.her.outfit ?? ''}|${o.himLeft ? 1 : 0}`;
  let s = funCache.get(key);
  if (!s) {
    s = mk(FW, FH, (cc) => paintFun(cc, o));
    funCache.set(key, s);
  }
  const m = c.getTransform();
  const sc = Math.hypot(m.a, m.b) || 1;
  c.drawImage(s, Math.round(x * sc) / sc - FAX / 2, Math.round(y * sc) / sc - FAY / 2, FW / 2, FH / 2);
}

function paintFun(c: CanvasRenderingContext2D, o: FunFigures): void {
  // Drawn with him on the left; mirrored when he is on the right.
  const flip = !o.himLeft;
  const g: Ctx = {
    R(x, y, w, h, col) {
      if (w <= 0 || h <= 0) return;
      c.fillStyle = col;
      c.fillRect(flip ? FAX - x - w : FAX + x, FAY + y, w, h);
    },
    P(x, y, col) {
      c.fillStyle = col;
      c.fillRect(flip ? FAX - x - 1 : FAX + x, FAY + y, 1, 1);
    },
  };
  const frame = (who: FunPerson): HdFrame => ({
    role: who.role,
    outfit: who.outfit,
    pal: who.pal,
    dir: 'left',
    mode: 'idle',
    frame: 0,
    blink: false,
    adult: o.adult,
  });
  const HIM = frame(o.him);
  const HER = frame(o.her);
  const k = o.frame % 4;
  const rock = [0, -1, -2, -1][k];
  const shoulders = (who: HdFrame, x: number, y: number, w: number, h: number) => {
    const P = who.pal;
    g.R(x, y, w, h, P.top);
    g.R(x, y, w, 1, P.topH);
    g.R(x + w - 3, y + 1, 3, h - 1, P.topD);
    if (P.pattern) for (let i = 2; i < w - 2; i += 4) g.P(x + i, y + 3, P.pattern);
  };
  // A face either way: grown up or the original style.
  const front = (who: HdFrame, hx: number, ht: number, f: Face) =>
    o.adult ? headFrontAdult(shift(g, hx, 0), who, ht, f) : headFront(shift(g, hx, 0), who, ht + 2, f, false, false);
  /** A profile looking toward +x (at the partner on the right). */
  const sideRight = (who: HdFrame, hx: number, ht: number, closed: boolean) => {
    const m: Ctx = { R: (x, y, w, h, col) => g.R(2 * hx - x - w, y, w, h, col), P: (x, y, col) => g.P(2 * hx - x - 1, y, col) };
    if (o.adult) headSideAdult(m, who, hx, ht, closed, true);
    else headSide(m, who, hx, ht + 2, closed, false, true, false);
  };
  const sideLeft = (who: HdFrame, hx: number, ht: number, closed: boolean) => {
    if (o.adult) headSideAdult(g, who, hx, ht, closed, true);
    else headSide(g, who, hx, ht + 2, closed, false, true, false);
  };
  const herFace: Face = { ...FACE, eyes: 'closed', mouth: 'smile', blush: true };

  if (o.pos === 2) {
    // She lies on her back, hair on the pillow; he leans over her, rocking.
    const P = HER.pal;
    g.R(-12, -22, 26, 10, P.hair);
    g.R(-12, -12, 5, 12, P.hair);
    g.R(9, -12, 5, 12, P.hair);
    shoulders(HER, -9, 2, 20, 7);
    front(HER, 1, -20, herFace);
    const dy = rock;
    shoulders(HIM, -2, -2 + dy, 26, 10);
    sideLeft(HIM, 9, -25 + dy, true);
    return;
  }
  if (o.pos === 3) {
    // Sitting up against the headboard, side by side, her head on his shoulder; swaying.
    const sx = [0, 1, 0, -1][k];
    shoulders(HIM, -24 + sx, -12, 22, 20);
    shoulders(HER, 2 + sx, -10, 18, 18);
    // His arm round her shoulders.
    g.R(-4 + sx, -9, 14, 3, HIM.pal.top);
    g.R(8 + sx, -9, 3, 3, HIM.pal.skin);
    front(HIM, -13 + sx, -34, { ...FACE, mouth: 'smile', blush: true });
    front(HER, 10 + sx, -32, herFace);
    return;
  }
  // 4: he sits up against the headboard; she sits on his lap facing him, rocking.
  shoulders(HIM, -20, -10, 20, 20);
  sideRight(HIM, -11, -31, true);
  const dy = rock;
  shoulders(HER, 1, -12 + dy, 17, 20);
  sideLeft(HER, 10, -33 + dy, true);
}

/** An arm seen from the side: swings forward (toward -x) and back; bent when running. */
function sideArm(g: Ctx, f: HdFrame, top: number, lean: number, swing: number, far: boolean, run: boolean): void {
  const P = f.pal;
  const fem = f.role === 'female';
  const bare = fem && !P.hat && !P.pattern;
  const sleeve = far ? P.topD : P.top;
  const skin = far ? P.skinD : P.skin;
  const x0 = -1 + lean;
  // Shoulder and upper arm.
  g.R(x0, top + 1, 3, fem ? 4 : 6, sleeve);
  const upper = (fem ? 4 : 6) + 1;
  if (run) {
    // Elbow bent: forearm points forward or back with the swing.
    const fx = x0 - Math.round(swing * 0.75);
    g.R(Math.min(x0, fx), top + upper, Math.abs(fx - x0) + 3, 3, bare ? skin : sleeve);
    g.R(fx - (swing > 0 ? 2 : 0), top + upper - 1, 3, 3, skin);
    return;
  }
  // Straight arm, swinging: the lower part moves further than the upper.
  const mid = x0 - Math.round(swing / 2);
  const low = x0 - swing;
  g.R(mid, top + upper - 1, 3, 3, bare ? skin : sleeve);
  g.R(low, top + upper + 2, 3, 2, bare ? skin : sleeve);
  if (!far) {
    // A lit front edge and a shaded back edge set the arm apart from the body.
    const edgeD = bare ? P.skinD : P.topD;
    g.R(x0 + 2, top + 1, 1, upper - 1, edgeD);
    g.R(mid + 2, top + upper - 1, 1, 3, edgeD);
    g.R(low + 2, top + upper + 2, 1, 2, edgeD);
    if (!bare) g.R(x0, top + 1, 1, upper - 2, P.topH);
    // Cuff.
    if (!bare) g.R(low, top + upper + 3, 3, 1, P.topD);
  }
  g.R(low, top + upper + 4, 3, 3, skin);
  if (!far) g.R(low + 2, top + upper + 4, 1, 3, P.skinD);
}
