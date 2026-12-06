/**
 * Top-level scheduler entrypoints.
 *
 *   generateSchedule  full clean build (used by "Reflow day" + first load).
 *                     Throws nothing away beyond past + fixed + user-locked.
 *   replan            minimal-perturbation reflow for edits/inserts. Keeps
 *                     every still-valid unlocked block exactly where it is;
 *                     only fills the gaps left by deleted/invalidated work.
 *                     Implementation: delegates to reflow.ts.
 *
 * The split matters: a "I added one quest" call hitting plan() would
 * shuffle the user's entire afternoon. reflow() preserves visual
 * continuity by treating stable blocks as additional locked blocks.
 *
 * Both plan a quest's open steps as one quest and cut its time into steps
 * at the end (steps.ts foldSteps / unfoldSteps, S4.1).
 */

import { buildDayInfo } from './budget.js';
import { routinesAside, type DailyFiller } from './dailyFiller.js';
import { explainPlan } from './explain.js';
import { applyFloor } from './floor.js';
import { planLate } from './late.js';
import { plan } from './planner.js';
import { reflow, type ReflowCarry } from './reflow.js';
import { foldBlock, foldSteps, unfoldSteps, type StepFold } from './steps.js';
import type { Block, Schedule, SchedulerResult, Task, UserConfig, ReplanOptions } from './types.js';

const MS_PER_MIN = 60_000;

const shortfall = (r: SchedulerResult) => r.feasibilityReport.issues.reduce((m, i) => m + i.shortfallMin, 0);

/**
 * A plan that is short on a deadline gets one more try with the untimed
 * routines in its way moved aside. Kept only when it is less short: a
 * routine doesn't move for nothing.
 */
function aroundRoutines(
  first: SchedulerResult,
  blocks: Block[],
  routines: readonly DailyFiller[] | undefined,
  tasks: Task[],
  config: UserConfig,
  now: number,
  again: (blocks: Block[]) => SchedulerResult,
): SchedulerResult {
  if (!routines?.length || !first.feasibilityReport.issues.length) return first;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const moved = routinesAside({
    blocks,
    shortfalls: first.feasibilityReport.issues.flatMap((i) => {
      const t = byId.get(i.taskId);
      return t ? [{ deadline: t.deadline, shortMin: i.shortfallMin, notBefore: t.notBefore }] : [];
    }),
    fillers: [...routines],
    now,
    workingHours: config.workingHours,
    tzOffsetMin: config.tzOffsetMin,
  });
  if (!moved) return first;
  const second = again(moved);
  return shortfall(second) < shortfall(first) ? second : first;
}

export function generateSchedule(
  tasks: Task[],
  fixedBlocks: Block[],
  config: UserConfig,
  now: number,
  /** The user's routines, so untimed ones can step aside for a deadline. */
  routines?: readonly DailyFiller[],
): SchedulerResult {
  const { tasks: folded, fold } = foldSteps(tasks);
  // Late quests are planned first, not left out (late.ts).
  const late = planLate(folded, fixedBlocks, config, now);
  const build = (fixed: Block[]) => plan({ tasks: late, fixedBlocks: fixed, lockedBlocks: [], config, now });
  const fresh = aroundRoutines(build(fixedBlocks), fixedBlocks, routines, late, config, now, build);
  // With packing, a fresh plan is settled the way a replan is (see replan
  // below), so that the first replan after it, with nothing changed, keeps it.
  const carry: ReflowCarry = { underWay: new Set() };
  const settled = config.gapMin === undefined && !config.fillDays
    ? { result: fresh, tasks: late }
    : replanFolded(fresh.schedule, late, config, now, routines ? { routines } : {}, carry);
  return unfold(settled.result, fold, new Map(), tasks, settled.tasks, config, now, carry.underWay, carry.onNow);
}

/**
 * Replan / reflow: keeps past + locked + still-valid unlocked blocks intact;
 * only fills gaps with newly-needed work. Idempotent — running twice with
 * no input change produces the same schedule.
 *
 * `options.addTaskIds` names quests the user just asked for, which may land
 * today whatever their deadline (see reflow.ts). `skipSwapPass` is kept for
 * backward-compat but ignored.
 */
export function replan(
  currentSchedule: Schedule,
  tasks: Task[],
  config: UserConfig,
  now: number,
  options: ReplanOptions = {},
): SchedulerResult {
  const { tasks: folded, fold } = foldSteps(tasks);
  if (!fold.groups.size) return replanFolded(currentSchedule, tasks, config, now, options).result;
  const original = new Map(currentSchedule.filter((b) => b.taskId).map((b) => [b.id, b.taskId!]));
  const to = (id: string) => fold.toFolded.get(id) ?? id;
  const mapped: ReplanOptions = {
    ...options,
    ...(options.addTaskIds ? { addTaskIds: options.addTaskIds.map(to) } : {}),
    ...(options.worked ? { worked: options.worked.map((s) => ({ ...s, taskId: to(s.taskId) })) } : {}),
  };
  const carry: ReflowCarry = { underWay: new Set() };
  const settled = replanFolded(currentSchedule.map((b) => foldBlock(b, fold)), folded, config, now, mapped, carry);
  return unfold(settled.result, fold, original, tasks, settled.tasks, config, now, carry.underWay, carry.onNow);
}

