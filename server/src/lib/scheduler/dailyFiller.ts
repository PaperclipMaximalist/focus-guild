/**
 * Daily filler module — places short recurring tasks as immovable `fixed`
 * blocks before the main scheduler runs.
 *
 * Design:
 *   - Pure: deterministic given inputs.
 *   - Places one occurrence per (working) day per filler.
 *   - Honors preferredHour when set; otherwise spreads filler across the day.
 *   - Skips days where the slot would collide with an existing fixed block.
 *
 * A "filler" is short (default ≤ 15 min) and treated as mandatory but not
 * a high-value scoring contributor — that's why we pre-place them as fixed
 * blocks rather than letting the main scorer pick them (they would always
 * lose to deadline-driven work).
 */

import { crossesMidnight, dayKey, isWorkDay, userHourUtc, windowHours, workDayMidnightUtc, workWindowUtc } from './tz.js';
import { repeatsOn, type RepeatRule } from './repeat.js';
import type { Block } from './types.js';

export interface DailyFiller {
  id: string;
  name: string;
  durationMin: number;
  /** 0..23, or null for "anywhere in working hours". */
  preferredHour: number | null;
  /** Optional dependency on a quest being in a specific state — not yet used. */
  enabled?: boolean;
  /** Which days it comes round (repeat.ts); none = every day. */
  repeat?: RepeatRule | null;
  /**
   * When the routine was made (ms-epoch), if known. On the day it is made,
   * after its usual time, it is not "missed": it gets today's next free gap
   * (N5.2). From the next day on it keeps its usual time.
   */
  createdAt?: number;
}

export interface FillerPlacementInput {
  fillers: DailyFiller[];
  now: number;
  horizonDays: number;
  workingHours: { startHour: number; endHour: number };
  /** Existing fixed/locked blocks to route around. */
  existingFixed: Block[];
  /** ms-epoch generator seed (kept deterministic). */
  idPrefix?: string;
  /**
   * User's timezone offset in minutes (`Date.getTimezoneOffset()` on the
   * client). When omitted defaults to 0 (UTC) — same back-compat default
   * the planner uses. Without this on Railway (UTC host), recurring
   * fillers were placed at user-local 2am-5am instead of their preferred
   * morning hour.
   */
  tzOffsetMin?: number;
  /** The days work is planned on (0 = Sunday … 6 = Saturday); none on the others. Unset = every day. */
  workDays?: readonly number[];
}

const MS_PER_MIN = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MIN;
const MS_PER_DAY = 24 * MS_PER_HOUR;

function overlapsAny(s: number, e: number, blocks: Block[]): boolean {
  return blocks.some((b) => b.start < e && s < b.end);
}

/** Space left after a daily when the day has room, so dailies don't wall up. */
const FILLER_GAP_MIN = 10;

/**
 * A time of day implied by the name, for fillers with no preferredHour.
 * "End of day gym walkthrough" was being placed at 11:00 and "Bake morning
 * sourdough" at 12:30, because nothing read the words the user wrote.
 * Deliberately few, unambiguous patterns; an explicit preferredHour wins.
 *
 * Routines are personal time, so the hour isn't squeezed into quest hours:
 * a student whose quest hours start at 15:30 still takes morning meds in
 * the morning (the population lab had them at 15:20 for a quarter of students).
 */
export function inferPreferredHour(name: string, workingHours: { startHour: number; endHour: number }): number | null {
  const n = name.toLowerCase();
  // For hours that run past midnight the end of the day is the end of the
  // session (05:00 for 22–06), not a clamp back up to its start.
  if (/\b(end of (the )?day|eod)\b/.test(n))
    return crossesMidnight(workingHours)
      ? windowHours(workingHours) < 1 ? workingHours.startHour : (workingHours.endHour + 23) % 24
      : Math.max(workingHours.startHour, workingHours.endHour - 1);
  if (/\b(night|bedtime|before bed)\b/.test(n)) return Math.min(23, Math.max(workingHours.endHour - 1, 21));
  if (/\b(evening|tonight)\b/.test(n)) return Math.min(22, Math.max(workingHours.endHour - 1, 19));
  if (/\bafternoon\b/.test(n)) return 14;
  if (/\b(lunch|midday|noon)\b/.test(n)) return 12;
  if (/\b(morning|breakfast|first thing)\b/.test(n)) return Math.min(workingHours.startHour, 8);
  return null;
}

/** A routine whose time has been gone this long is skipped for today, not run late. */
const ROUTINE_MISSED_AFTER_MIN = 120;

/**
 * Place each filler once per day across the horizon as a `fixed` block.
 * Returns the new placements (does not include existingFixed).
 */
