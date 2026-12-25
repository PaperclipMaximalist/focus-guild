/**
 * The weekly letter: what a week held, and one or two things the guild has
 * noticed about how this member works.
 *
 * Rules:
 * - Only what happened. No targets, nothing about what was not done, and a
 *   comparison with the week before only when it is a gain.
 * - A pattern is stated only when there is enough to see it, always with the
 *   count it rests on, so the member can judge it.
 * - It is ready on Sunday at five and stays until the next one.
 *
 * Pure: the database side is coachStore.ts.
 */

import { localDay, weekStart } from './hourLog.js';
import { MS_PER_DAY } from './memberDay.js';

const MS_PER_HOUR = 3_600_000;
/** Sunday at five, on the member's clock. */
const READY_HOUR = 17;

export interface Week {
  /** The Monday it starts on, YYYY-MM-DD on the member's calendar. */
  key: string;
  start: number;
  end: number;
}

/** The latest week whose letter is ready: this one from Sunday at five, else last week. */
export function letterWeek(now: number, tz: number): Week {
  const monday = weekStart(new Date(now), tz).getTime();
  const ready = now >= monday + 6 * MS_PER_DAY + READY_HOUR * MS_PER_HOUR;
  const start = ready ? monday : monday - 7 * MS_PER_DAY;
  return { key: localDay(new Date(start), tz), start, end: start + 7 * MS_PER_DAY };
}

/** Quests finished before a time of day is worth calling a habit. */
const HOURS_MIN = 12;
const WINDOW = 3;

export interface HoursPattern {
  /** The window's first hour, 0 to 23, and the hour it ends. */
  from: number;
  to: number;
  count: number;
  of: number;
}

/** The three hours in which most quests get finished, when it is a real lean: two in five or more of at least twelve. */
export function bestHours(finishedAt: readonly number[], tz: number): HoursPattern | null {
  if (finishedAt.length < HOURS_MIN) return null;
  const byHour = new Array<number>(24).fill(0);
  for (const at of finishedAt) byHour[Math.floor((((at - tz * 60_000) % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY / MS_PER_HOUR)]! += 1;
  let best = { from: 0, count: -1 };
  for (let from = 0; from < 24; from += 1) {
    let count = 0;
    for (let i = 0; i < WINDOW; i += 1) count += byHour[(from + i) % 24]!;
    if (count > best.count) best = { from, count };
  }
  if (best.count * 5 < finishedAt.length * 2) return null;
  // Hours at its edges with nothing in them are not part of the lean.
  const busy = Array.from({ length: WINDOW }, (_, i) => i).filter((i) => byHour[(best.from + i) % 24]! > 0);
  return { from: (best.from + busy[0]!) % 24, to: (best.from + busy[busy.length - 1]! + 1) % 24, count: best.count, of: finishedAt.length };
}

export interface Finished {
  title: string;
  createdAt: number;
  finishedAt: number;
  /** Times it was put off before that. */
  putOff: number;
}

/** The finished quest that had waited longest or been put off most, if any was really waiting. */
export function longWait(finished: readonly Finished[]): { title: string; days: number; putOff: number; finishedAt: number } | null {
  const waits = finished
    .map((f) => ({ title: f.title, putOff: f.putOff, finishedAt: f.finishedAt, days: Math.floor((f.finishedAt - f.createdAt) / MS_PER_DAY) }))
    .filter((f) => f.days >= 7 || f.putOff >= 2)
    .sort((a, b) => b.putOff * 4 + Math.min(b.days, 60) - (a.putOff * 4 + Math.min(a.days, 60)));
  return waits[0] ?? null;
}
