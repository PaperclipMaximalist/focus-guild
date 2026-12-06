/**
 * The Plan page's decisions, as plain functions so they can be tested
 * (planView.test.ts):
 *
 *   - which rows are busy times (a meeting, a class) and how they are shown,
 *     including busy entries the stored plan does not hold yet (a member with
 *     no plan, or a day past the plan's horizon);
 *   - the one status word on each row: Now, Next, Done, Missed, Busy, Routine;
 *   - a block whose quest still has open steps is "Rest of <title>";
 *   - the "won't fit" answer's `work_until:<ISO>` suggestion, as "Work until 11:59 PM";
 *   - a day off (the member's `workDays`), the day tabs (one per day of the
 *     plan's horizon) and the next work day ("It is back Monday.");
 *   - whether to offer "Fill the rest of today", and what to say after it;
 *   - the deadline dots on the month calendar;
 *   - the energy level the member chose in the energy check, in words.
 */

import type { BusyEntry, Quest, ScheduleBlock } from '../lib/api';
import type { Status } from '../lib/departure';
import { blockStatus as boardStatus } from '../lib/departure';
import { isCurrent } from '../lib/questState';
import { CATEGORY_LABEL, WORDS } from '../lib/names';
import { formatMinutes } from '../lib/formatters';
import { entriesOn, isoDay } from '../store/useBusyStore';

const MIN = 60_000;
const startMs = (b: Pick<ScheduleBlock, 'start'>) => Date.parse(b.start);
const endMs = (b: Pick<ScheduleBlock, 'end'>) => Date.parse(b.end);

function startOfLocalDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

// ─── Busy times ──────────────────────────────────────────────────────────────

/** A busy entry the member made (shown greyed, offers Remove). */
export function isBusyBlock(b: Pick<ScheduleBlock, 'source' | 'busyId'>): boolean {
  return b.source === 'busy' || !!b.busyId;
}

/** A fixed time from outside the plan: a busy entry or a calendar event. Never ticked, never moved. */
export function isFixedTime(b: Pick<ScheduleBlock, 'type' | 'note' | 'source' | 'busyId'>): boolean {
  return b.type === 'calendar' || isBusyBlock(b) || (b.type === 'fixed' && !!b.note?.startsWith('Calendar: '));
}

/** What a fixed time is called on its row. */
export function fixedTimeTitle(b: Pick<ScheduleBlock, 'note' | 'source' | 'busyId'>): string {
  const note = (b.note ?? '').replace(/^(Calendar|Busy):\s*/, '').trim();
  return note || WORDS.busy;
}

/**
 * The busy entries on a day that the plan's own blocks do not show yet,
 * as rows of the same shape, so the day shows every busy time it has.
 */
export function busyRowsForDay(schedule: ScheduleBlock[], entries: BusyEntry[], day: number): ScheduleBlock[] {
  const dayStart = startOfLocalDay(day);
  const date = new Date(dayStart);
  const key = isoDay(date);
  const shown = new Set(
    schedule.filter((b) => b.busyId && isoDay(new Date(startMs(b))) === key).map((b) => b.busyId),
  );
  return entriesOn(entries, date)
    .filter((e) => !shown.has(e.id))
    .map((e) => {
      const s = new Date(dayStart);
      s.setMinutes(e.startMin);
      const en = new Date(dayStart);
      en.setMinutes(e.endMin);
      return {
        id: `busy:${e.id}:${key}`,
        start: s.toISOString(),
        end: en.toISOString(),
        durationMin: e.endMin - e.startMin,
        type: 'calendar' as const,
        taskId: null,
        locked: true,
        note: e.title,
        source: 'busy',
        busyId: e.id,
      };
    });
}

// ─── The status word on a row ────────────────────────────────────────────────

