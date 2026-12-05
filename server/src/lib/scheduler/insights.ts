/**
 * What the plan can't say on its own.
 *
 * The feasibility report only speaks when a *deadline* is at risk. The
 * scenario lab and a real account found the plan staying silent while:
 *   - overdue quests dropped out of it entirely (only Rescue showed them),
 *   - daily routines took 7 of 9 working hours and quests got 30 min/day,
 *   - 94 hours of undated quests were on course to take months,
 *   - a student's school day ate the default 9–18 working hours,
 *   - estimates were consistently off, so every plan was too optimistic.
 *
 * Pure: callers pass the plan, the quests and the clock.
 */

import { crossesMidnight, userMidnightUtc, windowHours, workWindowUtc } from './tz.js';
import type { Block, Task, UserConfig } from './types.js';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

// ─── Estimate calibration ─────────────────────────────────────────────────────

export interface CompletedSample {
  category: string | null;
  estimatedMinutes: number;
  actualMinutes: number;
}

export interface Calibration {
  /** Multiplier applied to estimates with no category-specific data. */
  global: number;
  byCategory: Record<string, number>;
  /** How many finished quests the numbers came from. */
  sample: number;
}

/** A category needs this many finished quests before it gets its own rate. */
export const MIN_CATEGORY_SAMPLE = 3;
/**
 * How much the evidence is trusted: weight n / (n + PRIOR_QUESTS), the rest
 * stays on the user's own number. One quest that took double moves estimates
 * half-way; five move them 83% of the way. (It used to be nothing until five
 * quests were finished, so a new user who needs twice their estimates planned
 * the whole first week too short: 61% of what was possible in the population
 * lab, against 97% for people with generous estimates.)
 */
const PRIOR_QUESTS = 1;
/**
 * Plan for the slower side of what's been seen, not the middle. Finishing
 * early costs nothing (the replan pulls the day forward); running out of
 * time before a deadline costs the deadline. With the median, half of all
 * quests still ran over, and even people whose estimates are right on
 * average lost 7 points to that in the lab.
 */
const CAUTIOUS_QUANTILE = 0.75;
/**
 * Bounds, so one wild session can't make every plan absurd. The top was 2.0,
 * which people who need about double (1.6× to 2.6×, quest by quest) hit.
 *
 * The bottom is 1: logged time can lengthen a plan, never shorten it below the
 * member's own estimate. Logged minutes are not the whole of the work: someone
 * who ran the timer for 25 minutes of a 60-minute quest and then ticked it off
 * did not need 25 minutes. (It was 0.6, and one such quest planned the next
 * 100-minute quest as 80.)
 */
const CLAMP: [number, number] = [1, 2.5];
/** Within ±15% of the estimate is noise; don't change the plan for it. */
const DEADBAND = 0.15;

function quantile(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  return s[lo]! + (s[Math.ceil(pos)]! - s[lo]!) * (pos - lo);
}

/** What a set of actual/estimate ratios supports, starting from `prior`. */
function learn(ratios: number[], prior: number): number {
  const seen = Math.min(CLAMP[1], Math.max(CLAMP[0], quantile(ratios, CAUTIOUS_QUANTILE)));
  return prior + (ratios.length / (ratios.length + PRIOR_QUESTS)) * (seen - prior);
}

const settle = (r: number) => (Math.abs(r - 1) < DEADBAND ? 1 : Math.round(r * 100) / 100);

/**
 * Learn how far estimates run from reality, from the first finished quest
 * with logged time: the upper quartile of actual/estimate, shrunk toward the
 * user's own number while there's little to go on, per category where
 * there's enough data. A quantile, not the mean — one quest left open over a
 * weekend shouldn't set the rate (from five quests on it can't move it).
 */
export function calibrateEstimates(samples: CompletedSample[]): Calibration | null {
  const usable = samples.filter((s) => s.estimatedMinutes >= 5 && s.actualMinutes >= 5);
  if (!usable.length) return null;
  const ratio = (s: CompletedSample) => s.actualMinutes / s.estimatedMinutes;
  const byCat = new Map<string, number[]>();
  for (const s of usable) {
    const k = s.category ?? 'deep_work';
    byCat.set(k, [...(byCat.get(k) ?? []), ratio(s)]);
  }
  // Overall, the prior is the user's own number; for one category it's what
  // their quests do overall (three essays say less than twelve quests).
  const overall = learn(usable.map(ratio), 1);
  const byCategory: Record<string, number> = {};
  for (const [k, rs] of byCat) if (rs.length >= MIN_CATEGORY_SAMPLE) byCategory[k] = settle(learn(rs, overall));
  return { global: settle(overall), byCategory, sample: usable.length };
}

export function multiplierFor(cal: Calibration | null | undefined, category: string | null | undefined): number {
  if (!cal) return 1;
  return cal.byCategory[category ?? 'deep_work'] ?? cal.global;
}

// ─── Plan insights ────────────────────────────────────────────────────────────

