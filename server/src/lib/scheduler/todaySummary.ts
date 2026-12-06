/**
 * How much of today's time the plan uses, for the plan's summary: the client
 * offers "Fill the rest of today" (a re-plan with `fillToday`) when today
 * has room the plan left open and there is work that could go in it.
 *
 * "Open" is free time the planner itself would count: today's window from
 * where it starts (`from`: the working hours' start while that is ahead, else
 * now; see available.ts windowStart) to where it stops, less every block
 * (work, breaks, busy times, routines), less the gap kept either side of a
 * quest and the meal, in stretches of at least a sitting. The night before
 * the working day is never counted (W3.1). Pure.
 */

import { buildDayInfo, isToday, MIN_SITTING_MIN, minSitting } from './budget.js';
import { userMidnightUtc, workDayEndUtc, workDayStartUtc } from './tz.js';
import type { Block, Task, UserConfig } from './types.js';

const MS_PER_MIN = 60_000;
/** Open time shorter than this isn't worth offering to fill. */
export const FILL_OFFER_MIN = 15;

export interface TodaySummary {
  /** Today is a day off (Settings, "Days I plan work"). */
  dayOff: boolean;
  /** Minutes from the window's start (now, or the working hours' start while ahead) to the end of today's work. */
  availableMin: number;
  /** Minutes of quest work planned in that time. */
  plannedMin: number;
  /** Minutes still open for a quest: stretches that hold the smallest block the planner would place, with its rests (X4.4). */
  openMin: number;
  /** Share of the available time the plan uses, 0 to 1. */
  usedShare: number;
  /**
   * Minutes of open quests planned after today, or not planned at all, that
   * could go today. Not the minutes of a quest due later today that the plan
   * could not fit before its deadline: that is a shortfall, and a fill would
   * not place it (round 5B). Once its deadline has passed it is late work and
   * counts again.
   */
  waitingMin: number;
  /** Open time and waiting work: "Fill the rest of today" would add something. */
  canFill: boolean;
  /** Minutes of focus and hours logged today, in the member's day (the route reads them; 0 here otherwise). */
  loggedMin: number;
  /**
   * Round 4 (contract 3), all additive. Minutes of busy times, calendar
   * events and other fixed blocks (routines) inside the same window as
   * `availableMin`: "3h 45m free" is `availableMin - busyMin` (S4.5, N4.8).
   */
  busyMin: number;
  /** What today's done work is worth: quests finished today at their estimate (or their logged minutes, if more), plus minutes logged today on open quests. Passed time never counts. */
  doneMin: number;
  /**
   * `doneMin` plus today's planned work on open quests, every work block of
   * today at its whole planned length, whether it is past, on now or ahead
   * (R5.2, W5.10): "N% done" is doneMin / goalMin. It does not shrink with
   * the clock, and a missed block does not bring the ring nearer to closed.
   */
  goalMin: number;
  /**
   * Why today holds fewer quest minutes than its free time, when it does and
   * work is waiting: 'held' (the plan keeps today as it was: later work waits
   * for its own day). null otherwise. 'energy' is no longer sent (round 5B):
   * the planner sets no energy cap, so the energy check never limits today;
   * it stays in the type for callers that still name it.
   */
  limit: 'energy' | 'held' | null;
}

export interface TodaySummaryOptions {
  /** Today is a day off. */
  dayOff?: boolean;
  /** Where today's window starts (UTC ms); never before now. Default: now. */
  from?: number;
  /** Minutes of focus and hours logged today. */
  loggedMin?: number;
  /** What today's done work is worth (see `doneMinutes`). */
  doneMin?: number;
  /** Today's energy check (1 to 5). Accepted and ignored: it never limits today (round 5B). */
  energyLevel?: number | null;
}

