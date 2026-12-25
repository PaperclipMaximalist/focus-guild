/**
 * Undo for a mistaken tick: what a completion has to remember so it can be
 * taken back, and the decision of what taking it back means.
 *
 * A tick completes a quest at once (XP, streak, trophies), and a mis-tap on a
 * phone's row of tick circles is easy. The app's rule is "never ask
 * are-you-sure; do it and offer Undo", so a completion leaves a RECEIPT: the
 * values it replaced and the rows it wrote. There is no table for it: it rides
 * in the `data` of the activity-log entry the completion writes anyway
 * (`quest.completed` / `quest.daily`), under `receipt`.
 *
 * Rules:
 * - Only a completion from the member's current day can be taken back (their
 *   local day, as lib/memberDay.ts works it out, working hours included), or
 *   one from the last UNDO_WINDOW_MS (a tick at 23:58 can still be undone at
 *   00:01). It used to be ten minutes and nothing more; a member who ticked
 *   the wrong quest in the morning found out at lunch and could not fix it.
 * - A receipt is spent once its XP event is gone (the undo deletes it), so a
 *   second Undo finds nothing to undo. The log itself stays append-only: the
 *   undo adds a `quest.uncompleted` entry naming the receipt it used.
 * - If anything has earned XP since (another completion, a round, hours on
 *   an hour log), the undo still takes back only this completion: its own XP
 *   event, and the trophies it unlocked unless a later completion would have
 *   earned them on its own (those move to that completion's receipt, so its
 *   own Undo takes them). The streak and multiplier are not restored from
 *   the receipt but worked out again: from the receipt's "before", replaying
 *   every later event that moved the streak. Later receipts' "before" values
 *   are corrected to match, so undoing those afterwards is right too. Entries
 *   are never deleted; this rewrite of a later receipt is the only change an
 *   undo makes to an existing entry.
 * - Refused (SUPERSEDED) only when the route could not read every later
 *   event, so the replay would be a guess.
 * - With no receipt (its write failed, or the completion predates receipts)
 *   only what is certain is reversed: the quest's status, its XP event and
 *   that event's amount. Streak and trophies are left alone and the result
 *   says `partial`.
 *
 * Nothing here touches the database, so it is tested directly.
 */

import { ACHIEVEMENTS, type AchievementContext } from './achievements.js';
import { computeMultiplier, updateStreak } from './streak.js';
import type { HoursWindow } from './scheduler/tz.js';
import { memberDay } from './memberDay.js';

/** The grace after a tick that holds even across the member's midnight. */
export const UNDO_WINDOW_MS = 10 * 60_000;

/** The XP of a bounty claimed by a sitting (lib/journeyStore.ts claimSitting). */
export const SITTING_REASON = 'bounty_sitting';
/** XP events whose write also moved the streak (lib/streak.ts updateStreak was called for them). */
export const STREAK_REASONS: readonly string[] = ['quest_complete', 'recurring_complete', 'hours_logged', SITTING_REASON];

/**
 * A paused streak brought back (lib/comeback.ts) is an XP event worth 0 whose
 * reason ends in the days it gave back: `streak_repair:9`.
 */
export const STREAK_REPAIR = 'streak_repair:';

export type QuestStatus = 'ACTIVE' | 'COMPLETE' | 'NOT_TODAY' | 'RESCUE';
const OPEN_STATUSES: readonly QuestStatus[] = ['ACTIVE', 'NOT_TODAY', 'RESCUE'];

export interface CompletionReceipt {
  v: 1;
  kind: 'quest' | 'round';
  /** When the completion happened (ISO). */
  at: string;
  /** The quest's status before the tick: ACTIVE, NOT_TODAY, or RESCUE (a straggler). Rounds stay ACTIVE. */
  priorStatus: QuestStatus;
  priorStreak: number;
  priorMultiplier: number;
  /** The completion's own XP event, and its amount. */
  xpEventId: string;
  xp: number;
  /** Open steps this completion closed with their parent, and the status each had. */
  closedSteps: Array<{ id: string; status: QuestStatus }>;
  /** Trophies this completion unlocked, with the XP each added. */
  unlocked: Array<{ slug: string; achievementId: string; xpReward: number }>;
  /** The trophies' bonus XP events. */
  achievementEventIds: string[];
  /** Rounds: the tick row written, and an older row it replaced (kept to put back). */
  roundCompletionId?: string;
  replacedStale?: { date: string; createdAt: string; xpAwarded: number } | null;
}

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isOpen = (v: unknown): v is QuestStatus => OPEN_STATUSES.includes(v as QuestStatus);

