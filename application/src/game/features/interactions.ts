import { type ActionId, MAP_BY_ID, mapIdAt, QUILT_THEMES } from '@shared/content';
import type { Direction } from '@shared/events';
import { HEART_COLS, PETAL_COLS, POEMS, TREE_LINES } from '../config';
import type { GameContext } from '../core/context';
import { burst } from '../effects';
import { Sound } from '../sound';
import { now, pick } from '../utils';
import {
  type BenchObj,
  FLOWER_KINDS,
  type Interactable,
  interactablesNear,
  rectDist,
  T,
  tAt,
  TS,
  World,
} from '../world';
import { bouquetMilestone, lanternFx, playPiano, skipStone, starWishFx, wishFx } from './world-fx';

/**
 * Things the player can use with E. One handler per interactable type: to add a
 * new kind of interactable, add its type to `Interactable` (world.ts), place it in
 * the world, and add a handler here (the Record type enforces that).
 */
type InteractionHandler = (ctx: GameContext, it: Interactable, duo: boolean) => void;

/** A little longer than the server's `cooldownMs` for event actions (actions.ts), so presses are never dropped silently. */
const EVENT_COOLDOWN_MS = 4000;
const lastEventUse = new Map<string, number>();
/** Local feedback for event actions; actions without an entry just send. */
const EVENT_FX: Partial<Record<ActionId, (p: NonNullable<GameContext['me']>) => void>> = {
  star_wish: starWishFx,
  lantern: lanternFx,
};
const EVENT_TOASTS: Partial<Record<ActionId, string>> = {
  star_wish: 'You made a wish on a shooting star 🌠',
  lantern: 'Your lantern floats up into the sky 🏮',
};

const HANDLERS: Record<Interactable['type'], InteractionHandler> = {
  bench: (ctx, it) => {
    if (it.bench) sitOn(ctx, it.bench);
  },

  portal: (ctx, it) => {
    if (it.portal) ctx.usePortal(it.portal);
  },

  // Offered anywhere on a map while a world event with an `interaction` runs.
  event: (ctx, it) => {
    const ev = it.event;
    const me = ctx.me;
    if (!ev || !me) return;
    if (now() - (lastEventUse.get(ev.action) ?? 0) < EVENT_COOLDOWN_MS) return;
    lastEventUse.set(ev.action, now());
    ctx.sendAction({ action: ev.action });
    EVENT_FX[ev.action]?.(me);
    ctx.toast(EVENT_TOASTS[ev.action] ?? '✨');
  },

  flower: (ctx, it) => {
    const f = it.f;
    if (!f || f.picked) return;
    f.picked = true;
    f.regrowAt = now() + 120000;
    ctx.inventory.push(f.kind);
    ctx.stats.picked++;
    ctx.stats.together++;
    ctx.sendAction({ action: 'pick', id: f.id, kind: f.kind });
    burst(f.x, f.y - 8, 'petal', 8, PETAL_COLS);
    Sound.sfx('pop');
    ctx.toast(
      `Picked a ${FLOWER_KINDS[f.kind].name} ${FLOWER_KINDS[f.kind].icon}: ${ctx.inventory.length} in your bouquet`,
    );
    bouquetMilestone(ctx);
    ctx.emit();
  },

  tree: (ctx, it) => {
    if (!it.t) return;
    ctx.say(pick(TREE_LINES));
    burst(it.t.x, it.t.y - 34, 'petal', 5, it.t.kind === 'sakura' ? PETAL_COLS : ['#93cc8b', '#76b77b'], 18, 4);
  },

  water: (ctx, it, duo) => {
    const hops = 1 + Math.floor(Math.random() * 6);
    ctx.say(duo ? 'The water mirrors you both 💞' : `You skip a stone: ${hops} hop${hops > 1 ? 's' : ''}! 🪨`);
    skipStone(ctx.me, it.x, it.y - 6, hops);
    ctx.sendAction({ action: 'skip', x: Math.round(it.x), y: Math.round(it.y - 6), hops });
  },

  wish: (ctx) => {
    ctx.say(
      pick([
        'You toss a coin and wish for forever 💫',
        'You wish for many more days like this ✨',
        'You make a secret wish… 🤫💗',
      ]),
    );
    ctx.stats.wishes++;
    wishFx();
    ctx.sendAction({ action: 'wish' });
    ctx.emit();
  },

  carve: (ctx) => {
    if (ctx.carved) {
      ctx.say(`“${ctx.carved.a} ♥ ${ctx.carved.b}”, carved here forever 💕`);
      return;
    }
    if (!ctx.partner) {
      ctx.say('Wait for your partner, then carve your initials together 💕');
      return;
    }
    ctx.carved = ctx.carveNames();
    ctx.sendAction({ action: 'carve' });
    if (World.loveTree) {
      burst(World.loveTree.x, World.loveTree.y - 20, 'bigheart', 8, HEART_COLS, 30, 50);
    }
    Sound.sfx('heart');
    ctx.toast(`You carved “${ctx.carved.a} ♥ ${ctx.carved.b}” into the Love Tree 💕`);
    ctx.emit();
  },

  seat: (ctx, it) => {
    if (it.spot && !ctx.coupleActive()) ctx.takeSeat(it.spot);
  },

  snowman: (ctx, it) => {
    if (it.site) ctx.snow.use(it.site);
  },

  cafe: (ctx) => ctx.openCafe(),

  wardrobe: (ctx) => ctx.changeClothes(),

  decor: (ctx) => {
    const i = QUILT_THEMES.indexOf(ctx.quilt);
    ctx.setQuilt(QUILT_THEMES[(i + 1) % QUILT_THEMES.length], 'me');
  },

  spot: (ctx, it, duo) => {
    if (it.piano && ctx.me) {
      playPiano(ctx.me);
      ctx.sendAction({ action: 'piano' });
      ctx.say('You play a tender little melody 🎹');
    } else {
      ctx.say(it.poem ? pick(POEMS) : (duo && it.duo) || it.say || '');
    }
  },
};

