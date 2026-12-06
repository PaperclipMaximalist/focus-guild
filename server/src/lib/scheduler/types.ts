/**
 * Auto-scheduler core types. Decoupled from Prisma — Quest→Task adaptation
 * lives outside this module.
 */

import type { DailyFiller } from './dailyFiller.js';

export type TaskStatus = 'pending' | 'in_progress' | 'done';
export type BlockType = 'work' | 'break' | 'fixed' | 'buffer';

export interface Task {
  id: string;
  name: string;
  remainingMin: number;
  totalMin: number;
  /** Absolute deadline as ms-epoch. */
  deadline: number;
  /** 0..1 */
  tediousness: number;
  /** 0..1 */
  cognitiveLoad: number;
  /** 0..1 */
  importance: number;
  /** 0..1 */
  setupCost: number;
  minChunkMin: number;
  maxChunkMin: number;
  category: string;
  /** 0..23 or null. */
  preferredHour: number | null;
  dependencies: string[];
  /** ms-epoch */
  createdAt: number;
  /** ms-epoch or null */
  lastWorkedAt: number | null;
  status: TaskStatus;
  /** Multiplier on urgency contribution. 1.0 = default. >1 boosts, <1 dampens. */
  urgencyMultiplier: number;
  /**
   * Minutes of this task already sitting in immovable blocks inside the
   * horizon (set by reflow for stable/locked work). Lets the budget pace a
   * task due after the horizon against its whole remaining work, so a
   * replan with nothing changed doesn't grant it a fresh share each time.
   */
  committedMin?: number;
  /**
   * Earliest instant work may be placed (UTC ms). Set for quests the user
   * hit "Not Today" on: the planner keeps them, from tomorrow on, instead
   * of losing them.
   */
  notBefore?: number;
  /**
   * The quest has no deadline of its own: `deadline` is the adapter's
   * stand-in (two weeks out). Only the reasons read this, so they never
   * tell someone an undated quest is "due in 8 days".
   */
  undated?: boolean;
  /**
   * Done in one sitting, never split: the whole of what is left goes in one
   * block, on one day, or not at all (and the shortfall is reported). The
   * quest's own min and max session don't apply.
   */
  oneGo?: boolean;
  /**
   * The quest's own deadline has passed (late.ts). Its `deadline` is then
   * the planner's stand-in: the end of the first plan day with room for it,
   * so late work is planned first instead of being left out. Reasons say
   * "Late", never "due today".
   */
  late?: boolean;
  /**
   * A step: the quest it belongs to. Steps of one quest are planned in list
   * order (steps.ts orderSteps), their order being `createdAt`, then `id`,
   * as the quest's steps list shows them.
   */
  parentId?: string;
}

export interface Block {
  id: string;
  /** ms-epoch */
  start: number;
  /** ms-epoch */
  end: number;
  type: BlockType;
  taskId: string | null;
  /** true = user-edited; planner must respect. */
  locked: boolean;
  /** Top score contributors / human-readable note. */
  note: string | null;
}

export type Schedule = Block[];

/**
 * Legacy 9-knob weight set. Most fields are unused by the current planner;
 * kept on UserConfig so old persisted overrides don't crash. Will be pruned
 * in Phase C of the revamp once the Settings UI is updated.
 */
export interface Weights {
  urgency: number;
  staleness: number;
  timeFit: number;
  energyFit: number;
  chunkFit: number;
  adjacency: number;
  switch: number;
  fragmentation: number;
  /** Penalty per minute over softMaxBlockMin. Higher = stricter block-size cap. */
  oversize: number;
}

/** Mode = the experiential bucket a block falls into for variety/monotony reasoning. */
export type LoadTier = 'low' | 'med' | 'high';
export type TediumTier = 'low' | 'med' | 'high';
export interface Mode {
  category: string;
  load: LoadTier;
  tedium: TediumTier;
}

/**
 * Per-decision scoring weights, one per term in placementScore. Each term
 * is normalized to ~[0,1] (or [-1,0] for penalties) before weighting, so
 * these are dimensionless multipliers — no single term can swamp another.
 *
 * Defaults live in config.ts (DEFAULT_SCORE_WEIGHTS). Per-user overrides
 * land in UserConfig.scoreWeights (everything optional, deep-merged).
 */
export interface ScoreWeights {
  /** Match task cognitive load to user's capacity curve at the hour. */
  energy: number;
  /** Slack-gated deadline pressure — bites only when (deadline−now)−remaining is small. */
  urgency: number;
  /** Small reward for batching consecutive short admin/comms chunks. */
  batch: number;
  /** Penalty for escalating same-mode runs (the real variety lever). */
  monotony: number;
  /** Penalty for back-to-back high-tedium blocks. */
  tedium: number;
  /** Penalty for back-to-back high-cognitive-load blocks (mental cooldown). */
  cooldown: number;
  /** Penalty for chunks outside the task's task-size-scaled ideal session range. */
  session: number;
  /** Pull toward a task's preferredHour (gaussian, σ≈2h). 0 for tasks without one. */
  prefHour: number;
}

export interface BreakPolicy {
  shortBreakAfterMin: number;
  shortBreakDurationMin: number;
  longBreakAfterMin: number;
  longBreakDurationMin: number;
}

export interface WorkingHours {
  /** 0..24 */
  startHour: number;
  /** 0..24 */
  endHour: number;
}

/** Hour 0..23 → 0..1 */
export type EnergyCurve = (hour: number) => number;

