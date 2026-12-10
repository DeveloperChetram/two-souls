import type { MapLayout } from '../types';
import { MOONSHELL_BEACH } from './moonshell-beach';
import { VALLEY_DOCK } from './valley-dock';

/**
 * Data-driven map content, built after the valley's generator.
 * To add a map: declare it in shared/content/maps.ts, add its layout file here, and
 * connect it with a portal from an existing map (and an entry to arrive at).
 */
export const MAP_LAYOUTS: readonly MapLayout[] = [VALLEY_DOCK, MOONSHELL_BEACH];
