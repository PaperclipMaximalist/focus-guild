/**
 * Busy times: "I am busy 10:00 to 11:00", once or every Monday and Wednesday
 * (findings SD3, WD6; the contract is in docs/live-fix/round2-plan.md).
 *
 * The server keeps them in the member's planner settings and plans nothing
 * over them. This store holds the list for the Plan page and the Energy
 * check, and after every change says the plan's inputs changed, so the plan
 * moves around the new time.
 *
 * The pure helpers below (which entries fall on a day, the line the Energy
 * check shows, reading a time box) are tested in useBusyStore.test.ts.
 */

import { create } from 'zustand';
import { api, errorText, type BusyEntry, type BusyEntryInput } from '../lib/api';
import { planInputsChanged } from '../lib/planEvents';

interface BusyState {
  entries: BusyEntry[];
  /** True once a list load has succeeded: until then nothing may say "none". */
  loaded: boolean;
  loading: boolean;
  /** Plain text for the member, never a code. */
  error: string | null;
  load: () => Promise<void>;
  /** Save a busy time. Rejects when it was not saved (the sheet keeps what was typed). */
  add: (entry: BusyEntryInput) => Promise<BusyEntry>;
  /** Remove a busy time (every day it falls on). Rejects when it was not removed. */
  remove: (id: string) => Promise<void>;
}

export const useBusyStore = create<BusyState>((set, get) => ({
  entries: [],
  loaded: false,
  loading: false,
  error: null,

  load: async () => {
    set({ loading: true, error: null });
    try {
      const { entries } = await api.busy.list();
      set({ entries: Array.isArray(entries) ? entries : [], loaded: true, loading: false });
    } catch (err) {
      set({ error: errorText(err), loading: false });
    }
  },

  add: async (input) => {
    const entry = await api.busy.add(input);
    set({ entries: [...get().entries.filter((e) => e.id !== entry.id), entry] });
    planInputsChanged('calendar');
    return entry;
  },

  remove: async (id) => {
    await api.busy.remove(id);
    set({ entries: get().entries.filter((e) => e.id !== id) });
    planInputsChanged('calendar');
  },
}));

// ─── Pure helpers ────────────────────────────────────────────────────────────

/** 'YYYY-MM-DD' of a local day, zero-padded (the busy contract's date). */
export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Does this entry fall on that local day? */
export function fallsOn(entry: Pick<BusyEntry, 'date' | 'days'>, day: Date): boolean {
  if (entry.date) return entry.date === isoDay(day);
  return Array.isArray(entry.days) && entry.days.includes(day.getDay());
}

/** The entries on a day, earliest first. */
export function entriesOn<T extends Pick<BusyEntry, 'date' | 'days' | 'startMin'>>(entries: T[], day: Date): T[] {
  return entries.filter((e) => fallsOn(e, day)).sort((a, b) => a.startMin - b.startMin);
}

/** A time of day ("10:00", "2:00 PM") from minutes after midnight, in the member's own clock habit. */
export function clockOf(minutes: number, day: Date = new Date(2000, 0, 1)): string {
  const d = new Date(day);
  d.setHours(0, 0, 0, 0);
  d.setMinutes(minutes);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** "10:00 to 11:00". */
export function spanOf(entry: Pick<BusyEntry, 'startMin' | 'endMin'>, day?: Date): string {
  return `${clockOf(entry.startMin, day)} to ${clockOf(entry.endMin, day)}`;
}

/** "2 busy times today: 10:00 to 11:00, 2:00 to 3:00"; null when the day has none. */
export function busyLine(entries: Array<Pick<BusyEntry, 'date' | 'days' | 'startMin' | 'endMin'>>, day: Date, dayWord = 'today'): string | null {
  const on = entriesOn(entries, day);
  if (on.length === 0) return null;
  const count = on.length === 1 ? '1 busy time' : `${on.length} busy times`;
  return `${count} ${dayWord}: ${on.map((e) => spanOf(e, day)).join(', ')}`;
}

/** Minutes after midnight from a time box's "HH:MM"; null when it is not a time. */
export function minutesOf(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** "HH:MM" for a time box, from minutes after midnight (24:00 shows as 00:00). */
export function hhmmOf(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Where a new busy time starts: the next half hour on today, 09:00 on another day. Minutes after midnight. */
export function defaultStart(day: number, now: number = Date.now()): number {
  const d = new Date(day);
  const n = new Date(now);
  const isToday = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  if (!isToday) return 9 * 60;
  const mins = n.getHours() * 60 + n.getMinutes();
  return Math.min(23 * 60, Math.ceil((mins + 1) / 30) * 30);
}

/** Weekday names for the repeat choice, Monday first (the way a week reads). */
export const WEEK = [
  { day: 1, short: 'Mon', long: 'Monday' },
  { day: 2, short: 'Tue', long: 'Tuesday' },
  { day: 3, short: 'Wed', long: 'Wednesday' },
  { day: 4, short: 'Thu', long: 'Thursday' },
  { day: 5, short: 'Fri', long: 'Friday' },
  { day: 6, short: 'Sat', long: 'Saturday' },
  { day: 0, short: 'Sun', long: 'Sunday' },
] as const;

/** "every Mon, Wed" / "every day" / "on 4 Dec": when an entry comes round, for its Remove. */
export function repeatsText(entry: Pick<BusyEntry, 'date' | 'days'>): string {
  if (entry.date) {
    const [y, mo, d] = entry.date.split('-').map(Number);
    const at = new Date(y ?? 2000, (mo ?? 1) - 1, d ?? 1);
    return `on ${at.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}`;
  }
  const days = entry.days ?? [];
  if (days.length === 7) return 'every day';
  return `every ${WEEK.filter((w) => days.includes(w.day)).map((w) => w.short).join(', ')}`;
}

export type BusyFormCheck =
  | { ok: true; entry: BusyEntryInput }
  | { ok: false; message: string };

/**
 * The sheet's fields as the server takes them. An empty name is "Busy"; the
 * end must come after the start on the same day; a repeat needs a day.
 */
export function checkBusyForm(form: {
  title: string;
  start: string;
  end: string;
  repeat: boolean;
  days: number[];
  date: Date;
  defaultTitle: string;
}): BusyFormCheck {
  const startMin = minutesOf(form.start);
  const endMin = minutesOf(form.end);
  if (startMin === null) return { ok: false, message: 'Pick a start time.' };
  if (endMin === null) return { ok: false, message: 'Pick an end time.' };
  if (endMin <= startMin) return { ok: false, message: 'The end must be after the start.' };
  const title = form.title.trim().slice(0, 80) || form.defaultTitle;
  if (form.repeat) {
    const days = [...new Set(form.days)].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
    if (days.length === 0) return { ok: false, message: 'Pick at least one day to repeat on.' };
    return { ok: true, entry: { title, startMin, endMin, days } };
  }
  return { ok: true, entry: { title, startMin, endMin, date: isoDay(form.date) } };
}