export function placeDailyFillers(input: FillerPlacementInput): Block[] {
  const { fillers, now, horizonDays, workingHours, existingFixed } = input;
  const prefix = input.idPrefix ?? 'filler';
  const tz = input.tzOffsetMin ?? 0;
  const placed: Block[] = [];
  let counter = 0;
  const allFixed = [...existingFixed];

  const enabled = fillers.filter((f) => f.enabled !== false);
  // Same days as the planner's (budget.buildDayInfo): the working day `now`
  // is in comes first, and a window that runs past midnight keeps the date it
  // starts on. With hours 22–06 this loop used to find `end <= start` on
  // every day and place no routines at all.
  const todayMidnight = workDayMidnightUtc(now, tz, workingHours);
  const pastMidnight = crossesMidnight(workingHours);

  for (let day = 0; day < horizonDays; day += 1) {
    const midnight = todayMidnight + day * MS_PER_DAY;
    const window = workWindowUtc(midnight, workingHours);
    const wStart = Math.max(window.start, now);
    const wEnd = window.end;
    if (wEnd <= wStart) continue;
    // The person's day ends at midnight, or with the session when it runs later.
    const dayEnd = Math.max(midnight + MS_PER_DAY, wEnd);

    // A routine that doesn't come round today (weekly, every few days) sits it out.
    const date = dayKey(midnight, tz);
    // A day off plans no routine either: "every day" means every day planned.
    if (!isWorkDay(date, input.workDays)) continue;
    const todays = new Set(enabled.filter((f) => repeatsOn(f.repeat, date)));

    // For each filler, find a slot for the day. We spread fillers by
    // their order in the array: first → near startHour, then linearly
    // distributed across the working window unless they have a preferredHour.
    const routineMin = [...todays].reduce((a, f) => a + f.durationMin, 0);
    const roomy = routineMin * MS_PER_MIN <= (wEnd - wStart) / 2;
    // Routines with no hour share out the whole window, not what is left of
    // it: the same routine at the same time every day. Spread from `now`,
    // today's piano sat at 16:40 (the minute the app was opened) and every
    // other day's at 11:00.
    const spreadStep = enabled.length > 0
      ? (wEnd - window.start) / Math.max(1, enabled.length)
      : 0;

    // Spread over every routine, today's or not, so one that comes round
    // weekly doesn't move the others' usual times on the days it does.
    enabled.forEach((f, idx) => {
      if (!todays.has(f)) return;
      const durMs = f.durationMin * MS_PER_MIN;
      const hour = f.preferredHour ?? inferPreferredHour(f.name, workingHours);
      // An hour before the session closes belongs to the night that is
      // ending: "02:00" on Monday's 22–06 day is Tuesday 02:00.
      const preferredStart =
        hour !== null
          ? userHourUtc(pastMidnight && hour < workingHours.endHour ? midnight + MS_PER_DAY : midnight, hour)
          : Math.round((window.start + idx * spreadStep) / ROUTINE_SNAP_MS) * ROUTINE_SNAP_MS;
      // Morning meds at 16:30 is not morning meds: once the time is well
      // gone, today's is skipped rather than dropped on top of the afternoon.
      // The same for a routine with no hour of its own, now that it has a
      // usual time: opened late, it used to land on "now", in front of
      // whatever was due that evening.
      // A routine made today after its usual time was never missed (N5.2):
      // "Stretch every day" added at 12:25 with hours 9 to 18 used to get no
      // time today ("No time today", first one tomorrow 9:00). It takes the
      // next free gap from now inside today's window; tomorrow, its usual time.
      const newToday = day === 0 && typeof f.createdAt === 'number' && Number.isFinite(f.createdAt) && f.createdAt > preferredStart;
      if (!newToday && now - preferredStart > ROUTINE_MISSED_AFTER_MIN * MS_PER_MIN) return;
      // A routine with a time outside quest hours keeps its time.
      const lo = newToday ? wStart : Math.max(now, Math.min(wStart, preferredStart));
      const hi = newToday ? wEnd : Math.min(dayEnd, Math.max(wEnd, preferredStart + durMs));
      const target = newToday ? wStart : preferredStart;

      // Try with breathing room around what's already placed; if the day is
      // too full for that, fall back to packing.
      // Only while routines leave room: when they fill most of the day,
      // spacing them out would just take the last minutes from real work.
      const gapMs = roomy ? FILLER_GAP_MIN * MS_PER_MIN : 0;
      const padded = allFixed.map((b) => ({ ...b, start: b.start - gapMs, end: b.end + gapMs }));
      const slot =
        findNearestSlot(target, durMs, lo, hi, padded) ??
        findNearestSlot(target, durMs, lo, hi, allFixed);
      if (slot == null) return; // skip this day for this filler

      counter += 1;
      const block: Block = {
        id: `${prefix}-${f.id}-${day}-${counter}`,
        start: slot,
        end: slot + durMs,
        type: 'fixed',
        taskId: null,
        locked: true,
        note: `Daily: ${f.name}`,
      };
      placed.push(block);
      allFixed.push(block);
    });
  }

  return placed;
}

/** A routine whose time of day the planner chose: no hour set, none in its name. */
export function isUntimed(f: DailyFiller, workingHours: { startHour: number; endHour: number }): boolean {
  return f.preferredHour === null && inferPreferredHour(f.name, workingHours) === null;
}

