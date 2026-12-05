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

import type { AvailableTime, FeasibilityIssue, Quest, ScheduleBlock } from '../lib/api';
import { isLate, isPutOff } from '../lib/questState';
import { shortfallLine } from '../lib/shortfall';
import { WORDS } from '../lib/names';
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
  const { count, minutes } = missedRead(schedule, blockQuests, doneIds, now, opts);
  return { count, minutes };
}

type MissedOpts = { startedBlockId?: string | null; timingQuestId?: string | null; openQuests?: Quest[] };

function missedRead(
  schedule: ScheduleBlock[],
  blockQuests: Record<string, Quest | undefined>,
  doneIds: ReadonlySet<string>,
  now: number,
  opts: MissedOpts,
) {
  const lookup: Record<string, Pick<Quest, 'status' | 'title'> | undefined> = { ...blockQuests };
  for (const q of opts.openQuests ?? []) lookup[q.id] = { ...lookup[q.id], ...q };
  for (const id of doneIds) {
    const had = lookup[id];
    if (had) lookup[id] = { ...had, status: 'COMPLETE' };
  }
  const r = planMissedStops(schedule, lookup, now, {
    startedBlockId: opts.startedBlockId,
    timingQuestId: opts.timingQuestId,
  });
  return { ...r, lookup };
}

/**
 * The quests behind the same missed blocks (each once, in the plan's order),
 * with their titles: what "You missed Pack gym bag." names after hours.
 */
export function missedQuests(
  schedule: ScheduleBlock[],
  blockQuests: Record<string, Quest | undefined>,
  doneIds: ReadonlySet<string>,
  now: number,
  opts: MissedOpts = {},
): Array<{ id: string; title: string }> {
  const { blocks, lookup } = missedRead(schedule, blockQuests, doneIds, now, opts);
  const seen = new Set<string>();
  const out: Array<{ id: string; title: string }> = [];
  for (const b of [...blocks].sort((a, c) => time(a.start) - time(c.start))) {
    if (!b.taskId || seen.has(b.taskId)) continue;
    seen.add(b.taskId);
    out.push({ id: b.taskId, title: lookup[b.taskId]?.title ?? 'a quest' });
  }
  return out;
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
 * Today's heading: "6 for today · 1 late · 2 done". `forToday` is the size of
 * Tock's quest set (tockDay.ts dayQuestIds: planned today, late, or due
 * before today ends), so the heading and Tock's ring count the same quests.
 * Late quests are part of it; the "late" part says how many of them are.
 * `open` is every open quest, put off or not: with some open and none for
 * today, the day is "Nothing left for today", not an empty list.
 */
export function todayCountLine(counts: { forToday: number; late: number; doneToday: number; open: number }): string {
  const parts: string[] = [];
  if (counts.forToday > 0) parts.push(`${counts.forToday} for today`);
  else parts.push(counts.open > 0 || counts.doneToday > 0 ? 'Nothing left for today' : 'Nothing on the list yet');
  if (counts.late > 0) parts.push(`${counts.late} late`);
  if (counts.doneToday > 0) parts.push(`${counts.doneToday} done`);
  return parts.join(' · ');
}

// ─── The block that is on now (S4.2 / W4.4) ─────────────────────────────────

/** A session is never shorter than this. */
export const MIN_SESSION_MIN = 5;
/** A block this far under way with no timer on it asks "re-fit?". */
export const REFIT_AFTER_MIN = 10;

/** Minutes of work the quest still needs: its estimate less what was logged; null when it has no estimate. */
export function workLeftMin(quest: Pick<Quest, 'estimatedMinutes' | 'rolledUpMinutes' | 'actualMinutes'>): number | null {
  const estimate = quest.rolledUpMinutes ?? quest.estimatedMinutes;
  if (!estimate || estimate <= 0) return null;
  return Math.max(0, estimate - (quest.actualMinutes ?? 0));
}

/**
 * How long Start runs, and the "Nm left in this block" on the card: until the
 * block's end once it has begun (its whole length before), never longer than
 * the work left on the quest, and never under five minutes.
 */
