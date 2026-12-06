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
import { WORDS } from '../lib/names';
import { repeatsOn, todayKey } from '../lib/repeat';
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
export function topQuestId(taskId: string, blockQuests: Record<string, Pick<Quest, 'parentQuestId'> | undefined>): string {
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
export function todayCountLine(counts: {
  forToday: number;
  late: number;
  doneToday: number;
  open: number;
  /** Routines due today, not done yet, with a time today (N5.7). */
  routinesLeft?: number;
}): string {
  const routinesLeft = counts.routinesLeft ?? 0;
  const parts: string[] = [];
  if (counts.forToday > 0) {
    // Tock's ring total (director's decision 10): what is open for today plus what was done today.
    parts.push(`${counts.forToday + counts.doneToday} for today`);
    if (counts.doneToday > 0) parts.push(`${counts.doneToday} done`);
    if (counts.late > 0) parts.push(`${counts.late} late`);
    return parts.join(' · ');
  }
  if (routinesLeft > 0) {
    // No quests left, but a routine still is (N5.7): the day is not over.
    const left = `${routinesLeft} ${routinesLeft === 1 ? 'routine' : 'routines'} left`;
    return counts.doneToday > 0 ? `Quests done · ${left}` : `${left} today`;
  }
  parts.push(counts.open > 0 || counts.doneToday > 0 ? 'Nothing left for today' : 'Nothing on the list yet');
  if (counts.doneToday > 0) parts.push(`${counts.doneToday} done`);
  return parts.join(' · ');
}

/**
 * Routines still to do today (N5.7): they come round today, are not done,
 * and the plan gave them a time today (a routine with no time today asks
 * nothing of today, as on Tock's ring).
 */
export function routinesLeftToday(recurring: Quest[], schedule: ScheduleBlock[], now: number): number {
  const today = todayKey(new Date(now));
  return recurring.filter((r) => !r.doneToday && repeatsOn(r.repeat, today) && routineNoTimeText(r.id, schedule, now, r.title) === null).length;
}

// ─── "On now" (round 5 contract 2) ──────────────────────────────────────────

/**
 * A re-plan starts its first block at the next whole minute, so a block made
 * "for now" starts up to 59 s ahead: it counts as on now all the same.
 */
export const ON_NOW_LEAD_MS = 60_000;

/**
 * A work block is on now when it starts less than a minute from now and has
 * not ended, or when this device's timer runs on its quest (and it has not ended).
 */
export function isOnNow(
  block: Pick<ScheduleBlock, 'start' | 'end' | 'taskId'>,
  now: number,
  timingQuestId?: string | null,
): boolean {
  const end = time(block.end);
  if (!(end > now)) return false;
  if (timingQuestId && block.taskId === timingQuestId) return true;
  return time(block.start) - now < ON_NOW_LEAD_MS;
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
  /** The top-level quest: a short step is told as the quest it belongs to. */
  quest: Quest;
  /** Its issues rolled into one: the quest's id, the shortfall summed, every suggestion. */
  issue: FeasibilityIssue;
  /** Minutes of it the plan placed before the deadline. */
  fitsMin: number;
  /** Minutes of it that do not fit before the deadline. */
  shortMin: number;
}

/**
 * Open quests due later today that do not fit whole before their deadline
 * (the planner's "won't finish" issues). A step's issue is rolled up to its
 * top-level quest, found through the plan's own quests (which carry the
 * quests behind issues and their ancestors, round 5 contract 4) and the
 * open list: one row per quest, its steps' shortfalls summed (S5.1). A quest
 * that partly fits is listed too (W5.11). Late quests are left out: Today
 * lists them already.
 */
export function dueTodayNoTime(
  issues: FeasibilityIssue[],
  quests: Quest[],
  schedule: ScheduleBlock[],
  now: number,
  blockQuests: Record<string, Quest | undefined> = {},
): DueNoTime[] {
  const lookup: Record<string, Quest | undefined> = { ...blockQuests };
  for (const q of quests) lookup[q.id] = { ...lookup[q.id], ...q };
  // The open list holds every open top-level quest: one missing from it is done (or gone).
  const open = new Map(quests.map((q) => [q.id, q]));
  const end = endOfLocalDay(now);
  const byRoot = new Map<string, FeasibilityIssue[]>();
  for (const issue of issues) {
    if (!(issue.shortfallMin > 0) || lookup[issue.taskId]?.status === 'COMPLETE') continue;
    const root = topQuestId(issue.taskId, lookup);
    const had = byRoot.get(root);
    if (had) had.push(issue);
    else byRoot.set(root, [issue]);
  }
  const out: DueNoTime[] = [];
  for (const [root, members] of byRoot) {
    const quest = open.get(root);
    if (!quest || quest.status === 'COMPLETE' || isPutOff(quest)) continue;
    const due = time(quest.deadline);
    if (Number.isNaN(due) || due <= now || due > end) continue;
    const shortMin = members.reduce((m, i) => m + i.shortfallMin, 0);
    const fitsMin = schedule
      .filter(
        (b) =>
          b.type === 'work' &&
          !!b.taskId &&
          lookup[b.taskId]?.status !== 'COMPLETE' &&
          time(b.end) > now &&
          time(b.end) <= due &&
          topQuestId(b.taskId, lookup) === root,
      )
      .reduce((m, b) => m + b.durationMin, 0);
    out.push({
      quest,
      issue: { taskId: root, shortfallMin: shortMin, suggestions: members.flatMap((i) => i.suggestions) },
      fitsMin,
      shortMin,
    });
  }
  return out.sort((a, b) => time(a.quest.deadline) - time(b.quest.deadline));
}

/**
 * "Reply to emails is due tonight and has no time" (or "is due at 3:00 PM"
 * before the evening). When part of it fits (W5.11): "Chem lab report is due
 * tonight: 3h 45m of it doesn’t fit".
 */
export function dueNoTimeTitle(quest: Pick<Quest, 'title' | 'deadline'>, short?: { fitsMin: number; shortMin: number }): string {
  const due = new Date(time(quest.deadline));
  const when = due.getHours() >= 17 ? 'tonight' : `at ${clock(due.getTime())}`;
  if (short && short.fitsMin > 0 && short.shortMin > 0) return `${quest.title} is due ${when}: ${spellMinutes(short.shortMin)} of it doesn’t fit`;
  return `${quest.title} is due ${when} and has no time`;
}

/** "Work until 11:59 PM" for a deadline still ahead today; null when it is less than a minute away. */
export function workUntilDeadline(deadline: string | null | undefined, now: number): WorkUntil | null {
  const until = time(deadline);
  if (Number.isNaN(until) || until <= now + 60_000) return null;
  return { until, minutes: Math.ceil((until - now) / 60_000), label: `Work until ${clock(until)}` };
}

/**
 * The quests behind missed blocks that are due later today (S5.2): their
 * top-level quests, open, each once, the latest deadline last. "Do it
 * tomorrow" would make them late, so the missed row offers their deadline.
 */
export function missedDueToday(
  missed: Array<{ id: string }>,
  blockQuests: Record<string, Quest | undefined>,
  quests: Quest[],
  now: number,
): Quest[] {
  const lookup: Record<string, Quest | undefined> = { ...blockQuests };
  for (const q of quests) lookup[q.id] = { ...lookup[q.id], ...q };
  const open = new Map(quests.map((q) => [q.id, q]));
  const end = endOfLocalDay(now);
  const out = new Map<string, Quest>();
  for (const m of missed) {
    const quest = open.get(topQuestId(m.id, lookup));
    if (!quest || quest.status === 'COMPLETE' || isPutOff(quest)) continue;
    const due = time(quest.deadline);
    if (Number.isNaN(due) || due <= now || due > end) continue;
    out.set(quest.id, quest);
  }
  return [...out.values()].sort((a, b) => time(a.deadline) - time(b.deadline));
}

/** "Move to tomorrow" for a quest due tonight: the same deadline, a day later (the Plan's "Due … instead"). */
export function deadlineTomorrow(quest: Pick<Quest, 'deadline'>, now: number): string {
  const due = time(quest.deadline);
  return new Date((Number.isNaN(due) ? now : Math.max(due, now)) + 24 * 60 * 60_000).toISOString();
}

/** "You missed Pack gym bag", "You missed A and B", "You missed A, B and 2 more" (W5.6). */
export function missedSentence(titles: string[]): string {
  if (titles.length === 0) return '';
  if (titles.length === 1) return `You missed ${titles[0]}`;
  if (titles.length === 2) return `You missed ${titles[0]} and ${titles[1]}`;
  return `You missed ${titles[0]}, ${titles[1]} and ${titles.length - 2} more`;
}

/** "4:00 PM" today, else "Fri 4:00 PM". */
function dueWords(at: number, now: number): string {
  const d = new Date(at);
  return d.toDateString() === new Date(now).toDateString()
    ? clock(at)
    : `${d.toLocaleDateString([], { weekday: 'short' })} ${clock(at)}`;
}

/**
 * The missed card's title (W5.6): the quests by name, and for a single one
 * whose deadline has passed, "(due 4:00 PM, now late)". A step's deadline is
 * its own, else its quest's.
 */
export function missedTitle(
  missed: Array<{ id: string; title: string }>,
  lookup: Record<string, Pick<Quest, 'deadline' | 'parentQuestId'> | undefined>,
  now: number,
): string {
  const text = missedSentence(missed.map((m) => m.title));
  if (missed.length !== 1) return text;
  const id = missed[0]!.id;
  const due = time(lookup[id]?.deadline ?? lookup[topQuestId(id, lookup)]?.deadline);
  return !Number.isNaN(due) && due <= now ? `${text} (due ${dueWords(due, now)}, now late)` : text;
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

/**
 * A routine's block: the planner sends it as a fixed block whose id carries
 * `recurring:<routine id>`. Once today's plan is saved and read back the block
 * has a new id and no taskId; only its note "Daily: <title>" is left (server
 * routinePlan.ts), so with the routine's title that note matches too (5B).
 */
export function isRoutineBlock(
  b: Pick<ScheduleBlock, 'id' | 'taskId' | 'type'> & { note?: string | null },
  routineId: string,
  routineTitle?: string,
): boolean {
  if (b.taskId === routineId) return true;
  if (b.type !== 'fixed') return false;
  if (b.id.includes(`recurring:${routineId}`)) return true;
  return !!routineTitle?.trim() && b.note?.trim() === `Daily: ${routineTitle.trim()}`;
}

/**
 * For a routine due today that the plan gave no block today: "No time today ·
 * first one tomorrow 9:00 AM" (or just "No time today" when the plan has none
 * ahead). Null when it has a block today, or there is no plan to read.
 */
export function routineNoTimeText(routineId: string, schedule: ScheduleBlock[], now: number, routineTitle?: string): string | null {
  if (schedule.length === 0) return null;
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const end = endOfLocalDay(now);
  const mine = schedule
    .filter((b) => isRoutineBlock(b, routineId, routineTitle))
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
