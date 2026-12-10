/**
 * Collectible / giftable flower kinds.
 * To add one: add an entry here. Flowers in the world cycle through these kinds.
 */
export interface FlowerDef {
  name: string;
  icon: string;
  /** Petal colour. */
  color: string;
  /** Centre / shade colour. */
  shade: string;
}

export const FLOWER_KINDS = {
  rose: { name: 'rose', icon: '🌹', color: '#e8455f', shade: '#b8304a' },
  tulip: { name: 'tulip', icon: '🌷', color: '#ff8fb8', shade: '#e0679a' },
  daisy: { name: 'daisy', icon: '🌼', color: '#ffffff', shade: '#ffd45a' },
  lavender: { name: 'lavender sprig', icon: '💜', color: '#b49bff', shade: '#8f74e8' },
} as const satisfies Record<string, FlowerDef>;

export type FlowerKind = keyof typeof FLOWER_KINDS;

export const FLOWER_KIND_IDS = Object.keys(FLOWER_KINDS) as FlowerKind[];

export function isFlowerKind(v: unknown): v is FlowerKind {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(FLOWER_KINDS, v);
}
