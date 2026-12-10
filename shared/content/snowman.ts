/**
 * Building a snowman together.
 *
 * Each snowman site (placed by map layouts, `snowmen`) goes through these steps in
 * order. Steps alternate between the two players: whoever did the last step has to
 * let their partner do the next one, so every snowman is built by both. The server
 * keeps the progress per room (PLAYER_ACTION `snowman`).
 */
export const SNOWMAN_STEPS = [
  { id: 'base', label: 'Roll a big snowball', done: 'rolled the big snowball' },
  { id: 'body', label: 'Roll the middle snowball', done: 'lifted the middle snowball on' },
  { id: 'head', label: 'Put the head on top', done: 'put the head on' },
  { id: 'face', label: 'Give it coal eyes and a smile', done: 'gave it a smile' },
  { id: 'nose', label: 'Add a carrot nose', done: 'added a carrot nose' },
  { id: 'scarf', label: 'Wrap your scarf around it', done: 'wrapped their scarf around it' },
  { id: 'hat', label: 'Top it with a woolly hat', done: 'put a woolly hat on top' },
] as const;

export const SNOWMAN_SITES = ['solang_meadow', 'manali_mall', 'old_manali_orchard'] as const;
export type SnowmanSiteId = (typeof SNOWMAN_SITES)[number];

const SITE_IDS: ReadonlySet<string> = new Set(SNOWMAN_SITES);

export function isSnowmanSite(v: unknown): v is SnowmanSiteId {
  return typeof v === 'string' && SITE_IDS.has(v);
}

/** Progress of one snowman: steps done, and who did the last one (next is the other). */
export interface SnowmanState {
  stage: number;
  last: 'male' | 'female' | null;
  /** Role whose scarf it wears (colour), once the scarf step is done. */
  scarf?: 'male' | 'female';
}