/** Uses an interactable (the player pressed E next to it). */
export function useInteractable(ctx: GameContext, it: Interactable): void {
  const duo = ctx.partnerHere() && ctx.partnerDist() < 60;
  HANDLERS[it.type](ctx, it, duo);
}

/** The closest thing the local player can use right now, if any. */
export function nearestInteractable(ctx: GameContext): Interactable | null {
  const p = ctx.me;
  if (!p) return null;
  const mapId = p.mapId;
  let best: Interactable | null = null;
  let bd = Infinity;
  const consider = (it: Interactable, d: number, r: number) => {
    if (d < r && d < bd) {
      bd = d;
      best = it;
    }
  };
  for (const it of interactablesNear(p.x, p.y)) {
    if (mapIdAt(it.x, it.y) !== mapId) continue;
    if (it.maxAbove !== undefined && p.y < it.y - it.maxAbove) continue;
    consider(it, it.zone ? rectDist(it.zone, p.x, p.y) : Math.hypot(it.x - p.x, it.y - p.y), it.r || 20);
  }
  if (MAP_BY_ID[mapId].kind === 'outdoor') {
    for (const f of World.flowers) {
      if (!f.picked) {
        consider(
          { type: 'flower', f, x: f.x, y: f.y, h: 18, label: 'Pick the ' + FLOWER_KINDS[f.kind].name },
          Math.hypot(f.x - p.x, f.y - p.y) * 0.8,
          16,
        );
      }
    }
    for (const t of World.trees) {
      if (Math.abs(t.x - p.x) > 14) continue;
      const dy = p.y - t.y;
      if (dy > -3 && dy < 16) {
        consider(
          { type: 'tree', t, x: t.x, y: t.y, h: 40, label: 'Look up at the tree' },
          Math.abs(t.x - p.x) + Math.abs(dy) * 0.5 + 4,
          18,
        );
      }
    }
    if (!best) {
      const vMap: Record<Direction, [number, number]> = {
        up: [0, -1],
        down: [0, 1],
        left: [-1, 0],
        right: [1, 0],
      };
      const v = vMap[p.dir];
      const wx = p.x + v[0] * 14;
      const wy = p.y - 3 + v[1] * 12;
      if (tAt(Math.floor(wx / TS), Math.floor(wy / TS)) === T.WATER) {
        best = { type: 'water', x: wx, y: wy + 6, h: 16, label: 'Skip a stone' };
      }
    }
  }
  if (!best) {
    const ev = ctx.eventInteraction();
    if (ev) best = { type: 'event', x: p.x, y: p.y, h: 30, label: ev.label, event: ev };
  }
  const found = best as Interactable | null;
  if (found && found.type === 'bench' && p.pose === 'sit') return { ...found, label: 'Stand up' };
  if (found && found.type === 'snowman' && found.site) return { ...found, label: ctx.snow.label(found.site) };
  if (found && found.type === 'wardrobe' && p.outfit === 'night') return { ...found, label: 'Change back into day clothes' };
  if (found && found.type === 'carve' && ctx.carved) return { ...found, label: 'Look at your initials' };
  return found;
}

/** Sits the local player on a bench, next to the partner when they already sit there. */
export function sitOn(ctx: GameContext, b: BenchObj): void {
  const p = ctx.me;
  const P = ctx.partner;
  if (!p) return;
  let seat = b.seats[0];
  if (
    ctx.partnerHere() &&
    P &&
    P.pose === 'sit' &&
    Math.abs(P.y - (b.y - 1)) < 3 &&
    Math.abs(P.x - b.seats[0]) < 4
  ) {
    seat = b.seats[1];
  } else if (Math.abs(p.x - b.seats[1]) < Math.abs(p.x - b.seats[0])) {
    seat = b.seats[1];
  }
  p.tween = null;
  p.x = seat;
  p.y = b.y - 1;
  p.dir = 'down';
  p.setPose('sit', 0);
  p.sitBench = b;
  Sound.sfx('pop');
}
