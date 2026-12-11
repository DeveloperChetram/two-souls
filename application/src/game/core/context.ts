import type { ActionId, QuiltTheme } from '@shared/content';
import type { PlayerRole } from '@shared/events';
import type { Player } from '../player';
import type { EventInteraction } from '../features/world-events';
import type { SnowPlay } from '../features/snow-play';
import type { BenchObj, CoupleSpot, FlowerKindKey, Portal } from '../world';

export interface LocalStats {
  picked: number;
  together: number;
  given: number;
  received: number;
  wishes: number;
  hearts: number;
}

/**
 * What gameplay features (game/features/*) may use from the engine.
 *
 * Features depend on this contract, not on GameEngine itself, so they stay small,
 * testable and independent. Add a member here only when several features need it.
 */
export interface GameContext {
  readonly me: Player | null;
  readonly partner: Player | null;
  readonly stats: LocalStats;
  readonly inventory: FlowerKindKey[];
  carved: { a: string; b: string } | null;
  holding: boolean;
  /** Snowball fights and snowmen (features/snow-play.ts). */
  readonly snow: SnowPlay;

  /** Partner is online and on the same map. */
  partnerHere(): boolean;
  /** Distance to the partner, Infinity when not here. */
  partnerDist(): number;
  /** Partner's name, or "your partner". */
  pname(): string;
  carveNames(): { a: string; b: string };

  /** Sends a PLAYER_ACTION (and counts its stat locally). */
  sendAction(data: { action: ActionId } & Record<string, unknown>): boolean;
  /** Speech bubble above the local player. */
  say(text: string): void;
  toast(text: string): void;
  /** Publishes a new UI snapshot. */
  emit(): void;
  /** Camera flash (photos). */
  flash(): void;

  standUp(): void;
  sitOn(b: BenchObj): void;
  /** Go through a portal (door, exit, boat...). */
  usePortal(portal: Portal): void;
  applyCouple(kind: 'hug' | 'kiss', mx: number, my: number, left: PlayerRole): void;
  danceFx(couple: boolean): void;
  foundHeart(id: number, mine: boolean): void;
  /** What a running world event lets the player do with E on their map, if anything. */
  eventInteraction(): EventInteraction | null;
  /** A couple action is running (seats and poses then belong to it). */
  coupleActive(): boolean;
  /** Sit or lie down alone at a spot: a bed, a café cushion, the fireside. */
  takeSeat(spot: CoupleSpot): void;
  /** Opens the café menu (features/cafe.ts). */
  openCafe(): void;
  /** Changes into nightwear, or back. */
  changeClothes(): void;
  /** Sets the homestay quilt; `by` = who changed it (null: quietly, e.g. on sync). */
  setQuilt(theme: QuiltTheme, by: 'me' | 'partner' | null): void;
  /** 'Fun' in bed: switch position (1-4), from us or from the partner. */
  setFunPos(pos: number, by: 'me' | 'partner'): void;
  readonly quilt: QuiltTheme;
}
