/**
 * Routine blocks in a plan that is being re-planned (SD5).
 *
 * A re-plan used to keep every routine block it found and only add one for
 * a day that had none, so a routine created (or changed, or deleted) after
 * the last full build did not show on the days already planned until the
 * member pressed "Plot a new route". Now a re-plan lays the routines out
 * again on every day of the horizon, from the routines as they are now:
 *
 *   - today: a routine block already started or behind us stays as it is
 *     (it is the record of the day), and so does today's block of a routine
 *     that still comes round today, where it was, unless a busy time or
 *     another fixed block now covers it: then it is fitted in again. Today's
 *     block of a routine that was ticked, deleted or no longer comes round
 *     today goes. A new
 *     routine is fitted into today around what today already holds.
 *   - every later day: the routine blocks are placed afresh, around fixed
 *     and pinned blocks only (unpinned work moves around routines, as in a
 *     full build), so they sit at their usual times.
 *
 * A routine ticked today (`doneToday`) is not planned today, but still is on
 * the days after: it used to vanish from the whole week once ticked.
 *
 * Pure: deterministic given its inputs (later days do not depend on `now`).
 */

import { placeDailyFillers, type DailyFiller } from './dailyFiller.js';
import { repeatsOn } from './repeat.js';
import { isWorkDay, workDayKey, type HoursWindow } from './tz.js';
import type { Block } from './types.js';

export interface RoutineConfig {
  workingHours: HoursWindow;
  horizonDays: number;
  tzOffsetMin?: number;
  /** Days work is planned on; routines are not planned on the others. */
  workDays?: readonly number[];
}

const ROUTINE_PREFIX = 'Daily: ';

export const isRoutineBlock = (b: Block): boolean => b.type === 'fixed' && !!b.note?.startsWith(ROUTINE_PREFIX);

const noteOf = (f: DailyFiller) => `${ROUTINE_PREFIX}${f.name}`;

/** Today's blocks of routines ticked today go; the same routine on later days stays. */
export function withoutDoneToday(
  blocks: Block[],
  fillers: DailyFiller[],
  doneToday: ReadonlySet<string>,
  cfg: RoutineConfig,
  now: number,
): Block[] {
  if (!doneToday.size) return blocks;
  const tz = cfg.tzOffsetMin ?? 0;
  const today = workDayKey(now, tz, cfg.workingHours);
  const done = new Set(fillers.filter((f) => doneToday.has(f.id)).map(noteOf));
  return blocks.filter((b) => !(isRoutineBlock(b) && b.start > now && done.has(b.note!) && workDayKey(b.start, tz, cfg.workingHours) === today));
}

/**
 * The plan with its routine blocks laid out again for the routines as they
 * are now. Non-routine blocks are returned untouched; the caller re-plans the
 * work around the result.
 */
export function refreshRoutines(
  schedule: Block[],
  fillers: DailyFiller[],
  doneToday: ReadonlySet<string>,
  cfg: RoutineConfig,
  now: number,
  idPrefix = `filler-${now}`,
): Block[] {
  const tz = cfg.tzOffsetMin ?? 0;
  const hours = cfg.workingHours;
  const today = workDayKey(now, tz, hours);
  const dayOf = (b: Block) => workDayKey(b.start, tz, hours);
  const enabled = fillers.filter((f) => f.enabled !== false);
  // Today a day off (set since the plan was made): today's routines go too.
  const comesToday = new Set(
    isWorkDay(today, cfg.workDays) ? enabled.filter((f) => !doneToday.has(f.id) && repeatsOn(f.repeat, today)).map(noteOf) : [],
  );

  // Busy times, calendar events and other fixed blocks: a routine block of
  // today that now sits on one has lost its place (S3.1: Gym stayed on top of
  // a lecture added after it was planned) and is placed again around them.
  const fixedOthers = schedule.filter((b) => b.type === 'fixed' && !isRoutineBlock(b) && b.end > now);
  const onFixed = (b: Block) => fixedOthers.some((o) => o.start < b.end && b.start < o.end);
  const kept = schedule.filter(
    (b) => !isRoutineBlock(b) || b.start <= now || (dayOf(b) === today && comesToday.has(b.note!) && !onFixed(b)),
  );
  const have = new Set(kept.filter(isRoutineBlock).map((b) => `${b.note}|${dayOf(b)}`));

  // Today routes around everything it holds; later days around fixed and pinned blocks only.
  const around = kept.filter(
    (b) => b.end > now && (b.type === 'fixed' || b.locked || b.start <= now || (b.type === 'work' && dayOf(b) === today)),
  );
  const placed = withoutDoneToday(
    placeDailyFillers({
      fillers: enabled,
      now,
      horizonDays: cfg.horizonDays,
      workingHours: hours,
      existingFixed: around,
      tzOffsetMin: tz,
      workDays: cfg.workDays,
      idPrefix,
    }),
    enabled,
    doneToday,
    cfg,
    now,
  ).filter((b) => !have.has(`${b.note}|${dayOf(b)}`));

  return [...kept, ...placed];
}
