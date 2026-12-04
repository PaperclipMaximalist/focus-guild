/**
 * What the focus timer's Complete button does for the session's quest,
 * worked out without React so it is tested (timerFinish.test.ts).
 *
 *   - 'complete': an ordinary quest; Complete finishes it.
 *   - 'step':     a step; Complete finishes the step only (its quest goes on),
 *                 and the parent's step count must be read again.
 *   - 'rest':     "Rest of <title>": a quest whose steps are still open. The
 *                 server closes open steps with their parent, so Complete here
 *                 would finish the whole quest, steps and all. The button only
 *                 saves the time instead, and says so.
 */

import type { Quest } from '../lib/api';

export type FinishMode = 'complete' | 'step' | 'rest';

type Known = (Pick<Quest, 'id'> & Partial<Pick<Quest, 'parentQuestId' | 'subQuestTotal' | 'subQuestDone'>> & { hasOpenSteps?: boolean }) | undefined | null;

/** True when the quest still has open steps, by the plan's flag or the list's counts. */
export function hasOpenSteps(q: Known): boolean {
  if (!q) return false;
  if (q.hasOpenSteps) return true;
  return (q.subQuestTotal ?? 0) > (q.subQuestDone ?? 0);
}

/**
 * The plan's copy of the quest first (it knows parents and open steps), then the list's.
 * `notListed`: the open-quest list is loaded and the quest is in neither it nor the routines.
 * GET /quests lists top-level quests only, so such a quest is a step (one started from its
 * parent's sheet, say, and not on the plan).
 */
export function finishMode(planQuest: Known, listQuest: Known, notListed = false): FinishMode {
  if (planQuest?.parentQuestId || listQuest?.parentQuestId) return 'step';
  if (!planQuest && !listQuest && notListed) return 'step';
  if (hasOpenSteps(planQuest) || hasOpenSteps(listQuest)) return 'rest';
  return 'complete';
}

/** The button and the line under the title for a "Rest of" session. */
export function restText(unlogged: number): { button: string; note: string } {
  return {
    button: unlogged >= 1 ? `Save ${unlogged} min` : 'Done for now',
    note: 'Its steps are still open, so this saves your time and leaves the quest open.',
  };
}
