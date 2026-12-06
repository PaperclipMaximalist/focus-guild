/**
 * Steps of one quest, in the order the member listed them (S3.4, S4.1).
 *
 * The planner places every step as a quest of its own, so a quest broken
 * into "Analyse the data, Write methods, Results, Proofread" came out as
 * Write methods 11:20, Results 12:10, Proofread 15:20, Analyse 16:10:
 * proofreading before the data existed. Steps inherit one deadline and one
 * priority from their quest (questPlan.ts), so the planner had no reason to
 * prefer one over another. (replan.ts now plans the steps of most quests as
 * one quest and cuts the time into steps afterwards: `foldSteps` and
 * `unfoldSteps` below. This pass is what does the cutting, and it still
 * orders the steps of a quest that could not be folded.)
 *
 * This pass runs on a finished plan. For each quest, the time its open steps
 * hold ahead of now (unpinned work blocks) is handed out again in list order
 * by what each step still has to do: the first step takes up to all it has
 * left before the next step gets a minute, a block split where one step's
 * minutes end (S4.1). It used to hand out the minutes each step had been
 * given, so a step the planner had starved stayed starved and the next one
 * began early ("Results and graphs" got 15 of its 75 minutes before
 * "Discussion" started). Where a step ends is moved so no step keeps a
 * piece under STEP_SITTING_MIN in a block (S5.6, X5.5). The blocks stay where they were, so nothing new is asked
 * of the day. A quest is left as it was when the new order would break a
 * step's own rule: its own earlier deadline, "Not today", or a step done in
 * one go that would be split.
 *
 * Pure: deterministic given its inputs.
 */

import { STEP_MIN_CHUNK_MIN } from './adapter.js';
import type { Block, FeasibilityIssue, Task } from './types.js';

const MS_PER_MIN = 60_000;
/** A piece of a step shorter than this joins the piece beside it (W4.11). */
export const STEP_PIECE_MIN = 5;
/**
 * A piece of a step inside a block shorter than this joins the step beside it
 * in the same block, unless it is all of a step that short (S5.6, X5.5). The
 * same as a step's shortest sitting (adapter.ts STEP_MIN_CHUNK_MIN).
 */
export const STEP_SITTING_MIN = STEP_MIN_CHUNK_MIN;

