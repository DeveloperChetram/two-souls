import { TILE_SIZE } from '../constants';
import {
  DEFAULT_MAP_ID,
  type InteriorId,
  isHouseInterior,
  MAP_DEFS,
  MAP_BY_ID,
  mapAt,
  MAPS,
  VALLEY_ZONES,
  type ZoneDef,
} from './maps';

/**
 * Named places, used for zone banners, the "explore" quest and location keepsakes.
 *
 * Places come from the maps (shared/content/maps.ts): each zone of a map with zones,
 * otherwise the map itself. Adding a map adds its places automatically.
 */
export type { ZoneDef };

/** The valley's zones (kept for existing imports). */
export const OUTDOOR_ZONES = VALLEY_ZONES;

/** House interiors, in house order (house i leads to INTERIORS[i]). */
export const INTERIORS: ReadonlyArray<{ id: InteriorId; name: string }> = MAP_DEFS.filter(isHouseInterior).map(
  (m) => ({ id: m.id as InteriorId, name: m.name }),
);

export type OutdoorZoneId = (typeof VALLEY_ZONES)[number]['id'];
export type { InteriorId };
export type PlaceId = string;

export const PLACES: ReadonlyArray<{ id: PlaceId; name: string }> = MAPS.flatMap((m) =>
  m.zones ? m.zones.map((z) => ({ id: z.id, name: z.name })) : [{ id: m.id, name: m.name }],
);
export const TOTAL_PLACES = PLACES.length;

const PLACE_IDS: ReadonlySet<string> = new Set(PLACES.map((p) => p.id));
export function isPlaceId(v: unknown): v is PlaceId {
  return typeof v === 'string' && PLACE_IDS.has(v);
}

/** The named place at a world position (pixels). */
export function placeAt(x: number, y: number): { id: PlaceId; name: string } {
  const map = mapAt(x, y) ?? MAP_BY_ID[DEFAULT_MAP_ID];
  if (!map.zones?.length) return { id: map.id, name: map.name };
  const tx = x / TILE_SIZE - map.origin.x;
  const ty = y / TILE_SIZE - map.origin.y;
  for (const z of map.zones) {
    if (tx >= z.x && tx < z.x + z.w && ty >= z.y && ty < z.y + z.h) return z;
  }
  return map.zones[map.zones.length - 1];
}