/**
 * How a past quest block reads (store/routePlan boardOutcome): `worked` when
 * time was logged in it, `missed` for a block "Fit them back in" would fit
 * again (routePlan missedStops), `refit` for a missed block whose quest
 * already has a new time ahead (still the word Missed, but quiet: nothing was
 * moved, S4.3), `later` for one whose quest is put off.
 */
export type RowOutcome = 'done' | 'worked' | 'missed' | 'refit' | 'later';

/** The first quest block of the day that has not started: the one called Next. */
export function nextBlockId(
  dayBlocks: ScheduleBlock[],
  now: number,
  doneTaskIds: ReadonlySet<string> = new Set(),
  onNow: ReadonlySet<string> = new Set(),
): string | null {
  // Something on now: Next is the one after it; else the first ahead. A block
  // that counts as on now (contract 2, `onNowIds`) is never Next.
  const ahead = dayBlocks
    .filter((b) => b.type === 'work' && startMs(b) > now && !onNow.has(b.id) && !(b.taskId && doneTaskIds.has(b.taskId)))
    .sort((a, b) => startMs(a) - startMs(b));
  return ahead[0]?.id ?? null;
}

/** "Worked 14m": a past block the member worked in (contract 2). */
export function workedLabel(workedMin: number | null | undefined): string {
  const m = Math.round(workedMin ?? 0);
  return m > 0 ? `Worked ${formatMinutes(m)}` : 'Worked';
}

/**
 * The one word in a row's status column. Past quest blocks say what happened
 * (Done, Worked 14m or Missed), the block on now says Now, the first ahead says Next,
 * busy times say Busy, routines say Routine. Others keep the board's word
 * about their deadline ("Runs late", "2d late", "On time").
 */
export function rowStatus(
  block: ScheduleBlock,
  deadline: string | null | undefined,
  now: number,
  outcome: RowOutcome | null,
  nextId: string | null,
  /** The block counts as on now (contract 2): it starts within the minute, or this device's timer runs on it. */
  onNow = false,
): Status {
  if (isFixedTime(block)) return { label: WORDS.busy, tone: 'dim' };
  if (outcome === 'done') return { label: WORDS.done, tone: 'ok' };
  if (outcome === 'worked') return { label: workedLabel(block.workedMin), tone: 'ok' };
  if (outcome === 'missed') return { label: WORDS.missed, tone: 'warn' };
  if (outcome === 'refit') return { label: WORDS.missed, tone: 'dim' };
  if (outcome === 'later') return { label: WORDS.later, tone: 'dim' };
  const start = startMs(block);
  const end = endMs(block);
  if (end <= now) return { label: block.type === 'fixed' ? WORDS.routine : WORDS.done, tone: 'dim' };
  if (start <= now || onNow) return { label: WORDS.now, tone: 'now' };
  if (block.type === 'fixed') return { label: WORDS.routine, tone: 'dim' };
  const board = boardStatus(block, deadline, now);
  // Late beats Next: a quest past its deadline says so even when it is next.
  if (board.tone === 'late') return board;
  if (block.id === nextId) return { label: WORDS.next, tone: 'now' };
  return board;
}

// ─── The block that is on now (contract 2) ───────────────────────────────────

/** A block that starts less than this far ahead is on now: the planner rounds its starts up to the minute. */
export const ON_NOW_LEAD_MS = 60_000;

/**
 * The work blocks that count as on now (W5.7, N5.6, contract 2): a block that
 * has not ended and starts less than a minute from now, and, while this
 * device's timer runs on a quest, that quest's first block not yet ended
 * (one row, never every block of the quest).
 */
export function onNowIds(
  blocks: Array<Pick<ScheduleBlock, 'id' | 'type' | 'start' | 'end' | 'taskId'>>,
  now: number,
  timingQuestId: string | null | undefined,
): Set<string> {
  const out = new Set<string>();
  let timed: (typeof blocks)[number] | null = null;
  for (const b of blocks) {
    if (b.type !== 'work' || endMs(b) <= now) continue;
    if (startMs(b) - now < ON_NOW_LEAD_MS) out.add(b.id);
    if (timingQuestId && b.taskId === timingQuestId && (!timed || startMs(b) < startMs(timed))) timed = b;
  }
  if (timed) out.add(timed.id);
  return out;
}

