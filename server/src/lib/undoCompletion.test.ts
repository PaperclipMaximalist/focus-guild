import { describe, expect, it } from 'vitest';
import {
  UNDO_WINDOW_MS,
  fallbackStatus,
  planUndo,
  readReceipt,
  undoable,
  type CompletionReceipt,
  type UndoInput,
} from './undoCompletion.js';
import type { AchievementContext } from './achievements.js';

const T0 = new Date('2026-11-11T18:00:00Z').getTime();
const at = (ms: number) => new Date(T0 + ms);

function receipt(over: Partial<CompletionReceipt> = {}): CompletionReceipt {
  return {
    v: 1,
    kind: 'quest',
    at: at(0).toISOString(),
    priorStatus: 'RESCUE',
    priorStreak: 3,
    priorMultiplier: 1.64,
    xpEventId: 'ev1',
    xp: 12,
    closedSteps: [{ id: 's2', status: 'ACTIVE' }],
    unlocked: [{ slug: 'first-quest', achievementId: 'a1', xpReward: 25 }],
    achievementEventIds: ['ev2'],
    ...over,
  };
}

function input(over: Partial<UndoInput> = {}): UndoInput {
  return {
    kind: 'quest',
    now: T0 + 60_000,
    totalXP: 100,
    quest: { status: 'COMPLETE', completedAt: at(0), deadline: null },
    tick: null,
    receipt: receipt(),
    receiptEvent: { id: 'ev1', amount: 12, createdAt: at(0) },
    fallbackEvent: null,
    eventsSince: [
      { id: 'ev1', createdAt: at(0) },
      { id: 'ev2', createdAt: at(5) },
    ],
    ...over,
  };
}

describe('readReceipt', () => {
  it('reads a receipt from an entry’s data', () => {
    expect(readReceipt({ xp: 12, receipt: receipt() })?.xpEventId).toBe('ev1');
  });
  it('is null for an entry from before receipts, or a malformed one', () => {
    expect(readReceipt({ xp: 12, estimatedMinutes: 30 })).toBeNull();
    expect(readReceipt(null)).toBeNull();
    expect(readReceipt({ receipt: { ...receipt(), v: 2 } })).toBeNull();
    expect(readReceipt({ receipt: { ...receipt(), priorStatus: 'COMPLETE' } })).toBeNull();
    expect(readReceipt({ receipt: { ...receipt(), kind: 'round' } })).toBeNull(); // no tick id
  });
});

