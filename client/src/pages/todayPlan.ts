/**
 * What Today puts where, worked out from the quest list and the plan.
 *
 *   - Late quests come first, the latest at the top: they are what slipped.
 *   - Put-off quests ("Not today") are not on today's list at all.
 *   - The rest follow the plan's order (the Plan page's), so Today and the Plan
 *     give the same answer to "what next"; quests the plan has no block for
 *     follow in the list's own order.
 *   - Blocks the plan had for earlier today that were neither done nor
 *     re-planned since are "missed", so Today can offer to fit them back in.
 *   - When today's plan is done and time is left, the next quest to offer.
 *
 * Pure; unit-tested in todayPlan.test.ts.
 */

import type { AvailableTime, Quest, ScheduleBlock } from '../lib/api';
import { isLate, isPutOff } from '../lib/questState';

export interface TodayLists {
  /** Past their deadline, most overdue first. */
  late: Quest[];
  /** Everything else that is open and not put off, in the plan's order. */
  today: Quest[];
  /** Put off until tomorrow with "Not today". */
  putOff: Quest[];
}

const time = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : NaN);

/** The top-level quest a block's task belongs to: steps are planned, their main quest is listed. */
export function topQuestId(taskId: string, blockQuests: Record<string, Quest | undefined>): string {
  let id = taskId;
  const seen = new Set<string>();
  for (;;) {
    if (seen.has(id)) return id;
    seen.add(id);
    const parent = blockQuests[id]?.parentQuestId;
    if (!parent) return id;
    id = parent;
  }
}

/**
 * Quests in the order the plan reaches them: by the start of their first
 * block that has not ended yet. Quests with no such block keep their order and
 * come after.
 */
export function planOrder(
  quests: Quest[],
  schedule: ScheduleBlock[],
  blockQuests: Record<string, Quest | undefined>,
  now: number,
): Quest[] {
  const first = new Map<string, number>();
  for (const b of schedule) {
    if (b.type !== 'work' || !b.taskId) continue;
    if (time(b.end) <= now) continue;
    const id = topQuestId(b.taskId, blockQuests);
    const start = time(b.start);
    const had = first.get(id);
    if (had === undefined || start < had) first.set(id, start);
  }
  return quests
    .map((q, i) => ({ q, i, at: first.get(q.id) ?? Infinity }))
    .sort((a, b) => (a.at === b.at ? a.i - b.i : a.at - b.at))
    .map((x) => x.q);
}

/** Split the open quests into Today's three groups. */
export function todayLists(
  quests: Quest[],
  schedule: ScheduleBlock[],
  blockQuests: Record<string, Quest | undefined>,
  now: number,
): TodayLists {
  const putOff: Quest[] = [];
  const late: Quest[] = [];
  const rest: Quest[] = [];
  for (const q of quests) {
    if (q.status === 'COMPLETE') continue;
    if (isPutOff(q)) putOff.push(q);
    else if (isLate(q, now)) late.push(q);
    else rest.push(q);
  }
  late.sort((a, b) => time(a.deadline) - time(b.deadline));
  return { late, today: planOrder(rest, schedule, blockQuests, now), putOff };
}

export interface MissedStops {
  count: number;
  minutes: number;
}

/**
 * Work blocks from earlier today that ended without their quest being done,
 * and that the plan has not been redone since (a re-plan after they ended
 * has already fitted their time back in).
 */
export function missedStops(
  schedule: ScheduleBlock[],
  blockQuests: Record<string, Quest | undefined>,
  doneIds: ReadonlySet<string>,
  generatedAt: string | null,
  now: number,
): MissedStops {
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const planned = time(generatedAt);
  let count = 0;
  let minutes = 0;
  for (const b of schedule) {
    if (b.type !== 'work' || !b.taskId) continue;
    const start = time(b.start);
    const end = time(b.end);
    if (!(end <= now) || start < dayStart.getTime()) continue;
    // Re-planned after it ended: its time is already back in the plan.
    if (!Number.isNaN(planned) && planned >= end) continue;
    if (doneIds.has(b.taskId)) continue;
    const q = blockQuests[b.taskId];
    // A quest that is gone or finished has nothing to fit back in.
    if (!q || q.status === 'COMPLETE') continue;
    count += 1;
    minutes += b.durationMin;
  }
  return { count, minutes };
}

/** Whole minutes left of today's available time, read against the clock now. */
export function minutesLeftToday(available: AvailableTime | null, now: number): number {
  if (!available) return 0;
  const until = time(available.until);
  if (!Number.isNaN(until)) return Math.max(0, Math.floor((until - now) / 60_000));
  return Math.max(0, available.minutes);
}

/** "3h 45m", "45m", "2h". */
export function spellMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h}h ${m}m`;
  return h ? `${h}h` : `${m}m`;
}

/** Below this, there is not enough of today left to offer another quest. */
export const OFFER_MIN_MINUTES = 10;

/**
 * The quest to offer once today's plan is done: the plan's next block if it
 * is still open, else the first late quest, else the first of today's list.
 */
export function nextToOffer(lists: TodayLists, laterTaskId: string | null, blockQuests: Record<string, Quest | undefined>): Quest | null {
  const open = [...lists.late, ...lists.today];
  if (laterTaskId) {
    const top = topQuestId(laterTaskId, blockQuests);
    const hit = open.find((q) => q.id === top);
    // A step is offered as itself (its own length, its own timer); its main quest must still be open.
    const own = blockQuests[laterTaskId];
    if (hit) return own && own.id !== hit.id && own.status !== 'COMPLETE' ? own : hit;
  }
  return open[0] ?? null;
}

/**
 * Finished on the member's current day (local calendar day): such a
 * completion can still be taken back with "Not done" (the server allows the
 * whole day). An older one cannot.
 */
export function finishedToday(completedAt: string | null | undefined, now: number): boolean {
  const at = time(completedAt);
  if (Number.isNaN(at)) return false;
  const a = new Date(at);
  const n = new Date(now);
  return a.getFullYear() === n.getFullYear() && a.getMonth() === n.getMonth() && a.getDate() === n.getDate();
}
