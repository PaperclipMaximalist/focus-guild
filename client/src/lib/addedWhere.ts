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
 *   "Added. It doesn't fit before Sun 9:00 AM: open the Plan"   (S4.6)
 *   "Added. Not planned yet"
 *
 * Round 4 (W4.1, S4.6) made it say only what is true:
 *  - a quest the plan reports as not fitting before its deadline says so,
 *    with a link to the Plan, instead of "Not planned yet";
 *  - "High priority, but it did not fit today" only when today really has
 *    fewer free minutes left than the quest needs; otherwise the title says
 *    where it went.
 *
 * Round 5 (W5.2): today's room is summary.today.availableMin (the time today
 * has from now), not openMin, which is 0 whenever the plan has filled the
 * day. A High quest that landed on a later day while today had room says
 * "today’s time is taken by work due sooner".
 *
 * Round 5B (director): the energy check never shortens today's plan (it only
 * moves heavy work), so the notice no longer blames it ("today is held to your
 * energy check" is gone). A quest that did not land today gets the reason that
 * is true (HIGH_MISSED or TAKEN_BY_SOONER) or none.
 *
 * placedNotice is pure and tested in addedWhere.test.ts.
 */

import type { FeasibilityIssue, PriorityTier, TodaySummary } from './api';
import { plannedStart } from './questForm';
import { clockFull } from './quickAdd';
import { PAGES } from './names';

/**
 * The plan store, loaded when a notice is due: it pulls in the app's api and
 * native layers, which the pure notice (and its test) does not need.
 */
const planStore = async () => (await import('../store/useScheduleStore')).useScheduleStore;

const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysFrom = (d: Date, now: Date) => Math.round((startOfDay(d) - startOfDay(now)) / 86_400_000);
const clockOf = (d: Date) => clockFull(d.getHours() * 60 + d.getMinutes());

/** "3:35 PM" today, "tomorrow 9:00 AM", "Sat 9:00 AM", "Mon 14 Dec 9:00 AM". */
export function dayAndTime(d: Date, now: Date): string {
  const diff = daysFrom(d, now);
  const time = clockOf(d);
  if (diff === 0) return time;
  if (diff === 1) return `tomorrow ${time}`;
  if (diff > 1 && diff < 7) return `${SHORT_DAY[d.getDay()]} ${time}`;
  return `${SHORT_DAY[d.getDay()]} ${d.getDate()} ${MONTH[d.getMonth()]} ${time}`;
}

/** The text that warns about a High quest, said only when it is true. */
export const HIGH_MISSED = 'High priority, but it did not fit today';
/** Said when a High quest landed on a later day although today had the time (W5.2). */
export const TAKEN_BY_SOONER = 'today’s time is taken by work due sooner';

export interface PlacedNotice {
  title: string;
  sub: string;
  /** Offer a link to the Plan (the quest does not fit: the Plan shows why and what to do). */
  openPlan?: boolean;
}

export interface PlacedInput {
  planned: Date | null;
  title: string;
  priorityTier?: PriorityTier | null;
  /** The quest's minutes (its estimate), to tell whether today had room for it. */
  minutes?: number | null;
  /** Its deadline (ISO), for the "doesn't fit before" line. */
  deadline?: string | null;
  /** The plan reports the quest as not fitting before its deadline (feasibilityReport.issues). */
  doesNotFit?: boolean;
  /** Today after the re-plan, from the server's summary. Absent: say nothing about today's room. */
  today?: Pick<TodaySummary, 'availableMin'> | null;
  now?: Date;
}

/** The toast after a to-do is added: a title (where), a quieter line, and whether to link to the Plan. */
export function placedNotice(o: PlacedInput): PlacedNotice {
  const now = o.now ?? new Date();
  const high = o.priorityTier === 'HIGH';
  const minutes = o.minutes ?? 30;
  const landedToday = !!o.planned && daysFrom(o.planned, now) <= 0;
  // Only true when today, after the re-plan, has less time from now than the quest needs (W5.2:
  // openMin is 0 whenever the plan has filled the day, so it cannot say this).
  const noRoomToday = !landedToday && !!o.today && o.today.availableMin < minutes;
  const sub = (lead?: string) => (lead ? `${lead}: ${o.title}` : o.title);

  if (o.doesNotFit) {
    const deadline = o.deadline ? new Date(o.deadline) : null;
    const before = deadline && !Number.isNaN(deadline.getTime()) ? `before ${dayAndTime(deadline, now)}` : 'in the plan';
    const part = o.planned ? `Part of it is planned ${landedToday ? 'today ' : ''}${dayAndTime(o.planned, now)}` : undefined;
    return { title: `Added. It doesn't fit ${before}: open the ${PAGES.plan.label}`, sub: sub(part), openPlan: true };
  }

  // Why it is not today, when that is known and true.
  const whyNotToday =
    high && noRoomToday
      ? HIGH_MISSED
      : high && !!o.today && !!o.planned && !landedToday
        ? cap(TAKEN_BY_SOONER)
        : undefined;

  if (!o.planned) return { title: 'Added. Not planned yet', sub: sub(whyNotToday) };
  const time = clockOf(o.planned);
  const diff = daysFrom(o.planned, now);
  if (diff <= 0) return { title: `Planned today ${time}`, sub: o.title };
  return {
    title: diff === 1 ? `Planned tomorrow ${time}` : `Planned ${dayAndTime(o.planned, now)} (not today)`,
    sub: sub(whyNotToday),
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The store's whenPlanned (contract 4), when the build has it. */
type WithWhenPlanned = { whenPlanned?: () => Promise<void> };

/** Waits for the re-plan that follows an add (at most about five seconds). */
async function afterPlan(questId: string, timeoutMs: number): Promise<void> {
  const useScheduleStore = await planStore();
  const read = () => plannedStart(useScheduleStore.getState().schedule, questId);
  const store = useScheduleStore.getState() as unknown as WithWhenPlanned;
  if (typeof store.whenPlanned === 'function') {
    await Promise.race([store.whenPlanned().catch(() => undefined), sleep(timeoutMs)]);
    return;
  }
  // Without whenPlanned: look until the quest shows up, or the time is up.
  const until = Date.now() + timeoutMs;
  while (!read() && Date.now() < until) await sleep(250);
}

/**
 * The first planned start of a quest once the plan has caught up with it, or
 * null when it is not in the plan after about five seconds.
 */
export async function whereItLanded(questId: string, timeoutMs = 5500): Promise<Date | null> {
  await afterPlan(questId, timeoutMs);
  return plannedStart((await planStore()).getState().schedule, questId);
}

export interface Landing {
  planned: Date | null;
  /** The plan's report for this quest, when it does not fit before its deadline. */
  issue: FeasibilityIssue | null;
  /** Today after the re-plan, when the server sent its summary. */
  today: TodaySummary | null;
}

/** Where a new quest landed, with what placedNotice needs to say why. */
export async function landing(questId: string, timeoutMs = 5500): Promise<Landing> {
  await afterPlan(questId, timeoutMs);
  const s = (await planStore()).getState();
  return {
    planned: plannedStart(s.schedule, questId),
    issue: s.feasibilityReport?.issues?.find((i) => i.taskId === questId) ?? null,
    today: s.summary?.today ?? null,
  };
}
