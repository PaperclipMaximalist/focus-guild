/**
 * The member's day as Tock's three rings, worked out from the stores.
 *
 *   1. Quests: sealed today, out of sealed today plus the quests for today
 *      (dayQuestIds: open quests with a work block starting today, late
 *      ones, and ones due before today ends; round 4 contract 7). A quest
 *      sealed at the tap ("fg:departed") counts at once, before the server
 *      answers (R4.6).
 *   2. Focus: when the plan's summary carries them (round 4 contract 3), the
 *      server's pair: doneMin (quests finished today at their estimate, plus
 *      minutes logged on open ones) out of goalMin (doneMin plus the work
 *      planned ahead today). Ticking quests without the timer closes it too
 *      (R4.2, R4.8). Otherwise the older count: minutes really focused or
 *      logged today, out of the minutes of work planned for today (each
 *      quest at the most it has had planned today), and never less than
 *      what was done plus what is still planned.
 *   3. Routines: done today, out of those with a time today (a routine the
 *      plan could not fit today asks nothing of today, N4.14). Routines
 *      move this ring only.
 *
 * "Sealed today" is what Today and Progress count: a completion stamped
 * today on this device's clock. A step finished from the plan is counted as
 * soon as the plan knows it is done, before the completed list reloads.
 *
 * Also here: how Tock looks for the day (pose and face), which line it says
 * (panelState), and what counts as a fresh seal for the stamp. Pure; tested
 * in tockDay.test.ts.
 */

import type { FeasibilityIssue, Quest, ScheduleBlock } from '../../lib/api';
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
  /** Where the focus ring's numbers come from: the server's doneMin/goalMin ('plan'), or minutes logged ('logged'). */
  focusFrom: 'plan' | 'logged';
  routines: DayRing;
  /** Routines repeat today, but the plan gave none of them a time today (X5.3, S5.10). */
  routinesUntimed: boolean;
  /** Every ring that asks something is closed, and at least one asks something (R4.8). */
  allClosed: boolean;
  /** The member has anything at all: open quests, routines, or something sealed today. */
  hasAnything: boolean;
  /** Something open is late, due by the end of today, or planned for right now. */
  urgent: boolean;
  /** Open quests for today that are late. */
  late: number;
  /** Minutes of work each quest has planned today in this plan (routines left out). */
  plannedById: Record<string, number>;
  /**
   * The open quest whose work block is on now, if any (contract 2): a block
   * that starts less than a minute from now and has not ended, or the quest
   * this device's timer runs on.
   */
  nowTitle: string | null;
  /** The open quest whose work block comes next today, if any. */
  nextTitle: string | null;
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
  /** Quests sealed at the tap whose completion the server has not answered yet (R4.6). */
  pendingSealed?: Iterable<string>;
  /**
   * The server's pair (summary.today, round 4 contract 3). When both are
   * numbers the focus ring uses them.
   */
  plan?: { doneMin?: number | null; goalMin?: number | null } | null;
  /** Minutes focused since the plan was read (already in loggedMin, not yet in plan.doneMin). */
  freshMin?: number;
  /** Quests sealed since the plan was read: their planned minutes move from ahead to done at once. */
  sealedSinceRead?: Iterable<string>;
  /**
   * Quests taken back (Undo) since the plan was read, which the plan's
   * doneMin still counts: their planned minutes leave "done" at once (R5.7).
   */
  unsealedSinceRead?: Iterable<string>;
  /** The quest this device's focus timer runs on (not paused), if any: its block is on now (contract 2). */
  timerQuestId?: string | null;
}

/** A block that starts less than this far ahead counts as on now (contract 2): the plan rounds starts up to the minute. */
export const ON_NOW_LEAD_MS = 60_000;

function ring(done: number, total: number): DayRing {
  const d = Math.max(0, done);
  const t = Math.max(0, total);
  return { done: d, total: t, value: t > 0 ? Math.min(1, d / t) : 0, closed: t > 0 && d >= t };
}

/** Today on this device's clock: [start, end) in epoch ms. */
function dayBounds(now: number): [number, number] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return [start.getTime(), end.getTime()];
}

/**
 * The quests for today (round 4 contract 7): open, current (not put off),
 * non-routine quests that have a work block starting today (local), are
 * late, or are due before today ends. Tock's quest ring total is its size
 * plus the quests sealed today; Today's heading reads "N for today" from it.
 *
 * `blockQuests` (optional): the plan's own quests, so a quest whose steps
 * have today's blocks counts as planned today.
 */
