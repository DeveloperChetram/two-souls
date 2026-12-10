import { HEART_COLS } from '../config';
import { addFx, burst } from '../effects';
import type { Player } from '../player';
import { Sound } from '../sound';
import { rand } from '../utils';
import { World } from '../world';
import type { GameContext } from '../core/context';

/** Shared world effects used by both local interactions and partner actions. */

export function skipStone(me: Player | null, x: number, y: number, hops: number): void {
  Sound.sfx('plop');
  const dirLeft = me && me.dir === 'left';
  const dirUp = me && me.dir === 'up';
  for (let i = 0; i < hops; i++) {
    setTimeout(() => {
      addFx({
        type: 'ripple',
        x: x + i * 7 * (dirLeft ? -1 : 1),
        y: y + (dirUp ? -i * 4 : 0),
        life: 1.1,
      });
    }, i * 140);
  }
}

export function wishFx(): void {
  const f = World.fountain;
  if (!f) return;
  Sound.sfx('wish');
  burst(f.x, f.y - 30, 'spark', 10, ['#fff', '#fff1a8', '#ffd1dc'], 26, 40);
  burst(f.x, f.y - 20, 'coin', 1, ['#f5c542'], 4, 50);
}

/** A wish on a shooting star, above the player. */
export function starWishFx(p: Player): void {
  Sound.sfx('wish');
  burst(p.x, p.y - 36, 'spark', 14, ['#fff', '#fff4c2', '#cfe3ff'], 30, 55);
}

/** A lantern released by the player: floats up from their hands. */
export function lanternFx(p: Player): void {
  Sound.sfx('chime');
  burst(p.x, p.y - 20, 'spark', 8, ['#ffcf6b', '#ffb347', '#fff1a8'], 10, 60);
  addFx({ type: 'p', kind: 'lantern', x: p.x, y: p.y - 22, vx: rand(-3, 3), vy: -16, g: 0, life: 4 });
}

export function playPiano(p: Player): void {
  Sound.sfx('piano');
  for (let i = 0; i < 8; i++) {
    setTimeout(() => {
      burst(p.x + rand(-10, 10), p.y - 30, 'note', 1, ['#b49bff', '#ff7aa2', '#7fa7d9'], 10, 30);
    }, i * 220);
  }
}

export function bouquetMilestone(ctx: GameContext): void {
  const n = ctx.stats.together;
  if ([5, 10, 20].includes(n)) {
    ctx.toast(`Together you have gathered ${n} flowers 💐`);
  }
}

export { HEART_COLS };
