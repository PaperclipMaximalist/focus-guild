/**
 * What Today puts where, worked out from the quest list and the plan.
 *
 *   - Late quests come first, the latest at the top: they are what slipped.
 *   - Put-off quests ("Not today") are not on today's list at all.
 *   - The rest follow the plan's order (the Plan page's), so Today and the Plan
 *     give the same answer to "what next"; quests the plan has no block for
 *     (all of them, before there is a plan) follow High first, then the
 *     nearest deadline, then the list's own order.
 *   - Blocks the plan had for earlier today that were missed are counted by
 *     the Plan page's own rule (store/routePlan.ts), so both pages agree.
 *   - When today's plan is done and time is left, the next quest to offer.
 *
 * Pure; unit-tested in todayPlan.test.ts.
 */

import type { AvailableTime, Quest, ScheduleBlock } from '../lib/api';
import { isLate, isPutOff } from '../lib/questState';
import { missedStops as planMissedStops } from '../store/routePlan';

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

const TIER_RANK: Record<string, number> = { HIGH: 0, MED: 1, LOW: 2 };
const tierRank = (q: Pick<Quest, 'priorityTier'>) => TIER_RANK[q.priorityTier ?? 'MED'] ?? 1;
const deadlineAt = (q: Pick<Quest, 'deadline'>) => {
  const t = time(q.deadline);
  return Number.isNaN(t) ? Infinity : t;
};

/** High first, then the nearest deadline (none last); 0 when neither decides. */
export function byTierThenDeadline(a: Pick<Quest, 'priorityTier' | 'deadline'>, b: Pick<Quest, 'priorityTier' | 'deadline'>): number {
  const tier = tierRank(a) - tierRank(b);
  if (tier) return tier;
  const da = deadlineAt(a);
  const db = deadlineAt(b);
  if (da === db) return 0;
  return da < db ? -1 : 1;
}

/**
 * Quests in the order the plan reaches them: by the start of their first
 * block that has not ended yet. Quests with no such block come after: High
 * first, then the nearest deadline, then their order in the list.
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
    .sort((a, b) => {
      if (a.at !== b.at) return a.at - b.at;
      if (a.at === Infinity) return byTierThenDeadline(a.q, b.q) || a.i - b.i;
      return a.i - b.i;
    })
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
 * Work blocks from earlier today that were missed and have no new time in the
 * plan yet. The Plan page's rule (store/routePlan.ts missedStops), so Today
 * and the Plan always count the same blocks: Today only builds the lookup it
 * reads, from the plan's own quests, the open list (newer) and what is known
 * to be done (finished quests and routines ticked today).
 */
export function missedStops(
  schedule: ScheduleBlock[],
  blockQuests: Record<string, Quest | undefined>,
  doneIds: ReadonlySet<string>,
  now: number,
  opts: { startedBlockId?: string | null; timingQuestId?: string | null; openQuests?: Quest[] } = {},
): MissedStops {
  const lookup: Record<string, Pick<Quest, 'status' | 'title'> | undefined> = { ...blockQuests };
  for (const q of opts.openQuests ?? []) lookup[q.id] = { ...lookup[q.id], ...q };
  for (const id of doneIds) {
    const had = lookup[id];
    if (had) lookup[id] = { ...had, status: 'COMPLETE' };
  }
  const { count, minutes } = planMissedStops(schedule, lookup, now, {
    startedBlockId: opts.startedBlockId,
    timingQuestId: opts.timingQuestId,
  });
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

/**
 * Today's heading: "3 on today's list · 1 late · 1 done today". A late quest is
 * counted once, as late, never also as on the list.
 */
export function todayCountLine(counts: { today: number; late: number; putOff: number; doneToday: number }): string {
  const parts: string[] = [];
  if (counts.today > 0 || counts.late === 0) {
    parts.push(counts.today > 0 ? `${counts.today} on today's list` : counts.putOff > 0 || counts.doneToday > 0 ? 'Nothing left for today' : 'Nothing on the list yet');
  }
  if (counts.late > 0) parts.push(`${counts.late} late`);
  if (counts.doneToday > 0) parts.push(`${counts.doneToday} done today`);
  return parts.join(' · ');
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