export interface UserConfig {
  weights: Weights;
  energyCurve: EnergyCurve;
  breakPolicy: BreakPolicy;
  workingHours: WorkingHours;
  horizonDays: number;
  /**
   * A fixed rest after every work block, in minutes. When set it is the only
   * rest there is: it replaces the break policy (no ten after fifty, no long
   * break, no stepping away between blocks of the same kind), and the plan is
   * packed so consecutive blocks sit exactly this far apart (pack.ts).
   */
  gapMin?: number;
  /**
   * A long break, in minutes, taken once about `breakEveryMin` of work has
   * gone by without a pause that long. It is a block of its own in the plan
   * (type 'break'), put there by the packing pass. 0 or unset = none. Needs
   * `gapMin` to be set (it is part of the same fixed rhythm).
   */
  breakMin?: number;
  /** Minutes of work between long breaks. Default 120. */
  breakEveryMin?: number;
  /**
   * Fill each day's free time before starting the next, earliest first,
   * instead of pacing work toward its deadline and levelling the days. A
   * replan then builds afresh from now around pinned and fixed blocks, so
   * time that opens up today is always used.
   */
  fillDays?: boolean;
  /**
   * Pick again after every block, so the time goes round the quests instead
   * of one quest's sittings running back to back: the budget shares a day out
   * a sitting per quest per round, the constructor gives the next slot to
   * whatever has had least of the day so far and never to the quest it just
   * placed while anything else can go there (a deadline that needs the slot
   * still gets it), and the packing pass keeps that order. Off = sessions:
   * a quest keeps the slot for a few sittings in a row.
   */
  rotate?: boolean;
  /**
   * "Available time": today's work runs from now until this instant (UTC ms)
   * instead of to the end of working hours. In force while it is still ahead,
   * and after it has passed for as long as it falls inside today's working
   * day (the person said when they stop; once that time has come, today is over).
   */
  todayEndsAt?: number;
  /**
   * Time kept free of quests for a meal: `minutes` somewhere between
   * `fromHour` and `toHour`, on a day whose quest hours run through that
   * span. Unset = none.
   */
  mealGap?: { fromHour: number; toHour: number; minutes: number };
  /**
   * Soft cap on work block duration in minutes. Blocks longer than this
   * incur an oversize penalty unless the task has special circumstances
   * (very high urgency, high setupCost, or block exactly fills a tight slot).
   * Default 90.
   */
  softMaxBlockMin: number;
  /**
   * User's timezone offset in minutes (as returned by Date.getTimezoneOffset()
   * on the client — minutes to ADD to local time to reach UTC). When unset
   * defaults to 0 (treat as UTC). Without this, the planner uses server-local
   * time which means "9am working hours" gets interpreted in whatever timezone
   * the host process runs in (UTC on Railway) — that broke today-scheduling
   * for non-UTC users.
   */
  tzOffsetMin?: number;
  /**
   * Per-decision scoring weights. Optional — when absent, falls back to
   * DEFAULT_SCORE_WEIGHTS from config.ts. Each individual field is also
   * optional so partial overrides merge cleanly.
   */
  scoreWeights?: Partial<ScoreWeights>;
  /**
   * Cap on how many minutes of work can be budgeted for TODAY, sourced
   * from the daily check-in's "available minutes". Later days are
   * unaffected. Unset = no cap beyond working hours.
   */
  todayCapMin?: number;
  /**
   * The days of the week work is planned on, 0 = Sunday to 6 = Saturday, by
   * the date a day's working window starts on. Unset = every day. On other
   * days no work and no routine is planned; deadlines still count.
   */
  workDays?: readonly number[];
}

export interface FeasibilityIssue {
  taskId: string;
  shortfallMin: number;
  suggestions: string[];
}

export interface FeasibilityReport {
  ok: boolean;
  issues: FeasibilityIssue[];
}

export interface SchedulerResult {
  schedule: Schedule;
  feasibilityReport: FeasibilityReport;
}

export interface ReplanOptions {
  /** If true, do not run adjacent-swap optimization. Default false. */
  skipSwapPass?: boolean;
  /**
   * Quests the user just asked to have planned ("add to my day"). A replan
   * doesn't otherwise add work that isn't due soon to a day that already
   * has its plan; these may land today whatever their deadline.
   */
  addTaskIds?: readonly string[];
  /**
   * The user's routines. Given them, an untimed routine standing in front
   * of a deadline the plan is short on steps aside (see `routinesAside`).
   */
  routines?: readonly DailyFiller[];
  /**
   * "Fill the rest of today": today may take work up to the time it has.
   * Today's blocks stay where they are; the days after it are planned again,
   * so the next most valuable work can come forward into today's free time.
   * Rests, one-go quests and the longest session still hold.
   */
  fillToday?: boolean;
  /**
   * Where work really happened (contract 1, round 4): spans of focus or
   * logged hours, epoch ms. The routes fill it. A block that began before
   * now "was worked" when a span of its quest (or of a step whose root quest
   * is that quest) overlaps [block.start, now]. Only a worked block keeps its
   * start and leaves the part behind now as a block of its own; one nobody
   * started moves whole to now. Absent = nothing counts as worked.
   */
  worked?: ReadonlyArray<{ taskId: string; start: number; end: number }>;
  /**
   * "Re-fit" (contract 1, round 5): a block that began before now with no
   * work logged on it moves whole to now, even while its own time is still
   * running. Without it such a block stays where it is until its planned end
   * has passed (W5.1: someone working without the timer is not slid under).
   */
  refit?: boolean;
}

// ---------- Edits ----------

export type Edit =
  | { kind: 'move_block'; blockId: string; newStart: number }
  | { kind: 'swap_blocks'; aId: string; bId: string }
  /** Drag a block to a new place in the order: just before `beforeId`, or just after `afterId`. Not a pin. */
  | { kind: 'reorder_block'; blockId: string; beforeId?: string; afterId?: string }
  | { kind: 'delete_block'; blockId: string }
  | { kind: 'pin_block'; blockId: string }
  | { kind: 'unpin_block'; blockId: string };
