import type { OutfitId } from '@shared/content';
import type { PlayerRole, Pose } from '@shared/events';
import { drawChar } from '../player';
import { mk } from '../utils';

/**
 * The couple selfie as a photo: both faces close up, posing for the phone (a wink, a
 * peace sign, cheeks together), the scene behind softly blurred like a phone's portrait
 * mode, on a polaroid with both names, the place and the date.
 */

export interface SelfiePerson {
  role: PlayerRole;
  name: string;
  outfit: OutfitId | null;
  /** 'selfie' holds the phone (its arm reaches toward the camera), 'lean' poses beside. */
  pose: Pose;
}

export interface SelfieInput {
  /** The scene drawn without the players (renderer `portrait`), and the part behind them. */
  scene: HTMLCanvasElement;
  crop: { x: number; y: number; w: number; h: number };
  left: SelfiePerson;
  right: SelfiePerson;
  place: string;
  date: Date;
}

/** Photo area (landscape, like a phone held sideways for two) and polaroid border (px). */
const PW = 380;
const PH = 270;
const PAD = 12;
const CAP = 80;
/** Character scale in the photo: 14 px per world pixel (7 per art pixel), crisp. */
const S = 14;
/** World px between the two: cheek to cheek once their heads tilt in, both faces clear. */
const SEP = 12.5;
/** Framed from just above a winter hat's pom-pom down to the hips (world px above the feet). */
const CUT = 8.2;

export function composeSelfie(o: SelfieInput): HTMLCanvasElement {
  const W = PW + PAD * 2;
  const H = PH + PAD + CAP;
  return mk(W, H, (c) => {
    // Polaroid paper.
    c.fillStyle = '#fffaf3';
    c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(74,44,74,.08)';
    c.fillRect(PAD - 1, PAD - 1, PW + 2, PH + 2);

    c.save();
    c.beginPath();
    c.rect(PAD, PAD, PW, PH);
    c.clip();

    // The place behind them, out of focus.
    c.imageSmoothingEnabled = true;
    const { x, y, w, h } = o.crop;
    if (w > 0 && h > 0) {
      c.filter = 'blur(5px) saturate(1.1)';
      c.drawImage(o.scene, x, y, w, h, PAD - 12, PAD - 12, PW + 24, PH + 24);
      c.filter = 'none';
    } else {
      c.fillStyle = '#d9c7d8';
      c.fillRect(PAD, PAD, PW, PH);
    }
    c.fillStyle = 'rgba(255,255,255,.1)';
    c.fillRect(PAD, PAD, PW, PH);

    // The two of them, close up, faces to the camera.
    c.imageSmoothingEnabled = false;
    const feet = PAD + PH + CUT * S;
    c.translate(PAD + PW / 2, feet);
    c.scale(S, S);
    const taker = o.left.pose === 'selfie' ? o.left : o.right;
    const draw = (p: SelfiePerson, x: number, face: 'left' | 'right') =>
      drawChar(c, x, 0, p.role, { t: 1, pose: p.pose, poseT: 0.2, face, outfit: p.outfit, shadow: false, photo: true });
    // The one holding the phone first: the other one's shoulder is in front of their arm.
    const L = (): void => draw(o.left, -SEP / 2, 'right');
    const R = (): void => draw(o.right, SEP / 2, 'left');
    if (taker === o.left) {
      L();
      R();
    } else {
      R();
      L();
    }
    c.setTransform(1, 0, 0, 1, 0, 0);

    // A soft vignette, as from a phone camera.
    const g = c.createRadialGradient(PAD + PW / 2, PAD + PH * 0.45, PH * 0.35, PAD + PW / 2, PAD + PH / 2, PH * 0.85);
    g.addColorStop(0, 'rgba(40,20,45,0)');
    g.addColorStop(1, 'rgba(40,20,45,.28)');
    c.fillStyle = g;
    c.fillRect(PAD, PAD, PW, PH);

    // Little hearts, and a film-camera date stamp.
    heart(c, PAD + 26, PAD + 26, 9, '#ff7aa2');
    heart(c, PAD + 44, PAD + 16, 5, '#ffd1df');
    heart(c, PAD + PW - 28, PAD + 30, 7, '#ff9bbb');
    const d = o.date;
    const stamp = `'${String(d.getFullYear()).slice(2)}  ${d.getMonth() + 1}  ${d.getDate()}`;
    c.font = '700 15px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
    c.textAlign = 'right';
    c.textBaseline = 'alphabetic';
    c.fillStyle = 'rgba(255,140,40,.35)';
    c.fillText(stamp, PAD + PW - 13, PAD + PH - 11);
    c.fillStyle = '#ffa647';
    c.fillText(stamp, PAD + PW - 14, PAD + PH - 12);
    c.restore();

    // Caption on the polaroid.
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#4a2c4a';
    c.font = '800 21px ui-rounded, "SF Pro Rounded", "Nunito", "Segoe UI", system-ui, sans-serif';
    c.fillText(`${o.left.name} ♥ ${o.right.name}`, W / 2, PAD + PH + CAP * 0.4);
    c.fillStyle = '#7a5a78';
    c.font = '600 12px ui-rounded, "SF Pro Rounded", "Nunito", "Segoe UI", system-ui, sans-serif';
    const when = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    c.fillText(`${o.place ? `${o.place} · ` : ''}${when}`, W / 2, PAD + PH + CAP * 0.72);
  });
}

/** A heart, centred on (x, y), `r` across half its width. */
function heart(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string): void {
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x, y + r);
  c.bezierCurveTo(x - r * 1.6, y - r * 0.1, x - r * 0.9, y - r * 1.4, x, y - r * 0.45);
  c.bezierCurveTo(x + r * 0.9, y - r * 1.4, x + r * 1.6, y - r * 0.1, x, y + r);
  c.fill();
}