export function dayQuestIds(
  quests: Quest[],
  schedule: ScheduleBlock[],
  now: number,
  blockQuests?: Record<string, Quest | undefined>,
): Set<string> {
  const [dayStart, dayEnd] = dayBounds(now);
  const plannedToday = new Set<string>();
  for (const b of schedule) {
    if (b.type !== 'work' || !b.taskId) continue;
    const t = Date.parse(b.start);
    if (!(t >= dayStart && t < dayEnd)) continue;
    // An open step's block counts for every quest above it.
    if (blockQuests?.[b.taskId]?.status === 'COMPLETE') continue;
    let id: string | null | undefined = b.taskId;
    for (let depth = 0; id && depth < 4; depth++) {
      plannedToday.add(id);
      id = blockQuests?.[id]?.parentQuestId;
    }
  }
  const ids = new Set<string>();
  for (const q of quests) {
    if (!isCurrent(q) || q.isRecurring) continue;
    const due = q.deadline ? Date.parse(q.deadline) : NaN;
    if (plannedToday.has(q.id) || isLate(q, now) || (Number.isFinite(due) && due < dayEnd)) ids.add(q.id);
  }
  return ids;
}

/** A routine's block in the plan: a fixed time with the note "Daily: <title>". */
const ROUTINE_NOTE = /^Daily:\s*/;