/** The receipt in an activity entry's `data`, or null when it has none (or a malformed one). */
export function readReceipt(data: unknown): CompletionReceipt | null {
  const r = (data as { receipt?: unknown } | null)?.receipt as Record<string, unknown> | undefined;
  if (!r || typeof r !== 'object' || r['v'] !== 1) return null;
  if (r['kind'] !== 'quest' && r['kind'] !== 'round') return null;
  if (!isStr(r['at']) || !isStr(r['xpEventId']) || !isNum(r['xp'])) return null;
  if (!isOpen(r['priorStatus']) || !isNum(r['priorStreak']) || !isNum(r['priorMultiplier'])) return null;
  const steps = r['closedSteps'];
  const unlocked = r['unlocked'];
  const events = r['achievementEventIds'];
  if (!Array.isArray(steps) || !steps.every((s) => isStr(s?.id) && isOpen(s?.status))) return null;
  if (!Array.isArray(unlocked) || !unlocked.every((u) => isStr(u?.slug) && isStr(u?.achievementId) && isNum(u?.xpReward))) {
    return null;
  }
  if (!Array.isArray(events) || !events.every(isStr)) return null;
  if (r['kind'] === 'round' && !isStr(r['roundCompletionId'])) return null;
  return r as unknown as CompletionReceipt;
}

export interface XPEventRow {
  id: string;
  amount: number;
  createdAt: Date;
}

export interface UndoInput {
  kind: 'quest' | 'round';
  now: number;
  /** The member's XP total now (an undo never takes it below zero). */
  totalXP: number;
  /** Plain quests: the quest as it is now. */
  quest: { status: QuestStatus; completedAt: Date | null; deadline: Date | null };
  /** Rounds: the most recent tick of this round, and whether it falls within the member's day. */
  tick?: { id: string; createdAt: Date; xpAwarded: number; isToday: boolean } | null;
  /** The newest receipt logged for this quest, if any. */
  receipt: CompletionReceipt | null;
  /** The receipt's XP event as it is now; null once it has been undone. */
  receiptEvent: XPEventRow | null;
  /** No receipt to go on: the completion's own XP event, found by quest and reason. */
  fallbackEvent: XPEventRow | null;
  /**
   * The member's XP events from the completion's time on (the route reads
   * them; ours are filtered out here). `reason` tells which of them moved the
   * streak (STREAK_REASONS); without it an event only counts as activity.
   */
  eventsSince: Array<{ id: string; createdAt: Date; reason?: string }>;
  /** True when the route read a capped number of events and there may be more. */
  eventsCapped?: boolean;
  /** The newest XP event before the completion's own, if any: where the streak replay starts. */
  lastBefore?: Date | null;
  /**
   * The member's clock, as the streak was judged when each event was written.
   * It also decides "today" for the undo itself (UTC when absent).
   */
  clock?: { tzOffsetMin: number; workingHours?: HoursWindow };
  /** The receipt's trophy bonus events: event id → the trophy's slug (from the event's reason). */
  achievementEventSlugs?: Record<string, string>;
  /** Later completions whose receipts still stand (their XP event is live), oldest first. */
  later?: LaterCompletion[];
}

/**
 * A completion logged after the one being taken back. `context` is what the
 * trophy checks would have seen at that completion had the earlier one never
 * happened; its `currentStreak` is filled in here from the replay.
 */
export interface LaterCompletion {
  entryId: string;
  receipt: CompletionReceipt;
  context: Omit<AchievementContext, 'currentStreak'>;
}

export type UndoRefusal = 'NOT_COMPLETE' | 'TOO_LATE' | 'SUPERSEDED';

export interface UndoPlan {
  partial: boolean;
  /** Plain quests: the status to put back. Rounds: undefined (they stay ACTIVE). */
  questStatus?: QuestStatus;
  /** Steps to reopen, grouped by the status to give back. */
  reopenSteps: Array<{ id: string; status: QuestStatus }>;
  /** The completion's own XP event (deleted strictly: gone already means someone else undid it). */
  ownEventId: string | null;
  /** The trophies' bonus XP events. */
  achievementEventIds: string[];
  /** Taken off the total: the completion's XP plus its trophies'. */
  xpBack: number;
  /** Put back; null leaves streak and multiplier as they are. */
  streak: { currentStreak: number; multiplier: number } | null;
  relock: Array<{ slug: string; achievementId: string }>;
  /** Rounds: the tick row to delete, and an older row to put back in its place. */
  deleteTickId: string | null;
  restoreStale: { date: Date; createdAt: Date; xpAwarded: number } | null;
  /** Later receipts whose "before" (or trophies) change because this completion is gone: the whole new receipt. */
  rewriteReceipts: Array<{ entryId: string; receipt: CompletionReceipt }>;
}

