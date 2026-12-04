/**
 * The member's day as Tock's three rings, worked out from the stores.
 *
 *   1. Quests: sealed today, out of sealed today plus those still planned
 *      for today (open quests with a block in today's plan).
 *   2. Focus: minutes of today's planned work that is done, out of all the
 *      minutes of work planned for today. Work sealed today that the plan no
 *      longer holds counts by its estimate, on both sides.
 *   3. Routines: done today, out of those due today.
 *
 * "Sealed today" is what Today and Progress count: a completion stamped
 * today on this device's clock. A step finished from the plan is counted as
 * soon as the plan knows it is done, before the completed list reloads.
 *
 * Also here: how Tock looks for the day (pose and face), and what counts as
 * a fresh seal for the stamp. Pure; tested in tockDay.test.ts.
 */

import type { Quest, ScheduleBlock } from '../../lib/api';
import { repeatsOn, todayKey } from '../../lib/repeat';
import { WORDS } from '../../lib/names';
import type { MascotMood } from '../../lib/mascotLines';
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
  /** Every ring that asks something is closed, and something was done. */
  allClosed: boolean;
  /** The member has anything at all: open quests, routines, or something sealed today. */
  hasAnything: boolean;
}

export interface TockDayInput {
  quests: Quest[];
  completed: Quest[];
  recurring: Quest[];
  schedule: ScheduleBlock[];
  blockQuests: Record<string, Quest | undefined>;
  now: number;
}

function ring(done: number, total: number): DayRing {
  const d = Math.max(0, done);
  const t = Math.max(0, total);
  return { done: d, total: t, value: t > 0 ? Math.min(1, d / t) : 0, closed: t > 0 && d >= t };
}

export function tockDay({ quests, completed, recurring, schedule, blockQuests, now }: TockDayInput): TockDay {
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

  const isDone = (id: string) => sealed.has(id) || routineDone.has(id) || blockQuests[id]?.status === 'COMPLETE';

  const stillPlanned = new Set<string>();
  let plannedMin = 0;
  let doneMin = 0;
  for (const b of todays) {
    const id = b.taskId!;
    const min = Math.max(0, b.durationMin || 0);
    plannedMin += min;
    if (isDone(id)) doneMin += min;
    else if (!isRoutine(id)) stillPlanned.add(id);
  }
  // Work done today that today's plan no longer holds (a re-plan drops the
  // blocks of a quest finished early, or it was never planned): its estimate
  // counts as done focus, and as planned, so sealing a quest never lowers
  // the ring. A quest whose steps were sealed today is counted by its steps.
  const planned = new Set(todays.map((b) => b.taskId!));
  const sealedToday = completed.filter((q) => sealed.has(q.id));
  const parents = new Set(sealedToday.map((q) => q.parentQuestId).filter(Boolean));
  const extra = [
    ...sealedToday.filter((q) => !parents.has(q.id)),
    ...recurring.filter((q) => routineDone.has(q.id)),
  ].filter((q) => !planned.has(q.id));
  for (const q of extra) {
    const min = Math.max(0, q.estimatedMinutes || 0);
    plannedMin += min;
    doneMin += min;
  }

  const today = todayKey(new Date(now));
  const due = new Set(recurring.filter((q) => repeatsOn(q.repeat, today)).map((q) => q.id));
  for (const id of routineDone) due.add(id);

  const questsRing = ring(sealed.size, sealed.size + stillPlanned.size);
  const focusRing = ring(doneMin, plannedMin);
  const routinesRing = ring(routineDone.size, due.size);
  const rings = [questsRing, focusRing, routinesRing];
  const asked = rings.filter((r) => r.total > 0);

  return {
    quests: questsRing,
    focus: focusRing,
    routines: routinesRing,
    allClosed: asked.length > 0 && asked.every((r) => r.closed) && rings.some((r) => r.done > 0),
    hasAnything: quests.length > 0 || recurring.length > 0 || sealed.size > 0,
  };
}

/** "40 min", "1h", "1h 40". */
export function spellFocus(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h}h ${String(rest).padStart(2, '0')}` : `${h}h`;
}

/** The three rings in plain words, in ring order. */
export function ringWords(day: TockDay): [string, string, string] {
  const { quests: q, focus: f, routines: r } = day;
  const routine = WORDS.routine.toLowerCase();
  const routines = WORDS.routines.toLowerCase();
  return [
    q.total > 0 ? `${q.done} of ${q.total} ${q.total === 1 ? 'quest' : 'quests'}` : 'No quests planned',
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
  { phase, hour, reduce }: { phase: StampPhase; hour: number; reduce: boolean },
): { pose: TockPose; face: TockFace } {
  if (!day.hasAnything) return { pose: 'hero', face: 'happy' };
  if (phase === 'stamp' && !reduce) return { pose: 'stamp', face: 'focused' };
  if (day.allClosed) return { pose: reduce ? 'hero' : 'cheer', face: 'delighted' };
  if (phase) return { pose: 'hero', face: 'proud' };
  if (hour >= 22 || hour < 5) return { pose: 'hero', face: 'sleepy' };
  const doneAny = day.quests.done + day.routines.done > 0;
  return { pose: 'hero', face: doneAny ? 'happy' : 'idle' };
}

/** Routines ticked off between two states of the routine list (none on the first load). */
export function routinesTicked(prev: Quest[], next: Quest[], prevLoaded: boolean): number {
  if (!prevLoaded) return 0;
  const was = new Set(prev.filter((q) => q.doneToday).map((q) => q.id));
  return next.filter((q) => q.doneToday && !was.has(q.id) && prev.some((p) => p.id === q.id)).length;
}