/** "25m left in this block", Today's words for the block on now (UpNextCard); its whole length before it begins. */
export function blockLeftText(block: Pick<ScheduleBlock, 'start' | 'end' | 'durationMin'>, now: number): string {
  const start = startMs(block);
  const minutes = start <= now ? Math.max(1, Math.round((endMs(block) - now) / MIN)) : block.durationMin;
  return `${spell(minutes)} left in this block`;
}

/**
 * The name of a row's tick. A past row says which one it is, so its tick is
 * not a second "Complete <title>" beside the same quest's later block:
 * "(worked earlier)" for a row worked in (X5.4), "(missed earlier)" for a
 * past Missed row.
 */
export function tickLabel(
  title: string,
  o: { done: boolean; workedMin: number | null; past: boolean; status: string },
): string {
  if (o.done) return `${title} is done`;
  if (o.workedMin !== null) return `Complete ${title} (worked earlier)`;
  if (o.past && o.status === WORDS.missed) return `Complete ${title} (missed earlier)`;
  return `Complete ${title}`;
}

// ─── A quest with open steps ─────────────────────────────────────────────────

type MaybeSteps = Pick<Quest, 'title'> & { hasOpenSteps?: boolean };

/** True when the block is "the rest of" a quest whose steps are still open: finishing it does not finish the quest. */
export function isRestOf(quest: MaybeSteps | null | undefined): boolean {
  return !!quest?.hasOpenSteps;
}

/** "Rest of Essay" for a quest with open steps; else its own title. */
export function blockTitle(quest: MaybeSteps | null | undefined, fallback: string): string {
  if (!quest) return fallback;
  return isRestOf(quest) ? `Rest of ${quest.title}` : quest.title;
}

// ─── "Won't fit": work until the deadline ────────────────────────────────────

export const WORK_UNTIL = 'work_until:';

export interface WorkUntilChoice {
  /** The moment to work until (ms). */
  until: number;
  /** Minutes from now to then: the value the time available is set to. */
  minutes: number;
  /** "Work until 11:59 PM", in the member's own clock habit. */
  label: string;
}

/** The planner's `work_until:<ISO>` suggestion, when it has one still ahead. */
export function workUntilChoice(suggestions: string[] | undefined, now: number): WorkUntilChoice | null {
  const raw = (suggestions ?? []).find((s) => s.startsWith(WORK_UNTIL));
  if (!raw) return null;
  const until = Date.parse(raw.slice(WORK_UNTIL.length));
  if (!Number.isFinite(until) || until <= now + MIN) return null;
  return { until, minutes: Math.ceil((until - now) / MIN), label: `Work until ${clock(until)}` };
}

// ─── Days off ────────────────────────────────────────────────────────────────

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

