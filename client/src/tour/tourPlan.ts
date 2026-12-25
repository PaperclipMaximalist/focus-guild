/**
 * The plan as the tour shows it, worked out without React.
 *
 *   planPreview  the next few blocks of the member's real plan: today's, or
 *                the next day's that has any;
 *   loseTime     the same day with some time gone, for "pretend I lost 30
 *                minutes". It only shows what a re-plan does (what is left
 *                starts later, what no longer fits goes to another day). It
 *                never touches the real plan, and the screen says so.
 */

import type { Quest, ScheduleBlock } from '../lib/api';

/** The Bible's hard rule: at most five quests on a default view. */
export const PREVIEW_MAX = 5;
/** Between two quests, as the planner leaves by default. */
const GAP_MS = 5 * 60_000;

export interface PlanRow {
  id: string;
  title: string;
  startMs: number;
  endMs: number;
  /** The planner's own "why now". */
  reason: string | null;
}

export interface PlanPreview {
  rows: PlanRow[];
  /** "today", "tomorrow" or a weekday. */
  day: string;
  isToday: boolean;
  /** Quests with a time in the plan that are not in `rows`. */
  more: number;
  /** Times on that day the member is not free, which work steps around. */
  taken: Array<{ startMs: number; endMs: number }>;
}

const startOfDay = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

function dayName(ms: number, now: number): string {
  const days = Math.round((startOfDay(ms) - startOfDay(now)) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return new Date(ms).toLocaleDateString(undefined, { weekday: 'long' });
}

export function planPreview(
  schedule: readonly ScheduleBlock[],
  quests: Record<string, Pick<Quest, 'title' | 'status'> | undefined>,
  now: number,
  /** When today's time runs out (ms), which can be past midnight; NaN when not known. */
  untilMs = NaN,
): PlanPreview | null {
  // The day the member is in lasts until their time runs out: at 11 PM with two hours to spend, 12:30 AM is today.
  const nextMidnight = startOfDay(startOfDay(now) + 36 * 3_600_000);
  const todayEnd = Number.isFinite(untilMs) ? Math.max(nextMidnight, untilMs) : nextMidnight;
  const dayOf = (iso: string) => {
    const ms = Date.parse(iso);
    return ms < todayEnd ? startOfDay(now) : startOfDay(ms);
  };
  const ahead = schedule
    .filter((b) => b.type === 'work' && b.taskId && Date.parse(b.end) > now)
    .filter((b) => quests[b.taskId!] && quests[b.taskId!]!.status !== 'COMPLETE')
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const first = ahead[0];
  if (!first) return null;
  const day = dayOf(first.start);
  const shown = ahead.filter((b) => dayOf(b.start) === day).slice(0, PREVIEW_MAX);
  const shownIds = new Set(shown.map((b) => b.taskId));
  return {
    rows: shown.map((b) => ({
      id: b.id,
      title: quests[b.taskId!]!.title,
      startMs: Date.parse(b.start),
      endMs: Date.parse(b.end),
      reason: b.reason ?? null,
    })),
    day: dayName(day, now),
    isToday: day === startOfDay(now),
    more: new Set(ahead.map((b) => b.taskId).filter((id) => !shownIds.has(id))).size,
    taken: schedule
      .filter((b) => (b.type === 'fixed' || b.type === 'calendar') && dayOf(b.start) === day)
      .map((b) => ({ startMs: Date.parse(b.start), endMs: Date.parse(b.end) }))
      .sort((a, b) => a.startMs - b.startMs),
  };
}

export interface LostRow {
  row: PlanRow;
  /** Its new start; null when it no longer fits that day. */
  startMs: number | null;
}

/** Half an hour, or a quarter when the whole day is short. */
export function minutesToLose(rows: readonly PlanRow[], untilMs: number): number {
  const first = rows[0];
  return first && untilMs - first.startMs >= 60 * 60_000 ? 30 : 15;
}

export function loseTime(
  rows: readonly PlanRow[],
  taken: PlanPreview['taken'],
  minutes: number,
  untilMs: number,
): LostRow[] {
  let at = (rows[0]?.startMs ?? 0) + minutes * 60_000;
  return rows.map((row) => {
    const length = row.endMs - row.startMs;
    let start = at;
    for (const t of taken) if (start < t.endMs && start + length > t.startMs) start = t.endMs;
    if (start + length > untilMs) return { row, startMs: null };
    at = start + length + GAP_MS;
    return { row, startMs: start };
  });
}