export function tockDay({
  quests,
  completed,
  recurring,
  schedule,
  blockQuests,
  now,
  loggedMin = 0,
  plannedEarlier = {},
  pendingSealed = [],
  plan = null,
  freshMin = 0,
  sealedSinceRead = [],
  unsealedSinceRead = [],
  timerQuestId = null,
}: TockDayInput): TockDay {
  const [dayStart, dayEnd] = dayBounds(now);
  const isToday = (iso: string | null | undefined) => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return t >= dayStart && t < dayEnd;
  };

  const routineIds = new Set(recurring.map((q) => q.id));
  const isRoutine = (id: string) => routineIds.has(id) || !!blockQuests[id]?.isRecurring;
  const routineDone = new Set(recurring.filter((q) => q.doneToday).map((q) => q.id));
  const known = (id: string) => quests.some((q) => q.id === id) || !!blockQuests[id];
  const pending = new Set([...pendingSealed].filter((id) => !isRoutine(id) && known(id)));

  // Today's work blocks, minus quests put off since the plan was made.
  const todays = schedule.filter(
    (b) =>
      b.type === 'work' &&
      !!b.taskId &&
      isToday(b.start) &&
      blockQuests[b.taskId]?.status !== 'NOT_TODAY' &&
      quests.find((q) => q.id === b.taskId)?.status !== 'NOT_TODAY',
  );

  // Sealed today: the completed list, plan quests the plan already knows are
  // done, and quests sealed at the tap.
  const sealed = new Set(
    completed.filter((q) => !q.isRecurring && !routineIds.has(q.id) && isToday(q.completedAt)).map((q) => q.id),
  );
  for (const b of todays) {
    const id = b.taskId!;
    if (!isRoutine(id) && blockQuests[id]?.status === 'COMPLETE') sealed.add(id);
  }
  for (const id of pending) sealed.add(id);

  const isDone = (id: string) => sealed.has(id) || blockQuests[id]?.status === 'COMPLETE';

  // Focus planned: today's work blocks without routines, per quest, and what
  // is still open (a quest partly focused keeps only its remaining minutes).
  const plannedById: Record<string, number> = {};
  let openMin = 0;
  let nowOpen = false;
  let nowTitle: string | null = null;
  let next: { at: number; title: string } | null = null;
  const titleOf = (id: string) => blockQuests[id]?.title ?? quests.find((q) => q.id === id)?.title ?? null;
  for (const b of todays) {
    const id = b.taskId!;
    if (isRoutine(id)) continue;
    const min = Math.max(0, b.durationMin || 0);
    plannedById[id] = (plannedById[id] ?? 0) + min;
    if (isDone(id)) continue;
    openMin += min;
    const s = Date.parse(b.start);
    const e = Date.parse(b.end);
    if ((s - now < ON_NOW_LEAD_MS && now < e) || id === timerQuestId) {
      nowOpen = true;
      // The timer's quest is the one on now, whatever the clock says.
      if (id === timerQuestId) nowTitle = titleOf(id) ?? nowTitle;
      else nowTitle ??= titleOf(id);
    } else if (s > now && (!next || s < next.at)) {
      const title = titleOf(id);
      if (title) next = { at: s, title };
    }
  }
  // The day's planned work: each quest on today's plan or sealed today, at
  // the most minutes it has had planned today (this plan or an earlier read),
  // so sealing or focusing never shrinks the goal.
  let plannedMin = 0;
  for (const id of new Set([...Object.keys(plannedById), ...sealed])) {
    plannedMin += Math.max(plannedById[id] ?? 0, plannedEarlier[id] ?? 0);
  }

  // Routines: those with a time in today's plan (when the plan places
  // routines at all), and any done today.
  const today = todayKey(new Date(now));
  const routineBlocks = schedule.filter((b) => b.type === 'fixed' && !!b.note && ROUTINE_NOTE.test(b.note));
  const routinesToday = new Set(routineBlocks.filter((b) => isToday(b.start)).map((b) => b.note!.replace(ROUTINE_NOTE, '').trim()));
  const due = new Set(
    recurring
      .filter((q) => repeatsOn(q.repeat, today) && (routineBlocks.length === 0 || routinesToday.has(q.title.trim())))
      .map((q) => q.id),
  );
  for (const id of routineDone) due.add(id);
  const routinesUntimed = due.size === 0 && recurring.some((q) => repeatsOn(q.repeat, today));

  // The quests for today, less the ones sealed at the tap.
  const forToday = dayQuestIds(quests, schedule, now, blockQuests);
  for (const id of sealed) forToday.delete(id);
  const questsRing = ring(sealed.size, sealed.size + forToday.size);

  // Focus: the server's pair when it has one, else minutes logged.
  let focusRing: DayRing;
  let focusFrom: TockDay['focusFrom'];
  const doneMin = plan?.doneMin;
  const goalMin = plan?.goalMin;
  if (typeof doneMin === 'number' && typeof goalMin === 'number' && Number.isFinite(doneMin) && Number.isFinite(goalMin)) {
    // A quest sealed since the read moves its planned minutes from ahead to
    // done (the server will say the same at the next read); the goal holds.
    let moved = 0;
    for (const id of new Set(sealedSinceRead)) moved += plannedById[id] ?? 0;
    // A quest taken back since the read leaves done at once (R5.7): the
    // minutes it had planned today (this plan or an earlier read), else its estimate.
    let back = 0;
    for (const id of new Set(unsealedSinceRead)) {
      if (sealed.has(id)) continue;
      const planned = Math.max(plannedById[id] ?? 0, plannedEarlier[id] ?? 0);
      const estimate = (quests.find((q) => q.id === id) ?? blockQuests[id] ?? completed.find((q) => q.id === id))?.estimatedMinutes ?? 0;
      back += planned > 0 ? planned : Math.max(0, estimate);
    }
    const counted = Math.max(0, Math.max(0, doneMin) + Math.max(0, freshMin) - back);
    const goal = Math.max(goalMin, counted);
    focusRing = ring(Math.round(Math.min(goal, counted + moved)), Math.round(goal));
    focusFrom = 'plan';
  } else {
    const done = Math.max(0, Math.round(loggedMin));
    // Never less than what was done plus what is still planned.
    focusRing = ring(done, Math.max(plannedMin, done + openMin));
    focusFrom = 'logged';
  }
  const routinesRing = ring(routineDone.size, due.size);

  const open = quests.filter((q) => isCurrent(q) && !sealed.has(q.id) && !isRoutine(q.id));
  const dueToday = (q: Quest) => !!q.deadline && Date.parse(q.deadline) < dayEnd;
  const late = open.filter((q) => isLate(q, now)).length;
  const urgent = nowOpen || late > 0 || open.some(dueToday);

  const rings = [questsRing, focusRing, routinesRing];
  const asking = rings.filter((r) => r.total > 0);
  return {
    quests: questsRing,
    focus: focusRing,
    focusFrom,
    routines: routinesRing,
    routinesUntimed,
    allClosed: asking.length > 0 && asking.every((r) => r.closed),
    hasAnything: quests.length > 0 || recurring.length > 0 || sealed.size > 0,
    urgent,
    late,
    plannedById,
    nowTitle,
    nextTitle: next?.title ?? null,
  };
}

/** Which rings ask anything today: a ring that asks nothing is drawn dim. */
export function ringsAsked(day: TockDay): [boolean, boolean, boolean] {
  return [day.quests.total > 0, day.focus.total > 0, day.routines.total > 0];
}

/** "9 am", "9:30 am", "1 pm": when today's plan starts, for the early lines. */
export function spellStart(at: Date): string {
  const h = at.getHours();
  const m = at.getMinutes();
  const hh = h % 12 || 12;
  return `${hh}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h >= 12 ? 'pm' : 'am'}`;
}

export interface PanelStateOptions {
  now: number;
  /** When today's working window starts (available.from), if known. */
  workStart?: number | null;
  /** Today is a day off (summary.today.dayOff). */
  dayOff?: boolean;
  /** A brand-new member: no XP yet. */
  newcomer?: boolean;
  /** This device's focus timer is running (not paused). */
  timing?: boolean;
}