/** The member's planned weekdays; all seven when unset or unreadable (today's behaviour). */
export function workDaysOf(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...ALL_DAYS];
  const days = [...new Set(raw.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
  return days.length ? days : [...ALL_DAYS];
}

/** Is this day one the member does not plan work on? */
export function isDayOff(day: number, workDays: readonly number[]): boolean {
  return !workDays.includes(new Date(day).getDay());
}

// ─── Fill the rest of today ──────────────────────────────────────────────────

/** Below this much spare time, the plan is as full as it reasonably gets. */
export const FILL_MIN_SPARE = 30;

/** The time available as the plan answers it; `from` is the window's start (contract 1). */
export interface AvailableWindow {
  minutes: number;
  until: string | null;
  from?: string | null;
}

/**
 * The server's own count of today (contract 2, `summary.today`): what the
 * free-time card and the Fill notice say.
 */
export interface TodaySummary {
  dayOff?: boolean;
  availableMin: number;
  plannedMin: number;
  openMin: number;
  usedShare?: number;
  waitingMin: number;
  canFill: boolean;
  loggedMin?: number;
  /** Round 4 (contract 3): busy minutes inside the window, work done today, done plus planned ahead, and why today is short. */
  busyMin?: number;
  doneMin?: number;
  goalMin?: number;
  limit?: 'energy' | 'held' | null;
}

/** One day of the plan's horizon (contract 2, `days`): 'YYYY-MM-DD', whether it is a day off, and the meal the planner keeps free (contract 3). */
export interface PlanDay {
  date: string;
  dayOff: boolean;
  meal?: { start: string; end: string } | null;
}

/**
 * How much of today's time available the plan leaves empty: from the start
 * of the window (never before now, never in the night before the working day
 * starts) to its end, minus every block in it (work, rests, routines, busy
 * times). Only a fallback: the server's `summary.today` is the real count.
 */
export function spareToday(schedule: ScheduleBlock[], available: AvailableWindow | null, now: number): number {
  if (!available || available.minutes <= 0) return 0;
  const fromRaw = available.from ? Date.parse(available.from) : NaN;
  const from = Number.isFinite(fromRaw) ? Math.max(now, fromRaw) : now;
  const until = available.until ? Date.parse(available.until) : from + available.minutes * MIN;
  if (!Number.isFinite(until) || until <= from) return 0;
  const left = (until - from) / MIN;
  let taken = 0;
  for (const b of schedule) {
    const s = Math.max(startMs(b), from);
    const e = Math.min(endMs(b), until);
    if (e > s) taken += (e - s) / MIN;
  }
  return Math.max(0, Math.floor(left - taken));
}

/** Open quests with nothing planned for the rest of today: what filling could bring forward. */
export function unplannedToday(quests: Array<Pick<Quest, 'id' | 'status' | 'deadline'>>, schedule: ScheduleBlock[], now: number): number {
  const tomorrow = startOfLocalDay(now) + 24 * 60 * MIN;
  const today = new Set(schedule.filter((b) => b.type === 'work' && b.taskId && endMs(b) > now && startMs(b) < tomorrow).map((b) => b.taskId));
  return quests.filter((q) => isCurrent(q) && !today.has(q.id)).length;
}

/**
 * Offer "Fill the rest of today" when today has open time and open quests
 * wait for it. With the server's summary, whenever it says `canFill` (W4.5:
 * its count is honest since round 4, so a short day is offered even while a
 * quest won't finish in time), and the figure is its `openMin` (or, when that
 * is 0, the free time the plan leaves). Without a summary, the old guess:
 * never while some quest won't finish before its deadline.
 */
export function offerFill(input: {
  schedule: ScheduleBlock[];
  available: AvailableWindow | null;
  quests: Array<Pick<Quest, 'id' | 'status' | 'deadline'>>;
  now: number;
  summary?: TodaySummary | null;
  /** `feasibilityReport.ok`: false while a quest won't finish in time. */
  feasible?: boolean;
}): { spare: number } | null {
  const sum = input.summary;
  if (sum) {
    if (sum.dayOff || !sum.canFill) return null;
    const free = sum.availableMin - (sum.busyMin ?? 0) - sum.plannedMin;
    const spare = Math.round(sum.openMin >= 1 ? sum.openMin : free);
    return spare >= 1 ? { spare } : null;
  }
  if (input.feasible === false) return null;
  const spare = spareToday(input.schedule, input.available, input.now);
  if (spare < FILL_MIN_SPARE) return null;
  if (unplannedToday(input.quests, input.schedule, input.now) === 0) return null;
  return { spare };
}

/** Work minutes left today (blocks not yet ended). */
export function workLeftToday(schedule: ScheduleBlock[], now: number): number {
  const tomorrow = startOfLocalDay(now) + 24 * 60 * MIN;
  return schedule
    .filter((b) => b.type === 'work' && endMs(b) > now && startMs(b) < tomorrow)
    .reduce((m, b) => m + (Math.min(endMs(b), tomorrow) - Math.max(startMs(b), now)) / MIN, 0);
}

function spell(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  const r = m % 60;
  return [h ? `${h}h` : '', r ? `${r}m` : ''].filter(Boolean).join(' ') || '0m';
}

/**
 * What to say after "Fill the rest of today", from the work left today before
 * and after the re-plan, and the minutes of work still waiting for a later
 * day (the summary's `waitingMin`). "Keeps the rest for later days" only
 * when something is still waiting.
 */
export function fillNotice(beforeMin: number, afterMin: number, waitingMin: number): string {
  const gained = Math.round(afterMin - beforeMin);
  if (gained >= 5) {
    return waitingMin > 0
      ? `Added ${spell(gained)} of work to today. The planner keeps the rest for later days, nearer their deadlines.`
      : `Added ${spell(gained)} of work to today.`;
  }
  if (waitingMin <= 0) return 'Nothing more to add today: every open quest already has its time.';
  return 'The planner kept today as it was: your other quests are planned for later days, nearer their deadlines. Start one now from its row, or add time above.';
}

/**
 * True when a Fill brought less than five minutes into today: the card then
 * hides until the plan's inputs change (X4.4), so it is not offered again for
 * nothing. The same threshold as fillNotice.
 */
export function fillChangedNothing(beforeMin: number, afterMin: number): boolean {
  return Math.round(afterMin - beforeMin) < 5;
}

/**
 * Minutes still waiting after a Fill, when the answer had no summary: an open
 * quest with nothing planned today counts as waiting.
 */
export function waitingFallback(quests: Array<Pick<Quest, 'id' | 'status' | 'deadline'>>, schedule: ScheduleBlock[], now: number): number {
  return unplannedToday(quests, schedule, now) > 0 ? FILL_MIN_SPARE : 0;
}

// ─── Day tabs: the plan's horizon ────────────────────────────────────────────

const DAY_MS = 24 * 60 * MIN;

/** Local midnight of a 'YYYY-MM-DD' date. */
export function dateToLocalMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).getTime();
}