/** List order of steps: as the quest's steps list shows them. */
export function stepOrder(a: Task, b: Task): number {
  return a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/**
 * The plan with each quest's steps in list order. `mint` gives a new block
 * (with a fresh id) for a piece that is not a block of its own step.
 * `held`: blocks that keep their step whatever the order says (the sitting
 * under way); like a pin, they count toward their step's minutes.
 * `unmet`, when given, receives each reordered step's minutes still unplanned.
 */
export function orderSteps(
  blocks: Block[],
  tasks: Task[],
  now: number,
  mint: (piece: Omit<Block, 'id'>) => Block,
  held?: ReadonlySet<string>,
  unmet?: Map<string, number>,
  /**
   * Everything else in the plan (other quests' blocks, breaks, fixed and busy
   * time), when `blocks` holds only one quest's own: two of its blocks do not
   * borrow from each other across something that lies between them.
   */
  around: readonly Block[] = [],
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
    const ids = new Set(steps.map((s) => s.id));
    const ofGroup = (b: Block) => b.type === 'work' && !!b.taskId && ids.has(b.taskId) && b.end > now;
    const fixed = (b: Block) => b.locked || b.start < now || !!held?.has(b.id);
    const mine = out.filter((b) => ofGroup(b) && !fixed(b)).sort((a, b) => a.start - b.start || a.end - b.end);
    if (!mine.length) continue;

    // What each step still has to do, less what its pinned or under-way blocks hold.
    const want = new Map(steps.map((s) => [s.id, Math.max(0, Math.round(s.remainingMin)) * MS_PER_MIN]));
    for (const b of out) {
      // (A held block counts whole: a block nobody timed kept on now may have been worked behind now, W5.1.)
      if (ofGroup(b) && fixed(b)) want.set(b.taskId!, want.get(b.taskId!)! - (b.end - (held?.has(b.id) ? b.start : Math.max(b.start, now))));
    }

    // The blocks laid end to end: where each step's minutes end is a cut on
    // this line. A cut falls where the running total of the steps says, moved
    // to the nearest place that leaves no step a piece under STEP_SITTING_MIN
    // in a block (or under all it has, for a step that short; a block shorter
    // than that counts whole): S5.6, X5.5. Cutting at the exact minute read
    // "Write methods 5m", "Data analysis 10m", and left a step's last 5
    // minutes opening the next day. A step may so get up to STEP_SITTING_MIN
    // minutes more or less than it has left; the quest's total does not
    // change, and the cuts follow the running total, so the drift never adds up.
    //
    // First, a block of the quest shorter than STEP_SITTING_MIN right next to
    // another of its blocks (only the usual gap between them) borrows minutes
    // from that one, the gap staying as it was: the planner leaves a quest's
    // last 15 minutes before a long break ("Results 20:50 40m, Abstract 21:35
    // 15m"), which no cut can make whole.
    const sitting = STEP_SITTING_MIN * MS_PER_MIN;
    const lay = mine.map((b) => ({ ...b }));
    for (let j = 0; j + 1 < lay.length; j += 1) {
      const x = lay[j]!;
      const y = lay[j + 1]!;
      const gap = y.start - x.end;
      if (gap < 0 || gap > 15 * MS_PER_MIN) continue;
      // (Pre-deploy review: on the folded path `out` is this quest's blocks
      // only, so a 5-minute quest or a short break sitting in the gap was not
      // seen, and a block grew over it: two work blocks at once, or work
      // inside a break. `around` is the rest of the plan.)
      const between = (o: Block) => o.start < y.start && o.end > x.end && o.id !== mine[j]!.id && o.id !== mine[j + 1]!.id;
      if (out.some(between) || around.some(between)) continue;
      const lx = x.end - x.start;
      const ly = y.end - y.start;
      if (ly < sitting && lx > sitting) {
        const d = Math.min(sitting - ly, lx - sitting);
        x.end -= d;
        y.start -= d;
      } else if (lx < sitting && ly > sitting) {
        const d = Math.min(sitting - lx, ly - sitting);
        x.end += d;
        y.start += d;
      }
    }
    const line: Array<{ slot: Block; a: number; b: number }> = [];
    let total = 0;
    for (const slot of lay) {
      line.push({ slot, a: total, b: total + (slot.end - slot.start) });
      total += slot.end - slot.start;
    }
    const open = steps.filter((s) => want.get(s.id)! >= MS_PER_MIN / 2);
    const least = (s: Task | undefined) =>
      s ? Math.max(STEP_PIECE_MIN * MS_PER_MIN, Math.min(STEP_SITTING_MIN * MS_PER_MIN, want.get(s.id)!)) : 0;
    const cuts: number[] = [];
    let cut = 0;
    let sum = 0;
    for (let i = 0; i < open.length && cut < total; i += 1) {
      const step = open[i]!;
      const next = open[i + 1];
      sum += want.get(step.id)!;
      const target = Math.min(sum, total);
      let best = -1;
      const consider = (p: number) => {
        if (best < 0 || Math.abs(p - target) < Math.abs(best - target)) best = p;
      };
      for (const { a, b } of line) {
        if (b <= cut) continue;
        const from = Math.max(a, cut);
        const before = Math.min(least(step), b - a);
        // Past the last step, the rest of the block is surplus: no piece after it to keep whole.
        const after = next ? Math.min(least(next), b - a) : 0;
        const lo = from + before;
        const hi = b - after;
        if (lo <= hi) consider(Math.min(Math.max(target, lo), hi));
        if (b - from >= before) consider(b);
        if (best >= 0 && a > target + STEP_SITTING_MIN * MS_PER_MIN) break;
      }
      cut = best < 0 ? total : best;
      cuts.push(cut);
    }
    const pieces: Block[] = [];
    for (const { slot, a, b } of line) {
      let first = true;
      let from = 0;
      cuts.forEach((to, i) => {
        const s = Math.max(a, from);
        const e = Math.min(b, to);
        from = to;
        if (e <= s) return;
        const step = open[i]!;
        const p = { ...slot, start: slot.start + (s - a), end: slot.start + (e - a), taskId: step.id };
        want.set(step.id, want.get(step.id)! - (e - s));
        // The block's own step, from where it began, keeps its id.
        const own = first && p.taskId === slot.taskId && p.start === slot.start;
        first = false;
        pieces.push(own ? { ...p, id: slot.id } : mint(p));
      });
    }

    const same =
      pieces.length === mine.length &&
      pieces.every((p, i) => p.start === mine[i]!.start && p.end === mine[i]!.end && p.taskId === mine[i]!.taskId);
    if (same) {
      if (unmet) for (const s of steps) unmet.set(s.id, Math.max(0, want.get(s.id)! / MS_PER_MIN));
      continue;
    }
    const count = new Map<string, number>();
    for (const p of pieces) count.set(p.taskId!, (count.get(p.taskId!) ?? 0) + 1);
    const byId = new Map(steps.map((s) => [s.id, s]));
    const fits = pieces.every((p) => {
      const t = byId.get(p.taskId!)!;
      return p.end <= t.deadline && p.start >= (t.notBefore ?? 0) && (!t.oneGo || count.get(t.id) === 1);
    });
    if (!fits) continue;
    if (unmet) for (const s of steps) unmet.set(s.id, Math.max(0, want.get(s.id)! / MS_PER_MIN));
    const gone = new Set(mine);
    out = [...out.filter((b) => !gone.has(b)), ...pieces];
  }
  return out === blocks ? blocks : [...out].sort((a, b) => a.start - b.start || a.end - b.end);
}

