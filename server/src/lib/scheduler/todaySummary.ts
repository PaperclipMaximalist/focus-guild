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

import { buildDayInfo, isToday } from './budget.js';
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
  /** Minutes still open for a quest (stretches of 15 minutes or more). */
  openMin: number;
  /** Share of the available time the plan uses, 0 to 1. */
  usedShare: number;
  /** Minutes of open quests planned after today, or not planned at all, that could go today. */
  waitingMin: number;
  /** Open time and waiting work: "Fill the rest of today" would add something. */
  canFill: boolean;
  /** Minutes of focus and hours logged today, in the member's day (the route reads them; 0 here otherwise). */
  loggedMin: number;
}

export interface TodaySummaryOptions {
  /** Today is a day off. */
  dayOff?: boolean;
  /** Where today's window starts (UTC ms); never before now. Default: now. */
  from?: number;
  /** Minutes of focus and hours logged today. */
  loggedMin?: number;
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
  const none: TodaySummary = { dayOff, availableMin: 0, plannedMin: 0, openMin: 0, usedShare: 0, waitingMin: 0, canFill: false, loggedMin };
  if (dayOff) return none;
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
  const openMin = Math.round(
    day.key === bare.key
      ? day.freeIntervals.reduce((m, iv) => {
          const len = Math.max(0, Math.min(iv.end, to) - Math.max(iv.start, from)) / MS_PER_MIN;
          return len >= FILL_OFFER_MIN ? m + len : m;
        }, 0)
      : 0,
  );

  // Work that could come into today: quest minutes planned on a later day,
  // or not planned at all, for quests that may be worked on today.
  const placed = new Map<string, number>();
  for (const b of ahead) if (work(b) && b.start < to) placed.set(b.taskId!, (placed.get(b.taskId!) ?? 0) + inToday(b));
  let waitingMin = 0;
  for (const t of tasks) {
    if (t.status === 'done' || (t.notBefore ?? 0) >= to) continue;
    const left = t.remainingMin - (placed.get(t.id) ?? 0);
    if (left >= 1) waitingMin += left;
  }
  // Without the quests (the plan read back after a restart), what the plan
  // holds for later days is the work that is waiting.
  if (!tasks.length) waitingMin = ahead.filter((b) => work(b) && b.start >= to).reduce((m, b) => m + (b.end - b.start) / MS_PER_MIN, 0);
  waitingMin = Math.round(waitingMin);

  return {
    dayOff,
    availableMin,
    plannedMin,
    openMin,
    usedShare: availableMin > 0 ? Math.min(1, Math.round(((availableMin - openMin) / availableMin) * 100) / 100) : 0,
    waitingMin,
    canFill: openMin >= FILL_OFFER_MIN && waitingMin >= FILL_OFFER_MIN,
    loggedMin,
  };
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
