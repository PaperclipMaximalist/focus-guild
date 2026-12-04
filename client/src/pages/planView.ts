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
 *   - a day off (the member's `workDays`);
 *   - whether to offer "Fill the rest of today", and what to say after it.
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
  outcome: 'done' | 'missed' | null,
  nextId: string | null,
): Status {
  if (isFixedTime(block)) return { label: WORDS.busy, tone: 'dim' };
  if (outcome === 'done') return { label: WORDS.done, tone: 'ok' };
  if (outcome === 'missed') return { label: WORDS.missed, tone: 'warn' };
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

/**
 * How much of today's time available the plan leaves empty, from now: the
 * time left minus every block still ahead before then (work, rests,
 * routines, busy times).
 */
export function spareToday(schedule: ScheduleBlock[], available: { minutes: number; until: string | null } | null, now: number): number {
  if (!available || available.minutes <= 0) return 0;
  const until = available.until ? Date.parse(available.until) : now + available.minutes * MIN;
  if (!Number.isFinite(until) || until <= now) return 0;
  const left = (until - now) / MIN;
  let taken = 0;
  for (const b of schedule) {
    const s = Math.max(startMs(b), now);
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

/** Offer "Fill the rest of today" when today has spare time and open quests wait for it. */
export function offerFill(input: {
  schedule: ScheduleBlock[];
  available: { minutes: number; until: string | null } | null;
  quests: Array<Pick<Quest, 'id' | 'status' | 'deadline'>>;
  now: number;
}): { spare: number } | null {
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

/** What to say after "Fill the rest of today", from the work left before and after the re-plan. */
export function fillNotice(beforeMin: number, afterMin: number, spareAfter: number): string {
  const gained = Math.round(afterMin - beforeMin);
  if (gained >= 5) {
    return spareAfter >= FILL_MIN_SPARE
      ? `Added ${spell(gained)} of work to today. The planner keeps the rest for later days, nearer their deadlines.`
      : `Added ${spell(gained)} of work to today.`;
  }
  return 'The planner kept today as it was: your other quests are planned for later days, nearer their deadlines. Start one now from its row, or add time above.';
}
