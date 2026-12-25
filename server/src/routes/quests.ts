import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { db } from '../db/client.js';
import { computePriorityScore } from '../lib/priority.js';
import { computeXP } from '../lib/xp.js';
import { updateStreak, computeMultiplier } from '../lib/streak.js';
import { aiFailure, completeFor } from '../lib/ai.js';
import { logActivity } from '../lib/activity.js';
import { reviveDeferred } from '../lib/deferral.js';
import { getUserConfig } from '../lib/userConfig.js';
import { evalAndUnlockAchievements } from '../lib/evalAndUnlock.js';
import {
  MAX_QUEST_DEPTH,
  buildTree,
  depthOf,
  descendantIds,
  moveProblem,
  parentChoices,
  parentIds,
  rollupsByRoot,
  type QuestNodeRow,
} from '../lib/questTree.js';
import {
  FOCUS_KIND,
  HOURS_KIND,
  LogHoursSchema,
  entryInstant,
  hourTotals,
  hoursLine,
  isOpenEnded,
  localDay,
  minutesOf,
  weekStart,
} from '../lib/hourLog.js';
import { Prisma, type Quest, type User } from '../../generated/prisma/client.js';
import { parseRepeat } from '../lib/scheduler/repeat.js';
import { keyWindow, memberDay, planRoundTick, tzHint, tzOf, withinDay } from '../lib/memberDay.js';
import { roundsDoneToday, todaysCheckIn } from '../lib/memberDayStore.js';
import {
  planUndo,
  readReceipt,
  type CompletionReceipt,
  type QuestStatus as QuestStatusName,
  type UndoPlan,
  type UndoRefusal,
} from '../lib/undoCompletion.js';
import { validationMessage } from '../lib/humanError.js';
import {
  CURRENT_STATUSES,
  FOCUS_FIELDS,
  HOURS_FIELDS,
  IMPORT_FIELDS,
  IMPORT_LINE_FIELDS,
  OPEN_STATUSES,
  PARENT_PROBLEM,
  QUEST_FIELDS,
  RepeatRuleSchema,
  isLate,
  kindProblem,
  pushedDeadline,
  routineProblem,
  routineStatus,
  shownStatus,
  statusAfterDeadlineEdit,
} from '../lib/questRules.js';
import { forgetQuestInPlan } from '../lib/scheduler/planState.js';
import { IdempotencyKeySchema, firstWithKey, keyData, withKeyLock } from '../lib/idempotency.js';
import type { AchievementContext } from '../lib/achievements.js';
import { rolledUpActualMinutes } from './rolledUpActual.js';
import { arrivals, bountyFor, claimSitting, journeyStart } from '../lib/journeyStore.js';
import { callFrom, type CallResult } from '../lib/timeCall.js';

export const quests = new Hono();

// ─── Validation schemas ───────────────────────────────────────────────────────

const SchedulerHintsSchema = {
  tediousness: z.number().min(0).max(1).nullable().optional(),
  category: z.string().nullable().optional(),
  preferredHour: z.number().int().min(0).max(23).nullable().optional(),
  minChunkMin: z.number().int().min(5).max(480).nullable().optional(),
  maxChunkMin: z.number().int().min(5).max(480).nullable().optional(),
  setupCost: z.number().min(0).max(1).nullable().optional(),
  urgencyMult: z.number().min(0).max(5).nullable().optional(),
  isRecurring: z.boolean().optional(),
  priorityTier: z.enum(['HIGH', 'MED', 'LOW']).optional(),
  /** Done in one sitting, never split into pieces. */
  oneSitting: z.boolean().optional(),
  /** For a routine: which days it comes round (lib/scheduler/repeat.ts); null = every day. */
  repeat: RepeatRuleSchema.nullable().optional(),
};

/**
 * The `repeat` column as written: a rule only on a routine, stored the way
 * parseRepeat reads it (a rule that means "every day" is stored as none).
 * Prisma takes DbNull, not null, for an empty JSON column.
 */
function repeatColumn(repeat: unknown, isRecurring: boolean): { repeat?: Prisma.InputJsonValue | typeof Prisma.DbNull } {
  if (repeat === undefined && isRecurring) return {};
  const rule = isRecurring ? parseRepeat(repeat) : null;
  return { repeat: rule ?? Prisma.DbNull };
}

const CreateQuestSchema = z.object({
  // clerkId is accepted for legacy clients but ignored — auth comes from middleware.
  clerkId: z.string().optional(),
  title: z.string().min(1).max(280),
  estimatedMinutes: z.number().int().min(1).optional().default(30),
  mentalLoad: z.number().int().min(1).max(10).optional().default(5),
  impact: z.number().int().min(1).max(10).optional().default(5),
  deadline: z.string().datetime({ offset: true }).nullable().optional(),
  parentQuestId: z.string().optional(),
  /** An hour log: no estimate, time is written down as it is spent (lib/hourLog.ts). */
  openEnded: z.boolean().optional(),
  tags: z.array(z.string()).optional().default([]),
  ...SchedulerHintsSchema,
});

/**
 * Bulk import. The client parses each pasted line with the same quick-add
 * grammar the Today bar uses and sends the result here, so the preview it
 * showed and what gets created cannot disagree.
 *
 * Capped, and written in one transaction: a half-finished import of 40
 * quests would be worse than a clean failure. (A bulk import shipped in May
 * once wedged production; this one is all-or-nothing and covered by tests.)
 */
const ImportQuestsSchema = z.object({
  quests: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(280),
        estimatedMinutes: z.number().int().min(1).max(1440).optional(),
        deadline: z.string().datetime({ offset: true }).nullable().optional(),
        priorityTier: z.enum(['LOW', 'MED', 'HIGH']).optional(),
        tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
        /** The same routine settings POST /quests takes; repeat days make it a routine. */
        isRecurring: z.boolean().optional(),
        repeat: RepeatRuleSchema.nullable().optional(),
        oneSitting: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(100),
});

