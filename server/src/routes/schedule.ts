/**
 * Schedule API.
 *
 * In-memory store keyed by clerkId for now — the scheduler module is pure,
 * so persistence is a separate concern. Persist to Prisma later by writing
 * to ScheduleBlock after `generate`/`replan` and reading back on `get`.
 *
 * Routes
 *   POST   /schedule/generate          { clerkId } → regenerate from quests
 *   GET    /schedule/:clerkId          → current schedule + feasibility
 *   POST   /schedule/:clerkId/replan   → re-flow around locked blocks
 *   POST   /schedule/:clerkId/edit     { edit } → apply user edit + replan
 *   POST   /schedule/:clerkId/fillers  { fillers } → set daily fillers
 *   GET    /schedule/:clerkId/explain  ?blockId=... → human-readable reason
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../db/client.js';
import {
  generateSchedule,
  replan,
  applyEdit,
  explainBlock,
  whyFromNote,
  questsToTasks,
  placeDailyFillers,
  parseRepeat,
  type Schedule,
  type Block,
  type DailyFiller,
  type Edit,
  type SchedulerResult,
  type QuestSchedulerOverrides,
} from '../lib/scheduler/index.js';
import { computeEnergyTrace } from '../lib/scheduler/planner.js';
import { getUserConfig, REST_LIMITS, restsFor } from '../lib/userConfig.js';
import { blockToRow, rowToBlock } from '../lib/scheduler/persistence.js';
import { eventsToFixedBlocks, isCalendarBlock } from '../lib/calendar/ics.js';
import { reviveDeferred } from '../lib/deferral.js';
import { calibrateEstimates, computeInsights, type PlanInsights } from '../lib/scheduler/insights.js';
import { syncStaleForUser, upcomingEvents } from '../lib/calendar/sync.js';
import { dayKey, isWorkDay, workDayMidnightUtc, workWindowUtc } from '../lib/scheduler/tz.js';
import { busyBlocks, busyIdOf, readBusy } from '../lib/scheduler/busy.js';
import { loggedMinutes, todaySummary } from '../lib/scheduler/todaySummary.js';
import { getPlanState, resetPlanStates, type UserScheduleState } from '../lib/scheduler/planState.js';
import { plannableQuests, type PlanTreeRow } from '../lib/scheduler/questPlan.js';
import { refreshRoutines, withoutDoneToday } from '../lib/scheduler/routinePlan.js';
import {
  availableUntilFromCheckIn,
  availableUntilFromSlider,
  holdUntilWindow,
  offerWorkingLater,
  windowStart,
} from '../lib/scheduler/available.js';
import { buildDayInfo, isToday, todayEndInForce } from '../lib/scheduler/budget.js';
import { FOCUS_KIND, HOURS_KIND, isOpenEnded } from '../lib/hourLog.js';
import { memberDay, tzHint } from '../lib/memberDay.js';
import { roundsDoneToday, todaysCheckIn } from '../lib/memberDayStore.js';

export const schedule = new Hono();

// ─── In-memory state per user ─────────────────────────────────────────────────
//
// The plan in memory lives in lib/scheduler/planState.ts, so the quests routes
// can take a deleted quest out of it (forgetQuestInPlan).

const getState = getPlanState;

/**
 * The member's clock offset as last seen on a request. A re-plan the server
 * starts by itself (replanMember, after a calendar read) has no request to
 * read it from, and planning in UTC would put a Pacific member's day eight
 * hours out.
 */
const tzSeen = new Map<string, number>();

function rememberTz(userId: string, tz: number | undefined): number | undefined {
  if (tz !== undefined) tzSeen.set(userId, tz);
  return tz ?? tzSeen.get(userId);
}

/**
 * One plan change at a time per member. Two at once (the Route re-planning
 * while a calendar read re-plans on the server) each delete the future rows
 * and write their own, and the database ended up holding both plans.
 */
const queueByUser = new Map<string, Promise<unknown>>();