export type UndoDecision = { ok: false; code: UndoRefusal } | { ok: true; plan: UndoPlan };

const refuse = (code: UndoRefusal): UndoDecision => ({ ok: false, code });

/**
 * Where a quest goes when its completion is taken back without a receipt:
 * ACTIVE. Late is worked out from the deadline wherever it is shown, never
 * stored, so an overdue quest comes back ACTIVE and is still shown as late.
 * (The parameters stay so callers need not change.)
 */
export function fallbackStatus(deadline: Date | null, now: number): QuestStatus {
  void deadline;
  void now;
  return 'ACTIVE';
}

const fresh = (at: Date, now: number) => now - at.getTime() <= UNDO_WINDOW_MS;

/**
 * True when a completion at `at` may still be taken back at `input.now`: it
 * happened in the member's current day, or within the last UNDO_WINDOW_MS.
 * A time in the future (a clock that drifted) counts as now.
 */
export function undoable(at: Date, input: Pick<UndoInput, 'now' | 'clock'>): boolean {
  const { now } = input;
  if (fresh(at, now)) return true;
  const day = memberDay(now, input.clock?.tzOffsetMin ?? 0, input.clock?.workingHours);
  return at.getTime() >= day.start;
}

export function planUndo(input: UndoInput): UndoDecision {
  const { kind, now } = input;

  // Is there a completion at all, and is it from today?
  if (kind === 'quest') {
    if (input.quest.status !== 'COMPLETE') return refuse('NOT_COMPLETE');
    if (!undoable(input.quest.completedAt ?? new Date(0), input)) return refuse('TOO_LATE');
  } else {
    const tick = input.tick;
    if (!tick) return refuse('NOT_COMPLETE');
    // A tick from an earlier day is not "this round is complete" any more.
    if (!tick.isToday && !fresh(tick.createdAt, now)) return refuse('NOT_COMPLETE');
  }

  // The receipt counts only while its XP event stands (an undo deletes it)
  // and, for a round, only when it belongs to the tick being taken back.
  const r = input.receipt;
  const receiptLive =
    r !== null &&
    r.kind === kind &&
    input.receiptEvent !== null &&
    input.receiptEvent.id === r.xpEventId &&
    (kind === 'quest' || r.roundCompletionId === input.tick?.id);

  const deleteTickId = kind === 'round' ? input.tick!.id : null;

  if (receiptLive) {
    const own = new Set([r.xpEventId, ...r.achievementEventIds]);
    const since = input.receiptEvent!.createdAt.getTime();
    const laterEvents = input.eventsSince
      .filter((e) => !own.has(e.id) && e.createdAt.getTime() >= since)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    if (laterEvents.length > 0 && input.eventsCapped) return refuse('SUPERSEDED');

    const after = laterEvents.length > 0 ? replayWithout(r, laterEvents, input) : null;
    const kept = new Set(after?.kept.map((k) => k.slug) ?? []);
    const keptEvents = new Set(after?.kept.map((k) => k.eventId) ?? []);
    const relocked = r.unlocked.filter((u) => !kept.has(u.slug));

    const xpBack = r.xp + relocked.reduce((s, u) => s + u.xpReward, 0);
    return {
      ok: true,
      plan: {
        partial: false,
        questStatus: kind === 'quest' ? r.priorStatus : undefined,
        reopenSteps: r.closedSteps,
        ownEventId: r.xpEventId,
        achievementEventIds: r.achievementEventIds.filter((id) => !keptEvents.has(id)),
        xpBack: Math.max(0, Math.min(xpBack, input.totalXP)),
        streak: after ? after.streak : { currentStreak: r.priorStreak, multiplier: r.priorMultiplier },
        relock: relocked.map(({ slug, achievementId }) => ({ slug, achievementId })),
        deleteTickId,
        restoreStale:
          kind === 'round' && r.replacedStale
            ? {
                date: new Date(r.replacedStale.date),
                createdAt: new Date(r.replacedStale.createdAt),
                xpAwarded: r.replacedStale.xpAwarded,
              }
            : null,
        rewriteReceipts: after?.rewrites ?? [],
      },
    };
  }

  // No receipt: only what is certain. A round's tick row records the XP it
  // paid (written in the same transaction as the event), so that amount is
  // known even when the event cannot be found.
  const ev = input.fallbackEvent;
  const amount = ev ? ev.amount : kind === 'round' ? input.tick!.xpAwarded : 0;
  return {
    ok: true,
    plan: {
      partial: true,
      questStatus: kind === 'quest' ? fallbackStatus(input.quest.deadline, now) : undefined,
      reopenSteps: [],
      ownEventId: ev?.id ?? null,
      achievementEventIds: [],
      xpBack: Math.max(0, Math.min(amount, input.totalXP)),
      streak: null,
      relock: [],
      deleteTickId,
      restoreStale: null,
      rewriteReceipts: [],
    },
  };
}