const UpdateQuestSchema = z.object({
  title: z.string().min(1).max(280).optional(),
  estimatedMinutes: z.number().int().min(1).optional(),
  mentalLoad: z.number().int().min(1).max(10).optional(),
  impact: z.number().int().min(1).max(10).optional(),
  deadline: z.string().datetime({ offset: true }).nullable().optional(),
  tags: z.array(z.string()).optional(),
  /** File the quest under another (a step of it), or null to make it a main quest. */
  parentQuestId: z.string().nullable().optional(),
  /** Turn a quest into an hour log, or an hour log back into a quest. */
  openEnded: z.boolean().optional(),
  ...SchedulerHintsSchema,
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function enrichWithScore(
  quest: {
    id: string;
    estimatedMinutes: number;
    mentalLoad: number;
    impact: number;
    deadline: Date | null;
  },
  availableMinutes: number,
  energyLevel: number,
) {
  const now = new Date();
  const daysUntilDue = quest.deadline
    ? Math.ceil((quest.deadline.getTime() - now.getTime()) / 86_400_000)
    : null;

  const { score } = computePriorityScore({
    daysUntilDue,
    estimatedMinutes: quest.estimatedMinutes,
    availableMinutes,
    mentalLoad: quest.mentalLoad,
    impact: quest.impact,
    energyLevel,
  });

  return { ...quest, priorityScore: score };
}

/**
 * Every quest the user owns, trimmed to the columns the nesting math reads.
 * One query serves a whole page of rows: rollups walk the forest in memory
 * rather than asking the database once per quest.
 */
function questTreeRows(userId: string): Promise<QuestNodeRow[]> {
  return db.quest.findMany({
    where: { userId },
    select: { id: true, parentQuestId: true, status: true, estimatedMinutes: true },
    orderBy: { createdAt: 'asc' },
  });
}

/** questTreeRows with each quest's logged minutes, for GET /quests' rolled-up minutes (contract 6). Still one query. */
function questTreeRowsWithActual(userId: string): Promise<Array<QuestNodeRow & { actualMinutes: number | null }>> {
  return db.quest.findMany({
    where: { userId },
    select: { id: true, parentQuestId: true, status: true, estimatedMinutes: true, actualMinutes: true },
    orderBy: { createdAt: 'asc' },
  });
}

const notFound = (message = 'That quest could not be found. It may have been deleted.') =>
  ({ success: false as const, error: { code: 'NOT_FOUND', message } });
const NO_ACCOUNT = 'Your account could not be found. Sign in again.';
const refused = (code: string, message: string) => ({ success: false as const, error: { code, message } });
/** A body that failed its schema: one plain sentence per field, never zod's JSON (SV11). */
const invalid = (error: Parameters<typeof validationMessage>[0], fields = QUEST_FIELDS) =>
  refused('VALIDATION_ERROR', validationMessage(error, fields));

/**
 * Take quests out of the stored plan (deleted, or put off until tomorrow).
 * The plan is a copy of the truth: a failure here must not undo the change
 * the member made, and the client re-plans as well.
 */
async function forgetInPlan(userId: string, questIds: string[]): Promise<void> {
  for (const questId of questIds) {
    try {
      await forgetQuestInPlan(userId, questId);
    } catch (err) {
      console.error('[quests] forgetQuestInPlan failed', { questId, err });
    }
  }
}

const MOVE_MESSAGE = {
  NOT_FOUND: 'That quest is not there any more.',
  SELF: 'A quest cannot be a step of itself.',
  CYCLE: 'That is one of its own steps.',
  TOO_DEEP: `Sub-quests go ${MAX_QUEST_DEPTH} tiers deep, and this would make a fourth.`,
} as const;

/**
 * Write time against a quest: the total on the quest, one line in the log.
 *
 * On an hour log the time is the whole point and there is no completion to
 * wait for, so it earns XP as it is written down (and, when it is today's,
 * keeps the streak). On an ordinary quest it is progress only; the XP comes
 * when the quest is completed, as before.
 */
async function logTime(
  user: User,
  quest: Quest,
  opts: { minutes: number; note?: string; at: Date; kind: string; isToday: boolean; tz: number; idempotencyKey?: string },
) {
  const { minutes, note, at, kind, isToday, tz, idempotencyKey } = opts;
  const earns = isOpenEnded(quest);

  let streak = { newStreak: user.currentStreak, newMultiplier: user.multiplier, event: 'unchanged' as string };
  if (earns && isToday) {
    const lastActivity = await db.xPEvent.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    streak = updateStreak({
      currentStreak: user.currentStreak,
      lastActivityDate: lastActivity?.createdAt ?? null,
      today: new Date(),
      completedQuestToday: true,
      tzOffsetMin: tz,
      workingHours: getUserConfig(user).workingHours,
    });
  }
  const xp = earns
    ? computeXP({
        estimatedMinutes: minutes,
        mentalLoad: quest.mentalLoad,
        timePressure: 0,
        streakMultiplier: streak.newMultiplier,
      }).xp
    : 0;

  const line =
    kind === HOURS_KIND ? hoursLine(quest.title, minutes, note) : `Focused ${minutes} min on "${quest.title}"`;

  // The running total starts at nothing (NULL), and NULL + n is NULL in SQL,
  // so an increment alone never added anything up (SD1). Inside the one
  // transaction: an empty total becomes 0 first, then the increment, which
  // the database applies to the row as it is (two logs at once both count).
  const [, updatedQuest, entry, updatedUser] = await db.$transaction([
    db.quest.updateMany({ where: { id: quest.id, actualMinutes: null }, data: { actualMinutes: 0 } }),
    db.quest.update({ where: { id: quest.id }, data: { actualMinutes: { increment: minutes } } }),
    db.activityEntry.create({
      data: {
        userId: user.id,
        kind,
        at,
        line: line.slice(0, 500),
        subjectId: quest.id,
        data: { minutes, xp, title: quest.title, ...(note ? { note } : {}), ...keyData(idempotencyKey, new Date()) },
      },
    }),
    db.user.update({
      where: { id: user.id },
      data: { totalXP: { increment: xp }, currentStreak: streak.newStreak, multiplier: streak.newMultiplier },
    }),
    // A backdated entry's XP belongs to the day the time was spent, so the
    // stats and the consistency map show it there, not today (SD13).
    ...(xp > 0
      ? [
          db.xPEvent.create({
            data: { userId: user.id, questId: quest.id, amount: xp, reason: 'hours_logged', ...(isToday ? {} : { createdAt: at }) },
          }),
        ]
      : []),
  ]);

  return {
    quest: updatedQuest,
    entry,
    xpAwarded: xp,
    totalXP: updatedUser.totalXP,
    newStreak: streak.newStreak,
    newMultiplier: streak.newMultiplier,
  };
}

/** The optional key that makes a repeated log a no-op (lib/idempotency.ts), read beside the route's own schema. */
const KeyBody = z.object({ idempotencyKey: IdempotencyKeySchema });
const KEY_FIELDS = { idempotencyKey: { label: 'The request id', rule: 'text of at most 100 characters' } };

/**
 * The row an earlier send with this key wrote against this quest, within a
 * day, or null. The key sits in the row's `data` (no column of its own).
 */
async function earlierSend(userId: string, questId: string, kind: string, key: string, now: Date) {
  const rows = await db.activityEntry.findMany({
    where: { userId, subjectId: questId, kind, data: { path: ['idempotencyKey'], equals: key } },
    orderBy: { at: 'asc' },
    take: 20,
  });
  return firstWithKey(rows, key, now);
}

/** One row of a quest's time list, as the client shows it. */
function timeEntry(e: { id: string; at: Date; kind: string; data: unknown }) {
  const note = (e.data as { note?: unknown } | null)?.note;
  return {
    id: e.id,
    at: e.at,
    minutes: minutesOf(e.data),
    note: typeof note === 'string' ? note : null,
    /** Written by hand, or left by the focus timer. */
    source: e.kind === HOURS_KIND ? ('hand' as const) : ('timer' as const),
  };
}

// ─── Routes ───────────────────────────────────────────────────────────────────

// GET /quests — every open main quest (ACTIVE, late, and put off until
// tomorrow), each with the status to show: RESCUE when late, NOT_TODAY when
// put off, ACTIVE otherwise. Sorted by priority score, put-off ones last.
quests.get('/', async (c) => {
  const user = c.get('user');
  const tz = tzHint(c, c.req.query('tz'));
  const { workingHours } = getUserConfig(user);

  const checkIn = await todaysCheckIn(user.id, memberDay(Date.now(), tz ?? 0, workingHours));

  const availableMinutes = checkIn?.availableMinutes ?? 480;
  const energyLevel = checkIn?.energyLevel ?? 3;

  // "Not Today" lasts until the user's local midnight, then the quest is back
  // (until their session ends, for working hours that run past midnight).
  await reviveDeferred(user.id, tz, Date.now(), workingHours);

  // Every open main quest: a late one and a put-off one stay on the list
  // (they used to vanish from every screen: QT2, NV1, SD6, QT11). Recurring
  // quests are surfaced via /quests/recurring, and hour logs (no estimate,
  // nothing to prioritise) via /quests/hours.
  const now = Date.now();
  const activeQuests = await db.quest.findMany({
    where: {
      userId: user.id,
      status: { in: [...OPEN_STATUSES] },
      parentQuestId: null,
      isRecurring: false,
      estimatedMinutes: { gt: 0 },
    },
    orderBy: { createdAt: 'asc' },
  });

  // Progress on a row is the whole subtree, not the first tier: a main quest
  // broken into steps that have sub-steps of their own counts every one of
  // them. Its minutes are the larger of its own length and its steps' total
  // (lib/questTree.ts), and both numbers come along so the row can say which.
  const treeRows = await questTreeRowsWithActual(user.id);
  const rollups = rollupsByRoot(
    treeRows,
    activeQuests.map((q) => q.id),
  );
  // Round 5 (contract 6): the quest's logged minutes plus all its steps', at any depth.
  const actual = rolledUpActualMinutes(treeRows, activeQuests.map((q) => q.id));

  const enriched = await Promise.all(
    activeQuests.map(async (q) => {
      const base = await enrichWithScore(q, availableMinutes, energyLevel);
      const rollup = rollups.get(q.id);
      return {
        ...base,
        status: shownStatus(q, now),
        subQuestTotal: rollup?.total ?? 0,
        subQuestDone: rollup?.done ?? 0,
        /** The larger of the quest's own length and its steps' total: what the row shows. */
        rolledUpMinutes: rollup?.estimatedMinutes ?? q.estimatedMinutes,
        /** Its steps' total (0 with no steps), beside `estimatedMinutes`, its own length. */
        stepMinutes: rollup?.stepMinutes ?? 0,
        /** Its own actualMinutes plus all its steps', at any depth (contract 6). */
        rolledUpActualMinutes: actual.get(q.id) ?? Math.max(0, q.actualMinutes ?? 0),
      };
    }),
  );
  const putOff = (q: { status: string }) => (q.status === 'NOT_TODAY' ? 1 : 0);
  enriched.sort((a, b) => putOff(a) - putOff(b) || b.priorityScore - a.priorityScore);

  return c.json({ success: true, data: enriched });
});

// GET /quests/:id/subquests — the nested sub-quest tree beneath a quest.
// The first tier comes back as nodes, each carrying its own `subQuests` and a
// `rollup` (totals for its whole subtree, its depth, and whether it may take
// another tier). MAX_QUEST_DEPTH tiers in all.
quests.get('/:id/subquests', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  // Ensure ownership.
  const parent = await db.quest.findUnique({ where: { id } });
  if (!parent || parent.userId !== user.id) return c.json(notFound(), 404);
  // The whole forest, so one query covers every tier of descendants.
  const rows = await db.quest.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } });
  return c.json({
    success: true,
    data: { subQuests: buildTree(rows, id), rollup: rollupsByRoot(rows, [id]).get(id) },
  });
});

// GET /quests/parents?for=<id> — what the "Part of" menu offers: open quests
// that can still take a step, in tree order. With `for`, the places that
// quest (and the steps it brings along) would fit.
quests.get('/parents', async (c) => {
  const user = c.get('user');
  const rows = await db.quest.findMany({
    where: { userId: user.id, status: { not: 'COMPLETE' } },
    select: {
      id: true,
      title: true,
      parentQuestId: true,
      status: true,
      estimatedMinutes: true,
      isRecurring: true,
    },
    orderBy: { createdAt: 'asc' },
  });
  // Routines and hour logs are not jobs with steps.
  const choices = parentChoices(rows, (r) => !r.isRecurring && !isOpenEnded(r), c.req.query('for') || undefined);
  return c.json({ success: true, data: choices });
});