export interface InsightQuest {
  id: string;
  title: string;
  deadline: Date | null;
}

export interface HoursSuggestion {
  startHour: number;
  endHour: number;
  reason: string;
}

/**
 * One insight with what it is about, so the client can act on it by kind
 * rather than by matching words in the sentence (NV8: the Route linked
 * "Stragglers" only when the text said "overdue", and the server's text said
 * "past their deadlines", so the link never showed).
 *
 *   overdue        quests past their deadline, not in the plan (`count` of them): link to Late quests (/rescue)
 *   working_hours  the working hours leave no time: link to Settings
 *   routines       routines take half the day or more
 *   backlog        undated quests that will take weeks (`count`: weeks, or absent when they get no time)
 *   calibration    estimates are being stretched (or shrunk) from finished quests
 */
export type InsightKind = 'overdue' | 'working_hours' | 'routines' | 'backlog' | 'calibration';

export interface InsightItem {
  kind: InsightKind;
  /** The same sentence as in `notes`. */
  text: string;
  count?: number;
}

export interface PlanInsights {
  overdue: Array<{ id: string; title: string; daysOverdue: number }>;
  /** Average minutes per plan day. */
  capacity: { working: number; routines: number; calendar: number; quests: number };
  backlog: { undatedMin: number; plannedThisWeekMin: number; weeksToClear: number | null } | null;
  hoursSuggestion: HoursSuggestion | null;
  calibration: Calibration | null;
  /** Ready-to-show sentences, most important first. */
  notes: string[];
  /** The same sentences, in the same order, each with its kind (and a count where it has one). */
  items: InsightItem[];
}

export interface InsightInput {
  schedule: Block[];
  tasks: Task[];
  /** Active, non-recurring quests as stored (deadline null = undated). */
  quests: InsightQuest[];
  /** Fixed blocks from daily routines. */
  routineBlocks: Block[];
  /** Fixed blocks from connected calendars. */
  calendarBlocks: Block[];
  config: UserConfig;
  now: number;
  calibration: Calibration | null;
}

const overlapMin = (b: { start: number; end: number }, s: number, e: number) =>
  Math.max(0, Math.min(b.end, e) - Math.max(b.start, s)) / MIN;

const hours = (m: number) => {
  const h = m / 60;
  return h >= 10 || Number.isInteger(h) ? `${Math.round(h)}h` : `${h.toFixed(1)}h`;
};

/**
 * Suggest evening hours when a calendar (school, a job) fills most of the
 * working window on several weekdays. The default 9–18 plus a school day
 * leaves ~2.5 h and flags coursework infeasible that fits fine after school.
 */
export function suggestWorkingHours(calendarBlocks: Block[], config: UserConfig, now: number): HoursSuggestion | null {
  const tz = config.tzOffsetMin ?? 0;
  const { startHour, endHour } = config.workingHours;
  const today = userMidnightUtc(now, tz);
  // The window's real length: `end − start` is negative for 22–06, and
  // "covered ≥ 60% of a negative span" was true of every day.
  const span = windowHours(config.workingHours);
  if (span <= 0) return null;
  const busyEnds: number[] = [];
  let heavyDays = 0;
  for (let d = 0; d < config.horizonDays; d++) {
    const mid = today + d * DAY;
    const { start: ws, end: we } = workWindowUtc(mid, config.workingHours);
    const covered = calendarBlocks.reduce((a, b) => a + overlapMin(b, ws, we), 0);
    if (covered >= span * 60 * 0.6) {
      heavyDays++;
      const lastEnd = Math.max(...calendarBlocks.filter((b) => b.end > ws && b.start < we).map((b) => b.end));
      busyEnds.push((lastEnd - mid) / (60 * MIN));
    }
  }
  if (heavyDays < 3) return null;
  // Start 20–40 min after the latest regular finish, on a half hour.
  const suggestedStart = Math.ceil((Math.max(...busyEnds) + 1 / 3) * 2) / 2;
  const reason = `Your calendar fills most of ${fmtHour(startHour)}–${fmtHour(endHour)} on ${heavyDays} days this week`;
  if (crossesMidnight(config.workingHours)) {
    // Someone who works past midnight keeps their own end: the suggestion
    // only moves the start to after the busy stretch, if that leaves three
    // hours. (Capping the end at 22:00, as below, would take a night owl's
    // night away.) Hours here count from the window's own date, so 01:00 is 25.
    if (suggestedStart <= startHour || startHour + span - suggestedStart < 3) return null;
    return { startHour: suggestedStart % 24, endHour, reason };
  }
  const suggestedEnd = Math.min(22, suggestedStart + Math.max(span, 5));
  if (suggestedStart >= 21 || suggestedEnd - suggestedStart < 3) return null;
  if (suggestedStart <= startHour) return null;
  return { startHour: suggestedStart, endHour: suggestedEnd, reason };
}

export function fmtHour(h: number): string {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return `${hh}:${String(mm).padStart(2, '0')}`;
}

