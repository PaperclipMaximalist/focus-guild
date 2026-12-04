/**
 * The member's day as Tock's three rings, worked out from the stores.
 *
 *   1. Quests: sealed today, out of sealed today plus those still planned
 *      for today (open quests with a block in today's plan).
 *   2. Focus: minutes really focused or logged today (the plan's
 *      summary.today.loggedMin, plus sessions saved since that read), out of
 *      the minutes of work planned for today (routines left out; each quest
 *      at the most it has had planned today), and never less than what was
 *      done plus what is still planned. Estimates of finished quests never
 *      count.
 *   3. Routines: done today, out of those due today. Routines move this
 *      ring only.
 *
 * "Sealed today" is what Today and Progress count: a completion stamped
 * today on this device's clock. A step finished from the plan is counted as
 * soon as the plan knows it is done, before the completed list reloads.
 *
 * Also here: how Tock looks for the day (pose and face), which line it says
 * (panelState), and what counts as a fresh seal for the stamp. Pure; tested
 * in tockDay.test.ts.
 */

import type { Quest, ScheduleBlock } from '../../lib/api';
import { repeatsOn, todayKey } from '../../lib/repeat';
import { isCurrent, isLate } from '../../lib/questState';
import { WORDS } from '../../lib/names';
import type { MascotMood, PanelState } from '../../lib/mascotLines';
import type { TockFace, TockPose } from './tockShapes';

export interface DayRing {
  done: number;
  total: number;
  /** done / total, 0 to 1; 0 when nothing is asked. */
  value: number;
  /** Something was asked and all of it is done. */
  closed: boolean;
}

export interface TockDay {
  quests: DayRing;
  /** In minutes. */
  focus: DayRing;
  routines: DayRing;
  /** The quests ring asks something and is closed, and so is every other ring that asks something. */
  allClosed: boolean;
  /** The member has anything at all: open quests, routines, or something sealed today. */
  hasAnything: boolean;
  /** Something open is late, due by the end of today, or planned for right now. */
  urgent: boolean;
  /** Minutes of work each quest has planned today in this plan (routines left out). */
  plannedById: Record<string, number>;
}

export interface TockDayInput {
  quests: Quest[];
  completed: Quest[];
  recurring: Quest[];
  schedule: ScheduleBlock[];
  blockQuests: Record<string, Quest | undefined>;
  now: number;
  /** Minutes focused or logged today (summary.today.loggedMin plus fresh sessions). */
  loggedMin?: number;
  /**
   * Minutes each quest had planned today in an earlier read of the plan
   * (TockPanel remembers them for the day). A quest sealed today whose
   * blocks a re-plan dropped still counts its planned minutes in the focus
   * goal, so sealing a quest never shrinks the goal (N3.7).
   */
  plannedEarlier?: Record<string, number>;
}

function ring(done: number, total: number): DayRing {
  const d = Math.max(0, done);
  const t = Math.max(0, total);
  return { done: d, total: t, value: t > 0 ? Math.min(1, d / t) : 0, closed: t > 0 && d >= t };
}

export function tockDay({
  quests,
  completed,
  recurring,
  schedule,
  blockQuests,
  now,
  loggedMin = 0,
  plannedEarlier = {},
}: TockDayInput): TockDay {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const dayStart = start.getTime();
  const dayEnd = end.getTime();
  const isToday = (iso: string | null | undefined) => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return t >= dayStart && t < dayEnd;
  };

  const routineIds = new Set(recurring.map((q) => q.id));
  const isRoutine = (id: string) => routineIds.has(id) || !!blockQuests[id]?.isRecurring;
  const routineDone = new Set(recurring.filter((q) => q.doneToday).map((q) => q.id));

  // Today's work blocks, minus quests put off since the plan was made.
  const todays = schedule.filter(
    (b) =>
      b.type === 'work' &&
      !!b.taskId &&
      isToday(b.start) &&
      blockQuests[b.taskId]?.status !== 'NOT_TODAY' &&
      quests.find((q) => q.id === b.taskId)?.status !== 'NOT_TODAY',
  );

  // Sealed today: the completed list, and plan quests the plan already knows are done.
  const sealed = new Set(
    completed.filter((q) => !q.isRecurring && !routineIds.has(q.id) && isToday(q.completedAt)).map((q) => q.id),
  );
  for (const b of todays) {
    const id = b.taskId!;
    if (!isRoutine(id) && blockQuests[id]?.status === 'COMPLETE') sealed.add(id);
  }

  const isDone = (id: string) => sealed.has(id) || blockQuests[id]?.status === 'COMPLETE';

  // Focus planned: today's work blocks without routines, per quest, and what
  // is still open (a quest partly focused keeps only its remaining minutes).
  const stillPlanned = new Set<string>();
  const plannedById: Record<string, number> = {};
  let openMin = 0;
  let nowOpen = false;
  for (const b of todays) {
    const id = b.taskId!;
    if (isRoutine(id)) continue;
    const min = Math.max(0, b.durationMin || 0);
    plannedById[id] = (plannedById[id] ?? 0) + min;
    if (isDone(id)) continue;
    openMin += min;
    stillPlanned.add(id);
    if (Date.parse(b.start) <= now && now < Date.parse(b.end)) nowOpen = true;
  }
  // The day's planned work: each quest on today's plan or sealed today, at
  // the most minutes it has had planned today (this plan or an earlier read),
  // so sealing or focusing never shrinks the goal.
  let plannedMin = 0;
  for (const id of new Set([...Object.keys(plannedById), ...sealed])) {
    plannedMin += Math.max(plannedById[id] ?? 0, plannedEarlier[id] ?? 0);
  }

  const today = todayKey(new Date(now));
  const due = new Set(recurring.filter((q) => repeatsOn(q.repeat, today)).map((q) => q.id));
  for (const id of routineDone) due.add(id);

  const done = Math.max(0, Math.round(loggedMin));
  const questsRing = ring(sealed.size, sealed.size + stillPlanned.size);
  // Never less than what was done plus what is still planned.
  const focusRing = ring(done, Math.max(plannedMin, done + openMin));
  const routinesRing = ring(routineDone.size, due.size);

  const open = quests.filter((q) => isCurrent(q) && !sealed.has(q.id) && !isRoutine(q.id));
  const dueToday = (q: Quest) => !!q.deadline && Date.parse(q.deadline) < dayEnd;
  const urgent = nowOpen || open.some((q) => isLate(q, now) || dueToday(q));

  const settled = (r: DayRing) => r.total === 0 || r.closed;
  return {
    quests: questsRing,
    focus: focusRing,
    routines: routinesRing,
    allClosed: questsRing.closed && settled(focusRing) && settled(routinesRing),
    hasAnything: quests.length > 0 || recurring.length > 0 || sealed.size > 0,
    urgent,
    plannedById,
  };
}