// GET /quests/hours — hour logs: quests with no estimate, with what has been
// written against each (all time, this week from Monday, today).
quests.get('/hours', async (c) => {
  const user = c.get('user');
  const tz = tzOf(c, c.req.query('tz'));
  const now = new Date();

  const logs = await db.quest.findMany({
    where: {
      userId: user.id,
      estimatedMinutes: 0,
      isRecurring: false,
      status: { in: ['ACTIVE', 'NOT_TODAY', 'RESCUE'] },
    },
    orderBy: { createdAt: 'asc' },
  });
  const ids = logs.map((q) => q.id);
  const written = { userId: user.id, kind: { in: [HOURS_KIND, FOCUS_KIND] }, subjectId: { in: ids } };
  const [thisWeek, last] = await Promise.all([
    db.activityEntry.findMany({
      // Midnight today can fall before Monday's start in no timezone, so the
      // week's rows are enough for both numbers.
      where: { ...written, at: { gte: weekStart(now, tz) } },
      select: { subjectId: true, at: true, data: true },
    }),
    db.activityEntry.groupBy({ by: ['subjectId'], where: written, _max: { at: true } }),
  ]);
  const lastAt = new Map(last.map((g) => [g.subjectId, g._max.at]));

  const data = logs.map((q) => {
    const totals = hourTotals(
      thisWeek.filter((e) => e.subjectId === q.id).map((e) => ({ at: e.at, minutes: minutesOf(e.data) })),
      now,
      tz,
    );
    return {
      ...q,
      loggedMinutes: q.actualMinutes ?? 0,
      todayMinutes: totals.todayMinutes,
      weekMinutes: totals.weekMinutes,
      lastLoggedAt: lastAt.get(q.id) ?? null,
    };
  });
  return c.json({ success: true, data });
});

// GET /quests/:id/hours — what has been written against one quest, newest
// first: entries made by hand and sessions left by the focus timer.
quests.get('/:id/hours', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const quest = await db.quest.findUnique({ where: { id } });
  if (!quest || quest.userId !== user.id) return c.json(notFound(), 404);
  const rows = await db.activityEntry.findMany({
    where: { userId: user.id, subjectId: id, kind: { in: [HOURS_KIND, FOCUS_KIND] } },
    orderBy: { at: 'desc' },
    take: 200,
  });
  return c.json({
    success: true,
    data: {
      loggedMinutes: quest.actualMinutes ?? 0,
      // Timer rows from before minutes were kept on the row have nothing to show.
      entries: rows.map(timeEntry).filter((e) => e.minutes > 0),
    },
  });
});

// POST /quests/:id/hours — write down time spent: { minutes, note?, date?, tz?, idempotencyKey? }.
// Works on any quest (it is progress on an ordinary one); on an hour log it
// is the whole of how the quest is used. Sent again with the same key (within
// a day), it answers with the first entry and writes nothing (200, `replayed`).
quests.post('/:id/hours', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const parsed = LogHoursSchema.safeParse(body);
  if (!parsed.success) return c.json(invalid(parsed.error, HOURS_FIELDS), 400);
  const keyed = KeyBody.safeParse(body);
  if (!keyed.success) return c.json(invalid(keyed.error, KEY_FIELDS), 400);
  const quest = await db.quest.findUnique({ where: { id } });
  if (!quest || quest.userId !== user.id) return c.json(notFound(), 404);

  const { minutes, note, date } = parsed.data;
  const key = keyed.data.idempotencyKey;
  const tz = tzOf(c, parsed.data.tz);
  const now = new Date();
  const at = entryInstant(date, tz, now);
  if (!at) return c.json(refused('BAD_DATE', 'Pick today or a day that has already happened.'), 400);

  return withKeyLock(key ? `${user.id}:${id}:${key}` : null, async () => {
    if (key) {
      const first = await earlierSend(user.id, id, HOURS_KIND, key, now);
      if (first) {
        const [q, u] = await Promise.all([
          db.quest.findUnique({ where: { id } }),
          db.user.findUnique({ where: { id: user.id } }),
        ]);
        return c.json({
          success: true,
          data: {
            entry: timeEntry(first),
            loggedMinutes: q?.actualMinutes ?? 0,
            xpAwarded: Number((first.data as { xp?: unknown } | null)?.xp) || 0,
            totalXP: u?.totalXP ?? user.totalXP,
            newStreak: u?.currentStreak ?? user.currentStreak,
            newMultiplier: u?.multiplier ?? user.multiplier,
            replayed: true,
          },
        });
      }
    }
    const result = await logTime(user, quest, {
      minutes,
      note: note || undefined,
      at,
      kind: HOURS_KIND,
      isToday: localDay(at, tz) === localDay(now, tz),
      tz,
      idempotencyKey: key,
    });
    return c.json(
      {
        success: true,
        data: {
          entry: timeEntry(result.entry),
          loggedMinutes: result.quest.actualMinutes ?? 0,
          xpAwarded: result.xpAwarded,
          totalXP: result.totalXP,
          newStreak: result.newStreak,
          newMultiplier: result.newMultiplier,
        },
      },
      201,
    );
  });
});

// DELETE /quests/:id/hours/:entryId — take an entry back (a slip of the
// thumb, the wrong quest). The total and any XP it earned go with it.
quests.delete('/:id/hours/:entryId', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const entry = await db.activityEntry.findUnique({ where: { id: c.req.param('entryId') } });
  if (
    !entry ||
    entry.userId !== user.id ||
    entry.subjectId !== id ||
    (entry.kind !== HOURS_KIND && entry.kind !== FOCUS_KIND)
  ) {
    return c.json(notFound('That time entry is not there any more.'), 404);
  }
  const quest = await db.quest.findUnique({ where: { id } });
  if (!quest || quest.userId !== user.id) return c.json(notFound(), 404);

  const minutes = minutesOf(entry.data);
  const earned = Number((entry.data as { xp?: unknown } | null)?.xp) || 0;
  // Never below zero: XP spent on nothing can still be less than was earned.
  const xpBack = Math.min(earned, user.totalXP);
  const loggedMinutes = Math.max(0, (quest.actualMinutes ?? 0) - minutes);

  const [, , updatedUser] = await db.$transaction([
    db.activityEntry.delete({ where: { id: entry.id } }),
    db.quest.update({ where: { id }, data: { actualMinutes: loggedMinutes } }),
    db.user.update({ where: { id: user.id }, data: { totalXP: { decrement: xpBack } } }),
    ...(xpBack > 0
      ? [db.xPEvent.create({ data: { userId: user.id, questId: id, amount: -xpBack, reason: 'hours_removed' } })]
      : []),
  ]);
  return c.json({ success: true, data: { loggedMinutes, totalXP: updatedUser.totalXP } });
});

// POST /quests/:id/decompose — ask Claude to suggest 3–6 sub-quests.
// Returns suggestions only; the client is responsible for creating the
// approved sub-quests (lets the user edit titles/durations first).
quests.post('/:id/decompose', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const quest = await db.quest.findUnique({ where: { id } });
  if (!quest || quest.userId !== user.id) {
    return c.json(notFound(), 404);
  }

  const prompt = `You are a productivity coach helping break a task into smaller, concrete sub-tasks.

Quest: "${quest.title}"
Estimated total time: ${quest.estimatedMinutes} minutes
Mental load (1-10): ${quest.mentalLoad}
Impact (1-10): ${quest.impact}
${quest.deadline ? `Deadline: ${localDay(quest.deadline, tzOf(c))}` : ''}
${quest.category ? `Category: ${quest.category}` : ''}

Break this into 3 to 6 sub-tasks. Each sub-task should be:
  - Concrete and actionable (start with a verb)
  - Doable in a single sitting (10–60 minutes)
  - Sum to roughly ${quest.estimatedMinutes} minutes total

Respond ONLY with valid JSON, no prose, of this exact shape:
{ "subQuests": [ { "title": "string", "estimatedMinutes": number, "rationale": "string" }, ... ] }`;

  try {
    // Whichever AI this person connected, or the server's own (lib/ai.ts).
    const { text } = await completeFor(user.id, { prompt });
    // Be forgiving: take the JSON out of a code fence, or out of a sentence around it.
    const fenced = text.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
    const raw = fenced.startsWith('{') ? fenced : fenced.slice(fenced.indexOf('{'), fenced.lastIndexOf('}') + 1);
    let parsed: { subQuests?: Array<{ title?: string; estimatedMinutes?: number; rationale?: string }> };
    try {
      parsed = JSON.parse(raw);
    } catch {
      return c.json(
        { success: false, error: { code: 'AI_PARSE_ERROR', message: 'The AI answered in a form the app could not read. Try again.', raw } },
        502,
      );
    }
    const suggestions = (parsed.subQuests ?? [])
      .filter((s) => typeof s.title === 'string' && s.title.length > 0)
      .map((s) => ({
        title: s.title!,
        estimatedMinutes: Math.max(5, Math.min(180, Number(s.estimatedMinutes) || 30)),
        rationale: typeof s.rationale === 'string' ? s.rationale : '',
      }));
    // An answer with no usable step is a failure to say, not an empty list to show.
    if (suggestions.length === 0) {
      return c.json(refused('AI_EMPTY', 'The AI did not suggest any steps. Try again, or add the steps yourself.'), 502);
    }

    return c.json({ success: true, data: { suggestions } });
  } catch (e: unknown) {
    const { body, status } = aiFailure(e);
    return c.json(body, status);
  }
});

