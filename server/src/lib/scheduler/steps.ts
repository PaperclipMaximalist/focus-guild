/**
 * Steps of one quest, in the order the member listed them (S3.4).
 *
 * The planner places every step as a quest of its own, so a quest broken
 * into "Analyse the data, Write methods, Results, Proofread" came out as
 * Write methods 11:20, Results 12:10, Proofread 15:20, Analyse 16:10:
 * proofreading before the data existed. Steps inherit one deadline and one
 * priority from their quest (questPlan.ts), so the planner had no reason to
 * prefer one over another.
 *
 * This pass runs on a finished plan. For each quest, the time its open steps
 * hold ahead of now (unpinned work blocks) is handed out again in list order:
 * the first step takes the earliest minutes, then the next, a block split
 * where one step's minutes end. Every step keeps the minutes it had, and the
 * blocks stay where they were, so nothing new is asked of the day. A quest is
 * left as it was when the new order would break a step's own rule: its own
 * earlier deadline, "Not today", or a step done in one go that would be split.
 *
 * Pure: deterministic given its inputs.
 */

import type { Block, Task } from './types.js';

/** List order of steps: as the quest's steps list shows them. */
export function stepOrder(a: Task, b: Task): number {
  return a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/**
 * The plan with each quest's steps in list order. `mint` gives a new block
 * (with a fresh id) for a piece that is not a whole block of its own step.
 */
export function orderSteps(
  blocks: Block[],
  tasks: Task[],
  now: number,
  mint: (piece: Omit<Block, 'id'>) => Block,
): Block[] {
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    if (!t.parentId || t.status === 'done') continue;
    groups.set(t.parentId, [...(groups.get(t.parentId) ?? []), t]);
  }
  let out = blocks;
  for (const steps of groups.values()) {
    if (steps.length < 2) continue;
    steps.sort(stepOrder);
    const rank = new Map(steps.map((s, i) => [s.id, i]));
    const mine = out
      .filter((b) => b.type === 'work' && !!b.taskId && rank.has(b.taskId) && !b.locked && b.start >= now)
      .sort((a, b) => a.start - b.start || a.end - b.end);
    if (mine.length < 2) continue;
    // Already in order: nothing to do (and the ids stay).
    if (mine.every((b, i) => i === 0 || rank.get(b.taskId!)! >= rank.get(mine[i - 1]!.taskId!)!)) continue;

    const want = new Map<string, number>();
    for (const b of mine) want.set(b.taskId!, (want.get(b.taskId!) ?? 0) + (b.end - b.start));
    const pieces: Block[] = [];
    const count = new Map<string, number>();
    let si = 0;
    for (const slot of mine) {
      let at = slot.start;
      while (at < slot.end) {
        while (si < steps.length && (want.get(steps[si]!.id) ?? 0) <= 0) si += 1;
        const step = steps[si];
        if (!step) break;
        const take = Math.min(slot.end - at, want.get(step.id)!);
        const piece = { ...slot, start: at, end: at + take, taskId: step.id };
        // A block that is still its own step's, whole, keeps its id.
        const whole = step.id === slot.taskId && at === slot.start && at + take === slot.end;
        pieces.push(whole ? piece : mint(piece));
        count.set(step.id, (count.get(step.id) ?? 0) + 1);
        want.set(step.id, want.get(step.id)! - take);
        at += take;
      }
    }
    const byId = new Map(steps.map((s) => [s.id, s]));
    const fits = pieces.every((p) => {
      const t = byId.get(p.taskId!)!;
      return p.end <= t.deadline && p.start >= (t.notBefore ?? 0) && (!t.oneGo || count.get(t.id) === 1);
    });
    if (!fits) continue;
    const gone = new Set(mine);
    out = [...out.filter((b) => !gone.has(b)), ...pieces];
  }
  return out === blocks ? blocks : [...out].sort((a, b) => a.start - b.start || a.end - b.end);
}
