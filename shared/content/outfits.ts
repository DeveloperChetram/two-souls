/**
 * Outfits a character can wear over the default clothes.
 *
 * `winter` is put on automatically on snowy outdoor maps; `night` is chosen at a
 * wardrobe. The chosen outfit travels in PLAYER_MOVE (`outfit`), so the partner
 * sees it too. To add one: add it here and give it a palette in
 * application/src/game/player.ts (OUTFIT_PALETTES).
 */
export const OUTFITS = [
  { id: 'winter', name: 'Winter coat' },
  { id: 'night', name: 'Cozy nightwear' },
] as const;

export type OutfitId = (typeof OUTFITS)[number]['id'];

const OUTFIT_IDS: ReadonlySet<string> = new Set(OUTFITS.map((o) => o.id));

export function isOutfitId(v: unknown): v is OutfitId {
  return typeof v === 'string' && OUTFIT_IDS.has(v);
}
