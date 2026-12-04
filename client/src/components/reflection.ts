/**
 * When the end-of-day reflection shows, decided from the server's data: the
 * member's own working hours and their journal, not this browser's storage.
 */

import type { JournalItem } from '../lib/api';

/** The server's longest journal entry (server routes/chronicle.ts JOURNAL_MAX). */
export const REFLECTION_MAX = 5000;

/** The working day's end when the settings could not be read: the planner's default. */
export const DEFAULT_END_HOUR = 18;

/** The working-hours end the member has, from GET /settings (an override, else the default). */
export function endHourFrom(
  settings: { defaults?: { workingHours?: { endHour?: number } }; overrides?: { workingHours?: { endHour?: number } } } | null | undefined,
): number {
  const own = settings?.overrides?.workingHours?.endHour;
  if (typeof own === 'number' && Number.isFinite(own)) return own;
  const def = settings?.defaults?.workingHours?.endHour;
  if (typeof def === 'number' && Number.isFinite(def)) return def;
  return DEFAULT_END_HOUR;
}

/** True once the local clock has reached the end of the working day (hours may be fractional: 17.5 is 17:30). */
export function pastEndOfDay(now: Date, endHour: number): boolean {
  return now.getHours() + now.getMinutes() / 60 >= endHour;
}

/** The local calendar day of a date, as yyyy-mm-dd. */
export function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Whether today already has a reflection: a written journal entry with a
 * rating (only the reflection sends one) made on the member's local today.
 */
export function reflectedToday(entries: Pick<JournalItem, 'kind' | 'rating' | 'at'>[], now: Date): boolean {
  const today = localDayKey(now);
  return entries.some((e) => e.kind === 'note' && e.rating != null && localDayKey(new Date(e.at)) === today);
}
