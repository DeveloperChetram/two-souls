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
  neighboursOf,
  sameSpace,
  spaceOf,
  areaOf,
  areaTiles,
  mapIdAt,
  type MapId,
  DAY_CYCLE_MS,
  MORNING_PHASE,
  OUTFITS,
  SNOWMAN_SITES,
  SNOWMAN_STEPS,
  coupleAnchors,
  dayPhase,
  isOutfitId,
  isSnowmanSite,
  morningOffset,
  type CoupleActionDef,
} from '../../../shared/content';

describe('shared content registry', () => {
  it('has unique ids in every list', () => {
    for (const list of [EMOTES, ACTIONS, COUPLE_ACTIONS, POSE_DEFS, [...OUTDOOR_ZONES, ...INTERIORS], COUPLE_QUESTS, WORLD_EVENTS]) {
      const ids = list.map((x: { id: string }) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('counts every place for the explore quest', () => {
    // Every map is one place, or one per zone.
    const expected = MAPS.reduce((n, m) => n + (m.zones?.length ?? 1), 0);
    expect(TOTAL_PLACES).toBe(expected);
    expect(OUTDOOR_ZONES.length + INTERIORS.length).toBeLessThan(TOTAL_PLACES);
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

  it('couple scenes, anchors and overlays are consistent', () => {
    const anchorKinds = new Set(['bed', 'bonfire', 'bench', 'table', 'hearth']);
    for (const a of COUPLE_ACTIONS as readonly CoupleActionDef[]) {
      for (const k of coupleAnchors(a)) expect(anchorKinds.has(k)).toBe(true);
      const steps = a.scene ?? [];
      let prev = 0;
      for (const step of steps) {
        expect(step.at).toBeGreaterThan(prev);
        expect(step.at).toBeLessThan(a.durationMs);
        prev = step.at;
        if (step.poses) {
          expect(isPose(step.poses.initiator)).toBe(true);
          expect(isPose(step.poses.partner)).toBe(true);
        }
      }
      // A morning action has a night and a morning in its scene
      if (a.morning) {
        expect(steps.some((s) => s.fade === 'night' || s.fade === 'black')).toBe(true);
        expect(steps.some((s) => s.fade === 'morning')).toBe(true);
      }
      if (a.overlay === 'quilt') expect(coupleAnchors(a)).toEqual(['bed']);
    }
    // The intimate night always needs both players to agree.
    for (const a of COUPLE_ACTIONS.filter((x) => x.category === 'intimate')) {
      expect(a.consent).toBe(true);
    }
  });

  it('jumps the clock to the next morning', () => {
    const now = 1_800_000_000_000;
    for (const offset of [0, 12345, DAY_CYCLE_MS * 0.5, DAY_CYCLE_MS * 0.93]) {
      const next = morningOffset(now, offset);
      expect(dayPhase(now, next)).toBeCloseTo(MORNING_PHASE, 5);
    }
  });

  it('outfits and snowman steps are well formed', () => {
    expect(new Set(OUTFITS.map((o) => o.id)).size).toBe(OUTFITS.length);
    for (const o of OUTFITS) expect(isOutfitId(o.id)).toBe(true);
    expect(isOutfitId('toString')).toBe(false);
    expect(SNOWMAN_STEPS.length).toBeGreaterThan(2);
    for (const s of SNOWMAN_SITES) expect(isSnowmanSite(s)).toBe(true);
    expect(isSnowmanSite('constructor')).toBe(false);
  });

  it('every quest stat is produced by an action or by built-in gameplay', () => {
    // snowmenBuilt: counted by the snowman handler when the last step is done.
    const builtIn = ['placesVisited', 'heartsFound', 'flowersTogether', 'initialsCarved', 'wishesMade', 'snowmenBuilt'];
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

  describe('regions', () => {
    type Conn = { to: string; side: 'north' | 'south' | 'east' | 'west'; span: readonly [number, number] };
    const opposite = { north: 'south', south: 'north', east: 'west', west: 'east' } as const;

    it('connect neighbouring maps edge to edge, both ways, over a span inside both maps', () => {
      for (const m of MAPS) {
        for (const c of (m.connections ?? []) as readonly Conn[]) {
          const n = MAP_BY_ID[c.to as MapId];
          expect(n).toBeDefined();
          // Open edges join outdoor maps (a region's maps, or e.g. the valley and the pass).
          expect(n.kind).toBe('outdoor');
          expect(m.kind).toBe('outdoor');
          const back = ((n.connections ?? []) as readonly Conn[]).find((b) => b.to === m.id);
          expect(back?.side).toBe(opposite[c.side]);
          const vertical = c.side === 'north' || c.side === 'south';
          // The maps touch along that side.
          if (c.side === 'south') expect(n.origin.y).toBe(m.origin.y + m.h);
          if (c.side === 'north') expect(m.origin.y).toBe(n.origin.y + n.h);
          if (c.side === 'east') expect(n.origin.x).toBe(m.origin.x + m.w);
          if (c.side === 'west') expect(m.origin.x).toBe(n.origin.x + n.w);
          // The span is inside both maps, and is the same world span seen from either side.
          const [a, b] = c.span;
          expect(a).toBeGreaterThanOrEqual(0);
          expect(b).toBeLessThanOrEqual(vertical ? m.w : m.h);
          const shift = vertical ? m.origin.x - n.origin.x : m.origin.y - n.origin.y;
          expect(back!.span).toEqual([a + shift, b + shift]);
        }
      }
    });

    it('join the valley and Himachal into one open world, and keep other maps their own', () => {
      // The valley walks into Himachal through the Snowline Pass: one space.
      expect(sameSpace('manali', 'solang')).toBe(true);
      expect(sameSpace('valley', 'snowline_pass')).toBe(true);
      expect(sameSpace('valley', 'old_manali')).toBe(true);
      expect(spaceOf('old_manali')).toBe('valley');
      // Houses, Himachal interiors and the beach (by boat) are not joined.
      expect(sameSpace('valley', 'cottage')).toBe(false);
      expect(sameSpace('valley', 'moonshell_beach')).toBe(false);
      expect(sameSpace('old_manali', 'cushion_cafe')).toBe(false);
      // Areas (minimap, explorer island) stay per region.
      expect(areaOf('palchan')).toBe('himachal');
      expect(areaOf('valley')).toBe('valley');
      const pass = MAP_BY_ID.snowline_pass;
      const old = MAP_BY_ID.old_manali;
      expect(areaTiles('palchan')).toEqual({ x: pass.origin.x, y: 0, w: pass.w + 64, h: old.origin.y + old.h });
      // The pass sits right of the valley, level with it.
      expect(pass.origin).toEqual({ x: MAP_BY_ID.valley.w, y: 0 });
      expect(neighboursOf('snowline_pass').map((m) => m.id).sort()).toEqual(['solang', 'valley']);
      // Walking east out of the valley along the main road lands on the pass, with no gap.
      const edgeX = MAP_BY_ID.valley.w * TILE_SIZE;
      const roadY = 30.5 * TILE_SIZE;
      expect(mapIdAt(edgeX - 1, roadY)).toBe('valley');
      expect(mapIdAt(edgeX, roadY)).toBe('snowline_pass');
      // Walking south across the Manali edge lands in Old Manali, with no gap.
      const edgeY = (MAP_BY_ID.manali.origin.y + MAP_BY_ID.manali.h) * TILE_SIZE;
      const x = (MAP_BY_ID.manali.origin.x + 13) * TILE_SIZE;
      expect(mapIdAt(x, edgeY - 1)).toBe('manali');
      expect(mapIdAt(x, edgeY)).toBe('old_manali');
    });

    it('never overlap two maps, and keep pinned places where saved games expect them', () => {
      for (const a of MAPS) {
        for (const b of MAPS) {
          if (a === b) continue;
          const apart =
            a.origin.x + a.w <= b.origin.x ||
            b.origin.x + b.w <= a.origin.x ||
            a.origin.y + a.h <= b.origin.y ||
            b.origin.y + b.h <= a.origin.y;
          expect(apart).toBe(true);
        }
      }
      expect(MAP_BY_ID.valley.origin).toEqual({ x: 0, y: 0 });
      expect(MAP_BY_ID.cottage.origin).toEqual({ x: 0, y: 64 });
      expect(MAP_BY_ID.moonshell_beach.origin).toEqual({ x: 0, y: 82 });
    });

    it('keep the world small enough for one ground canvas on mobile browsers', () => {
      // iOS Safari refuses canvases over 16.7 megapixels.
      expect(WORLD_TILES_W * TILE_SIZE * WORLD_TILES_H * TILE_SIZE).toBeLessThan(16_000_000);
    });
  });
});