/**
 * The feasibility issues once steps were handed their minutes in list order:
 * a quest's shortfall is the same, but it now belongs to its last steps, the
 * ones the hand-out left short. `unmet` is what orderSteps reported.
 */
export function restateStepIssues(issues: FeasibilityIssue[], unmet: ReadonlyMap<string, number>, tasks: Task[]): FeasibilityIssue[] {
  if (!unmet.size) return issues;
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    if (!t.parentId || !unmet.has(t.id)) continue;
    groups.set(t.parentId, [...(groups.get(t.parentId) ?? []), t]);
  }
  let out = issues;
  for (const steps of groups.values()) {
    const ids = new Set(steps.map((s) => s.id));
    const mine = out.filter((i) => ids.has(i.taskId));
    let total = mine.reduce((m, i) => m + i.shortfallMin, 0);
    if (total <= 0) continue;
    const ordered = [...steps].sort(stepOrder);
    const next: FeasibilityIssue[] = [];
    for (let k = ordered.length - 1; k >= 0 && total > 0; k -= 1) {
      const s = ordered[k]!;
      const take = k === 0 ? total : Math.min(total, Math.ceil(unmet.get(s.id) ?? 0));
      if (take <= 0) continue;
      total -= take;
      const was = mine.find((i) => i.taskId === s.id);
      next.push(was && was.shortfallMin === take ? was : { taskId: s.id, shortfallMin: take, suggestions: suggestFor(take) });
    }
    out = [...out.filter((i) => !ids.has(i.taskId)), ...next.reverse()];
  }
  return out;
}

/** As planner.ts suggestForShortfall (not imported: planner imports this module). */
function suggestFor(shortfall: number): string[] {
  return [`extend_deadline_by:${shortfall}m`, `reduce_scope_by:${shortfall}m`, 'drop_lower_priority_task'];
}

// ─── Planning a quest's steps as one quest (S4.1) ───────────────────────────

/** The id the steps of quest `parentId` are planned under while folded. */
const FOLD_PREFIX = 'steps:';
export const foldedId = (parentId: string) => `${FOLD_PREFIX}${parentId}`;

export interface StepFold {
  /** Folded task id → its steps, in list order. */
  groups: Map<string, Task[]>;
  /** Step id → folded task id. */
  toFolded: Map<string, string>;
}

/**
 * Plan the open steps of a quest as one quest (S4.1). Four steps of one
 * quest, one deadline and one priority, were four quests to the planner: with
 * `rotate` it took turns between them in 15-minute pieces, and today's total
 * for the quest dropped once it had steps (3 h 03 before, 2 h 45 after). One
 * quest gets the quest's own sittings; `unfoldSteps` cuts them into steps.
 * A quest whose steps differ in what the planner must respect (their own
 * deadlines, "Not today", one go, dependencies) is not folded.
 */
export function foldSteps(tasks: Task[]): { tasks: Task[]; fold: StepFold } {
  const bySteps = new Map<string, Task[]>();
  for (const t of tasks) {
    if (!t.parentId || t.status === 'done' || t.remainingMin <= 0.5) continue;
    bySteps.set(t.parentId, [...(bySteps.get(t.parentId) ?? []), t]);
  }
  const fold: StepFold = { groups: new Map(), toFolded: new Map() };
  const merged: Task[] = [];
  const taken = new Set(tasks.map((t) => t.id));
  for (const [parentId, steps] of bySteps) {
    if (steps.length < 2) continue;
    const head = steps[0]!;
    const alike = steps.every(
      (s) =>
        s.deadline === head.deadline &&
        s.notBefore === head.notBefore &&
        !s.oneGo &&
        !s.dependencies.length &&
        !!s.late === !!head.late &&
        !!s.undated === !!head.undated &&
        s.status === head.status,
    );
    const id = foldedId(parentId);
    if (!alike || taken.has(id)) continue;
    steps.sort(stepOrder);
    const total = steps.reduce((m, s) => m + s.remainingMin, 0);
    const weight = (f: (s: Task) => number) => steps.reduce((m, s) => m + f(s) * s.remainingMin, 0) / total;
    const hours = new Set(steps.map((s) => s.preferredHour));
    merged.push({
      ...head,
      id,
      name: head.name,
      remainingMin: total,
      totalMin: steps.reduce((m, s) => m + s.totalMin, 0),
      tediousness: weight((s) => s.tediousness),
      cognitiveLoad: weight((s) => s.cognitiveLoad),
      importance: Math.max(...steps.map((s) => s.importance)),
      setupCost: weight((s) => s.setupCost),
      minChunkMin: Math.max(...steps.map((s) => s.minChunkMin)),
      maxChunkMin: Math.max(...steps.map((s) => s.maxChunkMin)),
      preferredHour: hours.size === 1 ? head.preferredHour : null,
      createdAt: Math.min(...steps.map((s) => s.createdAt)),
      lastWorkedAt: steps.some((s) => s.lastWorkedAt !== null) ? Math.max(...steps.map((s) => s.lastWorkedAt ?? 0)) : null,
      urgencyMultiplier: Math.max(...steps.map((s) => s.urgencyMultiplier)),
      // The quest it is: the parent's own remainder (if any) joins its reasons.
      parentId,
    });
    fold.groups.set(id, steps);
    for (const s of steps) fold.toFolded.set(s.id, id);
  }
  if (!fold.groups.size) return { tasks, fold };
  return { tasks: [...tasks.filter((t) => !fold.toFolded.has(t.id)), ...merged], fold };
}

