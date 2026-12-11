import { type ActionId, FLOWER_KINDS, isFlowerKind, isQuiltTheme } from '@shared/content';
import { cafeItem, isCafeItem } from './cafe';
import { CONFIG, HEART_COLS, PETAL_COLS } from '../config';
import type { GameContext } from '../core/context';
import { addFx, burst, projectile } from '../effects';
import type { Player } from '../player';
import { Sound } from '../sound';
import { clamp, isNum, now } from '../utils';
import { type FlowerKindKey, World } from '../world';
import { bouquetMilestone, lanternFx, playPiano, starWishFx, wishFx } from './world-fx';

export interface PartnerActionCtx {
  d: Record<string, unknown>;
  /** The partner who performed the action. */
  P: Player;
  me: Player;
  /** Partner is on the same map. */
  here: boolean;
}

export type PartnerActionHandler = (a: PartnerActionCtx) => void;

function onCoupleAction(game: GameContext, kind: 'hug' | 'kiss', { d, P, me, here }: PartnerActionCtx): void {
  if (!isNum(d.mx) || !isNum(d.my) || (d.left !== 'male' && d.left !== 'female')) return;
  if (here && Math.hypot(d.mx - me.x, d.my - me.y) < 80) {
    game.applyCouple(kind, d.mx, d.my, d.left);
  } else {
    P.setPose(kind, kind === 'hug' ? 2800 : 2000, d.left === P.role ? 'right' : 'left');
  }
  if (here) game.toast(kind === 'hug' ? `${P.name} hugs you 🫂` : `${P.name} kisses you 😘`);
}

/**
 * What this client does when the partner performs an action.
 * One entry per action in shared/content/actions.ts; the Record type enforces that.
 */
export function createPartnerActionHandlers(game: GameContext): Record<ActionId, PartnerActionHandler> {
  return {
    hug: (a) => onCoupleAction(game, 'hug', a),
    kiss: (a) => onCoupleAction(game, 'kiss', a),

    blowkiss: ({ P, me, here }) => {
      if (!here) return;
      projectile(P, me, 'kiss', () => {
        burst(me.x, me.y - 24, 'heart', 6, HEART_COLS);
        game.toast(`${P.name} blew you a kiss 😘`);
      });
      Sound.sfx('kiss');
    },

    hands: ({ d, P, here }) => {
      game.holding = Boolean(d.on) && here;
      if (d.on && here) {
        game.toast(`${P.name} takes your hand 🤝`);
        Sound.sfx('kiss');
      }
      game.emit();
    },

    dance: ({ d, P, me, here }) => {
      P.setPose('dance', 6000);
      if (d.couple && here && game.partnerDist() < CONFIG.NEAR_FAR + 30 && !me.moving) {
        if (me.pose === 'sit') game.standUp();
        me.setPose('dance', 6000);
      }
      if (here) game.danceFx(Boolean(d.couple));
    },

    rose: ({ d, P, me, here }) => {
      const kind: FlowerKindKey = isFlowerKind(d.kind) ? d.kind : 'rose';
      game.stats.received++;
      const land = () => {
        burst(me.x, me.y - 22, 'petal', 12, PETAL_COLS, 26, 30);
        game.toast(`${P.name} gave you a ${FLOWER_KINDS[kind].name} ${FLOWER_KINDS[kind].icon}`);
        Sound.sfx('chime');
      };
      if (here) projectile(P, me, kind, land);
      else land();
      game.emit();
    },

    hop: ({ P }) => {
      P.vz = 150;
    },

    heart: ({ d }) => {
      if (isNum(d.id)) game.foundHeart((d.id as number) | 0, false);
    },

    pick: ({ d, here }) => {
      const f = World.flowers[(d.id as number) | 0];
      if (!f || f.picked) return;
      f.picked = true;
      f.regrowAt = now() + 120000;
      game.stats.together++;
      if (here) burst(f.x, f.y - 8, 'petal', 6, PETAL_COLS);
      bouquetMilestone(game);
      game.emit();
    },

    carve: ({ P }) => {
      if (game.carved) return;
      game.carved = game.carveNames();
      game.toast(`${P.name} carved “${game.carved.a} ♥ ${game.carved.b}” into the Love Tree 💕`);
      Sound.sfx('heart');
      game.emit();
    },

    skip: ({ d, here }) => {
      if (!isNum(d.x) || !isNum(d.y) || !here) return;
      const hops = clamp((d.hops as number) | 0, 1, 6);
      Sound.sfx('plop');
      for (let i = 0; i < hops; i++) {
        setTimeout(() => {
          addFx({ type: 'ripple', x: (d.x as number) + i * 7, y: d.y as number, life: 1.1 });
        }, i * 140);
      }
    },

    wish: ({ P, here }) => {
      if (here) wishFx();
      game.stats.wishes++;
      game.toast(`${P.name} made a wish at the fountain ✨`);
      game.emit();
    },

    piano: ({ P, here }) => {
      if (here) playPiano(P);
    },

    star_wish: ({ P, here }) => {
      if (here) starWishFx(P);
      game.toast(`${P.name} made a wish on a shooting star 🌠`);
    },

    lantern: ({ P, here }) => {
      if (here) lanternFx(P);
      game.toast(`${P.name} released a lantern 🏮`);
    },

    snowball: ({ d, here }) => game.snow.onPartnerThrow(d, here),

    snowball_hit: () => game.snow.onPartnerHit(),

    snowman: ({ d }) => game.snow.onPartnerStep(d, World.snowmanSites),

    order: ({ d, P, here }) => {
      if (!isCafeItem(d.item)) return;
      P.held = d.item;
      const it = cafeItem(d.item);
      if (here) game.toast(`${P.name} ordered ${it.name} ${it.icon}`);
    },

    decor: ({ d }) => {
      if (isQuiltTheme(d.theme)) game.setQuilt(d.theme, 'partner');
    },

    funpos: ({ d }) => {
      if (isNum(d.pos)) game.setFunPos(d.pos, 'partner');
    },

    photo: ({ P, here }) => {
      game.toast(`${P.name} took a photo of you two 📸`);
      if (here) {
        game.flash();
      }
    },
  };
}
