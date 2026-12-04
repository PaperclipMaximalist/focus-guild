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
import { WORDS } from '../lib/names';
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
 * How a past quest block reads. `missed` only for a block "Fit them back in"
 * would fit again (routePlan missedStops); a missed block whose quest already
 * has a new time ahead is `moved`, one whose quest is put off is `later`.
 */
export type RowOutcome = 'done' | 'missed' | 'moved' | 'later';

/** A missed block the plan has already found a new time for. */
export const MOVED = 'Moved';

/** The first quest block of the day that has not started: the one called Next. */
export function nextBlockId(dayBlocks: ScheduleBlock[], now: number, doneTaskIds: ReadonlySet<string> = new Set()): string | null {
  // Something on now: Next is the one after it; else the first ahead.
  const ahead = dayBlocks
    .filter((b) => b.type === 'work' && startMs(b) > now && !(b.taskId && doneTaskIds.has(b.taskId)))
    .sort((a, b) => startMs(a) - startMs(b));
  return ahead[0]?.id ?? null;
}

/**
 * The one word in a row's status column. Past quest blocks say what happened
 * (Done or Missed), the block on now says Now, the first ahead says Next,
 * busy times say Busy, routines say Routine. Others keep the board's word
 * about their deadline ("Runs late", "2d late", "On time").
 */
export function rowStatus(
  block: ScheduleBlock,
  deadline: string | null | undefined,
  now: number,
  outcome: RowOutcome | null,
  nextId: string | null,
): Status {
  if (isFixedTime(block)) return { label: WORDS.busy, tone: 'dim' };
  if (outcome === 'done') return { label: WORDS.done, tone: 'ok' };
  if (outcome === 'missed') return { label: WORDS.missed, tone: 'warn' };
  if (outcome === 'moved') return { label: MOVED, tone: 'dim' };
  if (outcome === 'later') return { label: WORDS.later, tone: 'dim' };
  const start = startMs(block);
  const end = endMs(block);
  if (end <= now) return { label: block.type === 'fixed' ? WORDS.routine : WORDS.done, tone: 'dim' };
  if (start <= now) return { label: WORDS.now, tone: 'now' };
  if (block.type === 'fixed') return { label: WORDS.routine, tone: 'dim' };
  const board = boardStatus(block, deadline, now);
  // Late beats Next: a quest past its deadline says so even when it is next.
  if (board.tone === 'late') return board;
  if (block.id === nextId) return { label: WORDS.next, tone: 'now' };
  return board;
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
}

/** One day of the plan's horizon (contract 2, `days`): 'YYYY-MM-DD' and whether it is a day off. */
export interface PlanDay {
  date: string;
  dayOff: boolean;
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
 * wait for it. Never while some quest won't finish before its deadline (the
 * day is short, not free). With the server's summary, only when it says
 * `canFill`, and the figure is its `openMin`.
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
  if (input.feasible === false) return null;
  const sum = input.summary;
  if (sum) {
    if (sum.dayOff || !sum.canFill || sum.openMin < 1) return null;
    return { spare: Math.round(sum.openMin) };
  }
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

// ─── The energy level from the energy check ──────────────────────────────────

/** The energy check's words, level 1 to 5 (the same as its buttons). */
export const ENERGY_WORDS = ['Fried', 'Low', 'Meh', 'Good', 'Peak'] as const;

/** "Low" for level 2; null for a level the check does not have. */
export function energyWord(level: number | null | undefined): string | null {
  if (typeof level !== 'number' || !Number.isInteger(level)) return null;
  return ENERGY_WORDS[level - 1] ?? null;
}