/**
 * Today's planned work still owed on open quests (R5.2, W5.10): for each
 * open quest, the whole planned length of its work blocks that start in the
 * member's working day (past, on now or ahead, as reflow counts "today"),
 * never more than the quest has left (`remainingMin`, which already leaves
 * out logged time, so nothing in `doneMin` counts twice; and a missed block
 * that a re-plan placed again counts once). null without the quests (the
 * plan read back after a restart): the caller then counts the work ahead.
 */
export function openWorkToday(schedule: readonly Block[], tasks: readonly Task[], config: UserConfig, now: number): number | null {
  if (!tasks.length) return null;
  const tz = config.tzOffsetMin ?? 0;
  const dayStart = workDayStartUtc(now, tz, config.workingHours);
  const dayEnd = workDayEndUtc(now, tz, config.workingHours);
  const open = new Map<string, Task>();
  for (const t of tasks) if (t.status !== 'done') open.set(t.id, t);
  const planned = new Map<string, number>();
  for (const b of schedule) {
    if (b.type !== 'work' || !b.taskId || !open.has(b.taskId)) continue;
    if (!Number.isFinite(b.start) || !Number.isFinite(b.end) || b.start < dayStart || b.start >= dayEnd) continue;
    planned.set(b.taskId, (planned.get(b.taskId) ?? 0) + Math.max(0, b.end - b.start) / MS_PER_MIN);
  }
  let total = 0;
  for (const [id, min] of planned) total += Math.min(min, Math.max(0, open.get(id)!.remainingMin));
  return Math.round(total);
}