/**
 * One tab for each day the plan holds, from today: the server's `days` when
 * it sent them, else today to the last planned day (at least three days).
 * A day off is marked, from `days` or the member's work days.
 */
export function planDayTabs(input: {
  days: PlanDay[] | null | undefined;
  schedule: ScheduleBlock[];
  workDays: readonly number[];
  now: number;
}): Array<{ ts: number; dayOff: boolean }> {
  const today = startOfLocalDay(input.now);
  const fromServer = (input.days ?? [])
    .map((d) => ({ ts: dateToLocalMs(d.date), dayOff: d.dayOff }))
    .filter((d) => Number.isFinite(d.ts) && d.ts >= today)
    .sort((a, b) => a.ts - b.ts);
  if (fromServer.length > 0) {
    if (fromServer[0]!.ts !== today) fromServer.unshift({ ts: today, dayOff: isDayOff(today, input.workDays) });
    return fromServer;
  }
  let last = today + 2 * DAY_MS;
  for (const b of input.schedule) last = Math.max(last, startOfLocalDay(startMs(b)));
  const out: Array<{ ts: number; dayOff: boolean }> = [];
  // Step by calendar day, not 24 hours, so a clock change does not skip one.
  for (const d = new Date(today); d.getTime() <= last && out.length < 31; d.setDate(d.getDate() + 1)) {
    out.push({ ts: d.getTime(), dayOff: isDayOff(d.getTime(), input.workDays) });
  }
  return out;
}

/**
 * The first work day after today: from the server's `days`, else the
 * member's work days. Null when none is known within two weeks.
 */
