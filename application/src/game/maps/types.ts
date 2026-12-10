import type { MapId } from '@shared/content';
import type { Direction } from '@shared/events';

/** Map-local tile coordinates; fractions are fine (0.5 = middle of a tile). */
export type TilePoint = readonly [number, number];

/** Tile names usable in a layout legend. */
export type TileName =
  | 'grass'
  | 'path'
  | 'water'
  | 'bridge'
  | 'sand'
  | 'plaza'
  | 'hedge'
  | 'flowerbed'
  | 'floor'
  | 'wall'
  | 'void';

export interface LayoutObject {
  /** Sprite key: a sheet frame (`beach.palm`) or a built-in sprite (`tree.pine.0`, `rock`, `bush.1`...). */
  sprite: string;
  /** Where the sprite's anchor (usually the middle of its base) sits. */
  at: TilePoint;
  /**
   * Collision box in px relative to the anchor: [dx, dy, w, h]. `true` = a small box
   * around the base. Leave out for things you can walk past.
   */
  solid?: true | readonly [number, number, number, number];
  /** Drawn flat on the ground, under players (towels, rugs...). */
  ground?: boolean;
}

export interface LayoutSpot {
  at: TilePoint;
  label: string;
  /** Said when alone (or always, without `duo`). */
  say: string;
  /** Said when the partner stands close. */
  duo?: string;
  /** Reach in px (default 22). */
  r?: number;
}

export interface LayoutPortal {
  id: string;
  /** Where to stand to use it with E. */
  at: TilePoint;
  label: string;
  /** Destination entry, `mapId:entryId` (any map's `entries`). */
  to: `${MapId}:${string}`;
  /** Reach in px (default 18). */
  r?: number;
  /** Also triggers when walking into this tile rect [x, y, w, h] facing `dir`. */
  walk?: { rect: readonly [number, number, number, number]; dir: Direction };
  sfx?: string;
}

export interface LayoutEntry {
  at: TilePoint;
  dir: Direction;
}

/**
 * Everything that makes up (or is added to) a map, as data.
 * Coordinates are map-local tiles, so a layout never depends on where its map is placed.
 */
export interface MapLayout {
  map: MapId;
  /**
   * Ground tiles, one string per row, one character per tile, sized exactly like the
   * map (shared/content/maps.ts). Leave out to add things to a map built elsewhere.
   */
  tiles?: {
    legend: Readonly<Record<string, TileName>>;
    rows: readonly string[];
  };
  objects?: readonly LayoutObject[];
  benches?: readonly TilePoint[];
  lamps?: readonly TilePoint[];
  spots?: readonly LayoutSpot[];
  /** Named arrival points for portals (`<map>:<entry>`). */
  entries?: Readonly<Record<string, LayoutEntry>>;
  portals?: readonly LayoutPortal[];
}