/** replan's work, on tasks whose steps may be folded. Also gives the tasks as planned (late ones with their stand-in deadlines). */
function replanFolded(
  currentSchedule: Schedule,
  tasks: Task[],
  config: UserConfig,
  now: number,
  options: ReplanOptions = {},
  carry: ReflowCarry = { underWay: new Set() },
): { result: SchedulerResult; tasks: Task[] } {
  // Late quests are planned first, not left out (late.ts). Room is judged
  // around what can't move (calendar, busy times, routines, pins), so the
  // same inputs give the same stand-in deadlines on every replan.
  tasks = planLate(tasks, currentSchedule.filter((b) => b.type === 'fixed' || b.locked), config, now);
  const flow = (blocks: Block[]) => reflow(blocks, tasks, config, now, options, carry);
  const once = (blocks: Schedule) => aroundRoutines(flow(blocks), blocks, options.routines, tasks, config, now, flow);
  let result = once(currentSchedule);
  // With packing (a fixed gap, filled days: what the app runs with), one pass
  // can open time it then doesn't use: the day closes up after the planner
  // has placed the work, and the next replan, with nothing changed, would
  // place more. So replan the result until it stops changing. A pass that
  // changes it only does so for a deadline (reflow takes a new plan only when
  // it is better for the quest due first), so it settles; a crowded week of
  // small quests trading 15-minute slots took four passes, so up to seven.
  if (config.gapMin !== undefined || config.fillDays) {
    for (let round = 0; round < 6; round += 1) {
      const again = once(result.schedule);
      if (shapeOf(again.schedule, now) === shapeOf(result.schedule, now)) break;
      result = again;
    }
  }
  return { result, tasks };
}

/**
 * Cut the folded quests' time back into steps (steps.ts unfoldSteps), then
 * hold the plan to the five-minute floor and write its reasons again for the
 * steps, at the quest's level (S4.9).
 */
function unfold(
  result: SchedulerResult,
  fold: StepFold,
  original: ReadonlyMap<string, string>,
  tasks: Task[],
  planned: Task[],
  config: UserConfig,
  clock: number,
  held: ReadonlySet<string>,
  /** Blocks nobody timed kept whole on now (W5.1): cut and floored like `held`, but not "under way" in the reasons. */
  onNow: ReadonlySet<string> = new Set(),
): SchedulerResult {
  if (!fold.groups.size) return result;
  const kept = new Set([...held, ...onNow]);
  const now = Math.ceil(clock / MS_PER_MIN) * MS_PER_MIN;
  const taken = new Set(result.schedule.map((b) => b.id));
  let n = 0;
  const mint = (piece: Omit<Block, 'id'>): Block => {
    let id = `blk-s${(n += 1)}`;
    while (taken.has(id)) id = `blk-s${(n += 1)}`;
    taken.add(id);
    return { ...piece, id };
  };
  // The steps as planned: a late quest's steps are late, with its stand-in deadline.
  const byId = new Map(planned.map((t) => [t.id, t]));
  // The cut needs them that way too (pre-deploy review, P1). The steps were
  // folded before the late quest got its stand-in deadline, so they still held
  // the deadline that has passed; the cut then refused every piece ("ends
  // after its deadline") and all of a late quest's blocks kept the name of
  // its first step: five hours of "Outline", none for Draft or Edit.
  const dated: StepFold = {
    ...fold,
    groups: new Map(
      [...fold.groups].map(([id, steps]): [string, Task[]] => {
        const src = byId.get(id);
        return [id, src ? steps.map((s) => ({ ...s, deadline: src.deadline, ...(src.late ? { late: true } : {}) })) : steps];
      }),
    ),
  };
  const cut = unfoldSteps(result.schedule, dated, original, now, mint, kept, result.feasibilityReport.issues);
  const real = tasks.map((t) => {
    const src = byId.get(fold.toFolded.get(t.id) ?? t.id);
    return src ? { ...t, deadline: src.deadline, ...(src.late ? { late: true } : {}) } : t;
  });
  const ahead = cut.schedule.filter((b) => b.end > now);
  const behind = cut.schedule.filter((b) => b.end <= now);
  const days = buildDayInfo(config, now, ahead.filter((b) => b.type === 'fixed' || b.locked));
  const floored = applyFloor(ahead, real, cut.issues, now, days, (b) => kept.has(b.id));
  const explained = explainPlan(floored.blocks, real, days, floored.issues, config, now, held);
  const issues = floored.issues;
  return {
    schedule: [...behind, ...explained].sort((a, b) => a.start - b.start || a.end - b.end),
    feasibilityReport: { ok: issues.length === 0, issues },
  };
}

/** The blocks ahead of `now`, where they are: enough to tell two plans apart. */
function shapeOf(schedule: Schedule, now: number): string {
  return schedule
    .filter((b) => b.end > now && (b.type === 'work' || b.type === 'break'))
    .map((b) => `${b.type}:${b.taskId}@${b.start}-${b.end}`)
    .sort()
    .join('|');
}
