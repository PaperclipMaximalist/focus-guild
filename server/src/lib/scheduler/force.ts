/**
 * What a member asks of the plan by hand, held to (owner, 2026-12-23: tasks
 * "cannot be dragged and dropped, nor forceswapped into another task, that
 * can be either picked or randomized").
 *
 *   dropBlock    a drag. The day is laid out again in the new order, as
 *                `reorder_block` always did. The planner's own passes (taking
 *                turns between quests, steps in order) used to undo about a
 *                third of drops with nothing said. When they would, the block
 *                is pinned where it was dropped instead, unless that leaves
 *                a deadline shorter of time than it was. `asked` is false
 *                when it is not beside the quest it was dropped next to.
 *   swapQuest    another quest takes a block's place, pinned there, and the
 *                quest that was there takes the other's next place, or goes
 *                back to the planner when it had none.
 *   swapOptions  the quests that could take a block's place, one line per
 *                quest (a quest with steps is offered as its next open step).
 *
 * Pure: the caller passes the clock and the re-plan.
 */

import { applyEdit, EditRefused, holdLabel } from './edits.js';
import { stepOrder } from './steps.js';
import type { Block, Schedule, SchedulerResult, Task } from './types.js';

const MIN_MS = 60_000;
/** The shortest block worth swapping something into (or all of a quest that short). */
const LEAST_MIN = 15;
/** What is left of a block under way counts as a slot of at least this. */
const LEAST_NOW_MIN = 25;
/** A swap that would leave less than this of the quest behind takes it all. */
const CRUMB_MIN = 10;
/** A neighbour's sitting this close to where it was still counts as the one dropped beside. */
const NEAR_MS = 90 * MIN_MS;

export type Replan = (blocks: Schedule) => SchedulerResult;

export interface ForceContext {
  tasks: readonly Task[];
  now: number;
  /** Minutes between two blocks. */
  gapMin?: number;
  /** The quest this device's timer runs on. */
  timingQuestId?: string;
  /** Was this block worked on already? Then the part behind now stays as a record. */
  worked?: (b: Block) => boolean;
}

const lengthOf = (b: Block) => b.end - b.start;
const isWork = (b: Block) => b.type === 'work' && !!b.taskId;
const nextMinute = (now: number) => Math.ceil(now / MIN_MS) * MIN_MS;
const shortBy = (r: SchedulerResult) => r.feasibilityReport.issues.reduce((m, i) => m + i.shortfallMin, 0);

/** The quest a task belongs to: a step counts as its quest. */
const rootOf = (t: Task | undefined, id: string | null) => t?.parentId ?? id;

function targetOf(schedule: Schedule, blockId: string, ctx: ForceContext): Block {
  const target = schedule.find((b) => b.id === blockId);
  if (!target || !isWork(target)) throw new EditRefused('That block is not on the plan any more. Reload the page.');
  if (target.end <= ctx.now) throw new EditRefused('That block has already passed.');
  return target;
}

/** The block a swap is asked for: as targetOf, and not one the timer is running on. */
function swapTarget(schedule: Schedule, blockId: string, ctx: ForceContext): Block {
  const target = targetOf(schedule, blockId, ctx);
  if (target.start < ctx.now && ctx.timingQuestId && ctx.timingQuestId === target.taskId) {
    throw new EditRefused('The timer is running on this quest. Stop it first, then swap.');
  }
  return target;
}

// ─── Drag ────────────────────────────────────────────────────────────────────

/**
 * Is the moved block itself right beside the block it was dropped next to?
 * By block, not by quest: a quest may have several sittings in a day, and
 * landing beside a later one is not what was asked. The planner may hand the
 * neighbour's sitting to another block of the same quest at about that time.
 */
function landed(schedule: Schedule, moved: Block, anchor: Block, before: boolean, now: number): boolean {
  const ahead = schedule.filter((b) => isWork(b) && b.end > now).sort((a, b) => a.start - b.start);
  const i = ahead.findIndex((b) => b.id === moved.id && b.taskId === moved.taskId);
  const by = i < 0 ? undefined : ahead[before ? i + 1 : i - 1];
  if (!by || by.taskId !== anchor.taskId) return false;
  if (by.id === anchor.id) return true;
  return !anchor.locked && Math.abs(by.start - anchor.start) <= NEAR_MS;
}

