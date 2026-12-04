/**
 * How long a new step is, when the line that made it gave no length (SD2).
 *
 * A step used to be 30 minutes whatever the quest was, so a 4-hour report cut
 * into four steps became a 2-hour report. Now the first steps share out what
 * is left of the quest: one step takes all of it, a second halves it, a third
 * makes thirds, and so on, for as long as the steps are still an even split
 * of it. Once a member has set a step's length by hand, the split stops: a new
 * step takes whatever is still not covered by the others, or 30 minutes when
 * nothing is left over.
 *
 * Pure; stepLength.test.ts.
 */

export const DEFAULT_STEP_MINUTES = 30;

export interface StepLike {
  id: string;
  estimatedMinutes: number;
  status: string;
}

export interface StepSplit {
  /** Minutes for the new step. */
  minutes: number;
  /** Existing steps whose length changes so the split stays even. */
  rebalance: Array<{ id: string; minutes: number }>;
}

/** To the nearest 5 minutes, at least 5. */
const round5 = (m: number) => Math.max(5, Math.round(m / 5) * 5);

/**
 * @param parent  the quest (or step) the new step goes under: its own estimate
 *                and the time already logged on it
 * @param steps   its direct steps so far
 */
export function splitForNewStep(
  parent: { estimatedMinutes: number; actualMinutes?: number | null },
  steps: StepLike[],
): StepSplit {
  const done = steps.filter((s) => s.status === 'COMPLETE');
  const open = steps.filter((s) => s.status !== 'COMPLETE');
  const doneMinutes = done.reduce((sum, s) => sum + s.estimatedMinutes, 0);
  // What is left of the parent's own length to share out.
  const budget = Math.max(0, parent.estimatedMinutes - (parent.actualMinutes ?? 0) - doneMinutes);
  if (budget < 5) return { minutes: DEFAULT_STEP_MINUTES, rebalance: [] };

  if (open.length === 0) return { minutes: round5(budget), rebalance: [] };

  const sum = open.reduce((s, x) => s + x.estimatedMinutes, 0);
  const min = Math.min(...open.map((s) => s.estimatedMinutes));
  const max = Math.max(...open.map((s) => s.estimatedMinutes));
  // Still the even split this function made: every piece within rounding of
  // the others, and together they are what was left.
  const evenSplit = max - min <= 5 && Math.abs(sum - budget) <= 5 * open.length;
  if (evenSplit) {
    const each = round5(budget / (open.length + 1));
    return {
      minutes: each,
      rebalance: open.filter((s) => s.estimatedMinutes !== each).map((s) => ({ id: s.id, minutes: each })),
    };
  }

  const left = budget - sum;
  return { minutes: left >= 5 ? round5(left) : DEFAULT_STEP_MINUTES, rebalance: [] };
}

/** The lengths a step's own picker offers, with its current one kept in order. */
export function lengthChoices(current: number): number[] {
  const base = [5, 10, 15, 20, 25, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360, 480];
  return base.includes(current) || current <= 0 ? base : [...base, current].sort((a, b) => a - b);
}