describe('planUndo: plain quests', () => {
  it('puts back everything the receipt names', () => {
    const d = planUndo(input());
    expect(d).toEqual({
      ok: true,
      plan: {
        partial: false,
        questStatus: 'RESCUE',
        reopenSteps: [{ id: 's2', status: 'ACTIVE' }],
        ownEventId: 'ev1',
        achievementEventIds: ['ev2'],
        xpBack: 37,
        streak: { currentStreak: 3, multiplier: 1.64 },
        relock: [{ slug: 'first-quest', achievementId: 'a1' }],
        deleteTickId: null,
        restoreStale: null,
        rewriteReceipts: [],
      },
    });
  });

  it('refuses a quest that is not complete', () => {
    expect(planUndo(input({ quest: { status: 'ACTIVE', completedAt: null, deadline: null } }))).toEqual({
      ok: false,
      code: 'NOT_COMPLETE',
    });
  });

  // It used to be open for ten minutes only. Now: the whole of the member's
  // own day, plus ten minutes of grace across their midnight.
  describe('is open for the rest of the member’s day', () => {
    const H = 3_600_000;
    const M = 60_000;
    const iso = (s: string) => new Date(s).getTime();
    /** A quest completed at `doneAt`, undone at `now`, for a member at `tz` (getTimezoneOffset minutes). */
    const undoAt = (doneAt: number, now: number, tz?: number, workingHours?: { startHour: number; endHour: number }) =>
      planUndo(
        input({
          now,
          quest: { status: 'COMPLETE', completedAt: new Date(doneAt), deadline: null },
          ...(tz === undefined ? {} : { clock: { tzOffsetMin: tz, ...(workingHours ? { workingHours } : {}) } }),
        }),
      );
    const TOO_LATE = { ok: false, code: 'TOO_LATE' };

    it('UTC (no clock sent): hours later the same day is fine; after midnight it stands', () => {
      expect(undoAt(T0, T0 + UNDO_WINDOW_MS + 1).ok).toBe(true);
      expect(undoAt(T0, iso('2026-11-11T23:59:59Z')).ok).toBe(true);
      expect(undoAt(T0, iso('2026-11-12T00:10:01Z'))).toEqual(TOO_LATE);
    });

    it('east of UTC (UTC+9): the day turns at 15:00 UTC', () => {
      const tz = -540;
      // 15:30 UTC is 00:30 on the 12th in Tokyo; 14:59 UTC the next day is 23:59 there.
      expect(undoAt(iso('2026-11-11T15:30:00Z'), iso('2026-11-12T14:59:00Z'), tz).ok).toBe(true);
      expect(undoAt(iso('2026-11-11T15:30:00Z'), iso('2026-11-12T15:11:00Z'), tz)).toEqual(TOO_LATE);
      // 14:50 UTC was 23:50 on the 11th there: an earlier day by 18:00 UTC, though the same UTC date.
      expect(undoAt(iso('2026-11-11T14:50:00Z'), iso('2026-11-11T18:00:00Z'), tz)).toEqual(TOO_LATE);
    });

    it('west of UTC (UTC-8): the day turns at 08:00 UTC', () => {
      const tz = 480;
      // 23:00 UTC on the 11th and 05:00 UTC on the 12th are 15:00 and 21:00 the same day in California.
      expect(undoAt(iso('2026-11-11T23:00:00Z'), iso('2026-11-12T05:00:00Z'), tz).ok).toBe(true);
      expect(undoAt(iso('2026-11-11T09:00:00Z'), iso('2026-11-12T07:59:00Z'), tz).ok).toBe(true);
      expect(undoAt(iso('2026-11-11T09:00:00Z'), iso('2026-11-12T08:10:01Z'), tz)).toEqual(TOO_LATE);
      // 07:30 UTC was 23:30 the night before there.
      expect(undoAt(iso('2026-11-11T07:30:00Z'), iso('2026-11-11T18:00:00Z'), tz)).toEqual(TOO_LATE);
    });

    it('a tick just before midnight can still be undone just after it (ten minutes of grace)', () => {
      const tz = 480;
      const before = iso('2026-11-12T07:58:00Z'); // 23:58 local
      expect(undoAt(before, before + 5 * M, tz).ok).toBe(true);
      expect(undoAt(before, before + UNDO_WINDOW_MS + 1, tz)).toEqual(TOO_LATE);
    });

    it('working hours that run past midnight keep the small hours on the day the session began', () => {
      const tz = 0;
      const night = { startHour: 22, endHour: 6 };
      const at2300 = iso('2026-11-11T23:00:00Z');
      expect(undoAt(at2300, at2300 + 3 * H, tz, night).ok).toBe(true); // 02:00, same session
      expect(undoAt(at2300, at2300 + 7 * H + 11 * M, tz, night)).toEqual(TOO_LATE); // 06:11, a new day
    });

    it('a completion stamped a little in the future (clock drift) counts as now', () => {
      expect(undoAt(T0 + 30_000, T0).ok).toBe(true);
    });

    it('undoable() says the same thing on its own', () => {
      expect(undoable(new Date(T0), { now: iso('2026-11-11T23:00:00Z') })).toBe(true);
      expect(undoable(new Date(T0), { now: iso('2026-11-12T01:00:00Z') })).toBe(false);
    });
  });

  // This used to refuse (SUPERSEDED) whenever anything had earned XP since,
  // so ticking two quests and undoing the first was impossible (WD4). Now it
  // takes back only this completion and works the streak out again.
  it('refuses only when the later events could not all be read', () => {
    const d = planUndo(
      input({ eventsSince: [...input().eventsSince, { id: 'other', createdAt: at(30_000) }], eventsCapped: true }),
    );
    expect(d).toEqual({ ok: false, code: 'SUPERSEDED' });
  });

  it('a spent receipt (its event gone) with no other trace undoes the status only, flagged partial', () => {
    const d = planUndo(input({ receiptEvent: null }));
    expect(d.ok && d.plan).toMatchObject({ partial: true, questStatus: 'ACTIVE', ownEventId: null, xpBack: 0, streak: null, relock: [] });
  });

  it('without a receipt: the status, the XP event and its amount; streak and trophies stay', () => {
    const d = planUndo(
      input({
        receipt: null,
        receiptEvent: null,
        fallbackEvent: { id: 'ev9', amount: 9, createdAt: at(0) },
        quest: { status: 'COMPLETE', completedAt: at(0), deadline: at(-86_400_000) },
      }),
    );
    // An overdue quest comes back ACTIVE (it was RESCUE before late stopped
    // being stored); it is still shown as late from its deadline.
    expect(d.ok && d.plan).toMatchObject({
      partial: true,
      questStatus: 'ACTIVE',
      reopenSteps: [],
      ownEventId: 'ev9',
      xpBack: 9,
      streak: null,
      relock: [],
      achievementEventIds: [],
    });
  });

  it('never takes the total below zero', () => {
    const d = planUndo(input({ totalXP: 20 }));
    expect(d.ok && d.plan.xpBack).toBe(20);
  });
});