export function dropBlock(
  schedule: Schedule,
  edit: { blockId: string; beforeId?: string; afterId?: string },
  ctx: ForceContext,
  replan: Replan,
): { result: SchedulerResult; pinned: boolean; asked: boolean; pushed?: Block } {
  const { now } = ctx;
  const moved = schedule.find((b) => b.id === edit.blockId);
  const anchor = schedule.find((b) => b.id === (edit.beforeId ?? edit.afterId));
  if (!moved || !anchor || !isWork(moved) || moved.id === anchor.id) {
    throw new EditRefused('That block is not on the plan any more. Reload the page.');
  }
  const wasPinned = moved.locked;
  const before = !!edit.beforeId;
  // A pinned block is moved by hand like any other: the pin goes with it.
  const free = wasPinned ? schedule.map((b) => (b.id === moved.id ? { ...b, locked: false } : b)) : schedule;

  let refusal: EditRefused | null = null;
  let plain: SchedulerResult | null = null;
  try {
    plain = replan(applyEdit(free, { kind: 'reorder_block', ...edit }, now));
  } catch (e) {
    if (!(e instanceof EditRefused)) throw e;
    refusal = e;
  }
  if (plain && !wasPinned && landed(plain.schedule, moved, anchor, before, now)) {
    return { result: plain, pinned: false, asked: true };
  }

  // Pinned where it was dropped: the first of these places that is free, keeps
  // the order asked for, and costs no deadline more time than leaving it would.
  const short = shortBy(replan(schedule));
  const gap = (ctx.gapMin ?? 0) * MIN_MS;
  const len = lengthOf(moved);
  const holds = schedule.filter((b) => b.id !== moved.id && b.end > now && (b.type === 'fixed' || b.locked || (b.start < now && b.end > now)));
  const starts = before
    ? [anchor.start, anchor.start - gap - len]
    : [anchor.end - len, anchor.end + gap, ...(plain ? plain.schedule.filter((b) => b.taskId === anchor.taskId && b.end > now).map((b) => b.end + gap) : [])];
  let near: SchedulerResult | null = null;
  for (const at of starts) {
    const start = Math.max(nextMinute(now), Math.round(at / MIN_MS) * MIN_MS);
    if (holds.some((h) => h.start < start + len && start < h.end)) continue;
    // Handed to the planner in the order asked for, so what is left of the day keeps it.
    const pinned = free.map((b) => (b.id === moved.id ? { ...b, start, end: start + len, locked: true } : b));
    const r = replan(pinned);
    if (shortBy(r) > short) continue;
    if (landed(r.schedule, moved, anchor, before, now)) return { result: r, pinned: true, asked: true };
    // The time it was dropped at, on the right side of where it was, though other quests took the places beside it.
    if (anchor.start > moved.start ? start > moved.start : start < moved.start) near ??= r;
  }
  // Dropped right before a pinned block with no room ahead of it: that block makes way, and stays pinned.
  if (before && anchor.locked && anchor.start > now) {
    const start = anchor.start;
    const next = { ...anchor, start: start + len + gap, end: start + len + gap + lengthOf(anchor) };
    if (!holds.some((h) => h.id !== anchor.id && h.start < next.end && start < h.end)) {
      const r = replan(free
        .map((b) => (b.id === anchor.id ? next : b.id === moved.id ? { ...b, start, end: start + len, locked: true } : b))
        .sort((a, b) => a.start - b.start));
      if (shortBy(r) <= short && landed(r.schedule, moved, anchor, before, now)) {
        return { result: r, pinned: true, asked: true, pushed: r.schedule.find((b) => b.id === anchor.id) ?? next };
      }
    }
  }
  if (near) return { result: near, pinned: true, asked: false };
  if (!plain) throw refusal!;
  // Nowhere it can be held: the planner's own answer, and the caller says so.
  if (wasPinned) throw new EditRefused("Can't move it there without missing a deadline.");
  return { result: plain, pinned: false, asked: false };
}

// ─── Swap ────────────────────────────────────────────────────────────────────

/** Where a swapped-in quest would sit: from the block's start (or now), for how long, up to what holds the time. */
function slotOf(schedule: Schedule, target: Block, now: number) {
  const start = Math.max(target.start, nextMinute(now));
  const underWay = target.start < now;
  const want = underWay ? Math.max(target.end - start, Math.min(lengthOf(target), LEAST_NOW_MIN * MIN_MS)) : lengthOf(target);
  const hold = schedule
    .filter((b) => b.id !== target.id && b.start >= start && (b.type === 'fixed' || b.locked))
    .sort((a, b) => a.start - b.start)[0];
  return { start, want, hold, room: hold ? hold.start - start : Infinity };
}

/** How long the quest gets in that slot, or why it can't have it. */
function fitOf(task: Task, slot: ReturnType<typeof slotOf>, now: number): { minutes: number } | { why: string } {
  const left = Math.round(task.remainingMin) * MIN_MS;
  const least = Math.min(left, LEAST_MIN * MIN_MS);
  const before = slot.hold ? ` before ${holdLabel(slot.hold)}` : '';
  let len: number;
  if (task.oneGo) len = left;
  else {
    len = Math.min(left, slot.want);
    if (left - len < CRUMB_MIN * MIN_MS) len = left;
    len = Math.min(len, slot.room);
  }
  if (len > slot.room) return { why: `Needs ${Math.round(left / MIN_MS)} min in one go${before}` };
  if (len < least) return { why: `No room${before}` };
  if (task.notBefore !== undefined && task.notBefore > slot.start) return { why: 'Put off until later' };
  // Late already: any time is a good time. Otherwise a block after the deadline helps nobody.
  if (task.deadline > now && slot.start + len > task.deadline) return { why: 'Due before this time' };
  return { minutes: Math.round(len / MIN_MS) };
}

