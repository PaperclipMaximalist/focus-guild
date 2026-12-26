/**
 * The worlds that orbit Tock: one for each quest of today, lit once it is
 * complete. He carries five at most, so on a longer day each stands for a
 * share of the quests; the first one completed always lights one, and the
 * last lights only when every quest is done.
 */

export const MAX_WORLDS = 5;

export interface Worlds {
  shown: number;
  lit: number;
}

/** All five lit: Tock on his own, with no day to show (the tour). */
export const ALL_LIT: Worlds = { shown: MAX_WORLDS, lit: MAX_WORLDS };
/** Nothing planned or nothing done: five, waiting. */
export const NONE_LIT: Worlds = { shown: MAX_WORLDS, lit: 0 };

export function worldsFor(done: number, total: number): Worlds {
  if (!(total > 0)) return NONE_LIT;
  const got = Math.max(0, Math.min(total, done || 0));
  if (total <= MAX_WORLDS) return { shown: total, lit: got };
  if (got >= total) return ALL_LIT;
  if (got === 0) return NONE_LIT;
  return { shown: MAX_WORLDS, lit: Math.max(1, Math.min(MAX_WORLDS - 1, Math.floor((got / total) * MAX_WORLDS))) };
}