function oneAtATime<T>(userId: string, work: () => Promise<T>): Promise<T> {
  const before = queueByUser.get(userId) ?? Promise.resolve();
  const run = before.catch(() => undefined).then(work);
  const tail = run.catch(() => undefined);
  queueByUser.set(userId, tail);
  void tail.then(() => {
    if (queueByUser.get(userId) === tail) queueByUser.delete(userId);
  });
  return run;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Build the effective scheduler config for this user: persisted settings +
 * tz hint + today's fuel check. The fuel check's energy (1–5) scales the
 * whole capacity curve: low-energy days compress capacity so hard tasks
 * migrate to the true peaks (or to better days); high-energy days lift the
 * mid-day dip.
 *
 * Its free hours are not read here any more: saving the fuel check sets the
 * "time available" slider's end (`availableUntil`, POST /checkin), so there
 * is one value for the time a member has today, and it is the slider's.
 * The hours used to be a second, hidden ceiling that the slider silently
 * overrode, and the two disagreed on the same screen (SV7, SD4, WD3).
 */
/**
 * The member's config. lib/userConfig.ts reads every planner setting now,
 * the days work is planned on (`workDays`) included; kept as a name for
 * the callers that use it.
 */
export function plannerConfig(user: { schedulerSettings?: unknown }, tzOffsetMin?: number): ReturnType<typeof getUserConfig> {
  return getUserConfig(user, tzOffsetMin);
}

/** Is the member's current day a day off? */
function todayIsOff(cfg: ReturnType<typeof getUserConfig>, now: number): boolean {
  const tz = cfg.tzOffsetMin ?? 0;
  return !isWorkDay(dayKey(workDayMidnightUtc(now, tz, cfg.workingHours), tz), cfg.workDays);
}

async function configForUser(
  user: { id: string; schedulerSettings?: unknown },
  tzOffsetMin?: number,
): Promise<ReturnType<typeof getUserConfig>> {
  const cfg = plannerConfig(user, tzOffsetMin);
  const checkIn = await todaysCheckIn(user.id, memberDay(Date.now(), tzOffsetMin ?? 0, cfg.workingHours)).catch(() => null);
  if (!checkIn) return cfg;

  // energyLevel 1→0.74, 2→0.83, 3→0.92, 4→1.01 (≈neutral), 5→1.10.
  const scale = 0.65 + 0.09 * Math.min(5, Math.max(1, checkIn.energyLevel));
  const baseCurve = cfg.energyCurve;
  return {
    ...cfg,
    energyCurve: (h: number) => Math.min(1, Math.max(0, baseCurve(h) * scale)),
  };
}

/** Where today's window starts for this member (lib/scheduler/available.ts windowStart). */
function fromOf(cfg: ReturnType<typeof getUserConfig>, now: number): number {
  return windowStart(now, cfg.tzOffsetMin ?? 0, cfg.workingHours);
}

/**
 * The time available for quests today, for the slider: minutes from the
 * window's start (`from`: today's working hours' start while it is ahead,
 * else now) to the end of today's window, and whether that end is the
 * slider's or the working hours'. Contract 1 of round 3: `from` is ISO.
 */
export function availableNow(cfg: ReturnType<typeof getUserConfig>, now: number) {
  const set = todayEndInForce(cfg, now);
  const fromMs = fromOf(cfg, now);
  const from = new Date(fromMs).toISOString();
  // A day off has no time for quests, whatever the slider says.
  if (todayIsOff(cfg, now)) return { minutes: 0, until: null, from, set };
  // The slider's own end, while it is still ahead of the window's start.
  if (set && cfg.todayEndsAt! > fromMs) {
    return { minutes: Math.round((cfg.todayEndsAt! - fromMs) / 60_000), until: new Date(cfg.todayEndsAt!).toISOString(), from, set };
  }
  const first = buildDayInfo(cfg, now, [])[0];
  if (!first || !isToday(first, now, cfg.tzOffsetMin ?? 0) || first.workEnd <= fromMs) return { minutes: 0, until: null, from, set };
  return {
    minutes: Math.round((first.workEnd - Math.max(fromMs, first.workStart)) / 60_000),
    until: new Date(first.workEnd).toISOString(),
    from,
    set,
  };
}

/**
 * The quests as the planner takes them, held to the window's start: no work
 * for today lands before it (W3.1, X3.1). With the slider set in the night
 * the planner's own day starts at now; this keeps 01:00 free.
 */
function planTasks(
  loaded: Awaited<ReturnType<typeof loadQuestsForUser>>,
  state: UserScheduleState,
  cfg: ReturnType<typeof getUserConfig>,
  now: number,
) {
  const tasks = questsToTasks(loaded.regular, state.overrides, now, cfg.tzOffsetMin, loaded.calibration, cfg.workingHours);
  return holdUntilWindow(tasks, fromOf(cfg, now), now);
}

/** How far back finished quests count toward estimate calibration. */
const CALIBRATION_WINDOW_MS = 90 * 24 * 60 * 60_000;

/** Recompute the plan's insights from the schedule as it now stands. */
function refreshInsights(
  state: UserScheduleState,
  loaded: Awaited<ReturnType<typeof loadQuestsForUser>>,
  tasks: ReturnType<typeof questsToTasks>,
  cfg: ReturnType<typeof getUserConfig>,
  now: number,
) {
  state.tasks = tasks;
  state.insights = computeInsights({
    schedule: state.schedule,
    tasks,
    quests: loaded.mainQuests.map((q) => ({ id: q.id, title: q.title, deadline: q.deadline })),
    routineBlocks: state.schedule.filter((b) => b.type === 'fixed' && b.note?.startsWith('Daily:')),
    calendarBlocks: state.schedule.filter(isCalendarBlock),
    config: cfg,
    now,
    calibration: loaded.calibration,
  });
}

async function loadQuestsForUser(user: { id: string; schedulerSettings?: unknown }, tzOffsetMin: number | undefined) {
  const { workingHours } = getUserConfig(user);
  // Without an offset, reviveDeferred falls back to its 20-hour rule.
  await reviveDeferred(user.id, tzOffsetMin, Date.now(), workingHours);
  // NOT_TODAY quests stay in the plan; the adapter holds them to tomorrow.
  // In a fixed order: the planner breaks ties by the order it is handed the
  // quests in, and the database's own order changes as rows are updated, so
  // the same quests could come back as a different plan (WD7).
  const all = await db.quest.findMany({
    where: { userId: user.id, status: { in: ['ACTIVE', 'RESCUE', 'NOT_TODAY'] } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  // Split: planner consumes non-recurring; recurring become daily fillers.
  // A round ticked today (the member's day, lib/memberDay.ts) is not planned
  // today, but still is on the days after.
  const completedSet = await roundsDoneToday(user.id, memberDay(Date.now(), tzOffsetMin ?? 0, workingHours));
  // Steps are planned with what they inherit from the quest they belong to,
  // and a quest with steps for what its steps leave of its own length
  // (lib/scheduler/questPlan.ts). Finished steps count toward that, so the
  // rows of the same trees that are not open come along (ids and minutes
  // only). An hour log has no estimate to plan at all.
  const open = all.filter((q) => !q.isRecurring && !isOpenEnded(q));
  const openIds = new Set(all.map((q) => q.id));
  const treeIds = [...new Set(open.flatMap((q) => [q.id, q.parentQuestId]).filter((id): id is string => !!id))];
  const others: PlanTreeRow[] = treeIds.length
    ? (
        await db.quest.findMany({
          where: { userId: user.id, OR: [{ parentQuestId: { in: treeIds } }, { id: { in: treeIds } }] },
          select: { id: true, parentQuestId: true, status: true, estimatedMinutes: true, deadline: true, priorityTier: true },
        })
      ).filter((q) => !openIds.has(q.id))
    : [];
  const regular = plannableQuests(open, others);
  const recurring = all.filter((q) => q.isRecurring);
  const doneToday = new Set(recurring.filter((q) => completedSet.has(q.id)).map((q) => `recurring:${q.id}`));
  // Finished quests with logged focus time teach the planner how long
  // things really take (see insights.calibrateEstimates).
  const finished = await db.quest.findMany({
    where: {
      userId: user.id,
      status: 'COMPLETE',
      actualMinutes: { gt: 0 },
      completedAt: { gte: new Date(Date.now() - CALIBRATION_WINDOW_MS) },
    },
    select: { category: true, estimatedMinutes: true, actualMinutes: true },
    take: 200,
  });
  const calibration = calibrateEstimates(
    finished.map((q) => ({ category: q.category, estimatedMinutes: q.estimatedMinutes, actualMinutes: q.actualMinutes ?? 0 })),
  );
  // What the insights count: main quests as stored, so a late quest with
  // three steps is one late quest, not four.
  const mainQuests = open.filter((q) => !q.parentQuestId);
  return { user, regular, mainQuests, recurring, doneToday, calibration };
}

/**
 * Convert recurring quests into DailyFillers, at their real length. They
 * used to be clipped to 60 minutes, so a 90-minute workout was planned as
 * an hour and the other half hour came out of whatever followed it; a
 * routine that crowds the day is reported by the insights instead.
 */
/** Longest routine block: past this it's a shift, not a routine. */
const ROUTINE_MAX_MIN = 240;

function recurringToFillers(
  recurring: Array<{ id: string; title: string; estimatedMinutes: number; preferredHour: number | null; repeat?: unknown }>,
): DailyFiller[] {
  return recurring.map((q) => ({
    // Prefix to namespace away from user-configured state.fillers ids.
    id: `recurring:${q.id}`,
    name: q.title,
    durationMin: Math.min(ROUTINE_MAX_MIN, Math.max(5, q.estimatedMinutes)),
    preferredHour: q.preferredHour,
    enabled: true,
    // Weekly, every few days, or (none) every day.
    repeat: parseRepeat(q.repeat),
  }));
}

/**
 * Calendar busy time as fixed blocks. Refreshes stale feeds first, but never
 * waits long: a slow calendar server must not stall planning.
 */
async function calendarBlocksFor(userId: string, horizonDays: number): Promise<Block[]> {
  try {
    await syncStaleForUser(userId);
    return eventsToFixedBlocks(await upcomingEvents(userId, horizonDays), Date.now());
  } catch {
    return [];
  }
}

/**
 * Everything the plan works around that the member did not plan in the app:
 * calendar events, and the busy times they entered (lib/scheduler/busy.ts),
 * in their own time. Busy blocks are calendar blocks to the planner (their
 * note says so), so a replan swaps them for fresh ones like any event.
 */
async function fixedTimesFor(user: { id: string; schedulerSettings?: unknown }, cfg: ReturnType<typeof getUserConfig>): Promise<Block[]> {
  const busy = busyBlocks(readBusy(user.schedulerSettings), Date.now(), cfg.horizonDays, cfg.tzOffsetMin ?? 0);
  return [...(await calendarBlocksFor(user.id, cfg.horizonDays)), ...busy];
}

/** The plan's issues, with "work until the deadline" offered first where it applies (SD4). */
function finishReport(
  report: SchedulerResult['feasibilityReport'],
  tasks: ReturnType<typeof questsToTasks>,
  cfg: ReturnType<typeof getUserConfig>,
  now: number,
): SchedulerResult['feasibilityReport'] {
  return { ...report, issues: offerWorkingLater(report.issues, tasks, cfg, now) };
}

/**
 * A full build ("Plot a new route", or a member with no plan yet). It keeps
 * the blocks the member pinned (PR2): it used to rebuild from nothing and
 * save over them, so a hiccup on the Route's first read wiped every pin.
 */
function regenerate(
  state: UserScheduleState,
  loaded: Awaited<ReturnType<typeof loadQuestsForUser>> & { user: { id: string } },
  cfg: ReturnType<typeof getUserConfig>,
  calendarBlocks: Block[] = [],
) {
  if (!loaded) return;
  const now = Date.now();
  const tasks = planTasks(loaded, state, cfg, now);
  const taskIds = new Set(tasks.map((t) => t.id));

  const recurringFillers = recurringToFillers(loaded.recurring);
  const allFillers = [...recurringFillers, ...state.fillers];

  const pins = state.schedule.filter(
    (b) => b.locked && b.type === 'work' && !!b.taskId && taskIds.has(b.taskId) && Number.isFinite(b.start) && b.end > now,
  );

  const fillerBlocks = withoutDoneToday(
    placeDailyFillers({
      fillers: allFillers,
      now,
      horizonDays: cfg.horizonDays,
      workingHours: cfg.workingHours,
      existingFixed: [...calendarBlocks, ...pins],
      tzOffsetMin: cfg.tzOffsetMin,
      workDays: cfg.workDays,
    }),
    allFillers,
    loaded.doneToday,
    cfg,
    now,
  );

  // With pins, plan around them the way a re-plan does (nothing else is
  // kept: the rest of the plan is built afresh around the fixed and the pinned).
  const { schedule, feasibilityReport } = pins.length
    ? replan([...calendarBlocks, ...fillerBlocks, ...pins], tasks, cfg, now, { routines: allFillers })
    : generateSchedule(tasks, [...calendarBlocks, ...fillerBlocks], cfg, now, allFillers);
  state.schedule = schedule;
  state.feasibilityReport = finishReport(feasibilityReport, tasks, cfg, now);
  state.lastGeneratedAt = now;
  refreshInsights(state, loaded, tasks, cfg, now);
}

// ─── Persistence helpers ──────────────────────────────────────────────────────

/**
 * Persist the in-memory schedule to ScheduleBlock for this user. Strategy:
 * delete all future blocks (end > now), then insert the new schedule. Past
 * blocks are preserved as a historical record. Wrapped in a transaction so
 * a partial write can't leave the row set inconsistent.
 */
async function persistSchedule(
  userId: string,
  blocks: Block[],
  questIdSet: Set<string>,
  now: number,
): Promise<void> {
  const rows = blocks
    // Only persist future + active blocks. Past blocks already in DB stay.
    .filter((b) => b.end > now)
    .map((b) => blockToRow(b, userId, (id) => questIdSet.has(id)));

  await db.$transaction([
    db.scheduleBlock.deleteMany({
      where: { userId, endTime: { gt: new Date(now) } },
    }),
    db.scheduleBlock.createMany({ data: rows }),
  ]);
}

/**
 * Load persisted schedule from DB into an in-memory Block[].
 *
 * We trust the DB IDs over freshly-generated ones so that a `locked` block's
 * id survives across requests (lets the client reference it by id).
 */
async function hydrateSchedule(userId: string, tzOffsetMin: number | undefined): Promise<Block[]> {
  // Show today + future: from the member's local midnight (UTC midnight when
  // no offset is known). Past blocks live in DB but we don't push them
  // through the API unless explicitly requested elsewhere.
  const since = new Date(memberDay(Date.now(), tzOffsetMin ?? 0).start);
  const rows = await db.scheduleBlock.findMany({
    where: { userId, endTime: { gte: since } },
    orderBy: { startTime: 'asc' },
  });
  return rows.map((r) => rowToBlock(r));
}

function serializeBlock(b: Block) {
  // A busy time the member entered: the Plan shows it and offers Remove.
  const busyId = busyIdOf(b.id);
  return {
    ...(busyId ? { source: 'busy' as const, busyId } : {}),
    id: b.id,
    start: new Date(b.start).toISOString(),
    end: new Date(b.end).toISOString(),
    durationMin: Math.round((b.end - b.start) / 60_000),
    type: b.type,
    taskId: b.taskId,
    locked: b.locked,
    note: b.note,
    // Plain-language "why now" for work blocks (the note itself is the
    // planner's JSON scoring stash and was being shown raw in the Feed).
    reason: b.type === 'work' ? whyFromNote(b.note) : null,
  };
}

/**
 * The quests the plan's blocks belong to. The planner places steps and
 * stragglers as well as open main quests, while the client's own quest list
 * (GET /quests) holds only the last, so the plan carries its quests with it:
 * without this the Route shows a dash where a step's name should be. A step
 * also says what it is part of, and a quest whose own blocks are the rest of
 * it beside its steps says it has open steps (`hasOpenSteps`).
 */
async function blockQuests(userId: string, blocks: Array<{ taskId: string | null }>) {
  const ids = [...new Set(blocks.map((b) => b.taskId).filter((id): id is string => !!id))];
  if (ids.length === 0) return [];
  const rows = await db.quest.findMany({ where: { userId, id: { in: ids } } });
  const above = [...new Set(rows.map((r) => r.parentQuestId).filter((id): id is string => !!id))];
  const parents = above.length
    ? await db.quest.findMany({ where: { userId, id: { in: above } }, select: { id: true, title: true } })
    : [];
  const titleOf = new Map(parents.map((p) => [p.id, p.title]));
  // A quest with open steps is planned for the part its steps leave
  // (lib/scheduler/questPlan.ts): its blocks are "the rest of" it, and
  // finishing one is not finishing the quest. The Route can say so.
  const withSteps = new Set(
    (
      await db.quest.findMany({
        where: { userId, parentQuestId: { in: ids }, status: { in: ['ACTIVE', 'RESCUE', 'NOT_TODAY'] } },
        select: { parentQuestId: true },
      })
    ).map((r) => r.parentQuestId),
  );
  return rows.map((r) => ({
    ...r,
    parentTitle: r.parentQuestId ? titleOf.get(r.parentQuestId) ?? null : null,
    hasOpenSteps: withSteps.has(r.id),
  }));
}

// Wrap the response under `data:` to match the rest of the API contract
// (the client's request() helper returns body.data, so spreading at top
// level would leave body.data === undefined — exactly the bug behind
// the "Cannot read properties of undefined (reading 'schedule')" error).
function ok(c: any, payload: object) {
  return c.json({ success: true, data: payload });
}

function err(c: any, code: string, message: string, status: 400 | 404 | 500 = 400) {
  return c.json({ success: false, error: { code, message } }, status);
}

// ─── Schemas ──────────────────────────────────────────────────────────────────

const GenerateSchema = z.object({
  clerkId: z.string().min(1).optional(),
  /**
   * User's timezone offset in minutes, from `Date.prototype.getTimezoneOffset()`
   * on the client (e.g. PDT = +420). Lets the planner compute day boundaries
   * in the user's local time instead of the server's (UTC on Railway).
   */
  tzOffsetMin: z.number().int().min(-720).max(840).optional(),
  /** Re-plan only: "Fill the rest of today" (today may take work up to the time it has). */
  fillToday: z.boolean().optional(),
});
const FillersSchema = z.object({
  fillers: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      durationMin: z.number().int().min(1).max(60),
      preferredHour: z.number().int().min(0).max(23).nullable(),
      enabled: z.boolean().optional(),
    }),
  ),
});
const EditSchema = z.object({
  edit: z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('move_block'),
      blockId: z.string(),
      // Any string used to pass: "tomorrow" became NaN and pinned a block at no time.
      newStart: z.string().refine((s) => Number.isFinite(new Date(s).getTime()), 'newStart must be a date-time'),
    }),
    z.object({ kind: z.literal('swap_blocks'), aId: z.string(), bId: z.string() }),
    // A drag to a new place in the order: before one block or after another.
    z.object({ kind: z.literal('reorder_block'), blockId: z.string(), beforeId: z.string().optional(), afterId: z.string().optional() }),
    z.object({ kind: z.literal('delete_block'), blockId: z.string() }),
    z.object({ kind: z.literal('pin_block'), blockId: z.string() }),
    z.object({ kind: z.literal('unpin_block'), blockId: z.string() }),
  ]),
  tzOffsetMin: z.number().int().min(-720).max(840).optional(),
});