export function nextWorkDay(days: PlanDay[] | null | undefined, workDays: readonly number[], now: number): number | null {
  const today = startOfLocalDay(now);
  const off = new Map((days ?? []).map((d) => [dateToLocalMs(d.date), d.dayOff]));
  const d = new Date(today);
  for (let i = 1; i <= 14; i += 1) {
    d.setDate(d.getDate() + 1);
    const ts = d.getTime();
    const dayOff = off.has(ts) ? off.get(ts)! : isDayOff(ts, workDays);
    if (!dayOff) return ts;
  }
  return null;
}

/** "tomorrow", or the weekday a put-off quest comes back on ("Monday"). */
export function backOnText(days: PlanDay[] | null | undefined, workDays: readonly number[], now: number): string {
  const next = nextWorkDay(days, workDays, now);
  const tomorrow = new Date(startOfLocalDay(now));
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (next === null || next === tomorrow.getTime()) return 'tomorrow';
  return new Date(next).toLocaleDateString(undefined, { weekday: 'long' });
}

// ─── Deadlines on the month calendar ─────────────────────────────────────────

/** "Problem set 3 due 5 PM", for each local day an open quest is due on (key: lib/date dayKey). */
export function deadlineMarks(quests: Array<Pick<Quest, 'title' | 'status' | 'deadline'>>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const q of quests) {
    if (!q.deadline || !isCurrent(q)) continue;
    const due = new Date(q.deadline);
    if (!Number.isFinite(due.getTime())) continue;
    const key = `${due.getFullYear()}-${due.getMonth() + 1}-${due.getDate()}`;
    const time = due.toLocaleTimeString([], due.getMinutes() ? { hour: 'numeric', minute: '2-digit' } : { hour: 'numeric' });
    out.set(key, [...(out.get(key) ?? []), `${q.title} due ${time}`]);
  }
  return out;
}

// ─── The header: how much of today is done ───────────────────────────────────

/**
 * "4.6h of work today · 25% done" (W4.3, N4.3). The share is the server's
 * `doneMin / goalMin` (contract 3): quests finished and minutes logged today,
 * over that plus the work still planned today. Passed time never counts, so a
 * missed block is not done. With no such numbers from the server, no share is
 * shown at all. The hours are `goalMin` when sent, else the day's planned work.
 */
export function dayProgress(
  summary: Pick<TodaySummary, 'doneMin' | 'goalMin'> | null | undefined,
  plannedWorkMin: number,
  /**
   * Minutes short on quests due today (S5.4, `dueTodayShortMin`). While any
   * is short there is no "% done" and no near-full bar: the line says
   * "8.4h of work today · short 4h" instead.
   */
  shortTodayMin = 0,
): { hoursText: string | null; pct: number | null } {
  const goal = summary?.goalMin;
  const done = summary?.doneMin;
  const hoursMin = typeof goal === 'number' && goal > 0 ? goal : plannedWorkMin;
  const hoursText = hoursMin > 0 ? `${Math.round((hoursMin / 60) * 10) / 10}h of work today` : null;
  const short = Math.round(shortTodayMin);
  if (short > 0) return { hoursText: `${hoursText ?? 'No work planned today'} · short ${formatMinutes(short)}`, pct: null };
  if (typeof goal !== 'number' || typeof done !== 'number' || goal <= 0) return { hoursText, pct: null };
  return { hoursText, pct: Math.max(0, Math.min(100, Math.round((done / goal) * 100))) };
}

// ─── The meal the planner keeps free ─────────────────────────────────────────

/** A Lunch row: drawn like a busy time, dim, and not tappable. */
export function isMealRow(b: Pick<ScheduleBlock, 'source'>): boolean {
  return b.source === 'meal';
}

/**
 * The day's meal break as a row (W4.8, contract 3 `days[].meal`), so the hole
 * at midday reads as Lunch and not as a planner gap. None on a day with no
 * quest blocks, and none where a busy time already covers it.
 */