export function startMinutes(
  block: Pick<ScheduleBlock, 'start' | 'end' | 'durationMin'>,
  quest: Pick<Quest, 'estimatedMinutes' | 'rolledUpMinutes' | 'actualMinutes'>,
  now: number,
): number {
  const start = time(block.start);
  const end = time(block.end);
  let minutes = start <= now ? Math.round((end - now) / 60_000) : block.durationMin;
  const left = workLeftMin(quest);
  if (left !== null) minutes = Math.min(minutes, left);
  return Math.max(MIN_SESSION_MIN, minutes);
}

/**
 * Minutes since the block on now began, when it began at least ten minutes
 * ago with no timer on it and no work logged inside it: Today then asks
 * "started 18 min ago without you: re-fit?". Null otherwise.
 */
export function startedWithoutYou(
  block: Pick<ScheduleBlock, 'start' | 'end'> & { workedMin?: number },
  now: number,
  timing: boolean,
): number | null {
  if (timing || (block.workedMin ?? 0) > 0) return null;
  const start = time(block.start);
  if (Number.isNaN(start) || time(block.end) <= now) return null;
  const ago = Math.floor((now - start) / 60_000);
  return ago >= REFIT_AFTER_MIN ? ago : null;
}

// ─── No time left today (N4.6 / N4.7) ───────────────────────────────────────

