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
] as const satisfies readonly PoseDef[];

export type Pose = (typeof POSE_DEFS)[number]['id'];

const POSE_IDS: ReadonlySet<string> = new Set(POSE_DEFS.map((p) => p.id));
const DIRECTION_IDS: ReadonlySet<string> = new Set(DIRECTIONS);

const poseIdsWhere = (pred: (p: PoseDef) => boolean | undefined): ReadonlySet<string> =>
  new Set((POSE_DEFS as readonly PoseDef[]).filter(pred).map((p) => p.id));

export const FRONT_FACING_POSES: ReadonlySet<string> = poseIdsWhere((p) => p.facesFront);
export const PARTNER_FACING_POSES: ReadonlySet<string> = poseIdsWhere((p) => p.facesPartner);
export const EYES_CLOSED_POSES: ReadonlySet<string> = poseIdsWhere((p) => p.eyesClosed);

export function isPose(v: unknown): v is Pose {
  return typeof v === 'string' && POSE_IDS.has(v);
}

export function isDirection(v: unknown): v is Direction {
  return typeof v === 'string' && DIRECTION_IDS.has(v);
}