// ─── Routes ───────────────────────────────────────────────────────────────────

/** A request body that failed its schema, in words (never zod's JSON on screen). */
const UNREADABLE = 'That change could not be read. Reload the page and try again.';

/** After a restart the plan in memory is empty: read the stored one back first. */
async function hydrateIfCold(state: UserScheduleState, userId: string, tz: number | undefined): Promise<void> {
  if (state.schedule.length > 0) return;
  const persisted = await hydrateSchedule(userId, tz);
  if (persisted.length === 0) return;
  state.schedule = persisted;
  const latest = await db.scheduleBlock.findFirst({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  });
  if (latest) state.lastGeneratedAt = latest.createdAt.getTime();
}

/** The plan's days from today, each with its date and whether it is a day off. */
function planDays(cfg: ReturnType<typeof getUserConfig>, now: number): Array<{ date: string; dayOff: boolean }> {
  const tz = cfg.tzOffsetMin ?? 0;
  const first = workDayMidnightUtc(now, tz, cfg.workingHours);
  return Array.from({ length: cfg.horizonDays }, (_, d) => {
    const date = dayKey(first + d * 24 * 60 * 60_000 + 12 * 60 * 60_000, tz);
    return { date, dayOff: !isWorkDay(date, cfg.workDays) };
  });
}

