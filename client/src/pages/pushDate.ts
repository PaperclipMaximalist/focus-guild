/**
 * "Push" on Stragglers (and +7 days on Quests): where a deadline lands.
 *
 * Adding N days to a deadline that is already days behind can land in the
 * past again (QT12: due Mon, pushed 3 days on Thu evening = still late). So a
 * late deadline is moved to N days from today, at its own time of day; a
 * deadline still ahead moves N days on from where it is. Either way the
 * result is in the future, and the button can say the date it produces.
 */

/** The deadline after pushing it `days` days. Always later than `now` when days >= 1. */
export function pushedDeadline(deadline: string | Date | null | undefined, days: number, now: Date = new Date()): Date {
  const n = Math.max(1, Math.floor(days));
  const base = deadline ? new Date(deadline) : null;
  if (base && base.getTime() > now.getTime()) {
    const d = new Date(base);
    d.setDate(d.getDate() + n);
    return d;
  }
  // Late or none: N days from today, at the old time of day (end of the day when there was none).
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + n,
    base ? base.getHours() : 23,
    base ? base.getMinutes() : 59,
  );
}

/** The date a push produces, as a button says it: "Tomorrow", or "Sat, Dec 5". */
export function pushLabel(d: Date, now: Date = new Date()): string {
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(d) - start(now)) / 86_400_000);
  if (days === 1) return 'Tomorrow';
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}