describe('planUndo: rounds', () => {
  const tick = { id: 't1', createdAt: at(0), xpAwarded: 8, isToday: true };
  const roundReceipt = receipt({
    kind: 'round',
    priorStatus: 'ACTIVE',
    closedSteps: [],
    unlocked: [],
    achievementEventIds: [],
    xp: 8,
    roundCompletionId: 't1',
    replacedStale: { date: '2026-11-11T00:00:00.000Z', createdAt: '2026-11-11T02:00:00.000Z', xpAwarded: 5 },
  });
  const round = (over: Partial<UndoInput> = {}) =>
    input({ kind: 'round', tick, receipt: roundReceipt, eventsSince: [{ id: 'ev1', createdAt: at(0) }], ...over });

  it('deletes today’s tick and puts back the older row it replaced', () => {
    const d = planUndo(round());
    expect(d.ok && d.plan).toMatchObject({
      partial: false,
      questStatus: undefined,
      deleteTickId: 't1',
      xpBack: 8,
      restoreStale: { date: new Date('2026-11-11T00:00:00.000Z'), xpAwarded: 5 },
    });
  });

  // A tick from earlier today used to be refused (TOO_LATE) after ten minutes.
  it('nothing ticked: NOT_COMPLETE; a tick from earlier today: undone; from another day: NOT_COMPLETE', () => {
    expect(planUndo(round({ tick: null }))).toEqual({ ok: false, code: 'NOT_COMPLETE' });
    const later = planUndo(round({ now: T0 + 5 * 3_600_000 }));
    expect(later.ok && later.plan.deleteTickId).toBe('t1');
    expect(planUndo(round({ now: T0 + UNDO_WINDOW_MS + 1, tick: { ...tick, isToday: false } }))).toEqual({
      ok: false,
      code: 'NOT_COMPLETE',
    });
  });

  it('a tick from yesterday, minutes ago (across midnight), can still be taken back', () => {
    const d = planUndo(round({ now: T0 + 5 * 60_000, tick: { ...tick, isToday: false } }));
    expect(d.ok && d.plan.deleteTickId).toBe('t1');
  });

  it('a receipt for another tick does not count: partial, with the tick’s own XP', () => {
    const d = planUndo(round({ receipt: { ...roundReceipt, roundCompletionId: 'old' } }));
    expect(d.ok && d.plan).toMatchObject({ partial: true, deleteTickId: 't1', xpBack: 8, streak: null });
  });
});