/**
 * Minutes of focus and hours logged today in the member's day: the rows
 * logTime writes to the activity log (routes/quests.ts). 0 when they can't
 * be read: the plan still answers.
 */
async function loggedToday(userId: string, cfg: ReturnType<typeof getUserConfig>, now: number): Promise<number> {
  const day = memberDay(now, cfg.tzOffsetMin ?? 0, cfg.workingHours);
  try {
    const rows = await db.activityEntry.findMany({
      where: { userId, kind: { in: [FOCUS_KIND, HOURS_KIND] }, at: { gte: new Date(day.start), lt: new Date(day.end) } },
      select: { data: true },
    });
    return loggedMinutes(rows);
  } catch {
    return 0;
  }
}

/** What every plan answer carries. */
async function planPayload(
  state: UserScheduleState,
  user: { id: string; schedulerSettings?: unknown },
  cfg: ReturnType<typeof getUserConfig>,
) {
  const now = Date.now();
  const loggedMin = await loggedToday(user.id, cfg, now);
  return {
    schedule: state.schedule.map(serializeBlock),
    quests: await blockQuests(user.id, state.schedule),
    available: availableNow(cfg, now),
    // The plan's days, a day off marked, so the Plan can say so.
    days: planDays(cfg, now),
    // How much of today's time the plan uses ("Fill the rest of today"),
    // over the same window as `available`, and the minutes logged today.
    summary: {
      today: todaySummary(state.schedule, state.tasks ?? [], cfg, now, { dayOff: todayIsOff(cfg, now), from: fromOf(cfg, now), loggedMin }),
    },
    rests: restsFor(user),
    feasibilityReport: state.feasibilityReport,
    insights: state.insights ?? null,
    generatedAt: state.lastGeneratedAt ? new Date(state.lastGeneratedAt).toISOString() : null,
  };
}

