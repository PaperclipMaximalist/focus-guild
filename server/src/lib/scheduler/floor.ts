/**
 * No work block under five minutes, on any path (W3.7, W4.11).
 *
 * The floor was kept in some places (a replan's slivers, the packing pass's
 * pieces) and not others: "Fit them back in" at 4:52 for a 10-minute
 * timesheet due at 4:55 gave a 2-minute block, "4:53 – 4:55, 8 min short
 * after this", and steps cut a 3-minute "Results and graphs" at 6:57 PM.
 * Nobody sits down for two minutes. This runs last on a plan: a work block
 * ahead of now that is shorter than the floor goes, unless it is all that is
 * left of its quest (a quest with three minutes to go is three minutes of
 * work), pinned, or the sitting under way. The minutes it held are reported
 * short when the quest is due within the plan, so the Plan can say plainly
 * that it can't be done in time instead of offering two minutes.
 *
 * Pure.
 */

import { dueWithinPlan, type DayInfo } from './budget.js';
import type { Block, FeasibilityIssue, Task } from './types.js';

const MS_PER_MIN = 60_000;
/** The shortest work block a plan holds. */
export const FLOOR_MIN = 5;

export function applyFloor(
  blocks: Block[],
  tasks: Task[],
  issues: FeasibilityIssue[],
  now: number,
  days: DayInfo[],
  keep: (b: Block) => boolean = () => false,
): { blocks: Block[]; issues: FeasibilityIssue[] } {
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const lost = new Map<string, number>();
  const out = blocks.filter((b) => {
    if (b.type !== 'work' || !b.taskId || b.locked || b.end <= now || keep(b)) return true;
    const mins = (b.end - Math.max(b.start, now)) / MS_PER_MIN;
    if (mins >= FLOOR_MIN - 1e-9) return true;
    const t = taskMap.get(b.taskId);
    // All that is left of it: that is the work, however short.
    if (t && mins >= t.remainingMin + (t.committedMin ?? 0) - 0.5) return true;
    lost.set(b.taskId, (lost.get(b.taskId) ?? 0) + mins);
    return false;
  });
  if (!lost.size) return { blocks, issues };
  let next = issues;
  for (const [id, mins] of lost) {
    const t = taskMap.get(id);
    if (!t || !dueWithinPlan(t, days)) continue;
    const was = next.find((i) => i.taskId === id);
    const short = Math.ceil((was?.shortfallMin ?? 0) + mins - 1e-9);
    const issue: FeasibilityIssue = {
      taskId: id,
      shortfallMin: short,
      suggestions: [`extend_deadline_by:${short}m`, `reduce_scope_by:${short}m`, 'drop_lower_priority_task'],
    };
    next = was ? next.map((i) => (i === was ? issue : i)) : [...next, issue];
  }
  return { blocks: out, issues: next };
}