// GET /quests/:id/xp-events — XP history for a quest
quests.get('/:id/xp-events', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const events = await db.xPEvent.findMany({
    where: { questId: id, userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return c.json({ success: true, data: events });
});

// GET /quests/rescue — open quests past their deadline (Stragglers). A read
// changes nothing: it used to write RESCUE onto each of them, which took them
// off every other list (QT2). Each comes with the status to show: RESCUE, or
// NOT_TODAY for one that is late and also put off until tomorrow.
quests.get('/rescue', async (c) => {
  const user = c.get('user');
  const now = new Date();
  const overdue = await db.quest.findMany({
    where: {
      userId: user.id,
      status: { in: [...OPEN_STATUSES] },
      deadline: { lt: now },
      isRecurring: false,
    },
    orderBy: { deadline: 'asc' },
  });
  return c.json({
    success: true,
    data: overdue.map((q) => ({ ...q, status: shownStatus(q, now.getTime()) })),
  });
});

// POST /quests/:id/extend-deadline — bump a quest's deadline forward by N days
quests.post('/:id/extend-deadline', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const days = Math.max(1, Math.min(60, Number(body?.days) || 1));

  const quest = await db.quest.findUnique({ where: { id } });
  if (!quest || quest.userId !== user.id) {
    return c.json(notFound(), 404);
  }
  if (quest.status === 'COMPLETE') {
    return c.json(refused('ALREADY_COMPLETE', 'That quest is finished, so its deadline cannot move.'), 409);
  }
  // A late quest counts from the end of the member's today, so "3 days" puts
  // it 3 days ahead, not 3 days after a deadline already long gone (QT12).
  const now = Date.now();
  const today = memberDay(now, tzOf(c, body?.tz), getUserConfig(user).workingHours);
  const newDeadline = pushedDeadline(quest.deadline, days, now, today.end);
  const updated = await db.quest.update({
    where: { id },
    // A put-off quest stays put off; a stored straggler is just a quest again.
    data: { deadline: newDeadline, ...(quest.status === 'RESCUE' ? { status: 'ACTIVE' as const } : {}) },
  });
  void logActivity(user.id, 'quest.extended', `Pushed the deadline of quest "${quest.title}" back ${days} day${days === 1 ? '' : 's'}`, { subjectId: id });
  return c.json({ success: true, data: updated });
});

// GET /quests/recurring — every open routine with today's state: `doneToday`,
// and `status` (NOT_TODAY when put off with "Not today", ACTIVE otherwise).
// A put-off routine used to be left out, so it vanished until tomorrow.
quests.get('/recurring', async (c) => {
  const user = c.get('user');
  const { workingHours } = getUserConfig(user);
  // "Not today" ends at the member's midnight here too, not only when GET /quests runs first.
  await reviveDeferred(user.id, tzHint(c, c.req.query('tz')), Date.now(), workingHours);
  const recurring = await db.quest.findMany({
    where: { userId: user.id, isRecurring: true, status: { in: [...OPEN_STATUSES] } },
    orderBy: { preferredHour: 'asc' },
  });
  // Done today = ticked within the member's own day (see lib/memberDay.ts).
  const completedSet = await roundsDoneToday(user.id, memberDay(Date.now(), tzOf(c, c.req.query('tz')), workingHours));
  const data = recurring.map((q) => ({ ...q, status: routineStatus(q), doneToday: completedSet.has(q.id) }));
  return c.json({ success: true, data });
});

// GET /quests/completed — completed quests for weekly chart + history
quests.get('/completed', async (c) => {
  const user = c.get('user');
  const completed = await db.quest.findMany({
    where: { userId: user.id, status: 'COMPLETE' },
    orderBy: { completedAt: 'desc' },
    take: 200,
  });
  // Round 5B (decision 4): a finished row shows its steps' minutes too, as
  // GET /quests does. Additive: older clients ignore the field.
  const actual = rolledUpActualMinutes(await questTreeRowsWithActual(user.id), completed.map((q) => q.id));
  return c.json({
    success: true,
    data: completed.map((q) => ({ ...q, rolledUpActualMinutes: actual.get(q.id) ?? Math.max(0, q.actualMinutes ?? 0) })),
  });
});

// POST /quests — quick-add (title only required)
quests.post('/', async (c) => {
  const body = await c.req.json().catch(() => undefined);
  const parsed = CreateQuestSchema.safeParse(body);
  if (!parsed.success) return c.json(invalid(parsed.error), 400);

  const user = c.get('user');
  const { clerkId: _, deadline, openEnded, repeat, ...fields } = parsed.data;

  if (openEnded) {
    // An hour log stands alone: it has no finish to break into steps, and a
    // routine is ticked, not timed.
    if (fields.parentQuestId || fields.isRecurring) {
      return c.json(refused('BAD_HOUR_LOG', 'An hour log cannot be a step or a routine.'), 400);
    }
    fields.estimatedMinutes = 0;
  }

  // Nesting is checked here, not in the UI: the REST API and the MCP
  // connector create quests too, and a chain deeper than the cap would be
  // unreachable from the screens that are meant to edit it.
  if (fields.parentQuestId && fields.isRecurring) {
    return c.json(refused('BAD_ROUTINE', routineProblem({ hasSteps: false, isStep: true })!), 400);
  }
  if (fields.parentQuestId) {
    const parent = await db.quest.findUnique({ where: { id: fields.parentQuestId } });
    // Not the user's quest, or not a quest at all: the same answer either
    // way, so a stray id can't be used to probe for someone else's.
    if (!parent || parent.userId !== user.id) return c.json(notFound('That parent quest could not be found.'), 404);
    if (parent.isRecurring || isOpenEnded(parent)) {
      return c.json(refused('BAD_PARENT', PARENT_PROBLEM), 400);
    }
    const rows = await questTreeRows(user.id);
    if (depthOf(parent.id, new Map(rows.map((r) => [r.id, r]))) >= MAX_QUEST_DEPTH) {
      return c.json(
        refused(
          'MAX_DEPTH',
          `Sub-quests go ${MAX_QUEST_DEPTH} tiers deep. This one is already at the bottom — add the step beside it instead.`,
        ),
        400,
      );
    }
  }

  const quest = await db.quest.create({
    data: {
      userId: user.id,
      ...fields,
      ...repeatColumn(repeat, !!fields.isRecurring),
      deadline: deadline ? new Date(deadline) : null,
      status: 'ACTIVE',
    },
  });

  void logActivity(
    user.id,
    'quest.created',
    isOpenEnded(quest) ? `Started an hour log: "${quest.title}"` : `Added quest "${quest.title}" (${quest.estimatedMinutes} min)`,
    { subjectId: quest.id },
  );
  return c.json({ success: true, data: quest }, 201);
});

// POST /quests/import — create many quests from parsed lines
quests.post('/import', async (c) => {
  const user = c.get('user');
  const parsed = ImportQuestsSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json(refused('VALIDATION_ERROR', validationMessage(parsed.error, IMPORT_FIELDS, IMPORT_LINE_FIELDS)), 400);
  }

  const rows = parsed.data.quests.map((q) => {
    const isRecurring = q.isRecurring ?? (q.repeat !== undefined && q.repeat !== null);
    return {
      userId: user.id,
      title: q.title,
      estimatedMinutes: q.estimatedMinutes ?? 30,
      deadline: q.deadline ? new Date(q.deadline) : null,
      ...(q.priorityTier ? { priorityTier: q.priorityTier } : {}),
      tags: q.tags ?? [],
      ...(isRecurring ? { isRecurring: true } : {}),
      ...(q.oneSitting ? { oneSitting: true } : {}),
      ...repeatColumn(q.repeat, isRecurring),
      status: 'ACTIVE' as const,
    };
  });

  const created = await db.$transaction(rows.map((data) => db.quest.create({ data })));

  void logActivity(
    user.id,
    'quest.imported',
    `Imported ${created.length} quest${created.length === 1 ? '' : 's'}: ` +
      created.slice(0, 5).map((q) => `"${q.title}"`).join(', ') +
      (created.length > 5 ? `, and ${created.length - 5} more` : ''),
  );
  return c.json({ success: true, data: { created: created.length, quests: created } }, 201);
});

// PATCH /quests/:id — edit quest fields
quests.patch('/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const existing = await db.quest.findUnique({ where: { id } });
  if (!existing || existing.userId !== user.id) {
    return c.json(notFound(), 404);
  }
  const body = await c.req.json().catch(() => undefined);
  const parsed = UpdateQuestSchema.safeParse(body);
  if (!parsed.success) return c.json(invalid(parsed.error), 400);

  const { deadline, openEnded, repeat, ...rest } = parsed.data;

  // Every rule about kind and place is judged on the quest as it will be
  // after this edit: the new parent, the new kind. The editor can turn a step
  // into a main quest and an hour log in one save; judged against the stored
  // parent, that was refused (lib/questRules.ts kindProblem).
  const rows = await questTreeRows(user.id);
  const nextParentId = rest.parentQuestId !== undefined ? rest.parentQuestId : existing.parentQuestId;
  let newParent: Quest | null = null;
  if (rest.parentQuestId) {
    newParent = await db.quest.findUnique({ where: { id: rest.parentQuestId } });
    if (!newParent || newParent.userId !== user.id) return c.json(notFound('That parent quest could not be found.'), 404);
  }
  const isLog = openEnded ?? isOpenEnded(existing);
  const problem = kindProblem({
    isLog,
    isRoutine: rest.isRecurring ?? existing.isRecurring,
    wasRoutine: existing.isRecurring,
    isStep: nextParentId !== null,
    moves: rest.parentQuestId !== undefined && rest.parentQuestId !== existing.parentQuestId,
    hasSteps: parentIds(rows).has(id),
    newParent: newParent ? { isRecurring: newParent.isRecurring, isLog: isOpenEnded(newParent) } : null,
  });
  if (problem) return c.json(refused(problem.code, problem.message), 400);

  // Filing a quest under another is the same rule as creating it there, plus
  // two more: not under itself or its own steps, and its steps come with it.
  if (newParent) {
    const move = moveProblem(rows, id, newParent.id);
    if (move) return c.json(refused(move === 'TOO_DEEP' ? 'MAX_DEPTH' : 'BAD_PARENT', MOVE_MESSAGE[move]), 400);
  }

  // An hour log keeps having no estimate unless it is deliberately turned
  // back into a quest: the editor sends an estimate with every save, and one
  // of those must not quietly put a log into the plan.
  if (isLog) rest.estimatedMinutes = 0;
  else if (isOpenEnded(existing)) rest.estimatedMinutes = rest.estimatedMinutes ?? 30;

  // A new deadline in the future (or none) makes a stored straggler a plain
  // quest again; left RESCUE it used to fall off every list (QT3).
  const newDeadline = deadline === undefined ? undefined : deadline ? new Date(deadline) : null;
  const status = statusAfterDeadlineEdit(existing.status, newDeadline, Date.now());
  const quest = await db.quest.update({
    where: { id },
    data: {
      ...rest,
      // A routine keeps its rule unless one is sent; a quest that stops being a routine loses it.
      ...(repeat !== undefined || rest.isRecurring === false ? repeatColumn(repeat, rest.isRecurring ?? existing.isRecurring) : {}),
      ...(newDeadline !== undefined ? { deadline: newDeadline } : {}),
      ...(status ? { status } : {}),
    },
  });

  return c.json({ success: true, data: quest });
});

