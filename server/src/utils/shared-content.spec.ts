import { TILE_SIZE } from '../../../shared/constants';
import {
  ACTIONS,
  COUPLE_ACTIONS,
  COUPLE_QUESTS,
  isPose,
  EMOTES,
  INTERIORS,
  OUTDOOR_ZONES,
  POSE_DEFS,
  TOTAL_PLACES,
  isPlaceId,
  MAP_BY_ID,
  MAPS,
  PLACES,
  placeAt,
  WORLD_TILES_H,
  WORLD_TILES_W,
  ACTION_BY_ID,
  activeWorldEvents,
  eventEndsAt,
  isWorldEventId,
  WORLD_EVENTS,
  WORLD_FX,
} from '../../../shared/content';

describe('shared content registry', () => {
  it('has unique ids in every list', () => {
    for (const list of [EMOTES, ACTIONS, COUPLE_ACTIONS, POSE_DEFS, [...OUTDOOR_ZONES, ...INTERIORS], COUPLE_QUESTS, WORLD_EVENTS]) {
      const ids = list.map((x: { id: string }) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('counts every place for the explore quest', () => {
    expect(TOTAL_PLACES).toBe(OUTDOOR_ZONES.length + INTERIORS.length + 1); // + the beach
    expect(COUPLE_QUESTS.find((q) => q.id === 'explore_world')?.target).toBe(TOTAL_PLACES);
  });

  it('resolves positions to zones, interiors and the fallback', () => {
    const at = (tx: number, ty: number) => placeAt(tx * TILE_SIZE, ty * TILE_SIZE).id;
    expect(at(50, 44)).toBe('pier');
    expect(at(40, 30)).toBe('square');
    expect(at(90, 2)).toBe('meadow');
    expect(at(1, 70)).toBe('cottage');
    expect(at(20, 70)).toBe('bakery');
    expect(at(40, 70)).toBe('library');
    // Between maps there is no place of its own: the valley's fallback is used.
    expect(at(95, 70)).toBe('meadow');
  });

  it('couple actions use known poses and sane values', () => {
    for (const a of COUPLE_ACTIONS) {
      expect(isPose(a.poses.initiator)).toBe(true);
      expect(isPose(a.poses.partner)).toBe(true);
      expect(a.durationMs).toBeGreaterThan(0);
      expect(a.maxPartnerDist).toBeGreaterThan(0);
      expect(a.text.request).toContain('{name}');
    }
  });

  it('every quest stat is produced by an action or by built-in gameplay', () => {
    const builtIn = ['placesVisited', 'heartsFound', 'flowersTogether', 'initialsCarved', 'wishesMade'];
    const produced = new Set<string>([
      ...builtIn,
      ...([...ACTIONS, ...COUPLE_ACTIONS] as ReadonlyArray<{ stat?: string }>)
        .map((a) => a.stat)
        .filter((stat): stat is string => Boolean(stat)),
    ]);
    for (const q of COUPLE_QUESTS) expect(produced).toContain(q.stat);
  });

  it('places every map inside the world without overlaps, keeping the original maps fixed', () => {
    const tiles = new Map<string, string>();
    for (const m of MAPS) {
      expect(m.origin.x).toBeGreaterThanOrEqual(0);
      expect(m.origin.x + m.w).toBeLessThanOrEqual(WORLD_TILES_W);
      expect(m.origin.y + m.h).toBeLessThanOrEqual(WORLD_TILES_H);
      for (let y = m.origin.y; y < m.origin.y + m.h; y++) {
        for (let x = m.origin.x; x < m.origin.x + m.w; x++) {
          const k = `${x},${y}`;
          expect(tiles.get(k)).toBeUndefined();
          tiles.set(k, m.id);
        }
      }
    }
    expect(MAP_BY_ID.valley.origin).toEqual({ x: 0, y: 0 });
    expect(MAP_BY_ID.cottage.origin).toEqual({ x: 0, y: 64 });
    expect(MAP_BY_ID.library.origin).toEqual({ x: 36, y: 64 });
  });

  it('turns maps into places: zones, or the map itself', () => {
    const beach = MAP_BY_ID.moonshell_beach;
    expect(placeAt((beach.origin.x + 3) * TILE_SIZE, (beach.origin.y + 3) * TILE_SIZE).id).toBe('moonshell_beach');
    expect(PLACES.map((p) => p.id)).toContain('moonshell_beach');
    expect(PLACES.map((p) => p.id)).not.toContain('valley');
    expect(isPlaceId('moonshell_beach')).toBe(true);
  });

  describe('world events', () => {
    const MIN = 60000;

    it('reference known effects, maps and actions, and event actions point back to them', () => {
      for (const e of WORLD_EVENTS as ReadonlyArray<(typeof WORLD_EVENTS)[number] & { maps?: readonly string[]; interaction?: { action: string } }>) {
        expect(WORLD_FX).toContain(e.fx);
        for (const m of e.maps ?? []) expect(MAP_BY_ID[m as keyof typeof MAP_BY_ID]).toBeDefined();
        if (e.interaction) {
          const action = ACTION_BY_ID[e.interaction.action as keyof typeof ACTION_BY_ID] as { event?: string };
          expect(action?.event).toBe(e.id);
        }
      }
      for (const a of ACTIONS as ReadonlyArray<{ event?: string }>) {
        if (a.event) expect(isWorldEventId(a.event)).toBe(true);
      }
    });

    it('computes cycles: active for the duration, then quiet until the next period', () => {
      const sched = { kind: 'cycle', everyMin: 45, durationMin: 6, offsetMin: 5 } as const;
      const start = Math.floor(Date.UTC(2026, 5, 1) / (45 * MIN)) * 45 * MIN + 5 * MIN;
      expect(eventEndsAt(sched, start)).toBe(start + 6 * MIN);
      expect(eventEndsAt(sched, start + 5 * MIN + 59999)).toBe(start + 6 * MIN);
      expect(eventEndsAt(sched, start + 6 * MIN)).toBeNull();
      expect(eventEndsAt(sched, start - 1)).toBeNull();
      expect(eventEndsAt(sched, start + 45 * MIN)).toBe(start + 51 * MIN);
    });

    it('computes seasons inclusively, including ones that wrap past New Year', () => {
      const snow = { kind: 'season', from: '12-01', to: '01-15' } as const;
      expect(eventEndsAt(snow, Date.UTC(2026, 11, 1))).toBe(Date.UTC(2027, 0, 16));
      expect(eventEndsAt(snow, Date.UTC(2027, 0, 15, 23, 59))).toBe(Date.UTC(2027, 0, 16));
      expect(eventEndsAt(snow, Date.UTC(2027, 0, 16))).toBeNull();
      expect(eventEndsAt(snow, Date.UTC(2026, 10, 30, 23, 59))).toBeNull();
      const lanterns = { kind: 'season', from: '02-10', to: '02-16' } as const;
      expect(eventEndsAt(lanterns, Date.UTC(2027, 1, 12))).toBe(Date.UTC(2027, 1, 17));
      expect(eventEndsAt(lanterns, Date.UTC(2027, 1, 9))).toBeNull();
      const ids = activeWorldEvents(Date.UTC(2027, 1, 12, 0, 1)).map((e) => e.id);
      expect(ids).toContain('lantern_festival');
      expect(ids).not.toContain('winter_snow');
    });
  });
});