/** True when today has no time left: the server's count says 0, or the window has run out. */
export function noTimeLeftToday(
  summaryToday: { availableMin: number } | null | undefined,
  available: AvailableTime | null | undefined,
  now: number,
): boolean {
  if (summaryToday && summaryToday.availableMin <= 0) return true;
  if (!available) return false;
  if (available.minutes <= 0) return true;
  return minutesLeftToday(available, now) <= 0;
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Today's end (local), in ms. */
function endOfLocalDay(now: number): number {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export interface DueNoTime {
  quest: Quest;
  issue: FeasibilityIssue;
}

/**
 * Open quests due later today that the plan gave no time before their
 * deadline (the planner's "won't finish" issues, read through the Plan's own
 * shortfall rule). Late quests are left out: Today lists them already.
 */
export function dueTodayNoTime(
  issues: FeasibilityIssue[],
  quests: Quest[],
  schedule: ScheduleBlock[],
  now: number,
): DueNoTime[] {
  const byId = new Map(quests.map((q) => [q.id, q]));
  const end = endOfLocalDay(now);
  const out: DueNoTime[] = [];
  for (const issue of issues) {
    const quest = byId.get(issue.taskId);
    if (!quest || quest.status === 'COMPLETE' || isPutOff(quest)) continue;
    const due = time(quest.deadline);
    if (Number.isNaN(due) || due <= now || due > end) continue;
    if (shortfallLine(issue, quest, schedule, now).fitsMin > 0) continue;
    out.push({ quest, issue });
  }
  return out.sort((a, b) => time(a.quest.deadline) - time(b.quest.deadline));
}

/** "Reply to emails is due tonight and has no time" (or "is due at 3:00 PM" before the evening). */
export function dueNoTimeTitle(quest: Pick<Quest, 'title' | 'deadline'>): string {
  const due = new Date(time(quest.deadline));
  const when = due.getHours() >= 17 ? 'tonight' : `at ${clock(due.getTime())}`;
  return `${quest.title} is due ${when} and has no time`;
}

/** "Move to tomorrow" for a quest due tonight: the same deadline, a day later (the Plan's "Due … instead"). */
export function deadlineTomorrow(quest: Pick<Quest, 'deadline'>, now: number): string {
  const due = time(quest.deadline);
  return new Date((Number.isNaN(due) ? now : Math.max(due, now)) + 24 * 60 * 60_000).toISOString();
}

/** "You missed Pack gym bag.","You missed A and B.", "You missed A and 2 more." */
export function missedSentence(titles: string[]): string {
  if (titles.length === 0) return '';
  if (titles.length === 1) return `You missed ${titles[0]}.`;
  if (titles.length === 2) return `You missed ${titles[0]} and ${titles[1]}.`;
  return `You missed ${titles[0]} and ${titles.length - 1} more.`;
}

/** The planner's `work_until:<ISO>` suggestion for a quest, as "Work until 11:59 PM", when it is still ahead. */
export function workUntilSuggested(suggestions: string[] | undefined, now: number): WorkUntil | null {
  const raw = (suggestions ?? []).find((s) => s.startsWith('work_until:'));
  if (!raw) return null;
  const until = Date.parse(raw.slice('work_until:'.length));
  if (!Number.isFinite(until) || until <= now + 60_000) return null;
  return { until, minutes: Math.ceil((until - now) / 60_000), label: `Work until ${clock(until)}` };
}

export interface WorkUntil {
  /** Minutes from now: the value the time available is set to. */
  minutes: number;
  until: number;
  /** "Work until 6:30 PM". */
  label: string;
}

/**
 * "Work until 6:30 PM" for missed work after hours: enough for the missed
 * minutes and a gap, ending on the next quarter hour.
 */
export function workUntilFor(minutes: number, now: number, gapMin = 5): WorkUntil {
  const quarter = 15 * 60_000;
  const until = Math.ceil((now + (Math.max(MIN_SESSION_MIN, minutes) + gapMin) * 60_000) / quarter) * quarter;
  return { minutes: Math.ceil((until - now) / 60_000), until, label: `Work until ${clock(until)}` };
}

// ─── Time available with busy times (N4.8 / S4.5) ───────────────────────────

export interface TakenOut {
  title: string;
  start: number;
  end: number;
}

/**
 * The busy times, calendar events and routines inside the time-available
 * window, by name: what "3h 45m free" took out. Blocks are clipped to the window.
 */
export function takenOut(
  schedule: ScheduleBlock[],
  blockQuests: Record<string, Pick<Quest, 'title'> | undefined>,
  from: number,
  until: number,
): TakenOut[] {
  const out: TakenOut[] = [];
  for (const b of schedule) {
    if (b.type !== 'fixed' && b.type !== 'calendar') continue;
    const start = Math.max(from, time(b.start));
    const end = Math.min(until, time(b.end));
    if (!(end > start)) continue;
    const title = (b.taskId ? blockQuests[b.taskId]?.title : null) ?? (b.note ? fixedName(b.note) : null) ?? WORDS.busy;
    out.push({ title, start: time(b.start), end: time(b.end) });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** A fixed block's name without the planner's prefix: "Calendar: Lecture" → "Lecture", "Daily: Stretch" → "Stretch". */
export function fixedName(note: string): string {
  return note.replace(/^(Calendar|Busy|Daily):\s*/, '').trim() || WORDS.busy;
}

/** "Lecture 1:00–3:00 PM taken out", "Lecture 1:00–3:00 PM and 2 more taken out". */
export function takenOutText(items: TakenOut[]): string | null {
  if (items.length === 0) return null;
  const first = items[0]!;
  const span = `${clock(first.start)}–${clock(first.end)}`;
  const more = items.length > 1 ? ` and ${items.length - 1} more` : '';
  return `${first.title} ${span}${more} taken out`;
}

// ─── Routines with no time today (N4.14) ────────────────────────────────────

/** A routine's block: the planner sends it as a fixed block whose id carries `recurring:<routine id>`. */
export function isRoutineBlock(b: Pick<ScheduleBlock, 'id' | 'taskId' | 'type'>, routineId: string): boolean {
  if (b.taskId === routineId) return true;
  return b.type === 'fixed' && b.id.includes(`recurring:${routineId}`);
}

/**
 * For a routine due today that the plan gave no block today: "No time today ·
 * first one tomorrow 9:00 AM" (or just "No time today" when the plan has none
 * ahead). Null when it has a block today, or there is no plan to read.
 */
export function routineNoTimeText(routineId: string, schedule: ScheduleBlock[], now: number): string | null {
  if (schedule.length === 0) return null;
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const end = endOfLocalDay(now);
  const mine = schedule
    .filter((b) => isRoutineBlock(b, routineId))
    .map((b) => time(b.start))
    .filter((t) => !Number.isNaN(t));
  if (mine.some((t) => t >= startOfDay.getTime() && t <= end)) return null;
  const next = mine.filter((t) => t > end).sort((a, b) => a - b)[0];
  if (next === undefined) return 'No time today';
  const tomorrowEnd = endOfLocalDay(end + 1);
  const day = next <= tomorrowEnd ? 'tomorrow' : new Date(next).toLocaleDateString([], { weekday: 'long' });
  return `No time today · first one ${day} ${clock(next)}`;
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