const ALREADY_DONE_TODAY = {
  success: false,
  error: { code: 'ALREADY_DONE_TODAY', message: 'This routine is already done for today.' },
} as const;

/** A unique-constraint clash: here, a second tick of the same round racing the first. */
function isUniqueClash(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

/** A strict write found nothing to change: here, a second Undo racing the first. */
function isGone(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025';
}

/** The trophies part of a completion's receipt: which unlocked, their XP, and their bonus XP events. */
async function unlockReceipt(
  userId: string,
  unlocked: Array<{ id: string; slug: string; xpReward: number }>,
): Promise<Pick<CompletionReceipt, 'unlocked' | 'achievementEventIds'>> {
  if (unlocked.length === 0) return { unlocked: [], achievementEventIds: [] };
  // A trophy unlocks once per member, so its bonus event is the one with its reason.
  const events = await db.xPEvent.findMany({
    where: { userId, reason: { in: unlocked.map((a) => `achievement:${a.slug}`) } },
    select: { id: true },
  });
  return {
    unlocked: unlocked.map((a) => ({ slug: a.slug, achievementId: a.id, xpReward: a.xpReward })),
    achievementEventIds: events.map((e) => e.id),
  };
}

const UNDO_MESSAGE: Record<UndoRefusal, string> = {
  NOT_COMPLETE: 'There is no completion to take back.',
  TOO_LATE: 'This was finished on an earlier day, so it stands.',
  SUPERSEDED: 'Too much has happened since to take this back safely, so this completion stands.',
};

/**
 * Everything after a completion that its undo has to account for: the XP
 * event before it (where the streak replay starts), its trophies' events by
 * slug, and each later completion whose receipt still stands, with the trophy
 * context it would have had without this one. Approximate where the trophy
 * evaluator itself is (lib/evalAndUnlock.ts): spins, overdue and account age
 * are read as they are now.
 */
async function laterHistory(
  user: User,
  quest: Quest,
  kind: 'quest' | 'round',
  receipt: CompletionReceipt,
  receiptEvent: { id: string; createdAt: Date },
  eventsSince: Array<{ id: string; createdAt: Date }>,
  tz: number,
) {
  const own = [receipt.xpEventId, ...receipt.achievementEventIds];
  const [before, trophyEvents] = await Promise.all([
    db.xPEvent.findFirst({
      where: { userId: user.id, createdAt: { lt: receiptEvent.createdAt }, id: { notIn: own } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    }),
    db.xPEvent.findMany({
      where: { userId: user.id, id: { in: receipt.achievementEventIds } },
      select: { id: true, reason: true },
    }),
  ]);
  const achievementEventSlugs = Object.fromEntries(
    trophyEvents.filter((e) => e.reason.startsWith('achievement:')).map((e) => [e.id, e.reason.slice('achievement:'.length)]),
  );

  const ownSet = new Set(own);
  const liveLater = new Set(eventsSince.filter((e) => !ownSet.has(e.id)).map((e) => e.id));
  const none = { lastBefore: before?.createdAt ?? null, achievementEventSlugs, later: [], laterEntries: [], entriesCapped: false };
  if (liveLater.size === 0) return none;

  const ENTRIES_CAP = 100;
  const entries = await db.activityEntry.findMany({
    where: {
      userId: user.id,
      kind: { in: ['quest.completed', 'quest.daily'] },
      at: { gte: new Date(receiptEvent.createdAt.getTime() - 60_000) },
    },
    orderBy: { at: 'asc' },
    take: ENTRIES_CAP,
  });
  // A whole day can hold more completions than one read: then a later
  // receipt might be missed and its "before" left wrong, so the undo is
  // refused (SUPERSEDED) rather than guessed.
  const entriesCapped = entries.length >= ENTRIES_CAP;
  const laterEntries = entries
    .map((e) => ({ id: e.id, data: e.data, receipt: readReceipt(e.data) }))
    .filter((e): e is { id: string; data: Prisma.JsonValue; receipt: CompletionReceipt } =>
      e.receipt !== null && liveLater.has(e.receipt.xpEventId),
    );
  if (laterEntries.length === 0) return { ...none, entriesCapped };

  const subjectOf = new Map(entries.map((e) => [e.id, e.subjectId]));
  const now = Date.now();
  const [laterQuests, completed, completeCount, lateOpen, fresh] = await Promise.all([
    db.quest.findMany({
      where: { userId: user.id, id: { in: laterEntries.map((e) => subjectOf.get(e.id)).filter((x): x is string => !!x) } },
      select: { id: true, mentalLoad: true, estimatedMinutes: true, actualMinutes: true, deadline: true },
    }),
    db.quest.findMany({
      where: { userId: user.id, status: 'COMPLETE', completedAt: { not: null } },
      orderBy: { completedAt: 'desc' },
      take: 40,
      select: { id: true, completedAt: true, estimatedMinutes: true, actualMinutes: true },
    }),
    db.quest.count({ where: { userId: user.id, status: 'COMPLETE' } }),
    db.quest.count({
      where: { userId: user.id, status: { in: [...CURRENT_STATUSES] }, deadline: { lt: new Date(now) }, isRecurring: false },
    }),
    db.user.findUnique({ where: { id: user.id }, select: { spinCount: true, createdAt: true } }),
  ]);
  const byId = new Map(laterQuests.map((q) => [q.id, q]));
  // Without this completion: the quest it reopens is not complete, and is late again if its deadline has passed.
  const undone = kind === 'quest' ? quest.id : null;
  const othersDone = completed.filter((q) => q.id !== undone);
  const overdue = lateOpen + (kind === 'quest' && quest.deadline && quest.deadline.getTime() < now ? 1 : 0);
  const accountDays = fresh ? Math.floor((now - fresh.createdAt.getTime()) / 86_400_000) : 0;
  const allTrophyXP = receipt.unlocked.reduce((sum, u) => sum + u.xpReward, 0);

  const later = laterEntries.map((e) => {
    const r = e.receipt;
    const at = new Date(r.at);
    const q = byId.get(subjectOf.get(e.id) ?? '');
    const doneBy = othersDone.filter((d) => d.completedAt!.getTime() <= at.getTime());
    const doneAfter = othersDone.length - doneBy.length;
    const context: Omit<AchievementContext, 'currentStreak'> = {
      completedQuest: {
        id: q?.id ?? '',
        mentalLoad: q?.mentalLoad ?? 0,
        estimatedMinutes: q?.estimatedMinutes ?? 0,
        actualMinutes: r.kind === 'quest' ? q?.actualMinutes ?? null : null,
        completedAt: at,
        status:
          r.kind === 'round'
            ? 'COMPLETE'
            : r.priorStatus === 'RESCUE' || (q?.deadline && q.deadline.getTime() < at.getTime())
              ? 'RESCUE'
              : r.priorStatus,
      },
      recentCompletions: doneBy.slice(0, 10).map((d) => ({
        completedAt: d.completedAt!,
        estimatedMinutes: d.estimatedMinutes,
        actualMinutes: d.actualMinutes,
      })),
      remainingRescueCount: overdue,
      spinWheelUses: fresh?.spinCount ?? 0,
      hasOverdueQuests: overdue > 0,
      daysWithZeroOverdue: overdue === 0 ? Math.min(7, accountDays) : 0,
      totalXP: Math.max(0, user.totalXP - receipt.xp - allTrophyXP),
      totalCompleted: Math.max(0, completeCount - (undone ? 1 : 0) - doneAfter),
      tzOffsetMin: tz,
    };
    return { entryId: e.id, receipt: r, context };
  });
  return { lastBefore: before?.createdAt ?? null, achievementEventSlugs, later, laterEntries, entriesCapped };
}

/**
 * Take back today's completion of `quest` (a plain quest or a round): gather
 * what lib/undoCompletion.ts needs, let it decide, then reverse it in one
 * transaction. Time logged on the quest is real time spent and stays.
 */
async function undoCompletion(user: User, quest: Quest, kind: 'quest' | 'round', tz: number) {
  const now = Date.now();
  const entries = await db.activityEntry.findMany({
    where: { userId: user.id, subjectId: quest.id, kind: kind === 'quest' ? 'quest.completed' : 'quest.daily' },
    orderBy: { at: 'desc' },
    take: 1,
  });
  const entry = entries[0] ?? null;
  const receipt = entry ? readReceipt(entry.data) : null;
  const receiptEvent = receipt
    ? await db.xPEvent.findFirst({
        where: { id: receipt.xpEventId, userId: user.id },
        select: { id: true, amount: true, createdAt: true },
      })
    : null;

  let tick: { id: string; createdAt: Date; xpAwarded: number; isToday: boolean } | null = null;
  if (kind === 'round') {
    const last = await db.recurringCompletion.findFirst({
      where: { questId: quest.id, userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true, xpAwarded: true },
    });
    tick = last
      ? { ...last, isToday: withinDay(last.createdAt, memberDay(now, tz, getUserConfig(user).workingHours)) }
      : null;
  }

  // Without a live receipt: the completion's own event, by quest and reason, from about when it happened.
  const completedAt = kind === 'quest' ? quest.completedAt : tick?.createdAt ?? null;
  const fallbackEvent =
    !receiptEvent && completedAt
      ? await db.xPEvent.findFirst({
          where: {
            userId: user.id,
            questId: quest.id,
            reason: kind === 'quest' ? 'quest_complete' : 'recurring_complete',
            createdAt: { gte: new Date(completedAt.getTime() - 60_000) },
          },
          orderBy: { createdAt: 'desc' },
          select: { id: true, amount: true, createdAt: true },
        })
      : null;

  const EVENTS_CAP = 200;
  const eventsSince = receiptEvent
    ? await db.xPEvent.findMany({
        where: { userId: user.id, createdAt: { gte: receiptEvent.createdAt } },
        orderBy: { createdAt: 'asc' },
        select: { id: true, createdAt: true, reason: true },
        take: EVENTS_CAP,
      })
    : [];
  // What a completion since this one needs for the undo to take back only
  // this one (WD4): see lib/undoCompletion.ts.
  const history = receipt && receiptEvent ? await laterHistory(user, quest, kind, receipt, receiptEvent, eventsSince, tz) : null;

  const { entriesCapped, ...historyInput } = history ?? { entriesCapped: false };
  const decision = planUndo({
    kind,
    now,
    totalXP: user.totalXP,
    quest: { status: quest.status, completedAt: quest.completedAt, deadline: quest.deadline },
    tick,
    receipt,
    receiptEvent,
    fallbackEvent,
    eventsSince,
    eventsCapped: eventsSince.length >= EVENTS_CAP || entriesCapped,
    // Also what "today" means for the undo: the member's own day (lib/undoCompletion.ts).
    clock: { tzOffsetMin: tz, workingHours: getUserConfig(user).workingHours },
    ...historyInput,
  });
  if (!decision.ok) return decision;
  const plan: UndoPlan = decision.plan;
  const laterData = new Map((history?.laterEntries ?? []).map((e) => [e.id, e.data]));

  const byStatus = new Map<QuestStatusName, string[]>();
  for (const s of plan.reopenSteps) byStatus.set(s.status, [...(byStatus.get(s.status) ?? []), s.id]);

  const relockedSlugs = plan.relock.map((r) => r.slug);
  try {
    const results = await db.$transaction([
      // Strict where-clauses: a second Undo racing this one finds nothing and rolls back.
      kind === 'quest'
        ? db.quest.update({
            where: { id: quest.id, status: 'COMPLETE' },
            data: { status: plan.questStatus ?? 'ACTIVE', completedAt: null },
          })
        : db.quest.findUniqueOrThrow({ where: { id: quest.id } }),
      ...(plan.deleteTickId ? [db.recurringCompletion.delete({ where: { id: plan.deleteTickId } })] : []),
      ...(plan.restoreStale
        ? [
            db.recurringCompletion.create({
              data: { questId: quest.id, userId: user.id, ...plan.restoreStale },
            }),
          ]
        : []),
      // Only the steps this completion closed; steps ticked by hand stay complete.
      ...[...byStatus].map(([status, ids]) =>
        db.quest.updateMany({
          where: { id: { in: ids }, userId: user.id, status: 'COMPLETE' },
          data: { status, completedAt: null },
        }),
      ),
      ...(plan.ownEventId ? [db.xPEvent.delete({ where: { id: plan.ownEventId } })] : []),
      db.xPEvent.deleteMany({ where: { id: { in: plan.achievementEventIds }, userId: user.id } }),
      db.userAchievement.deleteMany({
        where: { userId: user.id, achievementId: { in: plan.relock.map((r) => r.achievementId) } },
      }),
      // Later receipts get the "before" (and any trophy) that is true without this completion.
      ...plan.rewriteReceipts.map((w) =>
        db.activityEntry.update({
          where: { id: w.entryId },
          data: {
            data: {
              ...((laterData.get(w.entryId) as Record<string, unknown> | null) ?? {}),
              receipt: w.receipt,
            } as unknown as Prisma.InputJsonValue,
          },
        }),
      ),
      db.activityEntry.create({
        data: {
          userId: user.id,
          kind: 'quest.uncompleted',
          line: `Took back the completion of "${quest.title}"`.slice(0, 500),
          subjectId: quest.id,
          data: {
            receiptId: plan.partial ? null : entry?.id ?? null,
            xpBack: plan.xpBack,
            relocked: relockedSlugs,
            ...(plan.partial ? { partial: true } : {}),
          },
        },
      }),
      db.user.update({
        where: { id: user.id },
        data: {
          totalXP: { decrement: plan.xpBack },
          ...(plan.streak ?? {}),
        },
      }),
    ]);
    const updatedQuest = results[0] as Quest;
    const updatedUser = results[results.length - 1] as User;
    return {
      ok: true as const,
      data: {
        quest: updatedQuest,
        totalXP: updatedUser.totalXP,
        currentStreak: updatedUser.currentStreak,
        multiplier: updatedUser.multiplier,
        relockedAchievements: relockedSlugs,
        ...(plan.partial ? { partial: true as const } : {}),
      },
    };
  } catch (err) {
    if (isGone(err)) return { ok: false as const, code: 'NOT_COMPLETE' as const };
    throw err;
  }
}

async function undoRoute(c: Context, kind: 'quest' | 'round') {
  const user = c.get('user');
  const quest = await db.quest.findUnique({ where: { id: c.req.param('id') } });
  if (!quest || quest.userId !== user.id) return c.json(notFound(), 404);
  if (kind === 'quest' && quest.isRecurring) {
    return c.json(refused('IS_RECURRING', 'This quest is a routine: take back today\'s tick on the routine instead.'), 400);
  }
  if (kind === 'round' && !quest.isRecurring) {
    return c.json(refused('NOT_RECURRING', 'This quest is not a routine, so there is no tick for today to take back.'), 400);
  }
  // The member row as it is now, not as the auth middleware read it.
  const fresh = await db.user.findUnique({ where: { id: user.id } });
  if (!fresh) return c.json(notFound(NO_ACCOUNT), 404);
  const result = await undoCompletion(fresh, quest, kind, tzOf(c, c.req.query('tz')));
  if (!result.ok) return c.json(refused(result.code, UNDO_MESSAGE[result.code]), 409);
  return c.json({ success: true, data: result.data });
}

// POST /quests/:id/uncomplete — take back a mistaken tick, any time on the member's day it was made
quests.post('/:id/uncomplete', (c) => undoRoute(c, 'quest'));

// POST /quests/:id/uncomplete-daily — take back today's tick of a round
quests.post('/:id/uncomplete-daily', (c) => undoRoute(c, 'round'));

/** What a completion paid on top of the quest's own XP, for its log line: ", 40 of it a bounty". */
function extrasLine(bounty: number, call: CallResult | null): string {
  return (bounty ? `, ${bounty} of it a bounty` : '') + (call ? `, called ${call.called} min and took ${call.actual}` : '');
}

// POST /quests/:id/complete — complete a quest, award XP, update streak
quests.post('/:id/complete', async (c) => {
  const questId = c.req.param('id');

  const quest = await db.quest.findUnique({ where: { id: questId } });
  // Someone else's quest is "not found", never completed on their behalf.
  if (!quest || quest.userId !== c.get('user').id) {
    return c.json(notFound(), 404);
  }
  if (quest.status === 'COMPLETE') {
    return c.json(refused('ALREADY_COMPLETE', 'That quest is already finished.'), 409);
  }
  // A round is ticked for today (complete-daily) and comes back tomorrow.
  // Completed here it would be closed for good, which nobody means by a tick.
  if (quest.isRecurring) {
    return c.json(
      refused('IS_RECURRING', 'This quest is a routine: tick it for today instead of finishing it.'),
      400,
    );
  }

  const user = await db.user.findUnique({ where: { id: quest.userId } });
  if (!user) {
    return c.json(notFound(NO_ACCOUNT), 404);
  }

  // The member's clock: their offset, and their day (see lib/memberDay.ts).
  const tz = tzOf(c, c.req.query('tz'));
  const { workingHours } = getUserConfig(user);

  // Fetch today's check-in for energy + available time
  const checkIn = await todaysCheckIn(user.id, memberDay(Date.now(), tz, workingHours));

  const availableMinutes = checkIn?.availableMinutes ?? 480;
  const energyLevel = checkIn?.energyLevel ?? 3;

  // Priority score → time pressure for XP calc
  const daysUntilDue = quest.deadline
    ? Math.ceil((quest.deadline.getTime() - Date.now()) / 86_400_000)
    : null;
  const { timePressure } = computePriorityScore({
    daysUntilDue,
    estimatedMinutes: quest.estimatedMinutes,
    availableMinutes,
    mentalLoad: quest.mentalLoad,
    impact: quest.impact,
    energyLevel,
  });

  // Streak update
  const lastActivity = await db.xPEvent.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  });

  const streakResult = updateStreak({
    currentStreak: user.currentStreak,
    lastActivityDate: lastActivity?.createdAt ?? null,
    today: new Date(),
    completedQuestToday: true,
    tzOffsetMin: tz,
    workingHours,
  });

  // Sub-quests count towards the parent, so completing the parent must not
  // pay for them twice: a quest with steps bills only the minutes nobody has
  // claimed yet. Tick every step first and the capstone still pays the
  // 5-minute floor, so finishing a broken-down quest is never worth nothing.
  // (An hour log has no estimate and was paid as its time was written down.)
  const treeRows = await questTreeRows(user.id);
  const stillOpen = new Set(treeRows.filter((r) => r.status !== 'COMPLETE').map((r) => r.id));
  const openDescendantIds = descendantIds(treeRows, questId).filter((id) => stillOpen.has(id));
  const rollup = rollupsByRoot(treeRows, [questId]).get(questId);
  const billableMinutes = rollup?.childCount
    ? Math.max(5, rollup.estimatedMinutes - rollup.doneMinutes)
    : quest.estimatedMinutes;

  // XP calculation. A bounty and a time call that landed are part of the same
  // award and the same event, so an Undo takes all of it back.
  const call = callFrom(await c.req.json().catch(() => null));
  const [bounty, journeyFrom] = await Promise.all([
    bountyFor(user.id, questId, memberDay(Date.now(), tz, workingHours)),
    journeyStart(user.id),
  ]);
  const { xp: questXP } = computeXP({
    estimatedMinutes: billableMinutes,
    mentalLoad: quest.mentalLoad,
    timePressure,
    streakMultiplier: streakResult.newMultiplier,
  });
  const xp = questXP + bounty + (call?.xp ?? 0);

  // Persist everything in one transaction
  const [updatedQuest, closedSteps, xpEvent, updatedUser] = await db.$transaction([
    db.quest.update({
      where: { id: questId },
      data: { status: 'COMPLETE', completedAt: new Date() },
    }),
    // Open steps close with their parent. Left ACTIVE they would be invisible
    // (the lists only show main quests) yet still planned into the day.
    db.quest.updateMany({
      where: { id: { in: openDescendantIds } },
      data: { status: 'COMPLETE', completedAt: new Date() },
    }),
    db.xPEvent.create({
      data: { userId: user.id, questId, amount: xp, reason: 'quest_complete' },
    }),
    db.user.update({
      where: { id: user.id },
      data: {
        totalXP: { increment: xp },
        currentStreak: streakResult.newStreak,
        multiplier: streakResult.newMultiplier,
      },
    }),
  ]);

  // Achievement evaluation runs AFTER the completion transaction so that
  // the freshly-completed quest is visible to the evaluator's recent-history
  // queries. Bonus XP from unlocks is folded into `totalXP` here.
  const newlyUnlocked = await evalAndUnlockAchievements({
    id: updatedQuest.id,
    userId: user.id,
    mentalLoad: updatedQuest.mentalLoad,
    estimatedMinutes: updatedQuest.estimatedMinutes,
    actualMinutes: updatedQuest.actualMinutes,
    completedAt: updatedQuest.completedAt ?? new Date(),
    // Rescue Ranger reads RESCUE as "it was late": worked out from the deadline now that late is not stored.
    status: isLate(quest, Date.now()) ? 'RESCUE' : quest.status,
    tzOffsetMin: tz,
  });
  const bonusXP = newlyUnlocked.reduce((s, a) => s + a.xpReward, 0);
  const finalTotalXP = updatedUser.totalXP + bonusXP;
  const openStatus = new Map(treeRows.map((r) => [r.id, r.status]));
  // Awaited, unlike most log lines: it carries the receipt an Undo (seconds
  // from now) reverses this completion by. See lib/undoCompletion.ts.
  const receipt: CompletionReceipt = {
    v: 1,
    kind: 'quest',
    at: (updatedQuest.completedAt ?? new Date()).toISOString(),
    priorStatus: quest.status,
    priorStreak: user.currentStreak,
    priorMultiplier: user.multiplier,
    xpEventId: xpEvent.id,
    xp,
    closedSteps: openDescendantIds.map((id) => ({ id, status: (openStatus.get(id) ?? 'ACTIVE') as QuestStatusName })),
    ...(await unlockReceipt(user.id, newlyUnlocked)),
  };
  await logActivity(
    user.id,
    'quest.completed',
    `Completed quest "${updatedQuest.title}"` +
      (updatedQuest.actualMinutes ? ` in ${updatedQuest.actualMinutes} min` : '') +
      ` (+${xp} XP${extrasLine(bounty, call)}${streakResult.newStreak ? `, streak ${streakResult.newStreak}` : ''})` +
      (closedSteps.count ? `, closing ${closedSteps.count} open sub-quest${closedSteps.count === 1 ? '' : 's'} with it` : '') +
      (newlyUnlocked.length ? `. Unlocked ${newlyUnlocked.map((a) => a.title).join(', ')}` : ''),
    {
      subjectId: updatedQuest.id,
      data: { xp, estimatedMinutes: updatedQuest.estimatedMinutes, actualMinutes: updatedQuest.actualMinutes, bounty, ...(call ? { call: { ...call } } : {}), receipt },
    },
  );

  return c.json({
    success: true,
    data: {
      quest: updatedQuest,
      xpAwarded: xp,
      /** Open sub-quests closed out by this completion, if any. */
      closedSubQuests: closedSteps.count,
      streakEvent: streakResult.event,
      newStreak: streakResult.newStreak,
      newMultiplier: streakResult.newMultiplier,
      totalXP: finalTotalXP,
      /** Part of xpAwarded: today's bounty, when this was the quest picked for it. */
      bounty,
      /** How the member's time call went, when they made one. Its XP is part of xpAwarded. */
      call,
      /** Stations of the journey this XP reached (lib/journey.ts). */
      arrived: await arrivals(user.id, journeyFrom, xp),
      newlyUnlocked: newlyUnlocked.map((a) => ({
        slug: a.slug,
        title: a.title,
        icon: a.icon,
        description: a.description,
        xpReward: a.xpReward,
      })),
    },
  });
});

