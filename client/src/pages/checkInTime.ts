/**
 * The energy check's "time available today" is the same value as the Plan's
 * Time available slider. These say which number the check shows, the window
 * it covers, and what is saved: one function gives the label and the value,
 * so the two cannot disagree (round 3: W3.1, N3.2, X3.1).
 *
 * The window starts at `available.from` (the server's window start: the
 * work start while it is still ahead, else now) and runs for the minutes.
 * Untouched, the check saves no time at all: only the energy level, and the
 * working hours stay.
 *
 * The shown minutes are never rounded (the Plan's slider shows them the same
 * way, N4.8). With busy times inside the window the line leads with the free
 * part, as the Plan's Time available panel does, and says the busy part
 * after it: "19m free (30m busy), from now until 6:00 PM" (N5.3).
 */

import type { AvailableTime, BusyEntry, CheckIn } from '../lib/api';
import { spellMinutes } from '../store/routePlan';
import { entriesOn } from '../store/useBusyStore';

export const CHECKIN_STEP_MIN = 15;
/** Sixteen hours: the old check's top, and more than a waking day's free time. */
export const CHECKIN_MAX_MIN = 16 * 60;
const DEFAULT_MIN = 8 * 60;
/** A start less than this far ahead is "now". */
const NOW_SLACK_MS = 60_000;

const snap = (m: number) => Math.min(CHECKIN_MAX_MIN, Math.max(0, Math.round(m / CHECKIN_STEP_MIN) * CHECKIN_STEP_MIN));

/**
 * What the check shows: the member's own pick; else what the plan has now
 * (the slider's value); else today's earlier check; else eight hours.
 */
export function checkInMinutes(
  picked: number | null,
  available: Pick<AvailableTime, 'minutes'> | null | undefined,
  today: Pick<CheckIn, 'availableMinutes'> | null | undefined,
): number {
  if (picked !== null) return snap(picked);
  if (available) return snap(available.minutes);
  if (today) return snap(today.availableMinutes);
  return DEFAULT_MIN;
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export interface CheckInWindow {
  /** The slider's value. */
  minutes: number;
  /** When the window starts and ends (ms). */
  startMs: number;
  endMs: number;
  /** True when the window starts now rather than later today. */
  fromNow: boolean;
  /** Busy, calendar and fixed minutes inside the window. */
  busyMin: number;
  /** "9h, 9:00 AM to 6:00 PM", "2h free (1h busy), from now until 4:18 PM", or "none". */
  label: string;
  /** What the check sends as availableMinutes: null (untouched) keeps the working hours. */
  save: number | null;
}

/**
 * The window the check shows and the value it saves, from one place.
 * `picked` is null until the member moves the slider. The busy minutes are the
 * server's (`available.busyMin`, which also counts calendar events) while the
 * window is the plan's own, else counted from `busyEntries`.
 */
export function checkInWindow(
  picked: number | null,
  available: Pick<AvailableTime, 'minutes' | 'until' | 'from' | 'busyMin'> | null | undefined,
  today: Pick<CheckIn, 'availableMinutes'> | null | undefined,
  now: number,
  busyEntries: Array<Pick<BusyEntry, 'date' | 'days' | 'startMin' | 'endMin'>> = [],
): CheckInWindow {
  const minutes = checkInMinutes(picked, available, today);
  const from = available?.from ? Date.parse(available.from) : NaN;
  const until = available?.until ? Date.parse(available.until) : NaN;
  let startMs: number;
  let endMs: number;
  let shown = minutes;
  const plansOwn = picked === null && !!available && Number.isFinite(until);
  if (picked === null && available && Number.isFinite(until)) {
    // Untouched: the plan's own window, word for word the Plan's.
    shown = Math.max(0, Math.round(available.minutes));
    endMs = until;
    // A window start read a while ago is now at the latest.
    startMs = Math.max(now, Number.isFinite(from) ? from : until - shown * 60_000);
  } else {
    startMs = Math.max(now, Number.isFinite(from) ? from : now);
    endMs = startMs + minutes * 60_000;
  }

  const fromNow = startMs - now < NOW_SLACK_MS;
  const counted =
    shown <= 0
      ? 0
      : plansOwn && typeof available?.busyMin === 'number'
        ? available.busyMin
        : busyMinutesIn(busyEntries, startMs, endMs);
  const busyMin = Math.max(0, Math.min(shown, Math.round(counted)));
  // The free part first, as the Time available panel shows it (N5.3).
  const free = shown - busyMin;
  const head = busyMin > 0 ? `${free > 0 ? spellMinutes(free) : 'Nothing'} free (${spellMinutes(busyMin)} busy)` : spellMinutes(shown);
  const label =
    shown <= 0
      ? 'none'
      : fromNow
        ? `${head}, from now until ${clock(endMs)}`
        : `${head}, ${clock(startMs)} to ${clock(endMs)}`;
  return { minutes, startMs, endMs, fromNow, busyMin, label, save: picked === null ? null : minutes };
}

/** Minutes of the window taken by busy entries (meetings, classes) on the window's day. */
export function busyMinutesIn(
  entries: Array<Pick<BusyEntry, 'date' | 'days' | 'startMin' | 'endMin'>>,
  startMs: number,
  endMs: number,
): number {
  if (endMs <= startMs) return 0;
  const day = new Date(startMs);
  const midnight = new Date(day);
  midnight.setHours(0, 0, 0, 0);
  const from = (startMs - midnight.getTime()) / 60_000;
  const to = Math.min(1440, (endMs - midnight.getTime()) / 60_000);
  // Busy entries can overlap each other: count each minute once.
  let total = 0;
  let reached = from;
  for (const e of entriesOn(entries, day)) {
    const a = Math.max(e.startMin, reached);
    const b = Math.min(e.endMin, to);
    if (b > a) {
      total += b - a;
      reached = b;
    }
  }
  return Math.round(total);
}

/** "2h of it busy", or null when none of it is. */
export function busyOfWindowText(busyMin: number): string | null {
  return busyMin > 0 ? `${spellMinutes(busyMin)} of it busy` : null;
}
