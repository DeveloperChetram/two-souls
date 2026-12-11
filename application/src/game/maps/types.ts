import type { CoupleAnchor, MapId, SnowmanSiteId } from '@shared/content';
import type { Direction } from '@shared/events';
import type { MarkerIcon } from '../world';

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
  | 'void'
  // winter
  | 'snow'
  | 'snowpath'
  | 'ice'
  | 'river'
  | 'cobble'
  | 'cliff'
  | 'deepsnow'
  | 'woodwall'
  | 'woodfloor';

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
  /** Glows at night (bonfires, lanterns): `dy` px above the anchor, size `s` (default 1). */
  light?: { dy: number; s?: number };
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

/** A point of interest for the map explorer (cafés, viewpoints, bridges...). */
export interface LayoutMarker {
  at: TilePoint;
  icon: MarkerIcon;
  name: string;
}

/**
 * A spot for couple actions (a bed, a hearth, a café table...). Benches and
 * `hp.bonfire` objects become spots automatically.
 */
export interface LayoutCoupleSpot {
  kind: CoupleAnchor;
  at: TilePoint;
}

/** A patch of snow where the couple can build a snowman together. */
export interface LayoutSnowman {
  id: SnowmanSiteId;
  at: TilePoint;
}

/** Something to use with E that runs game code: the café counter, a wardrobe, the quilt chest. */
export interface LayoutUse {
  kind: 'cafe' | 'wardrobe' | 'decor';
  at: TilePoint;
  label: string;
  /** Reach in px (default 22). */
  r?: number;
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
  /**
   * For a layout that adds to a map built elsewhere (the valley): tile rects [x, y, w, h]
   * cleared of the trees, rocks and bushes already there, then `paint`ed.
   * Used to cut a road through, e.g. the Rose Garden gate onto the Snowline Pass.
   */
  clear?: ReadonlyArray<readonly [number, number, number, number]>;
  paint?: ReadonlyArray<{ rect: readonly [number, number, number, number]; tile: TileName }>;
  objects?: readonly LayoutObject[];
  benches?: readonly TilePoint[];
  lamps?: readonly TilePoint[];
  spots?: readonly LayoutSpot[];
  /** Named arrival points for portals (`<map>:<entry>`). */
  entries?: Readonly<Record<string, LayoutEntry>>;
  portals?: readonly LayoutPortal[];
  markers?: readonly LayoutMarker[];
  coupleSpots?: readonly LayoutCoupleSpot[];
  snowmen?: readonly LayoutSnowman[];
  uses?: readonly LayoutUse[];
}
