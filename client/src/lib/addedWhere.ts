/**
 * Where a new to-do went in the plan, said after the plan has it (W3.3).
 *
 * Adding a quest only says the plan's inputs changed; the plan store re-plans
 * a moment later. Reading the plan straight after the add found nothing, so
 * every notice said just "Added", even for an urgent quest that had landed on
 * Saturday. Now the caller waits for the re-plan (useScheduleStore's
 * whenPlanned, at most about five seconds) and then says where it went:
 *
 *   "Planned today 3:35 PM"
 *   "Planned tomorrow 9:00 AM"
 *   "Planned Sat 9:00 AM (not today)"
 *   "Added. Not planned yet"
 *
 * and, for a High quest that did not land today, says that plainly.
 *
 * placedNotice is pure and tested in addedWhere.test.ts.
 */

import type { PriorityTier } from './api';
import { plannedStart } from './questForm';
import { clockFull } from './quickAdd';
import { useScheduleStore } from '../store/useScheduleStore';

const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** The toast after a to-do is added: a title (where) and a quieter line (the quest, and a High quest's warning). */
export function placedNotice(o: { planned: Date | null; title: string; priorityTier?: PriorityTier | null; now?: Date }): { title: string; sub: string } {
  const now = o.now ?? new Date();
  const high = o.priorityTier === 'HIGH';
  const missedToday = `High priority, but it did not fit today: ${o.title}`;
  if (!o.planned) return { title: 'Added. Not planned yet', sub: high ? missedToday : o.title };
  const time = clockFull(o.planned.getHours() * 60 + o.planned.getMinutes());
  const diff = Math.round((startOfDay(o.planned) - startOfDay(now)) / 86_400_000);
  if (diff <= 0) return { title: `Planned today ${time}`, sub: o.title };
  const day = diff === 1 ? 'tomorrow' : diff < 7 ? SHORT_DAY[o.planned.getDay()]! : `${SHORT_DAY[o.planned.getDay()]} ${o.planned.getDate()} ${MONTH[o.planned.getMonth()]}`;
  return {
    title: diff === 1 ? `Planned tomorrow ${time}` : `Planned ${day} ${time} (not today)`,
    sub: high ? missedToday : o.title,
  };
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The store's whenPlanned (contract 4), when the build has it. */
type WithWhenPlanned = { whenPlanned?: () => Promise<void> };

/**
 * The first planned start of a quest once the plan has caught up with it, or
 * null when it is not in the plan after about five seconds.
 */
export async function whereItLanded(questId: string, timeoutMs = 5500): Promise<Date | null> {
  const read = () => plannedStart(useScheduleStore.getState().schedule, questId);
  const store = useScheduleStore.getState() as unknown as WithWhenPlanned;
  if (typeof store.whenPlanned === 'function') {
    await Promise.race([store.whenPlanned().catch(() => undefined), sleep(timeoutMs)]);
    return read();
  }
  // Without whenPlanned: look until the quest shows up, or the time is up.
  const until = Date.now() + timeoutMs;
  for (;;) {
    const at = read();
    if (at || Date.now() >= until) return at;
    await sleep(250);
  }
}
