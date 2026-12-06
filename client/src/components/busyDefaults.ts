/**
 * Where the Busy sheet's From and To start (S3.13). Nobody books a lecture at
 * 1:30 AM: when now is outside the working hours, the start is the working
 * day's start and the end an hour later. Inside them, the next half hour (the
 * busy store's own rule). Pure, for busyDefaults.test.ts.
 */

import { WEEK, defaultStart } from '../store/useBusyStore';

export interface WorkHours {
  /** Hours from local midnight, e.g. 9 or 9.5. */
  startHour: number;
  endHour: number;
}

const LAST = 23 * 60 + 59;

/** The working day's start in minutes from midnight: the window start the plan sent (`available.from`, when today), else the hours. */
export function workStartMin(hours: WorkHours | null | undefined, availableFrom?: string | null, now: number = Date.now()): number | null {
  if (hours && Number.isFinite(hours.startHour)) return Math.round(hours.startHour * 60);
  const from = availableFrom ? new Date(availableFrom) : null;
  if (from && Number.isFinite(from.getTime()) && from.getTime() > now) {
    const n = new Date(now);
    if (from.getDate() === n.getDate() && from.getMonth() === n.getMonth()) return from.getHours() * 60 + from.getMinutes();
  }
  return null;
}

/** From and To, in minutes from midnight, for a busy time on `day` (local midnight, ms). */
export function busyDefaults(
  day: number,
  now: number,
  hours: WorkHours | null | undefined,
  availableFrom?: string | null,
): { startMin: number; endMin: number } {
  let start = defaultStart(day, now);
  const workStart = workStartMin(hours, availableFrom, now);
  const d = new Date(day);
  const n = new Date(now);
  const isToday = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  if (workStart !== null) {
    if (!isToday) start = workStart;
    else {
      const nowMin = n.getHours() * 60 + n.getMinutes();
      const workEnd = hours && Number.isFinite(hours.endHour) ? Math.round(hours.endHour * 60) : null;
      const outside = nowMin < workStart || (workEnd !== null && workEnd > workStart && nowMin >= workEnd);
      if (outside) start = workStart;
    }
  }
  start = Math.max(0, Math.min(23 * 60, start));
  return { startMin: start, endMin: Math.min(start + 60, LAST) };
}

/**
 * The Save button's words (S5.9): with "Every week" chosen it names the days,
 * so a weekly time saved on the wrong days is seen before it is saved:
 * "Save · every Saturday", "Save · every Mon, Wed and Fri", "Save · every day".
 * Plain "Save" for one day, or with no day picked yet.
 */
export function busySaveLabel(repeat: boolean, days: readonly number[]): string {
  if (!repeat) return 'Save';
  const picked = WEEK.filter((w) => days.includes(w.day));
  if (picked.length === 0) return 'Save';
  if (picked.length === 7) return 'Save · every day';
  if (picked.length === 1) return `Save · every ${picked[0]!.long}`;
  const names = picked.map((w) => w.short);
  return `Save · every ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