/** A block's task under the fold. */
export function foldBlock(b: Block, fold: StepFold): Block {
  const to = b.taskId ? fold.toFolded.get(b.taskId) : undefined;
  return to ? { ...b, taskId: to } : b;
}

/**
 * Cut the folded quests' blocks back into steps. Blocks the plan had before
 * (`original`: id → step) that are past, pinned or under way keep their own
 * step; the rest of the time is handed out in list order (orderSteps' rule).
 * Elapsed stubs (`<id>@<minute>`) keep the step of the block they came from.
 */
export function unfoldSteps(
  schedule: Block[],
  fold: StepFold,
  original: ReadonlyMap<string, string>,
  now: number,
  mint: (piece: Omit<Block, 'id'>) => Block,
  held: ReadonlySet<string>,
  issues: FeasibilityIssue[],
): { schedule: Block[]; issues: FeasibilityIssue[] } {
  if (!fold.groups.size) return { schedule, issues };
  const ownStep = (b: Block) => original.get(b.id) ?? original.get(b.id.split('@')[0]!);
  const out: Block[] = [];
  const free = new Map<string, Block[]>();
  for (const b of schedule) {
    const steps = b.taskId ? fold.groups.get(b.taskId) : undefined;
    if (!steps) {
      out.push(b);
      continue;
    }
    const keeps = b.end <= now || b.locked || b.start < now || held.has(b.id);
    const own = ownStep(b);
    if (keeps && own && steps.some((s) => s.id === own)) out.push({ ...b, taskId: own });
    else if (keeps) out.push({ ...b, taskId: steps[0]!.id });
    else free.set(b.taskId!, [...(free.get(b.taskId!) ?? []), b]);
  }
  let restated = issues;
  for (const [id, steps] of fold.groups) {
    const blocks = (free.get(id) ?? []).sort((a, b) => a.start - b.start || a.end - b.end);
    // Under the step it was planned as when that is the step whose turn it is,
    // so a kept block keeps its id: label them first, then hand out.
    const isStep = (sid: string | undefined): sid is string => !!sid && steps.some((s) => s.id === sid);
    const labelled = blocks.map((b) => {
      const own = ownStep(b);
      return { ...b, taskId: isStep(own) ? own : steps[0]!.id };
    });
    const unmet = new Map<string, number>();
    const cut = steps.length > 0
      ? orderSteps([...out.filter((b) => b.taskId && steps.some((s) => s.id === b.taskId)), ...labelled], steps, now, mint, held, unmet, schedule)
      : labelled;
    for (const b of cut) if (!out.includes(b)) out.push(b);
    // A step that kept its label because the order was already right reports nothing: count it here.
    if (!unmet.size) {
      for (const s of steps) {
        const has = cut.filter((b) => b.taskId === s.id && b.end > now).reduce((m, b) => m + (b.end - Math.max(b.start, now)), 0);
        unmet.set(s.id, Math.max(0, s.remainingMin - has / MS_PER_MIN));
      }
    }
    // The folded quest's shortfall becomes its steps'.
    const issue = restated.find((i) => i.taskId === id);
    restated = restated.filter((i) => i.taskId !== id);
    if (issue) restated = restateStepIssues([...restated, ...steps.slice(0, 1).map((s) => ({ ...issue, taskId: s.id }))], unmet, steps);
  }
  return { schedule: out.sort((a, b) => a.start - b.start || a.end - b.end), issues: restated };
}
