/**
 * "The time I have today": one value.
 *
 * There used to be two: the fuel check's free hours (a ceiling inside the
 * working hours, silently ignored once the slider had been moved) and the
 * Route's "Time available" slider (when today's work stops). They disagreed
 * on the same screen (SV7, SD4, WD3, NV4). Now the fuel check sets the
 * slider's value, `availableUntil` in the member's scheduler settings, and
 * the slider is what the plan uses.
 *
 * Pure: the clock and the member's hours are passed in.
 */

import { todayEndInForce } from './budget.js';
import { workDayEndUtc, workDayMidnightUtc, workWindowUtc, type HoursWindow } from './tz.js';
import type { FeasibilityIssue, Task } from './types.js';

const MS_PER_MIN = 60_000;
/** Two ends this close are the same time. */
const SAME_TIME_MS = 5 * MS_PER_MIN;

/**
 * Where "the time I have today" starts (W3.1, N3.2, X3.1): the start of
 * today's working hours while it is still ahead, else now. Asked at 01:00
 * with hours 9 to 18, three hours means 09:00 to 12:00, not 01:00 to 04:00.
 * During the working hours, or after they end (an evening session is a real
 * choice), it is now. For hours that run past midnight, 01:00 inside a 22 to
 * 06 session is now; the day is the one the session started on.
 */
export function windowStart(now: number, tzOffsetMin: number, hours: HoursWindow): number {
  const { start } = workWindowUtc(workDayMidnightUtc(now, tzOffsetMin, hours), hours);
  return now < start ? start : now;
}

/**
 * When today's work stops after a fuel check that says `minutes` are free:
 * that long from the window's start (windowStart), but never past the end of
 * the member's day (their local midnight, or the close of a session that runs
 * past midnight).
 */
export function availableUntilFromCheckIn(now: number, minutes: number, tzOffsetMin: number, hours: HoursWindow): number {
  const dayEnd = workDayEndUtc(now, tzOffsetMin, hours);
  return Math.min(windowStart(now, tzOffsetMin, hours) + Math.max(0, Math.round(minutes)) * MS_PER_MIN, dayEnd);
}

/**
 * The slider's end: `minutes` from the window's start (POST
 * /schedule/:id/available). Not capped at midnight, as before: the slider
 * may run a session past it.
 */
export function availableUntilFromSlider(now: number, minutes: number, tzOffsetMin: number, hours: HoursWindow): number {
  return windowStart(now, tzOffsetMin, hours) + Math.max(0, Math.round(minutes)) * MS_PER_MIN;
}

/**
 * No work for today before the window starts: each quest waits until `from`
 * (its `notBefore`), which every pass of the planner honours. With the
 * slider set in the night the planner's own day starts at now, and this is
 * what keeps 01:00 free. Returns the tasks as they were when `from` is now.
 */
export function holdUntilWindow<T extends Task>(tasks: T[], from: number, now: number): T[] {
  if (!(from > now)) return tasks;
  return tasks.map((t) => ((t.notBefore ?? 0) >= from ? t : { ...t, notBefore: from }));
}

/** The suggestion that offers working on until `until` today (the client shows "Work until 11:59 PM"). */
export const WORK_UNTIL = 'work_until:';

/**
 * A quest due tonight, after today's work stops (the working hours' end, or
 * the slider's), that won't fit: the first thing to offer is working on
 * until its deadline, before moving the deadline. Asked to move a real
 * deadline, a student due at 23:59 was in effect told to lie about it (SD4).
 *
 * Returns the issues with `work_until:<ISO time>` put first where it applies.
 */
export function offerWorkingLater(
  issues: FeasibilityIssue[],
  tasks: Task[],
  config: { tzOffsetMin?: number; workingHours: HoursWindow; todayEndsAt?: number },
  now: number,
): FeasibilityIssue[] {
  const tz = config.tzOffsetMin ?? 0;
  const dayEnd = workDayEndUtc(now, tz, config.workingHours);
  const windowEnd = workWindowUtc(workDayMidnightUtc(now, tz, config.workingHours), config.workingHours).end;
  // Where today's work stops now: the slider's end while it is set for today, else the hours'.
  const stops = todayEndInForce(config, now) ? config.todayEndsAt! : windowEnd;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return issues.map((issue) => {
    const t = byId.get(issue.taskId);
    if (!t || t.undated || !Number.isFinite(t.deadline)) return issue;
    // (A slider set "until the deadline" lands a few seconds either side of it.)
    if (t.deadline <= now || t.deadline > dayEnd || t.deadline <= Math.max(stops, now) + SAME_TIME_MS) return issue;
    const offer = `${WORK_UNTIL}${new Date(t.deadline).toISOString()}`;
    return { ...issue, suggestions: [offer, ...issue.suggestions.filter((s) => !s.startsWith(WORK_UNTIL))] };
  });
}
