/**
 * Busy times: "I am busy 10:00 to 11:00", once or every Monday and Wednesday
 * (meetings, classes, shifts). Round 2 of the live fix (findings SD3, WD6).
 *
 * Stored in the member's planner settings JSON as `busy` (no table of their
 * own): a list of `{ id, title, startMin, endMin, date?, days? }`, minutes from
 * the member's local midnight, `days` 0 = Sunday to 6 = Saturday, exactly one
 * of `date` and `days`. The planner treats each as a calendar event: a fixed
 * block nothing is planned over, on every day of the plan it falls on.
 *
 * Also here: the planner setting `workDays` (days off), read the same way.
 * Pure: no database, no clock of its own.
 */

import { dayKey, weekdayOfKey } from './tz.js';
import type { Block } from './types.js';

export interface BusyEntry {
  id: string;
  title: string;
  /** Minutes from the member's local midnight. */
  startMin: number;
  endMin: number;
  /** A single day, `YYYY-MM-DD` in the member's own calendar. */
  date?: string;
  /** Every week on these days, 0 = Sunday … 6 = Saturday. */
  days?: number[];
}

/** The most busy times a member keeps. */
export const BUSY_MAX = 50;
/** The longest name of a busy time. */
export const BUSY_TITLE_MAX = 60;
/** The name of a busy time given none. */
export const BUSY_DEFAULT_TITLE = 'Busy';
/** Block ids of busy times: `busy:<entry id>:<date>`. */
export const BUSY_ID_PREFIX = 'busy:';
/**
 * The note a busy block carries: the same as a calendar event's
 * (lib/calendar/ics.ts CALENDAR_NOTE_PREFIX), so every place that knows a
 * calendar block (insights, a replan swapping them for fresh ones, the plan
 * feed) treats a busy time as one. Kept as a literal: this folder is pure.
 */
export const BUSY_NOTE_PREFIX = 'Calendar: ';

const MS_PER_MIN = 60_000;
const MS_PER_DAY = 24 * 60 * MS_PER_MIN;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar date in the stored form, or false (2026-02-31 is not one). */
export function isDateKey(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const m = DATE.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

function settingsObject(settings: unknown): Record<string, unknown> {
  return typeof settings === 'object' && settings !== null && !Array.isArray(settings) ? (settings as Record<string, unknown>) : {};
}

/** One stored entry, if it is still a sound one (the JSON column holds whatever was written). */
function readEntry(raw: unknown): BusyEntry | null {
  const e = settingsObject(raw);
  const { id, title, startMin, endMin, date, days } = e;
  if (typeof id !== 'string' || !id) return null;
  if (typeof startMin !== 'number' || typeof endMin !== 'number' || !Number.isInteger(startMin) || !Number.isInteger(endMin)) return null;
  if (startMin < 0 || endMin > 1440 || startMin >= endMin) return null;
  const name = typeof title === 'string' && title.trim() ? title.trim().slice(0, BUSY_TITLE_MAX) : BUSY_DEFAULT_TITLE;
  const weekly = Array.isArray(days) ? [...new Set(days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : null;
  if (isDateKey(date) && !weekly) return { id, title: name, startMin, endMin, date };
  if (weekly && weekly.length && date === undefined) return { id, title: name, startMin, endMin, days: weekly };
  return null;
}

/** The member's busy times, from their planner settings JSON. */
export function readBusy(settings: unknown): BusyEntry[] {
  const list = settingsObject(settings).busy;
  if (!Array.isArray(list)) return [];
  return list.map(readEntry).filter((e): e is BusyEntry => e !== null);
}

/**
 * The days work is planned on, from the planner settings JSON: undefined
 * (every day) when unset, unreadable, or all seven.
 */
export function readWorkDays(settings: unknown): number[] | undefined {
  const raw = settingsObject(settings).workDays;
  if (!Array.isArray(raw)) return undefined;
  const days = [...new Set(raw.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  return days.length === 7 ? undefined : days;
}

/** Midnight (UTC ms) of a member-local date. `tzOffsetMin` as Date.getTimezoneOffset() gives it. */
function localMidnightUtc(date: string, tzOffsetMin: number): number {
  const m = DATE.exec(date)!;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + tzOffsetMin * MS_PER_MIN;
}

/** Does this entry fall on that member-local date? */
export function busyOn(entry: BusyEntry, date: string): boolean {
  if (entry.date !== undefined) return entry.date === date;
  return !!entry.days?.includes(weekdayOfKey(date));
}

/**
 * The entries as fixed blocks on every day from yesterday (a night shift
 * may still be under way) to the end of the plan, in the member's local
 * time. Only what is still ahead of `now`. Deterministic ids, so a replan
 * finds the same block again.
 */
export function busyBlocks(entries: readonly BusyEntry[], now: number, horizonDays: number, tzOffsetMin = 0): Block[] {
  if (!entries.length) return [];
  const out: Block[] = [];
  const until = now + (horizonDays + 1) * MS_PER_DAY;
  for (let d = -1; d <= horizonDays + 1; d += 1) {
    const date = dayKey(now + d * MS_PER_DAY, tzOffsetMin);
    const midnight = localMidnightUtc(date, tzOffsetMin);
    for (const e of entries) {
      if (!busyOn(e, date)) continue;
      const start = midnight + e.startMin * MS_PER_MIN;
      const end = midnight + e.endMin * MS_PER_MIN;
      if (end <= now || start >= until) continue;
      out.push({
        id: `${BUSY_ID_PREFIX}${e.id}:${date}`,
        start,
        end,
        type: 'fixed',
        taskId: null,
        locked: true,
        note: `${BUSY_NOTE_PREFIX}${e.title}`,
      });
    }
  }
  // Two days' dates can repeat when the loop's steps straddle a clock change; keep one of each.
  const seen = new Set<string>();
  return out.filter((b) => (seen.has(b.id) ? false : (seen.add(b.id), true))).sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : 1));
}

/** The busy entry a plan block stands for, or null. */
export function busyIdOf(blockId: string): string | null {
  if (!blockId.startsWith(BUSY_ID_PREFIX)) return null;
  const rest = blockId.slice(BUSY_ID_PREFIX.length);
  const cut = rest.lastIndexOf(':');
  return cut > 0 ? rest.slice(0, cut) : null;
}

/**
 * Dated entries whose day is gone: dropped on the next write, so one-off
 * meetings don't fill the list. `today` is the member's own date.
 */
export function withoutPast(entries: readonly BusyEntry[], today: string): BusyEntry[] {
  return entries.filter((e) => e.date === undefined || e.date >= today);
}