// POST /quests/spin-wheel — pick a random active quest, weighted by priority score.
// Increments the user's spinCount (drives Chaos Agent achievement).
quests.post('/spin-wheel', async (c) => {
  const user = c.get('user');
  const tz = tzOf(c, c.req.query('tz'));

  const checkIn = await todaysCheckIn(user.id, memberDay(Date.now(), tz, getUserConfig(user).workingHours));
  const availableMinutes = checkIn?.availableMinutes ?? 480;
  const energyLevel = checkIn?.energyLevel ?? 3;

  const active = await db.quest.findMany({
    // Late quests are fair game; put-off ones are not (the member said not today).
    where: {
      userId: user.id,
      status: { in: [...CURRENT_STATUSES] },
      isRecurring: false,
      parentQuestId: null,
      estimatedMinutes: { gt: 0 },
    },
  });

  if (active.length === 0) {
    return c.json(
      refused('NO_QUESTS', 'There are no quests to pick from right now. Add one first.'),
      400,
    );
  }

  // Weight by priority score: clamp+exponentiate so high-priority quests
  // dominate but everything stays reachable.
  const weighted = await Promise.all(
    active.map(async (q) => {
      const enriched = await enrichWithScore(q, availableMinutes, energyLevel);
      // Ensure non-negative weights even if score is 0.
      const weight = Math.max(0.1, (enriched.priorityScore ?? 0) ** 1.5 + 0.5);
      return { quest: q, weight };
    }),
  );

  const total = weighted.reduce((s, w) => s + w.weight, 0);
  let roll = Math.random() * total;
  let picked = weighted[0]!.quest;
  for (const w of weighted) {
    roll -= w.weight;
    if (roll <= 0) {
      picked = w.quest;
      break;
    }
  }

  // Increment spin counter for Chaos Agent achievement evaluation.
  await db.user.update({
    where: { id: user.id },
    data: { spinCount: { increment: 1 } },
  });

  // Run achievement evaluator so Chaos Agent fires when the user hits 10 spins.
  // Nothing was completed: the picked quest only fills the context, and `only`
  // keeps it from earning completion trophies (Brain Drain, Marathon, Night Owl).
  const newlyUnlocked = await evalAndUnlockAchievements({
    id: picked.id,
    userId: user.id,
    mentalLoad: picked.mentalLoad,
    estimatedMinutes: picked.estimatedMinutes,
    actualMinutes: null,
    completedAt: new Date(),
    status: picked.status,
    tzOffsetMin: tz,
    only: ['chaos-agent'],
  });

  return c.json({
    success: true,
    data: {
      picked,
      newlyUnlocked: newlyUnlocked.map((a) => ({
        slug: a.slug,
        title: a.title,
        icon: a.icon,
        description: a.description,
        xpReward: a.xpReward,
      })),
    },
  });
});