export function computeInsights(input: InsightInput): PlanInsights {
  const { schedule, tasks, quests, routineBlocks, calendarBlocks, config, now, calibration } = input;
  const tz = config.tzOffsetMin ?? 0;
  const today = userMidnightUtc(now, tz);
  const days = config.horizonDays;
  const items: InsightItem[] = [];
  const say = (kind: InsightKind, text: string, count?: number) => items.push({ kind, text, ...(count !== undefined ? { count } : {}) });

  // Hours nothing can be planned in. Settings refuses them now, but a saved
  // "18:00–18:00" from before would still give an empty plan with no reason.
  if (windowHours(config.workingHours) <= 0)
    say('working_hours', 'Your working hours start and end at the same time, so nothing can be planned. Change them in Settings.');

  // Past their deadline with no time in the plan. Late quests are planned
  // (late.ts), so a late quest with a block (its own, or one of its steps')
  // is in the plan, and the note said otherwise right above it (N3.3).
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const planned = new Set<string>();
  for (const b of schedule) {
    if (b.type !== 'work' || !b.taskId) continue;
    // The block's quest and every quest above it (a step's main quest).
    const seen = new Set<string>();
    for (let id: string | undefined = b.taskId; id && !seen.has(id); id = taskById.get(id)?.parentId) {
      seen.add(id);
      planned.add(id);
    }
  }
  const overdue = quests
    .filter((q) => q.deadline && q.deadline.getTime() < now && !planned.has(q.id))
    .map((q) => ({ id: q.id, title: q.title, daysOverdue: Math.max(0, Math.floor((now - q.deadline!.getTime()) / DAY)) }))
    .sort((a, b) => b.daysOverdue - a.daysOverdue);
  if (overdue.length) {
    say(
      'overdue',
      overdue.length === 1
        ? `"${overdue[0]!.title}" is past its deadline and has no time in the plan. Give it a new date in Late quests.`
        : `${overdue.length} quests are past their deadlines and have no time in the plan. Give them new dates in Late quests.`,
      overdue.length,
    );
  }

  // Capacity, averaged over the plan's days.
  let working = 0;
  let routines = 0;
  let calendar = 0;
  for (let d = 0; d < days; d++) {
    const mid = today + d * DAY;
    // The window may end tomorrow (22–06): `end − start` on one date came out
    // as −16 hours a day, which silenced the routine note for night workers.
    const { start: ws, end: we } = workWindowUtc(mid, config.workingHours);
    working += (we - ws) / MIN;
    routines += routineBlocks.reduce((a, b) => a + overlapMin(b, ws, we), 0);
    calendar += calendarBlocks.reduce((a, b) => a + overlapMin(b, ws, we), 0);
  }
  const work = schedule.filter((b) => b.type === 'work' && b.taskId);
  const questMin = work.reduce((a, b) => a + (b.end - b.start) / MIN, 0);
  const capacity = {
    working: Math.round(working / days),
    routines: Math.round(routines / days),
    calendar: Math.round(calendar / days),
    quests: Math.round(questMin / days),
  };
  if (capacity.working > 0 && capacity.routines >= capacity.working * 0.5) {
    say(
      'routines',
      `Daily routines take ${hours(capacity.routines)} of your ${hours(capacity.working)} day, leaving about ${hours(capacity.quests)} for quests.`,
    );
  }

  // Undated backlog: never "infeasible", so it never spoke up.
  const undatedIds = new Set(quests.filter((q) => !q.deadline).map((q) => q.id));
  const undatedMin = tasks.filter((t) => undatedIds.has(t.id)).reduce((a, t) => a + t.remainingMin, 0);
  const plannedUndated = work.filter((b) => undatedIds.has(b.taskId!)).reduce((a, b) => a + (b.end - b.start) / MIN, 0);
  const plannedThisWeekMin = Math.round((plannedUndated * 7) / days);
  const weeksToClear = plannedThisWeekMin > 0 ? Math.ceil(undatedMin / plannedThisWeekMin) : null;
  const backlog = undatedMin > 0 ? { undatedMin, plannedThisWeekMin, weeksToClear } : null;
  if (backlog && undatedMin >= 10 * 60 && (weeksToClear === null || weeksToClear >= 3)) {
    say(
      'backlog',
      weeksToClear === null
        ? `${hours(undatedMin)} of undated quests have no time this week. Give the important ones a date, or let some go.`
        : `At this pace your ${hours(undatedMin)} of undated quests take about ${weeksToClear} weeks. Give the important ones a date, or let some go.`,
      weeksToClear ?? undefined,
    );
  }

  const hoursSuggestion = suggestWorkingHours(calendarBlocks, config, now);

  // Only ever upward: see CLAMP.
  if (calibration && calibration.global > 1) {
    say(
      'calibration',
      `Quests have been running to about ${calibration.global}× your estimates (from ${calibration.sample} finished), so the plan allows for that.`,
    );
  }

  return { overdue, capacity, backlog, hoursSuggestion, calibration, notes: items.map((i) => i.text), items };
}
