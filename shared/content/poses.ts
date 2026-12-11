/**
 * Character poses and facing directions.
 *
 * To add a pose: add an entry here, then teach `drawChar` (application/src/game/player.ts)
 * how to draw it. Server validation picks it up automatically.
 */

export const DIRECTIONS = ['up', 'down', 'left', 'right'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export interface PoseDef {
  id: string;
  /** Character always faces the camera while in this pose. */
  facesFront: boolean;
  /**
   * Couple pose: the character faces its partner (side view) using the
   * `face` direction set when the pose starts.
   */
  facesPartner?: boolean;
  /** Eyes are drawn closed while in this pose. */
  eyesClosed?: boolean;
  /** Character faces away from the camera (e.g. towards a fire). */
  facesAway?: boolean;
  /** The walk cycle keeps playing in this pose (carrying someone). */
  walks?: boolean;
  /** Lying down (in bed, in the snow): drawn flat, without the standing shadow. */
  lies?: boolean;
}

export const POSE_DEFS = [
  { id: 'sit', facesFront: true },
  { id: 'dance', facesFront: true },
  { id: 'wave', facesFront: true },
  { id: 'cry', facesFront: true, eyesClosed: true },
  { id: 'laugh', facesFront: true, eyesClosed: true },
  { id: 'hug', facesFront: false, facesPartner: true, eyesClosed: true },
  { id: 'kiss', facesFront: false, facesPartner: true, eyesClosed: true },
  // Couple-action poses (see shared/content/couple-actions.ts)
  { id: 'cuddle', facesFront: false, facesPartner: true, eyesClosed: true },
  { id: 'nuzzle', facesFront: false, facesPartner: true, eyesClosed: true },
  { id: 'slowdance', facesFront: false, facesPartner: true },
  // Winter and cozy poses (Himachal)
  { id: 'warmhands', facesFront: false, facesAway: true },
  { id: 'blanket', facesFront: true },
  { id: 'selfie', facesFront: true },
  { id: 'lean', facesFront: true },
  { id: 'angel', facesFront: true, lies: true, eyesClosed: true },
  { id: 'carry', facesFront: false, walks: true },
  { id: 'ride', facesFront: false },
  { id: 'liftcarry', facesFront: false, walks: true },
  // Carried in arms: sitting across them, drawn sideways (couple-scene.ts picks the side).
  { id: 'cradled', facesFront: false, eyesClosed: true },
  { id: 'throw', facesFront: false },
  { id: 'shiver', facesFront: true, eyesClosed: true },
  { id: 'cafesit', facesFront: false, facesPartner: true },
  { id: 'sleep', facesFront: true, lies: true, eyesClosed: true },
  { id: 'bedcuddle', facesFront: false, facesPartner: true, lies: true, eyesClosed: true },
  { id: 'awake', facesFront: true, lies: true },
  // In bed together, rocking under the quilt ('Fun'); drawn turned toward the partner.
  { id: 'bedfun', facesFront: false, facesPartner: true, lies: true, eyesClosed: true },
] as const satisfies readonly PoseDef[];

export type Pose = (typeof POSE_DEFS)[number]['id'];

const POSE_IDS: ReadonlySet<string> = new Set(POSE_DEFS.map((p) => p.id));
const DIRECTION_IDS: ReadonlySet<string> = new Set(DIRECTIONS);

const poseIdsWhere = (pred: (p: PoseDef) => boolean | undefined): ReadonlySet<string> =>
  new Set((POSE_DEFS as readonly PoseDef[]).filter(pred).map((p) => p.id));

export const FRONT_FACING_POSES: ReadonlySet<string> = poseIdsWhere((p) => p.facesFront);
export const PARTNER_FACING_POSES: ReadonlySet<string> = poseIdsWhere((p) => p.facesPartner);
export const EYES_CLOSED_POSES: ReadonlySet<string> = poseIdsWhere((p) => p.eyesClosed);
export const AWAY_FACING_POSES: ReadonlySet<string> = poseIdsWhere((p) => p.facesAway);
export const WALKING_POSES: ReadonlySet<string> = poseIdsWhere((p) => p.walks);
export const LYING_POSES: ReadonlySet<string> = poseIdsWhere((p) => p.lies);

export function isPose(v: unknown): v is Pose {
  return typeof v === 'string' && POSE_IDS.has(v);
}

export function isDirection(v: unknown): v is Direction {
  return typeof v === 'string' && DIRECTION_IDS.has(v);
}
