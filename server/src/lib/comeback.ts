/**
 * Coming back after days away: how long it was, and whether a paused streak
 * can be picked up again.
 *
 * A broken streak puts people off carrying on, and that effect shrinks when
 * they are given a way to repair it. Here the way is to do the thing the
 * streak was about: finish something two days running, and the days from
 * before come back. It is never bought, and nothing counts down on screen.
 *
 * Pure: the database side is coachStore.ts.
 */

import { computeMultiplier } from './streak.js';
import { STREAK_REPAIR } from './undoCompletion.js';

/** Days away before the app says welcome back. */
export const AWAY_DAYS = 3;
/** A streak shorter than this is quicker to grow again than to repair. */
const WORTH_REPAIRING = 3;
/** A gap longer than this is a new start, not a pause. */
const MAX_GAP = 14;
/** Days running, today included, that bring the old streak back. */
export const REPAIR_DAYS = 2;
/** At most one repair in this many days, or a streak would stop meaning days. */
const REPAIR_EVERY = 14;

export interface StreakRepair {
  /** The streak that was paused, in days. */
  was: number;
  /** Days with something finished still to go. 0: it can be brought back now. */
  toGo: number;
  /** Something is finished today already, so the next one is tomorrow's. */
  today: boolean;
}

/**
 * `active` holds the member's days, as whole-day numbers, on which something
 * was finished; `repairedOn` the days a repair was made; `today` the same count.
 */
export function streakRepair(active: ReadonlySet<number>, repairedOn: readonly number[], today: number): StreakRepair | null {
  const run = (end: number) => {
    let n = 0;
    while (active.has(end - n)) n += 1;
    return n;
  };
  // Yesterday's run still stands this morning.
  const current = active.has(today) ? run(today) : run(today - 1);
  const currentEnd = active.has(today) ? today : today - 1;
  const gapEnd = current > 0 ? currentEnd - current : today - 1;
  let last = gapEnd;
  while (last > gapEnd - MAX_GAP && !active.has(last)) last -= 1;
  if (!active.has(last)) return null;
  const was = run(last);
  if (was < WORTH_REPAIRING || current >= REPAIR_EVERY) return null;
  if (repairedOn.some((d) => today - d < REPAIR_EVERY)) return null;
  // Counted to be true today: a run that ended yesterday still needs today.
  const toGo = Math.max(active.has(today) ? 0 : 1, REPAIR_DAYS - current);
  return { was, toGo, today: active.has(today) };
}

/** The XP event a repair is kept as: worth nothing, and carrying the days so an Undo can work the streak out again. */
export const repairReason = (days: number) => `${STREAK_REPAIR}${days}`;

/** The streak once `was` days are added back to the current run. */
export function repaired(currentStreak: number, was: number): { currentStreak: number; multiplier: number } {
  const n = currentStreak + was;
  return { currentStreak: n, multiplier: computeMultiplier(n) };
}
