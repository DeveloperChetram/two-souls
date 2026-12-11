import type { MapLayout } from '../types';
import { HIMACHAL_CAFE } from './himachal-cafe';
import { HIMACHAL_HOMESTAY } from './himachal-homestay';
import { HIMACHAL_MANALI } from './himachal-manali';
import { HIMACHAL_OLD_MANALI } from './himachal-old-manali';
import { HIMACHAL_PALCHAN } from './himachal-palchan';
import { HIMACHAL_PASS } from './himachal-pass';
import { HIMACHAL_SOLANG } from './himachal-solang';
import { MOONSHELL_BEACH } from './moonshell-beach';
import { VALLEY_BUS } from './valley-bus';
import { VALLEY_DOCK } from './valley-dock';
import { VALLEY_EAST_GATE } from './valley-east-gate';

/**
 * Data-driven map content, built after the valley's generator.
 * To add a map: declare it in shared/content/maps.ts, add its layout file here, and
 * either connect it with a portal from an existing map (and an entry to arrive at),
 * or join it edge to edge to a map next to it (`connections`): an open edge you walk across.
 */
export const MAP_LAYOUTS: readonly MapLayout[] = [
  VALLEY_DOCK,
  VALLEY_BUS,
  VALLEY_EAST_GATE,
  MOONSHELL_BEACH,
  HIMACHAL_PASS,
  HIMACHAL_SOLANG,
  HIMACHAL_PALCHAN,
  HIMACHAL_MANALI,
  HIMACHAL_OLD_MANALI,
  HIMACHAL_CAFE,
  HIMACHAL_HOMESTAY,
];
