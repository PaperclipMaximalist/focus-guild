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
 * When today's work stops after a fuel check that says `minutes` are free:
 * that long from now, but never past the end of the member's day (their
 * local midnight, or the close of a session that runs past midnight).
 */
export function availableUntilFromCheckIn(now: number, minutes: number, tzOffsetMin: number, hours: HoursWindow): number {
  const dayEnd = workDayEndUtc(now, tzOffsetMin, hours);
  return Math.min(now + Math.max(0, Math.round(minutes)) * MS_PER_MIN, dayEnd);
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