// Late is worked out from the deadline and never stored any more (the
// contract in docs/live-fix/round1-decisions.md), so this used to say RESCUE
// for a past deadline and now always says ACTIVE.
describe('fallbackStatus', () => {
  it('is ACTIVE whatever the deadline: late is shown from the deadline, not stored', () => {
    expect(fallbackStatus(at(-1), T0)).toBe('ACTIVE');
    expect(fallbackStatus(at(1), T0)).toBe('ACTIVE');
    expect(fallbackStatus(null, T0)).toBe('ACTIVE');
  });
});

describe('planUndo: a later completion exists (WD4)', () => {
  // Member clock UTC. Yesterday they had a 3-day streak (multiplier 1.64).
  // A: "call the plumber" ticked at T0, the first tick of today: streak 3 → 4,
  // and it unlocked first-blood and brain-drain. B: "expense report" ticked a
  // minute later, same day (streak stays 4).
  const yesterday = at(-20 * 3_600_000);
  const A = receipt({
    priorStatus: 'ACTIVE',
    priorStreak: 3,
    priorMultiplier: 1.64,
    closedSteps: [],
    unlocked: [
      { slug: 'first-blood', achievementId: 'a-fb', xpReward: 25 },
      { slug: 'brain-drain', achievementId: 'a-bd', xpReward: 75 },
    ],
    achievementEventIds: ['ev-fb', 'ev-bd'],
  });
  const B = receipt({
    at: at(60_000).toISOString(),
    priorStatus: 'ACTIVE',
    priorStreak: 4,
    priorMultiplier: 1.857,
    xpEventId: 'evB',
    xp: 8,
    closedSteps: [],
    unlocked: [],
    achievementEventIds: [],
  });
  const ctxB = (over: Partial<AchievementContext> = {}): Omit<AchievementContext, 'currentStreak'> => ({
    completedQuest: { id: 'qB', mentalLoad: 4, estimatedMinutes: 30, actualMinutes: null, completedAt: at(60_000), status: 'ACTIVE' },
    recentCompletions: [{ completedAt: at(60_000), estimatedMinutes: 30, actualMinutes: null }],
    remainingRescueCount: 0,
    spinWheelUses: 0,
    hasOverdueQuests: false,
    daysWithZeroOverdue: 0,
    totalXP: 50,
    totalCompleted: 1,
    tzOffsetMin: 0,
    ...over,
  });
  const later = (over: Partial<UndoInput> = {}) =>
    input({
      now: T0 + 120_000,
      receipt: A,
      receiptEvent: { id: 'ev1', amount: 12, createdAt: at(0) },
      eventsSince: [
        { id: 'ev1', createdAt: at(0), reason: 'quest_complete' },
        { id: 'ev-fb', createdAt: at(5), reason: 'achievement:first-blood' },
        { id: 'ev-bd', createdAt: at(6), reason: 'achievement:brain-drain' },
        { id: 'evB', createdAt: at(60_000), reason: 'quest_complete' },
      ],
      lastBefore: yesterday,
      clock: { tzOffsetMin: 0 },
      achievementEventSlugs: { 'ev-fb': 'first-blood', 'ev-bd': 'brain-drain' },
      later: [{ entryId: 'entryB', receipt: B, context: ctxB() }],
      ...over,
    });

  it('takes back its own XP and status, even though B came after', () => {
    const d = planUndo(later());
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.plan).toMatchObject({ partial: false, questStatus: 'ACTIVE', ownEventId: 'ev1' });
  });

  it('keeps a trophy B earns on its own (first-blood) and moves it to B’s receipt; relocks the one only A earned', () => {
    const d = planUndo(later());
    if (!d.ok) throw new Error('refused');
    expect(d.plan.relock).toEqual([{ slug: 'brain-drain', achievementId: 'a-bd' }]);
    expect(d.plan.achievementEventIds).toEqual(['ev-bd']);
    // A's 12 XP and brain-drain's 75; first-blood's 25 stays with B.
    expect(d.plan.xpBack).toBe(87);
    const rewrite = d.plan.rewriteReceipts.find((w) => w.entryId === 'entryB')!;
    expect(rewrite.receipt.unlocked.map((u) => u.slug)).toEqual(['first-blood']);
    expect(rewrite.receipt.achievementEventIds).toEqual(['ev-fb']);
  });

  it('works the streak out again: B is now the first tick of today, so the streak is still 4', () => {
    const d = planUndo(later());
    if (!d.ok) throw new Error('refused');
    expect(d.plan.streak?.currentStreak).toBe(4);
    // …and B's receipt now says the streak before it was 3, so undoing B next puts back 3.
    const rewrite = d.plan.rewriteReceipts.find((w) => w.entryId === 'entryB')!;
    expect(rewrite.receipt).toMatchObject({ priorStreak: 3, priorMultiplier: 1.64 });
  });

  it('then undoing B (nothing after it any more) restores the corrected "before"', () => {
    const first = planUndo(later());
    if (!first.ok) throw new Error('refused');
    const fixedB = first.plan.rewriteReceipts[0]!.receipt;
    const d = planUndo(
      input({
        now: T0 + 180_000,
        quest: { status: 'COMPLETE', completedAt: at(60_000), deadline: null },
        receipt: fixedB,
        receiptEvent: { id: 'evB', amount: 8, createdAt: at(60_000) },
        eventsSince: [
          { id: 'evB', createdAt: at(60_000), reason: 'quest_complete' },
          { id: 'ev-fb', createdAt: at(5), reason: 'achievement:first-blood' },
        ],
      }),
    );
    if (!d.ok) throw new Error('refused');
    expect(d.plan.streak).toEqual({ currentStreak: 3, multiplier: 1.64 });
    expect(d.plan.relock).toEqual([{ slug: 'first-blood', achievementId: 'a-fb' }]);
    expect(d.plan.xpBack).toBe(8 + 25);
  });

  it('a trophy whose bonus event cannot be matched is relocked, never kept without its XP', () => {
    const d = planUndo(later({ achievementEventSlugs: {}, totalXP: 500 }));
    if (!d.ok) throw new Error('refused');
    expect(d.plan.relock.map((r) => r.slug)).toEqual(['first-blood', 'brain-drain']);
    expect(d.plan.xpBack).toBe(12 + 25 + 75);
  });

  it('only non-completion XP since (hours on an hour log): the streak replays over it', () => {
    const d = planUndo(
      later({
        later: [],
        eventsSince: [
          { id: 'ev1', createdAt: at(0), reason: 'quest_complete' },
          { id: 'evH', createdAt: at(30_000), reason: 'hours_logged' },
        ],
      }),
    );
    if (!d.ok) throw new Error('refused');
    // The hour log entry today still keeps the streak going: 3 → 4.
    expect(d.plan.streak).toEqual({ currentStreak: 4, multiplier: expect.closeTo(1 + (4 / 7) * 1.5, 5) });
    // No later completion can earn A's trophies, so both go back.
    expect(d.plan.relock).toHaveLength(2);
    expect(d.plan.rewriteReceipts).toEqual([]);
  });

  it('a trophy event since (another trophy) does not move the streak', () => {
    const d = planUndo(
      later({
        later: [],
        eventsSince: [
          { id: 'ev1', createdAt: at(0), reason: 'quest_complete' },
          { id: 'evX', createdAt: at(30_000), reason: 'achievement:chaos-agent' },
        ],
      }),
    );
    if (!d.ok) throw new Error('refused');
    expect(d.plan.streak).toEqual({ currentStreak: 3, multiplier: 1.64 });
  });

  it('a streak brought back since is kept, on top of what the streak would have been', () => {
    const d = planUndo(
      later({
        later: [],
        eventsSince: [
          { id: 'ev1', createdAt: at(0), reason: 'quest_complete' },
          { id: 'evH', createdAt: at(30_000), reason: 'hours_logged' },
          { id: 'evR', createdAt: at(40_000), reason: 'streak_repair:9' },
        ],
      }),
    );
    if (!d.ok) throw new Error('refused');
    expect(d.plan.streak).toEqual({ currentStreak: 13, multiplier: 2.5 });
  });
});