/** Which rings ask anything today: a ring that asks nothing is drawn dim. */
export function ringsAsked(day: TockDay): [boolean, boolean, boolean] {
  return [day.quests.total > 0, day.focus.total > 0, day.routines.total > 0];
}

/** "9", "9:30", "1 pm": when today's plan starts, for the early line. */
export function spellStart(at: Date): string {
  const h = at.getHours();
  const m = at.getMinutes();
  const hh = h % 12 || 12;
  return `${hh}${m ? `:${String(m).padStart(2, '0')}` : ''}${h >= 12 ? ' pm' : ''}`;
}

export interface PanelStateOptions {
  now: number;
  /** When today's working window starts (available.from), if known. */
  workStart?: number | null;
  /** Today is a day off (summary.today.dayOff). */
  dayOff?: boolean;
  /** A brand-new member: no XP yet. */
  newcomer?: boolean;
}

/** Which of Tock's panel lines fits the day (mascotLines.ts, PANEL_LINES). */
export function panelState(day: TockDay, { now, workStart = null, dayOff = false, newcomer = false }: PanelStateOptions): PanelState {
  if (!day.hasAnything) return newcomer ? 'welcome' : 'empty';
  if (day.allClosed) return 'closed';
  const { quests: q, routines: r } = day;
  if (dayOff && q.total === 0) return 'dayoff';
  if (q.total === 0) {
    if (r.total === 0) return 'nothingPlanned';
    return r.closed ? 'routinesDone' : 'routinesOnly';
  }
  if (q.closed) return r.total > 0 && !r.closed ? 'questsDone' : 'delivered';
  const hour = new Date(now).getHours();
  const doneAny = q.done + r.done > 0 || day.focus.done > 0;
  const beforeWork = workStart != null && workStart - now > 60_000;
  if (!doneAny && (hour < 5 || beforeWork)) return 'early';
  if (hour >= 22) return day.urgent ? 'nightDue' : 'night';
  return doneAny ? 'going' : 'start';
}

/** "40m", "1h", "1h 2m". */
export function spellFocus(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h}h ${rest}m` : `${h}h`;
}

/** The three rings in plain words, in ring order. */
export function ringWords(day: TockDay): [string, string, string] {
  const { quests: q, focus: f, routines: r } = day;
  const routine = WORDS.routine.toLowerCase();
  const routines = WORDS.routines.toLowerCase();
  return [
    q.total > 0 ? `${q.done} of ${q.total} ${q.total === 1 ? 'quest' : 'quests'} today` : 'No quests today',
    f.total > 0 ? `${spellFocus(f.done)} of ${spellFocus(f.total)} focus` : 'No focus time planned',
    r.total > 0 ? `${r.done} of ${r.total} ${r.total === 1 ? routine : routines}` : `No ${routines} today`,
  ];
}

/** The mascot store's mood as a face on Tock's screen. */
export function faceForMood(mood: MascotMood): TockFace {
  switch (mood) {
    case 'happy': return 'happy';
    case 'party': return 'delighted';
    case 'sleepy': return 'sleepy';
    case 'sweat': return 'worried';
    default: return 'idle';
  }
}

/** The moment after a seal: the stamp itself, then a proud beat. */
export type StampPhase = 'stamp' | 'proud' | null;

/** How Tock stands on Today. Under reduced motion it never changes pose. */
export function panelLook(
  day: TockDay,
  { phase, hour, reduce, dayOff = false }: { phase: StampPhase; hour: number; reduce: boolean; dayOff?: boolean },
): { pose: TockPose; face: TockFace } {
  if (!day.hasAnything) return { pose: 'hero', face: 'happy' };
  if (phase === 'stamp' && !reduce) return { pose: 'stamp', face: 'focused' };
  if (day.allClosed) return { pose: reduce ? 'hero' : 'cheer', face: 'delighted' };
  if (phase) return { pose: 'hero', face: 'proud' };
  if (hour >= 22 || hour < 5 || (dayOff && day.quests.total === 0)) return { pose: 'hero', face: 'sleepy' };
  const doneAny = day.quests.done + day.routines.done > 0;
  return { pose: 'hero', face: doneAny ? 'happy' : 'idle' };
}

/** Routines ticked off between two states of the routine list (none on the first load). */
export function routinesTicked(prev: Quest[], next: Quest[], prevLoaded: boolean): number {
  if (!prevLoaded) return 0;
  const was = new Set(prev.filter((q) => q.doneToday).map((q) => q.id));
  return next.filter((q) => q.doneToday && !was.has(q.id) && prev.some((p) => p.id === q.id)).length;
}