export function mealRowsForDay(days: PlanDay[] | null | undefined, day: number, dayBlocks: ScheduleBlock[]): ScheduleBlock[] {
  const key = isoDay(new Date(startOfLocalDay(day)));
  const meal = (days ?? []).find((d) => d.date === key)?.meal;
  if (!meal) return [];
  const s = Date.parse(meal.start);
  const e = Date.parse(meal.end);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return [];
  if (!dayBlocks.some((b) => b.type === 'work')) return [];
  if (dayBlocks.some((b) => isFixedTime(b) && startMs(b) < e && endMs(b) > s)) return [];
  return [{
    id: `meal:${key}`,
    start: new Date(s).toISOString(),
    end: new Date(e).toISOString(),
    durationMin: Math.round((e - s) / MIN),
    type: 'break',
    taskId: null,
    locked: true,
    note: 'Lunch',
    source: 'meal',
  }];
}

// ─── A row's quiet line ──────────────────────────────────────────────────────

/** The lines' names, as printed in each row: the app's one set of category words (N5.4, contract 5). */
export const CATEGORY_NAME: Record<string, string> = CATEGORY_LABEL;

/** The kind of work a quest is, in words; null when the quest has none (never a made-up "Deep work"). */
export function categoryLabel(category: string | null | undefined): string | null {
  if (!category) return null;
  return CATEGORY_NAME[category] ?? category.replace(/_/g, ' ');
}

const DEADLINE_PART = /^(due\b|late\b|overdue\b|\d+\s*d(ays?)?\s+late\b)/i;

/**
 * A quest row's quiet line, in the order a busy reader needs it (S4.11): the
 * deadline first ("Due today"), then the quest a step belongs to, then the
 * kind of work (which a phone drops), then the rest of the planner's reason.
 * The reason is left out for a past block.
 */
export function rowMeta(input: {
  parentTitle?: string | null;
  category?: string | null;
  reason?: string | null;
  isPast: boolean;
}): { lead: string[]; category: string | null; rest: string[] } {
  const parts = !input.isPast && input.reason ? input.reason.split(' · ').map((p) => p.trim()).filter(Boolean) : [];
  const due = parts.filter((p) => DEADLINE_PART.test(p));
  const other = parts.filter((p) => !DEADLINE_PART.test(p));
  return {
    lead: [...due, ...(input.parentTitle ? [input.parentTitle] : [])],
    category: categoryLabel(input.category),
    rest: other,
  };
}

// ─── After hours: work until when ────────────────────────────────────────────

/**
 * "Work until <X>" for work that has no time left today (N4.2, N4.7): the
 * planner's own `work_until` suggestion for one of these quests (else for any
 * short quest), as the "won't fit" banner offers it. Without one, long
 * enough from now for `needMin` and a short rest, on the next quarter hour,
 * never past the end of today. Null when even that would not fit.
 */
export function workUntilFor(input: {
  issues: Array<{ taskId: string; suggestions: string[] }>;
  taskIds: readonly string[];
  needMin: number;
  now: number;
}): WorkUntilChoice | null {
  const own = input.issues.filter((i) => input.taskIds.includes(i.taskId));
  for (const i of [...own, ...input.issues]) {
    const c = workUntilChoice(i.suggestions, input.now);
    if (c) return c;
  }
  if (input.needMin <= 0) return null;
  const quarter = 15 * MIN;
  const until = Math.ceil((input.now + (input.needMin + 5) * MIN) / quarter) * quarter;
  const lastMinute = startOfLocalDay(input.now) + DAY_MS - MIN;
  const capped = Math.min(until, lastMinute);
  if (capped - input.now < input.needMin * MIN) return null;
  return { until: capped, minutes: Math.ceil((capped - input.now) / MIN), label: `Work until ${clock(capped)}` };
}