interface Replay {
  streak: { currentStreak: number; multiplier: number };
  /** Trophies of the undone receipt that a later completion earns on its own, and the bonus event that goes with each. */
  kept: Array<{ slug: string; eventId: string }>;
  rewrites: Array<{ entryId: string; receipt: CompletionReceipt }>;
}

/**
 * History as it would have gone without the completion in `r`: the streak
 * after every later event, each later receipt's corrected "before", and which
 * of `r`'s trophies a later completion would have unlocked anyway.
 */
function replayWithout(
  r: CompletionReceipt,
  laterEvents: Array<{ id: string; createdAt: Date; reason?: string }>,
  input: UndoInput,
): Replay {
  const clock = input.clock ?? { tzOffsetMin: 0 };
  const laterByEvent = new Map((input.later ?? []).map((l) => [l.receipt.xpEventId, l]));
  let state = { currentStreak: r.priorStreak, multiplier: r.priorMultiplier };
  let last: Date | null = input.lastBefore ?? null;

  const priorOf = new Map<string, { currentStreak: number; multiplier: number }>();
  const streakAfter = new Map<string, number>();
  for (const e of laterEvents) {
    const l = laterByEvent.get(e.id);
    if (l) priorOf.set(l.entryId, state);
    if (e.reason !== undefined && STREAK_REASONS.includes(e.reason)) {
      const res = updateStreak({
        currentStreak: state.currentStreak,
        lastActivityDate: last,
        today: e.createdAt,
        completedQuestToday: true,
        tzOffsetMin: clock.tzOffsetMin,
        workingHours: clock.workingHours,
      });
      state = { currentStreak: res.newStreak, multiplier: res.newMultiplier };
    }
    if (e.reason?.startsWith(STREAK_REPAIR)) {
      const currentStreak = state.currentStreak + (Number(e.reason.slice(STREAK_REPAIR.length)) || 0);
      state = { currentStreak, multiplier: computeMultiplier(currentStreak) };
    }
    if (l) streakAfter.set(l.entryId, state.currentStreak);
    last = e.createdAt;
  }

  // Which of r's trophies a later completion earns by itself. Only one whose
  // bonus event is known can stay: its XP has to stay with it.
  const eventOf = new Map(Object.entries(input.achievementEventSlugs ?? {}).map(([id, slug]) => [slug, id]));
  const later = (input.later ?? []).filter((l) => priorOf.has(l.entryId));
  const moved = new Map<string, Array<{ unlocked: CompletionReceipt['unlocked'][number]; eventId: string }>>();
  const kept: Replay['kept'] = [];
  for (const u of r.unlocked) {
    const eventId = eventOf.get(u.slug);
    const def = ACHIEVEMENTS.find((a) => a.slug === u.slug);
    if (!eventId || !r.achievementEventIds.includes(eventId) || !def) continue;
    const earner = later.find((l) => def.check({ ...l.context, currentStreak: streakAfter.get(l.entryId) ?? 0 }));
    if (!earner) continue;
    kept.push({ slug: u.slug, eventId });
    moved.set(earner.entryId, [...(moved.get(earner.entryId) ?? []), { unlocked: u, eventId }]);
  }

  const rewrites: Replay['rewrites'] = [];
  for (const l of later) {
    const prior = priorOf.get(l.entryId)!;
    const gained = moved.get(l.entryId) ?? [];
    const same =
      prior.currentStreak === l.receipt.priorStreak && prior.multiplier === l.receipt.priorMultiplier && gained.length === 0;
    if (same) continue;
    rewrites.push({
      entryId: l.entryId,
      receipt: {
        ...l.receipt,
        priorStreak: prior.currentStreak,
        priorMultiplier: prior.multiplier,
        unlocked: [...l.receipt.unlocked, ...gained.map((g) => g.unlocked)],
        achievementEventIds: [...l.receipt.achievementEventIds, ...gained.map((g) => g.eventId)],
      },
    });
  }
  return { streak: state, kept, rewrites };
}