/** Save the plan in memory, with only quest ids the database knows as quest links. */
async function persistState(
  state: UserScheduleState,
  userId: string,
  loaded: Awaited<ReturnType<typeof loadQuestsForUser>>,
  now: number,
) {
  const questIdSet = new Set(loaded.regular.map((q) => q.id));
  await persistSchedule(userId, state.schedule, questIdSet, now);
}

schedule.post('/generate', async (c) => {
  const raw = await c.req.json().catch(() => ({}));
  const parsed = GenerateSchema.safeParse(raw ?? {});
  const user = c.get('user');
  const tzOffsetMin = rememberTz(user.id, tzHint(c, parsed.success ? parsed.data.tzOffsetMin : undefined));

  return oneAtATime(user.id, async () => {
    const state = getState(user.id);
    // The pins a full build keeps may only be in the database (after a restart).
    await hydrateIfCold(state, user.id, tzOffsetMin);
    const loaded = await loadQuestsForUser(user, tzOffsetMin);
    const cfg = await configForUser(user, tzOffsetMin);
    regenerate(state, { ...loaded, user }, cfg, await fixedTimesFor(user, cfg));
    await persistState(state, user.id, loaded, Date.now());
    return ok(c, await planPayload(state, user, cfg));
  });
});

/**
 * Is the stored plan older than a change to the member's quests (X3.3, S3.3)?
 * Any quest, of any status, steps and routines included, changed after the
 * plan was made: a quest added on another device, by an import or the MCP
 * connector, or in a tab that never loaded the plan. One indexed read. With
 * no plan made yet, any quest at all counts.
 */
async function questsChangedSince(userId: string, generatedAt: number | null | undefined): Promise<boolean> {
  const changed = await db.quest.findFirst({
    where: { userId, updatedAt: { gt: new Date(generatedAt ?? 0) } },
    select: { id: true },
  });
  return !!changed;
}