// POST /quests/:id/complete-daily — log a recurring quest as done for today
// Awards XP + updates streak. Quest stays ACTIVE; will reappear tomorrow.
quests.post('/:id/complete-daily', async (c) => {
  const questId = c.req.param('id');
  const quest = await db.quest.findUnique({ where: { id: questId } });
  if (!quest || quest.userId !== c.get('user').id) {
    return c.json(notFound(), 404);
  }
  if (!quest.isRecurring) {
    return c.json(
      refused('NOT_RECURRING', 'This quest is not a routine: finish it instead of ticking it for today.'),
      400,
    );
  }
  const user = await db.user.findUnique({ where: { id: quest.userId } });
  if (!user) {
    return c.json(notFound(NO_ACCOUNT), 404);
  }

  const tz = tzOf(c, c.req.query('tz'));
  const { workingHours } = getUserConfig(user);
  const day = memberDay(Date.now(), tz, workingHours);

  // Already done today? Decided by when each recent tick happened, not by its
  // key alone: ticks from before the member's-day change are keyed by the UTC
  // date, so yesterday evening's (Pacific) sits under today's key. Such a
  // stale row gives way to today's tick instead of refusing it.
  const recent = await db.recurringCompletion.findMany({
    where: { questId, date: keyWindow(day) },
    select: { id: true, date: true, createdAt: true, xpAwarded: true },
  });
  const tick = planRoundTick(recent, day);
  const stale = tick.kind === 'replace-stale' ? recent.find((r) => r.id === tick.staleId) : undefined;
  if (tick.kind === 'already-done') return c.json(ALREADY_DONE_TODAY, 409);

  const checkIn = await todaysCheckIn(user.id, day);
  const availableMinutes = checkIn?.availableMinutes ?? 480;
  const energyLevel = checkIn?.energyLevel ?? 3;

  const { timePressure } = computePriorityScore({
    daysUntilDue: null,
    estimatedMinutes: quest.estimatedMinutes,
    availableMinutes,
    mentalLoad: quest.mentalLoad,
    impact: quest.impact,
    energyLevel,
  });

  const lastActivity = await db.xPEvent.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  });

  const streakResult = updateStreak({
    currentStreak: user.currentStreak,
    lastActivityDate: lastActivity?.createdAt ?? null,
    today: new Date(),
    completedQuestToday: true,
    tzOffsetMin: tz,
    workingHours,
  });

  const call = callFrom(await c.req.json().catch(() => null));
  const journeyFrom = await journeyStart(user.id);
  const { xp: questXP } = computeXP({
    estimatedMinutes: quest.estimatedMinutes,
    mentalLoad: quest.mentalLoad,
    timePressure,
    streakMultiplier: streakResult.newMultiplier,
  });
  // A time call that landed is part of the same award, so an Undo takes it back too.
  const xp = questXP + (call?.xp ?? 0);

  // The stale row (if any) goes and today's is created in one transaction, so
  // the (questId, date) constraint still guards against a double tick: of two
  // racing requests, the second's create clashes and the whole tick rolls back.
  let updatedUser: User;
  let tickRow: { id: string; createdAt: Date };
  let xpEvent: { id: string };
  try {
    [, tickRow, xpEvent, updatedUser] = await db.$transaction([
      db.recurringCompletion.deleteMany({
        where: { id: { in: tick.kind === 'replace-stale' ? [tick.staleId] : [] } },
      }),
      db.recurringCompletion.create({
        data: { questId, userId: user.id, date: day.key, xpAwarded: xp },
      }),
      db.xPEvent.create({
        data: { userId: user.id, questId, amount: xp, reason: 'recurring_complete' },
      }),
      db.user.update({
        where: { id: user.id },
        data: {
          totalXP: { increment: xp },
          currentStreak: streakResult.newStreak,
          multiplier: streakResult.newMultiplier,
        },
      }),
    ]);
  } catch (err) {
    if (isUniqueClash(err)) return c.json(ALREADY_DONE_TODAY, 409);
    throw err;
  }

  const newlyUnlocked = await evalAndUnlockAchievements({
    id: quest.id,
    userId: user.id,
    mentalLoad: quest.mentalLoad,
    estimatedMinutes: quest.estimatedMinutes,
    actualMinutes: null,
    completedAt: new Date(),
    status: 'COMPLETE',
    tzOffsetMin: tz,
  });
  const bonusXP = newlyUnlocked.reduce((s, a) => s + a.xpReward, 0);
  // Awaited: the receipt an Undo reverses this tick by (lib/undoCompletion.ts).
  const receipt: CompletionReceipt = {
    v: 1,
    kind: 'round',
    at: tickRow.createdAt.toISOString(),
    priorStatus: 'ACTIVE',
    priorStreak: user.currentStreak,
    priorMultiplier: user.multiplier,
    xpEventId: xpEvent.id,
    xp,
    closedSteps: [],
    ...(await unlockReceipt(user.id, newlyUnlocked)),
    roundCompletionId: tickRow.id,
    replacedStale: stale
      ? { date: stale.date.toISOString(), createdAt: stale.createdAt.toISOString(), xpAwarded: stale.xpAwarded }
      : null,
  };
  await logActivity(user.id, 'quest.daily', `Did daily quest "${quest.title}" (+${xp} XP${extrasLine(0, call)})`, {
    subjectId: quest.id,
    data: { xp, ...(call ? { call: { ...call } } : {}), receipt },
  });

  return c.json({
    success: true,
    data: {
      quest,
      xpAwarded: xp,
      streakEvent: streakResult.event,
      newStreak: streakResult.newStreak,
      newMultiplier: streakResult.newMultiplier,
      totalXP: updatedUser.totalXP + bonusXP,
      bounty: 0,
      call,
      arrived: await arrivals(user.id, journeyFrom, xp),
      newlyUnlocked: newlyUnlocked.map((a) => ({
        slug: a.slug,
        title: a.title,
        icon: a.icon,
        description: a.description,
        xpReward: a.xpReward,
      })),
    },
  });
});

