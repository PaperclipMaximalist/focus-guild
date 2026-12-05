/**
 * Quest ↔ Task adapter. Maps the Focus Guild Quest model (and a few
 * scheduler-specific fields stored on the user) into the Task shape
 * the scheduler module consumes.
 *
 * The scheduler is intentionally decoupled from Prisma; this adapter
 * is where the impedance mismatch lives.
 */

import { workDayEndUtc, type HoursWindow } from './tz.js';
import { multiplierFor, type Calibration } from './insights.js';
import type { Task, TaskStatus } from './types.js';

/** Hours whose day turns at midnight, for callers that don't pass the user's. */
const MIDNIGHT_TO_MIDNIGHT: HoursWindow = { startHour: 0, endHour: 24 };

export type PriorityTier = 'HIGH' | 'MED' | 'LOW';

/**
 * Subset of Prisma Quest we need. Decoupled from the generated client so
 * tests can use plain objects.
 */
export interface QuestLike {
  id: string;
  title: string;
  estimatedMinutes: number;
  /** 1..10 in the Quest model → mapped to 0..1 cognitiveLoad. */
  mentalLoad: number;
  /** 1..10 → 0..1 importance. */
  impact: number;
  deadline: Date | null;
  status: 'ACTIVE' | 'COMPLETE' | 'NOT_TODAY' | 'RESCUE';
  tags: string[];
  /** Optional actual elapsed minutes when partially complete. */
  actualMinutes?: number | null;
  createdAt: Date;
  /** Last edit; not always last-worked but the best proxy we have. */
  updatedAt: Date;
  // ── Scheduler hints stored on the Quest row ──────────────────────────
  tediousness?: number | null;
  category?: string | null;
  preferredHour?: number | null;
  minChunkMin?: number | null;
  maxChunkMin?: number | null;
  setupCost?: number | null;
  urgencyMult?: number | null;
  isRecurring?: boolean;
  /** User-set priority tier — HIGH boosts, MED neutral, LOW dampens. */
  priorityTier?: PriorityTier | null;
  /** Done in one sitting, never split (Task.oneGo). */
  oneSitting?: boolean | null;
  /** A step's quest (Task.parentId). */
  parentQuestId?: string | null;
}

/** Per-quest scheduler overrides — stored alongside the Quest (future column or sidecar). */
export interface QuestSchedulerOverrides {
  tediousness?: number;       // 0..1
  setupCost?: number;         // 0..1
  minChunkMin?: number;
  maxChunkMin?: number;
  category?: string;
  preferredHour?: number | null;
  dependencies?: string[];
  /** 1.0 = default; >1 boosts, <1 dampens the urgency contribution. */
  urgencyMultiplier?: number;
  /** If true, this quest is a short daily-filler — handled by daily-filler module. */
  isDailyFiller?: boolean;
}

/** Default values when a quest hasn't been configured for the scheduler yet. */
export const ADAPTER_DEFAULTS = {
  tediousness: 0.4,
  setupCost: 0.3,
  minChunkMin: 15,
  maxChunkMin: 50,
  category: 'deep_work',
  preferredHour: null as number | null,
  // Tasks with no deadline are slotted far in the future so urgency stays low
  // but they still rank via staleness.
  fallbackDeadlineDays: 14,
};

/** The shortest sitting of a step, unless the step says otherwise (S4.1). */
export const STEP_MIN_CHUNK_MIN = 25;

function statusToTaskStatus(s: QuestLike['status']): TaskStatus {
  if (s === 'COMPLETE') return 'done';
  if (s === 'NOT_TODAY') return 'pending'; // still pending — just deferred today
  if (s === 'RESCUE') return 'in_progress';
  return 'pending';
}

/**
 * Map a Quest (+ optional overrides) to a scheduler Task.
 *
 * Field mapping:
 *   estimatedMinutes  → totalMin, remainingMin (less actualMinutes if any)
 *   mentalLoad (1-10) → cognitiveLoad (0..1)
 *   impact     (1-10) → importance (0..1)
 *   deadline          → deadline (or now + fallback)
 *   updatedAt         → lastWorkedAt
 *   status            → status
 *   all other Task fields → from overrides or ADAPTER_DEFAULTS
 */