export interface RoutinesAsideInput {
  /** The plan so far. A routine moves by changing its block in place. */
  blocks: Block[];
  /** Quests the plan is short on. */
  shortfalls: Array<{ deadline: number; shortMin: number; notBefore?: number }>;
  fillers: DailyFiller[];
  now: number;
  workingHours: { startHour: number; endHour: number };
  tzOffsetMin?: number;
}

/**
 * Routines that step aside for a deadline. An untimed routine sits where
 * the planner put it, and that was sometimes right in front of work due the
 * same evening: 45 minutes of piano at 19:00 with the lab report due at
 * 20:00 an hour short. Such a routine moves to the first free time after
 * the quest can no longer use it (its deadline), still inside the same
 * working day; with no room left before the day ends it stays where it was.
 * Latest first, and only as many as the shortfall needs.
 *
 * A routine with an hour of its own never moves: "Morning meds" is at 8.
 * Returns the blocks with those routines moved, or null when none can.
 */
export function routinesAside(input: RoutinesAsideInput): Block[] | null {
  const { now, workingHours } = input;
  const tz = input.tzOffsetMin ?? 0;
  const untimed = new Set(
    input.fillers.filter((f) => f.enabled !== false && isUntimed(f, workingHours)).map((f) => `Daily: ${f.name}`),
  );
  if (!untimed.size || !input.shortfalls.length) return null;

  const out = [...input.blocks];
  const moved = new Set<string>();
  for (const s of [...input.shortfalls].sort((a, b) => a.deadline - b.deadline)) {
    // A quest without a real deadline gives a routine nowhere to step to.
    if (!Number.isFinite(s.deadline) || !Number.isFinite(s.shortMin)) continue;
    let need = s.shortMin;
    const from = Math.max(now, Number.isFinite(s.notBefore) ? s.notBefore! : 0);
    const inTheWay = out
      .map((b, i) => ({ b, i }))
      .filter(({ b }) => b.type === 'fixed' && !!b.note && untimed.has(b.note) && !moved.has(b.id) && b.start >= from && b.start < s.deadline)
      .sort((x, y) => y.b.start - x.b.start);
    for (const { b, i } of inTheWay) {
      if (need <= 0) break;
      const midnight = workDayMidnightUtc(b.start, tz, workingHours);
      const window = workWindowUtc(midnight, workingHours);
      // Outside quest hours it takes nothing from the quest.
      if (b.start < window.start || b.start >= window.end) continue;
      const until = Math.min(s.deadline, window.end);
      const lo = Math.max(until, now);
      // Inside the working day only (S3.1): Gym went to 18:30 with the day
      // ending at 18:00. No room before the day ends: it stays where it was.
      const hi = window.end;
      if (hi - lo < b.end - b.start) continue;
      const durMs = b.end - b.start;
      const others = out.filter((x) => x.id !== b.id && x.end > now);
      const slot =
        findNearestSlot(lo, durMs, lo, hi, others) ??
        findNearestSlot(lo, durMs, lo, hi, others.filter((x) => x.type === 'fixed'));
      if (slot === null || !Number.isFinite(slot)) continue;
      need -= (Math.min(b.end, until) - b.start) / MS_PER_MIN;
      out[i] = { ...b, start: slot, end: slot + durMs };
      moved.add(b.id);
    }
  }
  return moved.size ? out : null;
}

/**
 * The free slot of length `durMs` inside [lo, hi] closest to `preferredStart`,
 * earlier or later (ties go earlier). Searching forward only lost the evening
 * walk every day for anyone whose bedtime reading sat just after it: the lab
 * found routines missing on 12% of people's days with room to spare.
 */
function findNearestSlot(
  preferredStart: number,
  durMs: number,
  lo: number,
  hi: number,
  taken: Array<{ start: number; end: number }>,
): number | null {
  const raw = [preferredStart, lo, hi - durMs];
  for (const b of taken) raw.push(b.end, b.start - durMs);
  // On the clock's 5-minute marks, or whole minutes when a tight day has no
  // such slot. Routines with no hour are spread by dividing what is left of
  // the day: opened at 09:00:00.001, the second one started on half a
  // millisecond, and so did the work placed after it.
  for (const grid of [ROUTINE_SNAP_MS, MS_PER_MIN]) {
    let best: number | null = null;
    for (const r of raw) {
      for (const s of [Math.floor(r / grid) * grid, Math.ceil(r / grid) * grid]) {
        if (s < lo || s + durMs > hi) continue;
        if (taken.some((b) => b.start < s + durMs && s < b.end)) continue;
        const d = Math.abs(s - preferredStart);
        if (best === null || d < Math.abs(best - preferredStart) || (d === Math.abs(best - preferredStart) && s < best)) best = s;
      }
    }
    if (best !== null) return best;
  }
  return null;
}

/** Routines start on a 5-minute mark. */
const ROUTINE_SNAP_MS = 5 * MS_PER_MIN;