// POST /quests/:id/focus — log a focus session's minutes against a quest:
// { minutes, idempotencyKey? }.
// This is the only place real time enters the app: it lets the planner
// subtract progress on multi-session quests (actualMinutes is already read
// as "done so far"), and finished quests with logged time calibrate future
// estimates (insights.calibrateEstimates).
quests.post('/:id/focus', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const parsed = z.object({ minutes: z.number().int().min(1).max(600) }).safeParse(body);
  if (!parsed.success) return c.json(invalid(parsed.error, FOCUS_FIELDS), 400);
  const keyed = KeyBody.safeParse(body);
  if (!keyed.success) return c.json(invalid(keyed.error, KEY_FIELDS), 400);
  const existing = await db.quest.findUnique({ where: { id } });
  if (!existing || existing.userId !== user.id) return c.json(notFound(), 404);
  const key = keyed.data.idempotencyKey;

  // A session sent again with the same key (a retry after a lost answer)
  // is answered with the quest as it is, and its minutes are not counted twice.
  return withKeyLock(key ? `${user.id}:${id}:${key}` : null, async () => {
    if (key && (await earlierSend(user.id, id, FOCUS_KIND, key, new Date()))) {
      const quest = await db.quest.findUnique({ where: { id } });
      return c.json({ success: true, data: quest ?? existing });
    }
    // The same write as an entry made by hand, so a timed session shows in the
    // quest's time list and, on an hour log, earns what a written one would.
    const { quest } = await logTime(user, existing, {
      minutes: parsed.data.minutes,
      at: new Date(),
      kind: FOCUS_KIND,
      isToday: true,
      tz: tzOf(c),
      idempotencyKey: key,
    });
    // The minutes are saved whatever happens here: a bounty that could not be paid is paid by the next session.
    const day = memberDay(Date.now(), tzOf(c), getUserConfig(user).workingHours);
    const bountyClaim = await claimSitting(user, id, day, tzOf(c), Date.now()).catch((err: unknown) => {
      console.error('[quests] claimSitting failed', { questId: id, err });
      return null;
    });
    return c.json({ success: true, data: { ...quest, bountyClaim } });
  });
});

// POST /quests/:id/not-today — defer a quest to tomorrow
quests.post('/:id/not-today', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const existing = await db.quest.findUnique({ where: { id } });
  if (!existing || existing.userId !== user.id) {
    return c.json(notFound(), 404);
  }
  if (existing.status === 'COMPLETE') {
    return c.json(refused('ALREADY_COMPLETE', 'That quest is already finished, so there is nothing to put off.'), 409);
  }
  const quest = await db.quest.update({
    where: { id },
    data: { status: 'NOT_TODAY' },
  });
  // Off today's route at once, not at the next full re-plan (WD2).
  await forgetInPlan(user.id, [id]);
  void logActivity(user.id, 'quest.not_today', `Deferred quest "${quest.title}" to tomorrow`, { subjectId: id });
  return c.json({ success: true, data: quest });
});

// POST /quests/:id/bring-back — undo "Not today": the quest is back today.
// Already open: returned as it is. Finished: refused.
quests.post('/:id/bring-back', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const existing = await db.quest.findUnique({ where: { id } });
  if (!existing || existing.userId !== user.id) return c.json(notFound(), 404);
  if (existing.status === 'COMPLETE') {
    return c.json(refused('ALREADY_COMPLETE', 'That quest is already finished, so there is nothing to bring back.'), 409);
  }
  if (existing.status !== 'NOT_TODAY') {
    return c.json({ success: true, data: { ...existing, status: shownStatus(existing, Date.now()) } });
  }
  const quest = await db.quest.update({ where: { id }, data: { status: 'ACTIVE' } });
  void logActivity(user.id, 'quest.brought_back', `Brought quest "${quest.title}" back to today`, { subjectId: id });
  return c.json({ success: true, data: { ...quest, status: shownStatus(quest, Date.now()) } });
});

// DELETE /quests/:id
quests.delete('/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const existing = await db.quest.findUnique({ where: { id } });
  if (!existing || existing.userId !== user.id) {
    return c.json(notFound(), 404);
  }
  // The whole subtree goes, deepest first. The column's own rule is SET NULL,
  // so without this the steps of a deleted quest would come back as main
  // quests of their own.
  const doomed = descendantIds(await questTreeRows(user.id), id);
  await db.$transaction([
    ...doomed.map((childId) => db.quest.delete({ where: { id: childId } })),
    db.quest.delete({ where: { id } }),
  ]);
  // Its blocks (and its steps') leave the stored plan now, not at the next re-plan.
  await forgetInPlan(user.id, [id, ...doomed]);
  void logActivity(
    user.id,
    'quest.deleted',
    `Deleted quest "${existing.title}"` +
      (doomed.length ? ` and its ${doomed.length} sub-quest${doomed.length === 1 ? '' : 's'}` : ''),
  );
  return c.json({ success: true, data: null });
});
