import { HIDDEN_HEART_COUNT } from '../constants';
import { TOTAL_PLACES } from './places';

/**
 * Couple quests.
 *
 * Each quest tracks one stat: its progress is the latest value of that stat,
 * reported through the server's game event bus (`stat.changed`). To add a quest
 * that counts an action, give the action a `stat` (actions.ts / couple-actions.ts)
 * and add a quest here with the same `stat`. No server or client code is needed;
 * existing rooms pick up new quests automatically.
 */
export interface QuestDefinition {
  id: string;
  title: string;
  description: string;
  target: number;
  /** Stat whose value is this quest's progress. */
  stat: string;
}

export const COUPLE_QUESTS: QuestDefinition[] = [
  {
    id: 'explore_world',
    title: 'Hand in Hand Explorers',
    description: `Discover all ${TOTAL_PLACES} places across the world & interiors`,
    target: TOTAL_PLACES,
    stat: 'placesVisited',
  },
  {
    id: 'find_hearts',
    title: 'Hidden Hearts',
    description: `Find all ${HIDDEN_HEART_COUNT} hidden hearts tucked across the world`,
    target: HIDDEN_HEART_COUNT,
    stat: 'heartsFound',
  },
  {
    id: 'gather_bouquet',
    title: 'Bouquet Makers',
    description: 'Gather 10 flowers together',
    target: 10,
    stat: 'flowersTogether',
  },
  {
    id: 'carve_initials',
    title: 'Love Tree Promise',
    description: 'Carve your initials together at Sakura Hill',
    target: 1,
    stat: 'initialsCarved',
  },
  {
    id: 'fountain_wish',
    title: 'Fountain Wishes',
    description: 'Toss a coin & make a wish at Town Square',
    target: 1,
    stat: 'wishesMade',
  },
  {
    id: 'cozy_cuddles',
    title: 'Cozy Together',
    description: 'Cuddle up with each other 5 times',
    target: 5,
    stat: 'cuddlesCount',
  },
  {
    id: 'first_slow_dance',
    title: 'Our First Slow Dance',
    description: 'Share a slow dance together',
    target: 1,
    stat: 'slowDancesCount',
  },
  {
    id: 'wish_upon_star',
    title: 'Wish Upon a Star',
    description: 'Make 3 wishes on shooting stars (they fall every 45 minutes)',
    target: 3,
    stat: 'starWishes',
  },
  {
    id: 'lantern_night',
    title: 'Lantern Night',
    description: 'Release a lantern during the Lantern Festival (Feb 10–16)',
    target: 1,
    stat: 'lanternsReleased',
  },
];

export const QUEST_BY_ID: Readonly<Record<string, QuestDefinition>> = Object.fromEntries(
  COUPLE_QUESTS.map((q) => [q.id, q]),
);