schedule.get('/:clerkId', async (c) => {
  const user = c.get('user');
  const state = getState(user.id);
  const tz = rememberTz(user.id, tzHint(c, c.req.query('tz')));

  // Hydrate from DB on cold cache. Subsequent requests use in-memory state
  // (which mutations keep in sync).
  await hydrateIfCold(state, user.id, tz);

  // A plan that never heard about a quest change is made again first, the
  // way replanMember does it (pins kept). Only in the member's own time: with
  // no offset known it would be planned in UTC (see replanMember). It cannot
  // loop: a re-plan stamps the plan with a time after every change it read.
  if (tz !== undefined && (await questsChangedSince(user.id, state.lastGeneratedAt).catch(() => false))) {
    const payload = await oneAtATime(user.id, async () => {
      // Another request may have re-planned while this one waited.
      if (!(await questsChangedSince(user.id, state.lastGeneratedAt))) return null;
      return replanNow(user, tz);
    }).catch((e) => {
      console.error('[schedule] re-plan on read failed', { userId: user.id, e });
      return null;
    });
    if (payload) return ok(c, payload);
  }

  const cfg = await configForUser(user, tz);
  return ok(c, await planPayload(state, user, cfg));
});

/**
 * Reroute: keep what is pinned, done or under way, and plan the rest again
 * from now. The routines are laid out again on every day of the plan, so a
 * routine made or changed since the last full build shows without "Plot a
 * new route" (SD5).
 */
async function replanFor(
  user: { id: string; schedulerSettings?: unknown },
  tzOffsetMin: number | undefined,
  /** "Fill the rest of today" (ReplanOptions.fillToday). */
  opts: { fillToday?: boolean } = {},
) {
  return oneAtATime(user.id, () => replanNow(user, tzOffsetMin, opts));
}

/** replanFor's work, for a caller already holding the member's turn (oneAtATime). */
async function replanNow(
  user: { id: string; schedulerSettings?: unknown },
  tzOffsetMin: number | undefined,
  opts: { fillToday?: boolean } = {},
) {
  const state = getState(user.id);
  // Cold after a restart: a re-plan from an empty plan would save over the pins.
  await hydrateIfCold(state, user.id, tzOffsetMin);
  const loaded = await loadQuestsForUser(user, tzOffsetMin);
  const now = Date.now();
  const cfg = await configForUser(user, tzOffsetMin);
  const tasks = planTasks(loaded, state, cfg, now);
  // Swap stale calendar blocks for fresh ones; reflow keeps fixed blocks in place.
  const calendar = await fixedTimesFor(user, cfg);
  const current = [...state.schedule.filter((b) => !isCalendarBlock(b)), ...calendar];
  const fillers = [...recurringToFillers(loaded.recurring), ...state.fillers];
  const withRoutines = refreshRoutines(current, fillers, loaded.doneToday, cfg, now);
  const result = replan(withRoutines, tasks, cfg, now, { routines: fillers, ...(opts.fillToday ? { fillToday: true } : {}) });
  state.schedule = result.schedule;
  state.feasibilityReport = finishReport(result.feasibilityReport, tasks, cfg, now);
  state.lastGeneratedAt = now;
  refreshInsights(state, loaded, tasks, cfg, now);
  await persistState(state, user.id, loaded, now);
  return planPayload(state, user, cfg);
}

/**
 * Re-plan a member on the server, with no request from their browser: after
 * a calendar read found new or changed events (CN3), or when their quests
 * changed through the inbox, the MCP connector or an import (CN2), so the
 * stored plan and the calendar feed follow. Pinned, done and under-way blocks
 * stay, as in a Reroute.
 *
 * The plan is made in the member's own time: `tzOffsetMin` when the caller
 * knows it, else the offset their browser last sent. With neither (the
 * server restarted and they have not opened the app since) it does nothing
 * and returns false, rather than plan their day in UTC; their next visit
 * re-plans. Never throws: a failed re-plan leaves the stored plan as it was.
 */
export async function replanMember(userId: string, tzOffsetMin?: number): Promise<boolean> {
  try {
    const tz = rememberTz(userId, tzOffsetMin);
    if (tz === undefined) return false;
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) return false;
    await replanFor(user, tz);
    return true;
  } catch (e) {
    console.error('[schedule] replanMember failed', { userId, e });
    return false;
  }
}

schedule.post('/:clerkId/replan', async (c) => {
  const raw = await c.req.json().catch(() => ({}));
  const parsed = GenerateSchema.safeParse(raw ?? {});
  const user = c.get('user');
  const tz = rememberTz(user.id, tzHint(c, parsed.success ? parsed.data.tzOffsetMin : undefined));
  return ok(c, await replanFor(user, tz, { fillToday: parsed.success && parsed.data.fillToday === true }));
});

const RestsSchema = z
  .object({
    /** Minutes between two quests. */
    gapMin: z.number().int().min(REST_LIMITS.gapMin.min).max(REST_LIMITS.gapMin.max).optional(),
    /** Length of the long break; 0 switches it off. */
    breakMin: z.number().int().min(REST_LIMITS.breakMin.min).max(REST_LIMITS.breakMin.max).optional(),
    /** Minutes of work between long breaks. */
    breakEveryMin: z.number().int().min(REST_LIMITS.breakEveryMin.min).max(REST_LIMITS.breakEveryMin.max).optional(),
    tzOffsetMin: z.number().int().min(-720).max(840).optional(),
  })
  .strict();

function settingsOf(user: { schedulerSettings?: unknown }): Record<string, unknown> {
  return typeof user.schedulerSettings === 'object' && user.schedulerSettings !== null && !Array.isArray(user.schedulerSettings)
    ? { ...(user.schedulerSettings as Record<string, unknown>) }
    : {};
}