/** The tasks a swap can name: each quest once, a quest with steps as its first step still to plan. */
function offered(schedule: Schedule, tasks: readonly Task[], now: number): Task[] {
  const pinnedMin = new Map<string, number>();
  for (const b of schedule) {
    if (isWork(b) && b.locked && b.end > now) pinnedMin.set(b.taskId!, (pinnedMin.get(b.taskId!) ?? 0) + (b.end - Math.max(b.start, now)) / MIN_MS);
  }
  const open = tasks
    .map((t) => ({ ...t, remainingMin: t.remainingMin - (pinnedMin.get(t.id) ?? 0) }))
    .filter((t) => t.status !== 'done' && t.remainingMin >= 1);
  const steps = open.filter((t) => t.parentId).sort(stepOrder);
  const first = new Map<string, string>();
  for (const s of steps) if (!first.has(s.parentId!)) first.set(s.parentId!, s.id);
  // A quest's own remainder waits for its steps.
  return open.filter((t) => (t.parentId ? first.get(t.parentId) === t.id : !first.has(t.id)));
}

export interface SwapOption {
  questId: string;
  /** Minutes it would take here; 0 when it can't. */
  minutes: number;
  /** Where it is planned now (its next block that can move), epoch ms; null when nowhere. */
  plannedAt: number | null;
  /** Why it can't go here, in the member's words; null when it can. */
  why: string | null;
}

/** The first block ahead of this quest that can move: what a swap trades places with. */
function nextOf(schedule: Schedule, tasks: ReadonlyMap<string, Task>, task: Task, except: string, now: number): Block | null {
  return (
    schedule
      .filter((b) => {
        if (!isWork(b) || b.locked || b.id === except || b.start < now) return false;
        return rootOf(tasks.get(b.taskId!), b.taskId) === rootOf(task, task.id);
      })
      .sort((a, b) => a.start - b.start)[0] ?? null
  );
}

export function swapOptions(schedule: Schedule, blockId: string, ctx: ForceContext): SwapOption[] {
  const target = swapTarget(schedule, blockId, ctx);
  const byId = new Map(ctx.tasks.map((t) => [t.id, t]));
  const here = rootOf(byId.get(target.taskId!), target.taskId);
  const slot = slotOf(schedule, target, ctx.now);
  return offered(schedule, ctx.tasks, ctx.now)
    .filter((t) => rootOf(t, t.id) !== here)
    .map((t) => {
      const fit = fitOf(t, slot, ctx.now);
      return {
        questId: t.id,
        minutes: 'minutes' in fit ? fit.minutes : 0,
        plannedAt: nextOf(schedule, byId, t, target.id, ctx.now)?.start ?? null,
        why: 'why' in fit ? fit.why : null,
      };
    })
    // Soonest in the plan first, then the ones with no time yet, then the ones that can't go here.
    .sort((a, b) => Number(!!a.why) - Number(!!b.why) || (a.plannedAt ?? Infinity) - (b.plannedAt ?? Infinity) || 0);
}

/** The plan with `questId` in the block's place, before it is laid out again. */
export function swapQuest(schedule: Schedule, edit: { blockId: string; questId: string }, ctx: ForceContext): Schedule {
  const { now } = ctx;
  const target = swapTarget(schedule, edit.blockId, ctx);
  const byId = new Map(ctx.tasks.map((t) => [t.id, t]));
  const task = offered(schedule, ctx.tasks, now).find((t) => t.id === edit.questId);
  if (!task) throw new EditRefused('That quest is not open any more. Pick another one.');
  if (rootOf(task, task.id) === rootOf(byId.get(target.taskId!), target.taskId)) {
    throw new EditRefused('That quest already has this time.');
  }
  const slot = slotOf(schedule, target, now);
  const fit = fitOf(task, slot, now);
  if ('why' in fit) throw new EditRefused(`${fit.why}. Pick another one.`);

  const end = slot.start + fit.minutes * MIN_MS;
  const other = nextOf(schedule, byId, task, target.id, now);
  const out: Schedule = [];
  for (const b of schedule) {
    if (b.id === target.id) {
      // Work already done in this block stays behind as its own record.
      if (b.start < now && ctx.worked?.(b)) out.push({ ...b, id: `${b.id}@${Math.round(b.start / MIN_MS)}`, end: slot.start, locked: false });
      out.push({ ...b, start: slot.start, end, taskId: task.id, locked: true, note: null });
    } else if (other && b.id === other.id) {
      // The quest that was here takes the other's place, for as long as it had.
      out.push({ ...b, taskId: target.taskId, end: b.start + (slot.want || lengthOf(target)), note: null });
    } else out.push(b);
  }
  return out.sort((a, b) => a.start - b.start || a.end - b.end);
}