/** Minutes covered by `blocks` inside [from, to], overlaps counted once. */
export function minutesInside(blocks: ReadonlyArray<{ start: number; end: number }>, from: number, to: number): number {
  const spans = blocks
    .map((b) => ({ start: Math.max(b.start, from), end: Math.min(b.end, to) }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);
  let total = 0;
  let cursor = -Infinity;
  for (const s of spans) {
    const start = Math.max(s.start, cursor);
    if (s.end > start) total += s.end - start;
    cursor = Math.max(cursor, s.end);
  }
  return Math.round(total / MS_PER_MIN);
}

/**
 * The shortest block the planner would place for the work that is waiting:
 * the smallest sitting among the waiting quests (a small one goes in
 * whole), never under FILL_OFFER_MIN, never over MIN_SITTING_MIN.
 */
export function smallestSitting(waiting: ReadonlyArray<{ task: Task; left: number }>): number {
  let least = MIN_SITTING_MIN;
  for (const { task, left } of waiting) least = Math.min(least, minSitting(task, Math.ceil(left)));
  return Math.max(FILL_OFFER_MIN, least);
}

export function todaySummary(
  schedule: readonly Block[],
  tasks: readonly Task[],
  config: UserConfig,
  now: number,
  options: boolean | TodaySummaryOptions = {},
): TodaySummary {
  const opts: TodaySummaryOptions = typeof options === 'boolean' ? { dayOff: options } : options;
  const dayOff = opts.dayOff ?? false;
  const loggedMin = Math.max(0, Math.round(opts.loggedMin ?? 0));
  const doneMin = Math.max(0, Math.round(opts.doneMin ?? 0));
  const none: TodaySummary = {
    dayOff, availableMin: 0, plannedMin: 0, openMin: 0, usedShare: 0, waitingMin: 0, canFill: false, loggedMin,
    busyMin: 0, doneMin, goalMin: doneMin, limit: null,
  };
  if (dayOff) return none;
  // Today's open work at its whole planned length (R5.2, W5.10); also after
  // hours, so a day with missed blocks does not end with a full ring.
  const owed = openWorkToday(schedule, tasks, config, now);
  if (owed !== null) none.goalMin = doneMin + owed;
  const ahead = schedule.filter((b) => Number.isFinite(b.start) && b.end > now);
  const day = buildDayInfo(config, now, ahead)[0];
  const bare = buildDayInfo(config, now, [])[0];
  if (!day || !bare || !isToday(bare, now, config.tzOffsetMin ?? 0) || bare.workStart >= bare.workEnd) return none;

  // The night before the working day is not today's time, even when the
  // slider was set in it and the planner's own day starts at now.
  const from = Math.max(now, bare.workStart, opts.from ?? now);
  const to = bare.workEnd;
  if (to <= from) return none;
  const availableMin = Math.max(0, Math.round((to - from) / MS_PER_MIN));
  const work = (b: Block) => b.type === 'work' && !!b.taskId;
  const inToday = (b: Block) => Math.max(0, Math.min(b.end, to) - Math.max(b.start, from)) / MS_PER_MIN;
  const plannedMin = Math.round(ahead.filter(work).reduce((m, b) => m + inToday(b), 0));
  const busyMin = minutesInside(ahead.filter((b) => b.type === 'fixed'), from, to);

  // Work that could come into today: quest minutes planned on a later day,
  // or not planned at all, for quests that may be worked on today. A quest
  // due later today (before midnight, or before the window's end if that is
  // later) has nowhere else to go: what the plan did not fit before its
  // deadline is a shortfall that a fill would not place, so it does not wait
  // (round 5B). Once the deadline has passed the quest is late (`late`, or its
  // own deadline behind now): the planner puts late work first, and a fill
  // can add it, so it counts again.
  const todayEnd = Math.max(to, userMidnightUtc(now, config.tzOffsetMin ?? 0) + 24 * 60 * MS_PER_MIN);
  const shortToday = (t: Task) => !t.late && t.deadline > now && t.deadline <= todayEnd;
  const placed = new Map<string, number>();
  // A block that has begun counts whole, as the planner counts it (W5.1: a
  // block nobody timed is kept whole on now). Counted only from now on, the
  // minutes already behind it read as work waiting, and from 15 minutes into
  // such a block the Fill card was offered and added nothing (pre-deploy review, M1).
  const placedMin = (b: Block) => (b.start < now ? Math.max(0, Math.min(b.end, to) - b.start) / MS_PER_MIN : inToday(b));
  for (const b of ahead) if (work(b) && b.start < to) placed.set(b.taskId!, (placed.get(b.taskId!) ?? 0) + placedMin(b));
  // Two more kinds of work a fill cannot bring into today (round 5B, the
  // director's check): minutes pinned to a later day (a block moved there by
  // hand stays there), and a quest done in one go that is longer than the
  // longest free stretch left today.
  const pinnedLater = new Map<string, number>();
  for (const b of ahead) {
    if (work(b) && b.locked && b.start >= to) pinnedLater.set(b.taskId!, (pinnedLater.get(b.taskId!) ?? 0) + (b.end - b.start) / MS_PER_MIN);
  }
  const freeToday = day.key === bare.key
    ? day.freeIntervals.map((iv) => Math.max(0, Math.min(iv.end, to) - Math.max(iv.start, from)) / MS_PER_MIN)
    : [];
  const longestFree = freeToday.reduce((m, len) => Math.max(m, len), 0);
  const waiting: Array<{ task: Task; left: number }> = [];
  for (const t of tasks) {
    if (t.status === 'done' || (t.notBefore ?? 0) >= to || shortToday(t)) continue;
    const left = t.remainingMin - (placed.get(t.id) ?? 0) - (pinnedLater.get(t.id) ?? 0);
    if (left < 1 || (t.oneGo && left > longestFree)) continue;
    waiting.push({ task: t, left });
  }
  let waitingMin = waiting.reduce((m, w) => m + w.left, 0);
  // Without the quests (the plan read back after a restart), what the plan
  // holds for later days and has not pinned there is the work that is waiting.
  if (!tasks.length) waitingMin = ahead.filter((b) => work(b) && !b.locked && b.start >= to).reduce((m, b) => m + (b.end - b.start) / MS_PER_MIN, 0);
  waitingMin = Math.round(waitingMin);

  // Open time counts only where the planner would really put a block: a
  // stretch long enough for the smallest sitting of the waiting work with
  // the rest kept on both sides (X4.4). A 20-minute hole before a lecture
  // used to be offered, and "Fill the rest of today" then added nothing.
  const chunk = smallestSitting(waiting);
  const rest = Math.max(0, config.gapMin ?? 0);
  const openMin = Math.round(freeToday.reduce((m, len) => (len >= chunk + 2 * rest ? m + len : m), 0));
  const canFill = openMin >= chunk && waitingMin >= FILL_OFFER_MIN;
  // Free time the plan left open while work waits: say why (W4.5). Never
  // 'energy': the energy check does not take minutes out of today (round 5B).
  const limit: TodaySummary['limit'] = canFill ? 'held' : null;

  return {
    dayOff,
    availableMin,
    plannedMin,
    openMin,
    usedShare: availableMin > 0 ? Math.min(1, Math.round(((availableMin - openMin) / availableMin) * 100) / 100) : 0,
    waitingMin,
    canFill,
    loggedMin,
    busyMin,
    doneMin,
    goalMin: doneMin + (owed ?? plannedMin),
    limit,
  };
}

/** A quest as `doneMinutes` reads it. */
export interface DoneQuestRow {
  id: string;
  /** The quest it is a step of, if any. */
  parentId: string | null;
  estimatedMinutes: number;
  /** Finished within the member's day (a quest, a step, or a routine ticked today). */
  completedToday: boolean;
}

/**
 * What today's done work is worth, in minutes (contract 3, W4.3, N4.3,
 * R4.2): each quest finished today at its estimate, or at the minutes logged
 * on it today if more; plus the minutes logged today on quests not finished.
 * A step finished with the quest it belongs to counts inside that quest (the
 * quest's estimate covers its steps), with its logged minutes. Minutes
 * logged on a quest the rows don't know (deleted since) still count.
 * `loggedByQuest`: today's focus and hours minutes, by quest id. Pure.
 */
export function doneMinutes(rows: readonly DoneQuestRow[], loggedByQuest: ReadonlyMap<string, number>): number {
  const byId = new Map(rows.map((r) => [r.id, r]));
  /** The finished-today quest a row counts inside: the highest finished one above it (or itself), or null. */
  const unitOf = (id: string): string | null => {
    let unit: string | null = null;
    let at: DoneQuestRow | undefined = byId.get(id);
    const seen = new Set<string>();
    while (at && !seen.has(at.id)) {
      seen.add(at.id);
      if (at.completedToday) unit = at.id;
      at = at.parentId ? byId.get(at.parentId) : undefined;
    }
    return unit;
  };
  const unitLogged = new Map<string, number>();
  let loose = 0;
  for (const [id, minutes] of loggedByQuest) {
    if (!(minutes > 0)) continue;
    const unit = unitOf(id);
    if (unit) unitLogged.set(unit, (unitLogged.get(unit) ?? 0) + minutes);
    else loose += minutes;
  }
  let total = loose;
  for (const r of rows) {
    if (!r.completedToday || unitOf(r.id) !== r.id) continue;
    total += Math.max(Math.max(0, r.estimatedMinutes || 0), unitLogged.get(r.id) ?? 0);
  }
  return Math.round(total);
}

/**
 * The minutes in activity-log rows of focus sessions and hour entries (their
 * `data.minutes`, as logTime writes it). Rows without a readable number count
 * nothing.
 */
export function loggedMinutes(rows: ReadonlyArray<{ data: unknown }>): number {
  let total = 0;
  for (const r of rows) {
    const m = typeof r.data === 'object' && r.data !== null ? (r.data as { minutes?: unknown }).minutes : undefined;
    if (typeof m === 'number' && Number.isFinite(m) && m > 0) total += m;
  }
  return Math.round(total);
}