/** Which of Tock's panel lines fits the day (mascotLines.ts, PANEL_LINES). */
export function panelState(
  day: TockDay,
  { now, workStart = null, dayOff = false, newcomer = false, timing = false }: PanelStateOptions,
): PanelState {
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
  const sealedAny = q.done + r.done > 0;
  const doneAny = sealedAny || day.focus.done > 0;
  if (!doneAny && hour < 5) return 'preDawn';
  if (!doneAny && workStart != null && workStart - now > 60_000) return 'beforeWork';
  if (hour >= 22) return day.urgent ? 'nightDue' : 'night';
  // Only while a timer runs does Tock say it keeps the time (W4.4).
  if (timing) return 'timing';
  if (day.nowTitle) return 'blockOn';
  // Quests for today, but none has a time ahead (late, or due with no room): say so (N4.6).
  if (!day.nextTitle) return 'noTimeLeft';
  if (doneAny) return sealedAny ? 'going' : 'goingFocus';
  return 'start';
}

/** "40m", "1h", "1h 2m". */
export function spellFocus(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h}h ${rest}m` : `${h}h`;
}

/**
 * The three rings in plain words, in ring order. `compact`: the phone's
 * slim row, where the work words are shorter.
 */
export function ringWords(day: TockDay, { compact = false }: { compact?: boolean } = {}): [string, string, string] {
  const { quests: q, focus: f, routines: r } = day;
  const routine = WORDS.routine.toLowerCase();
  const routines = WORDS.routines.toLowerCase();
  // The server's pair counts finished quests at their planned minutes, so it
  // says "planned work done", never plain "work" or "focus" (S5.5).
  const plan = day.focusFrom === 'plan';
  const unit = plan ? 'planned work done' : 'focus';
  // The phone's slim row has no room for "planned work done": it says
  // "30m done of 4h 35m planned", the same length as the old "planned done"
  // and a sentence.
  const work = plan && compact
    ? `${spellFocus(f.done)} done of ${spellFocus(f.total)} planned`
    : `${spellFocus(f.done)} of ${spellFocus(f.total)} ${unit}`;
  return [
    q.total > 0 ? `${q.done} of ${q.total} ${q.total === 1 ? 'quest' : 'quests'} today` : 'No quests today',
    f.total > 0 ? work : `No ${plan ? 'work' : 'focus'} time planned`,
    r.total > 0
      ? `${r.done} of ${r.total} ${r.total === 1 ? routine : routines}`
      : day.routinesUntimed
        ? `No ${routine} time today`
        : `No ${routines} today`,
  ];
}

/**
 * Whether a quest due tonight is short of time (S5.11): one of the plan's
 * shortfalls is for a quest (or a step of one) due later today. Before the
 * plan has loaded, any open quest due later today counts, so Tock never says
 * "keep it light" on a guess.
 */
export function dueTonightShort(
  quests: Quest[],
  blockQuests: Record<string, Quest | undefined>,
  issues: readonly FeasibilityIssue[],
  now: number,
  planLoaded: boolean,
): boolean {
  const [, dayEnd] = dayBounds(now);
  const find = (id: string) => quests.find((q) => q.id === id) ?? blockQuests[id];
  const dueTonight = (q: Quest | undefined) => {
    if (!q || q.status === 'COMPLETE' || !q.deadline) return false;
    const due = Date.parse(q.deadline);
    return due >= now && due < dayEnd;
  };
  if (!planLoaded) return quests.some((q) => isCurrent(q) && !q.isRecurring && dueTonight(q));
  return issues.some((i) => {
    if (!(i.shortfallMin > 0)) return false;
    let id: string | null | undefined = i.taskId;
    for (let depth = 0; id && depth < 5; depth++) {
      const q = find(id);
      if (dueTonight(q)) return true;
      id = q?.parentQuestId;
    }
    return false;
  });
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

/**
 * The quests sealed at the tap and not yet confirmed or taken back, after a
 * seal event (R4.6, R4.5): 'sealed' adds the quest (on the stamp's impact),
 * 'failed' (the server said no) and 'undone' (Undo) take it out.
 */
export function nextPending(pending: readonly string[], event: { kind: 'sealed' | 'failed' | 'undone'; id: string | null }): string[] {
  if (!event.id) return [...pending];
  if (event.kind === 'sealed') return pending.includes(event.id) ? [...pending] : [...pending, event.id];
  return pending.filter((x) => x !== event.id);
}

/** A quest's title for one of Tock's lines: short enough for the bubble. */
export function shortTitle(title: string, max = 28): string {
  const t = title.trim().replace(/\s+/g, ' ');
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}
