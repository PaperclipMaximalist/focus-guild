/**
 * A routine row's status on the Quests page (X5.3, S5.10).
 *
 *   "Done today"     ticked today
 *   "Today"          repeats today and today's plan has a block for it
 *   "No time today"  repeats today but today's plan has no block for it,
 *                    as Today's Routines section says (pages/todayPlan.ts
 *                    routineNoTimeText, N4.14)
 *   "Next Mon"       does not repeat today
 *
 * Until round 5 a routine made after its usual time said "Today" here while
 * Today said "No time today". With no plan read yet it says "Today".
 *
 * Round 5B: a block is the routine's when its taskId is the routine, its id
 * carries "recurring:<id>" (a block the planner has just made), or it is a
 * fixed block whose note is "Daily: <title>". The last is how the server
 * itself knows its routine blocks (routinePlan.ts), and the only link left
 * once today's plan is saved and read back: a saved block gets a new id and
 * no taskId, so the first two alone said "No time today" for a routine that
 * had its block this morning.
 *
 * Pure; routineStatus.test.ts.
 */

import type { Quest, ScheduleBlock } from '../lib/api';
import { nextLabel, repeatsOn, todayKey } from '../lib/repeat';
import { isRoutineBlock } from '../pages/todayPlan';

export const NO_TIME_TODAY = 'No time today';

/** The planner's label on a routine's block (server routinePlan.ts: "Daily: " + its name). */
const ROUTINE_NOTE = 'Daily: ';

/** True when the block is this routine's: by taskId, by the planner's id, or by its "Daily: <title>" note. */
export function isRoutinesBlock(b: Pick<ScheduleBlock, 'id' | 'taskId' | 'type' | 'note'>, routine: Pick<Quest, 'id' | 'title'>): boolean {
  if (isRoutineBlock(b, routine.id)) return true;
  return b.type === 'fixed' && !!routine.title && b.note?.trim() === `${ROUTINE_NOTE}${routine.title.trim()}`;
}

/** True when today's plan (local day of `now`) has a block for the routine, past ones included. */
export function hasBlockToday(routine: Pick<Quest, 'id' | 'title'>, schedule: ScheduleBlock[], now: Date): boolean {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  return schedule.some((b) => {
    const t = Date.parse(b.start);
    return t >= start && t < end && isRoutinesBlock(b, routine);
  });
}

export function routineStatus(
  quest: Pick<Quest, 'id' | 'title' | 'repeat' | 'doneToday'>,
  schedule: ScheduleBlock[],
  now: Date = new Date(),
): string {
  if (quest.doneToday) return 'Done today';
  const today = todayKey(now);
  if (repeatsOn(quest.repeat, today)) {
    if (schedule.length === 0) return 'Today';
    return hasBlockToday(quest, schedule, now) ? 'Today' : NO_TIME_TODAY;
  }
  const next = nextLabel(quest.repeat, today);
  return next ? `Next ${next}` : 'Routine';
}