export function questToTask(
  q: QuestLike,
  overrides: QuestSchedulerOverrides = {},
  now: number = Date.now(),
  tzOffsetMin = 0,
  calibration: Calibration | null = null,
  /** The user's working hours: they set when "today" ends for Not Today. */
  workingHours: HoursWindow = MIDNIGHT_TO_MIDNIGHT,
): Task {
  // Plan with what quests like this actually take, once there's evidence.
  const mult = multiplierFor(calibration, overrides.category ?? q.category ?? ADAPTER_DEFAULTS.category);
  const total = Math.max(1, Math.round(q.estimatedMinutes * mult));
  const remaining = remainingFor(total, q.actualMinutes ?? 0, q.estimatedMinutes);
  const deadline = q.deadline
    ? q.deadline.getTime()
    : now + ADAPTER_DEFAULTS.fallbackDeadlineDays * 24 * 60 * 60_000;

  // Priority: explicit `overrides` argument > Quest row column > ADAPTER_DEFAULTS.
  const pick = <T,>(o: T | undefined, row: T | null | undefined, def: T): T =>
    o !== undefined ? o : row !== undefined && row !== null ? row : def;

  const tier: PriorityTier = q.priorityTier ?? 'MED';
  const rawImportance = clamp01(q.impact / 10);
  const rawUrgencyMult = pick(overrides.urgencyMultiplier, q.urgencyMult, 1.0);

  // Tier folds in on top of the per-quest impact + urgency. HIGH lifts both so
  // the scheduler reliably picks tier-HIGH tasks first; LOW dampens both so
  // they slot last and drop out under tight days. MED is a no-op.
  const tierImportance =
    tier === 'HIGH' ? Math.max(rawImportance, 0.9)
    : tier === 'LOW' ? Math.min(rawImportance, 0.35)
    : rawImportance;
  const tierUrgencyMult =
    tier === 'HIGH' ? Math.max(rawUrgencyMult, 1.4)
    : tier === 'LOW' ? Math.min(rawUrgencyMult, 0.7)
    : rawUrgencyMult;

  return {
    id: q.id,
    name: q.title,
    // "Not Today": still owed, just not before tomorrow (user-local). For
    // hours that run past midnight (22–06) "today" is the session: the quest
    // waits for the next one, instead of coming back at 00:00 the same night.
    ...(q.status === 'NOT_TODAY' ? { notBefore: workDayEndUtc(now, tzOffsetMin, workingHours) } : {}),
    ...(q.deadline ? {} : { undated: true }),
    ...(q.oneSitting ? { oneGo: true } : {}),
    ...(q.parentQuestId ? { parentId: q.parentQuestId } : {}),
    remainingMin: remaining,
    totalMin: total,
    deadline,
    tediousness: pick(overrides.tediousness, q.tediousness, ADAPTER_DEFAULTS.tediousness),
    cognitiveLoad: clamp01(q.mentalLoad / 10),
    importance: tierImportance,
    setupCost: pick(overrides.setupCost, q.setupCost, ADAPTER_DEFAULTS.setupCost),
    // In one go: the sitting is the whole of what is left, whatever the quest's own sizes say.
    // A step's sittings are at least STEP_MIN_CHUNK_MIN (S4.1): with 15, four
    // steps of one quest were cut into 15-minute pieces with gaps between.
    minChunkMin: q.oneSitting
      ? remaining
      : pick(overrides.minChunkMin, q.minChunkMin, q.parentQuestId ? Math.min(STEP_MIN_CHUNK_MIN, remaining) : ADAPTER_DEFAULTS.minChunkMin),
    maxChunkMin: q.oneSitting ? remaining : pick(overrides.maxChunkMin, q.maxChunkMin, ADAPTER_DEFAULTS.maxChunkMin),
    category: pick(overrides.category, q.category, ADAPTER_DEFAULTS.category),
    preferredHour: pick(overrides.preferredHour, q.preferredHour, ADAPTER_DEFAULTS.preferredHour),
    dependencies: overrides.dependencies ?? [],
    createdAt: q.createdAt.getTime(),
    lastWorkedAt: q.updatedAt.getTime(),
    status: statusToTaskStatus(q.status),
    urgencyMultiplier: tierUrgencyMult,
  };
}

/** Share of the estimate planned again once a quest has run past it. */
const OVERRUN_SHARE = 0.25;
const OVERRUN_MIN = 15;
const OVERRUN_MAX = 120;

/**
 * Minutes still to plan. A quest still open after its logged focus time has
 * used up the estimate isn't done; it used to drop out of the plan for good
 * (remaining 0) until someone edited the estimate, which the population lab
 * saw in most simulated weeks. It now keeps a quarter of its estimate
 * (15 min to 2 h) in the plan until it's marked complete.
 */
export function remainingFor(totalMin: number, loggedMin: number, estimateMin = totalMin): number {
  const left = totalMin - loggedMin;
  const floor = Math.min(OVERRUN_MAX, Math.max(OVERRUN_MIN, Math.round(totalMin * OVERRUN_SHARE)));
  // Past the user's own estimate but inside the calibrated one (72 planned
  // for a 60-min quest, 67 logged): the 5 min left is a sliver the budget
  // won't place, so the quest vanished again. It keeps the floor instead.
  if (left > 0) return loggedMin >= estimateMin ? Math.max(left, floor) : left;
  return floor;
}

function clamp01(v: number): number {
  if (Number.isNaN(v)) return 0;
  return Math.min(1, Math.max(0, v));
}

/** Convenience: map many at once, skipping completed quests. */
export function questsToTasks(
  quests: QuestLike[],
  overridesById: Record<string, QuestSchedulerOverrides> = {},
  now: number = Date.now(),
  tzOffsetMin = 0,
  calibration: Calibration | null = null,
  workingHours?: HoursWindow,
): Task[] {
  return quests
    .filter((q) => q.status !== 'COMPLETE')
    .map((q) => questToTask(q, overridesById[q.id] ?? {}, now, tzOffsetMin, calibration, workingHours));
}