// POST /schedule/:clerkId/rests: the gap between quests and the long break,
// from the Route's menu. Saves what was sent and reroutes with it.
schedule.post('/:clerkId/rests', async (c) => {
  const user = c.get('user');
  const parsed = RestsSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return err(c, 'BAD_REQUEST', 'Those rests are out of range. Pick a value from the list and try again.');
  const { tzOffsetMin, ...rests } = parsed.data;

  const settings = settingsOf(user);
  for (const [key, value] of Object.entries(rests)) if (value !== undefined) settings[key] = value;
  await db.user.update({ where: { id: user.id }, data: { schedulerSettings: settings as object } });

  return ok(c, await replanFor({ id: user.id, schedulerSettings: settings }, rememberTz(user.id, tzHint(c, tzOffsetMin))));
});

const AvailableSchema = z.object({
  /** Minutes from the window's start (now, or today's work start while ahead) that today's quests may run for; null goes back to working hours. */
  minutes: z.number().min(0).max(24 * 60).nullable(),
  tzOffsetMin: z.number().int().min(-720).max(840).optional(),
});

// POST /schedule/:clerkId/available: the "available time" slider. Today's
// quests run for this many minutes from the window's start (today's work
// start while it is ahead, else now), whatever the working hours' end says,
// and the plan is rerouted to fill exactly that. The fuel check's free hours
// are the same value (POST /checkin sets it too), so the fuel check is
// brought in line with the slider here.
schedule.post('/:clerkId/available', async (c) => {
  const user = c.get('user');
  const parsed = AvailableSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return err(c, 'BAD_REQUEST', 'That amount of time could not be read. Move the slider and try again.');
  const tz = rememberTz(user.id, tzHint(c, parsed.data.tzOffsetMin));

  const settings = settingsOf(user);
  // From the window's start: at 01:00 with hours 9 to 18, three hours run
  // 09:00 to 12:00, not through the night (W3.1, X3.1).
  if (parsed.data.minutes === null) delete settings.availableUntil;
  else {
    const until = availableUntilFromSlider(Date.now(), parsed.data.minutes, tz ?? 0, getUserConfig(user).workingHours);
    settings.availableUntil = new Date(until).toISOString();
  }
  await db.user.update({ where: { id: user.id }, data: { schedulerSettings: settings as object } });
  if (parsed.data.minutes !== null) {
    const day = memberDay(Date.now(), tz ?? 0, getUserConfig(user).workingHours);
    await db.dailyCheckIn
      .updateMany({ where: { userId: user.id, date: day.key }, data: { availableMinutes: Math.round(parsed.data.minutes) } })
      .catch(() => undefined);
  }

  return ok(c, await replanFor({ id: user.id, schedulerSettings: settings }, tz));
});

schedule.post('/:clerkId/edit', async (c) => {
  const user = c.get('user');
  const parsed = EditSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return err(c, 'BAD_REQUEST', UNREADABLE);
  const raw = parsed.data.edit;
  if (raw.kind === 'reorder_block' && !!raw.beforeId === !!raw.afterId) {
    return err(c, 'BAD_REQUEST', UNREADABLE);
  }
  const tz = rememberTz(user.id, tzHint(c, parsed.data.tzOffsetMin));

  return oneAtATime(user.id, async () => {
    const state = getState(user.id);
    // After a restart the plan is only in the database: an edit (a pin) must still work.
    await hydrateIfCold(state, user.id, tz);
    if (state.schedule.length === 0) {
      return err(c, 'EMPTY_SCHEDULE', 'There is no plan to change yet. Make a plan first.', 400);
    }

    const edit: Edit = raw.kind === 'move_block'
      ? { kind: 'move_block', blockId: raw.blockId, newStart: new Date(raw.newStart).getTime() }
      : (raw as Edit);
    try {
      state.schedule = applyEdit(state.schedule, edit);
    } catch (e) {
      // An edit the plan can't take (contract 11): the reason, in words the
      // Plan shows ("Can't move it past Team meeting."). Anything else is a fault.
      const refusal = editRefusal(e);
      if (refusal) return err(c, 'EDIT_REFUSED', refusal, 400);
      throw e;
    }

    // Re-flow around the new edit.
    const loaded = await loadQuestsForUser(user, tz);
    const now = Date.now();
    const cfg = await configForUser(user, tz);
    const tasks = planTasks(loaded, state, cfg, now);
    // Swap stale calendar blocks for fresh ones; reflow keeps fixed blocks in place.
    const calendar = await fixedTimesFor(user, cfg);
    const result = replan([...state.schedule.filter((b) => !isCalendarBlock(b)), ...calendar], tasks, cfg, now);
    state.schedule = result.schedule;
    state.feasibilityReport = finishReport(result.feasibilityReport, tasks, cfg, now);
    state.lastGeneratedAt = now;
    refreshInsights(state, loaded, tasks, cfg, now);
    await persistState(state, user.id, loaded, now);
    return ok(c, await planPayload(state, user, cfg));
  });
});

/**
 * The plain reason in an error the planner throws when an edit cannot change
 * the plan (lib/scheduler/edits.ts), or null for any other error. Recognised
 * by `code: 'EDIT_REFUSED'`, `refused: true`, or a name with "Refus" in it.
 */
export function editRefusal(e: unknown): string | null {
  if (!(e instanceof Error) || !e.message.trim()) return null;
  const tagged = e as Error & { code?: unknown; refused?: unknown };
  return tagged.code === 'EDIT_REFUSED' || tagged.refused === true || /refus/i.test(e.name) ? e.message.trim() : null;
}

schedule.post('/:clerkId/fillers', async (c) => {
  const user = c.get('user');
  const parsed = FillersSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return err(c, 'BAD_REQUEST', UNREADABLE);
  const state = getState(user.id);
  state.fillers = parsed.data.fillers;
  return ok(c, { fillers: state.fillers });
});

schedule.get('/:clerkId/fillers', (c) => {
  const user = c.get('user');
  const state = getState(user.id);
  return ok(c, { fillers: state.fillers });
});