/** "6:00 PM": when today's working hours end, from the hours (Settings) or the plan's window. */
export function workdayEndText(hours: { endHour: number } | null | undefined, availableUntil: string | null | undefined, now: number): string | null {
  if (hours && Number.isFinite(hours.endHour) && hours.endHour > 0) {
    const d = new Date(startOfLocalDay(now));
    d.setMinutes(Math.round(hours.endHour * 60));
    return clock(d.getTime());
  }
  const u = availableUntil ? Date.parse(availableUntil) : NaN;
  return Number.isFinite(u) ? clock(u) : null;
}

// ─── "First thing <day>" ─────────────────────────────────────────────────────

/**
 * Where "First thing Sunday" put a block (W4.6): "First on Sunday 9:00 AM",
 * from the plan after the move (its quest's first block that day, else the
 * same block). When the planner kept something else first (a High quest, a
 * pinned block), it says so instead of claiming first place: "Sunday
 * 9:35 AM, after Send CFO the numbers". Null when it cannot be found.
 */
export function firstOnText(
  schedule: ScheduleBlock[],
  moved: Pick<ScheduleBlock, 'id' | 'taskId'>,
  day: number,
  titleOf: (taskId: string) => string | undefined = () => undefined,
): string | null {
  const from = startOfLocalDay(day);
  const to = from + DAY_MS;
  const onDay = schedule.filter((b) => b.type === 'work' && startMs(b) >= from && startMs(b) < to).sort((a, b) => startMs(a) - startMs(b));
  const ofQuest = onDay.find((b) => b.taskId && b.taskId === moved.taskId);
  const first = ofQuest ?? onDay.find((b) => b.id === moved.id);
  if (!first) return null;
  const at = startMs(first);
  const when = `${new Date(at).toLocaleDateString(undefined, { weekday: 'long' })} ${clock(at)}`;
  const ahead = onDay[0]!;
  if (ahead === first || (ahead.taskId && ahead.taskId === first.taskId)) return `First on ${when}`;
  const other = ahead.taskId ? titleOf(ahead.taskId) : undefined;
  return other ? `${when}, after ${other}` : `${when}: something else stays first`;
}

// ─── Today's day chip ────────────────────────────────────────────────────────

/**
 * The figure under a day chip (decision 9): today says what is still ahead,
 * with the word ("2.6h left"), so it never reads as a second total beside the
 * header's; other days keep the plain planned figure ("1.3h"). Null when
 * there is none.
 */
export function dayChipHours(workMin: number, leftMin: number | null): string | null {
  const hours = (m: number) => `${Math.round((m / 60) * 10) / 10}h`;
  if (leftMin !== null) return leftMin >= 1 ? `${hours(leftMin)} left` : null;
  return workMin > 0 ? hours(workMin) : null;
}

// ─── The missed card ─────────────────────────────────────────────────────────

/**
 * What the missed card says (W5.6, Plan half), naming the quests in the
 * plan's order: "You missed Send Lee the form (due 4:00 PM, now late).",
 * "You missed A and B.", "You missed A, B and 3 more.". The deadline is said
 * only for a single quest whose deadline has passed. Empty for none.
 */
export function missedCardText(
  quests: Array<{ title: string; deadline?: string | null }>,
  now: number,
): string {
  if (quests.length === 0) return '';
  const names = quests.map((q) => q.title);
  if (names.length === 1) {
    const due = quests[0]!.deadline ? Date.parse(quests[0]!.deadline) : NaN;
    let late = '';
    if (Number.isFinite(due) && due <= now) {
      const d = new Date(due);
      const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      const when = startOfLocalDay(due) === startOfLocalDay(now) ? time : `${d.toLocaleDateString([], { weekday: 'short' })} ${time}`;
      late = ` (due ${when}, now late)`;
    }
    return `You missed ${names[0]}${late}.`;
  }
  if (names.length === 2) return `You missed ${names[0]} and ${names[1]}.`;
  return `You missed ${names[0]}, ${names[1]} and ${names.length - 2} more.`;
}