schedule.get('/:clerkId/explain', async (c) => {
  const user = c.get('user');
  const blockId = c.req.query('blockId');
  if (!blockId) return err(c, 'BAD_REQUEST', 'Pick a block on the Plan to see why it is there.');
  const state = getState(user.id);
  // Hydrate task names so the explanation can reference the quest by title.
  const tz = rememberTz(user.id, tzHint(c));
  await hydrateIfCold(state, user.id, tz);
  const loaded = await loadQuestsForUser(user, tz);
  const tasks = questsToTasks(loaded.regular, state.overrides, Date.now(), tz ?? 0, loaded.calibration);
  return ok(c, { explanation: explainBlock(blockId, state.schedule, tasks) });
});

// POST /schedule/:clerkId/insert/:questId — incremental "add one quest to the
// feed" endpoint. Calls replan() with the new quest included; the planner
// preserves existing locked/past blocks and slots the new quest into the
// best available gap before its deadline.
schedule.post('/:clerkId/insert/:questId', async (c) => {
  const raw = await c.req.json().catch(() => ({}));
  const parsed = GenerateSchema.safeParse(raw ?? {});
  const user = c.get('user');
  const tzOffsetMin = rememberTz(user.id, tzHint(c, parsed.success ? parsed.data.tzOffsetMin : undefined));

  const questId = c.req.param('questId');
  const quest = await db.quest.findUnique({ where: { id: questId } });
  if (!quest || quest.userId !== user.id) {
    return err(c, 'NOT_FOUND', 'That quest is not there any more. Reload the page.', 404);
  }

  return oneAtATime(user.id, async () => {
    const state = getState(user.id);
    await hydrateIfCold(state, user.id, tzOffsetMin);

    const loaded = await loadQuestsForUser(user, tzOffsetMin);
    const now = Date.now();
    const cfg = await configForUser(user, tzOffsetMin);
    // Only the requested quest is "new" — pass everything to replan, which
    // re-flows unlocked future blocks. Locked + past are preserved.
    const tasks = planTasks(loaded, state, cfg, now);
    // Swap stale calendar blocks for fresh ones; reflow keeps fixed blocks in place.
    const calendar = await fixedTimesFor(user, cfg);
    // The user asked for this quest: it may land today even when it isn't due soon.
    const result = replan([...state.schedule.filter((b) => !isCalendarBlock(b)), ...calendar], tasks, cfg, now, { addTaskIds: [questId] });
    // An insert only slots the new quest into the gaps, so it can leave a
    // shortfall a full re-plan would fix: a reading due tomorrow at 9:00
    // reported as not fitting while work due next week sat on today (S3.7).
    // Then plan the member again in full, pins kept, and answer with that.
    if (result.feasibilityReport.issues.length > 0) return ok(c, await replanNow(user, tzOffsetMin));
    state.schedule = result.schedule;
    state.feasibilityReport = finishReport(result.feasibilityReport, tasks, cfg, now);
    state.lastGeneratedAt = now;
    refreshInsights(state, loaded, tasks, cfg, now);
    await persistState(state, user.id, loaded, now);
    return ok(c, await planPayload(state, user, cfg));
  });
});

// GET /schedule/:clerkId/energy — energy meter trace for today (sampled
// every 10 minutes). Used by the client to render the sparkline above
// the feed.
schedule.get('/:clerkId/energy', async (c) => {
  const user = c.get('user');
  const state = getState(user.id);
  // Use the client's tz hint so the sparkline range matches the user's local
  // working day rather than the server's UTC day.
  const tzOffsetMin = rememberTz(user.id, tzHint(c, c.req.query('tzOffsetMin')));
  await hydrateIfCold(state, user.id, tzOffsetMin);
  const cfg = plannerConfig(user, tzOffsetMin);
  const loaded = await loadQuestsForUser(user, tzOffsetMin);
  const now = Date.now();
  const tasks = planTasks(loaded, state, cfg, now);
  const tz = cfg.tzOffsetMin ?? 0;
  // The working window of the user's current day (it may end tomorrow: with
  // hours 22–06 the old `end < start` range drew an empty sparkline).
  const { start: dayStart, end: dayEnd } = workWindowUtc(workDayMidnightUtc(now, tz, cfg.workingHours), cfg.workingHours);
  const trace = computeEnergyTrace(state.schedule, tasks, dayStart, dayEnd, 15);
  return ok(c, { trace: trace.map((p) => ({ time: new Date(p.time).toISOString(), meter: Math.round(p.meter) })) });
});

/**
 * POST /checkin's half of "one value for the time I have today": the fuel
 * check's free hours set the slider's end, from the window's start (today's
 * work start while it is ahead, else now) and capped at the end of the
 * member's day. `null` (the slider left alone) leaves the time as it was:
 * the working hours, or the slider's earlier end. Returns the settings to
 * save. Exported for routes/checkin.ts.
 */
export function settingsWithCheckIn(
  user: { schedulerSettings?: unknown },
  availableMinutes: number | null,
  tzOffsetMin: number,
  now: number = Date.now(),
): Record<string, unknown> {
  const settings = settingsOf(user);
  if (availableMinutes === null) return settings;
  const until = availableUntilFromCheckIn(now, availableMinutes, tzOffsetMin, getUserConfig(user).workingHours);
  settings.availableUntil = new Date(until).toISOString();
  return settings;
}

/**
 * The minutes a check-in that leaves the time alone files: the time
 * available today as the plan reads it now (the working hours from the
 * window's start, or the slider's end). For routes/checkin.ts.
 */
export function availableMinutesNow(user: { schedulerSettings?: unknown }, tzOffsetMin: number, now: number = Date.now()): number {
  return availableNow(plannerConfig(user, tzOffsetMin), now).minutes;
}

// Test-only reset hook — never invoked in production.
export function __resetScheduleStateForTests() {
  resetPlanStates();
  tzSeen.clear();
}
