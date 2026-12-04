import { describe, expect, it } from 'vitest';
import {
  HOUR_LOG_PROBLEM,
  PARENT_PROBLEM,
  isLate,
  kindProblem,
  pushedDeadline,
  routineProblem,
  routineStatus,
  shownStatus,
  statusAfterDeadlineEdit,
  type KindAfterEdit,
} from './questRules.js';

const NOW = Date.parse('2026-12-03T17:20:00.000Z');
const DAY = 86_400_000;
const d = (ms: number) => new Date(NOW + ms);

describe('late is worked out from the deadline (QT2, NV1, SD6)', () => {
  it('an open quest past its deadline is late; a finished one never is', () => {
    expect(isLate({ status: 'ACTIVE', deadline: d(-1) }, NOW)).toBe(true);
    expect(isLate({ status: 'NOT_TODAY', deadline: d(-1) }, NOW)).toBe(true);
    expect(isLate({ status: 'COMPLETE', deadline: d(-1) }, NOW)).toBe(false);
    expect(isLate({ status: 'ACTIVE', deadline: d(1) }, NOW)).toBe(false);
    expect(isLate({ status: 'ACTIVE', deadline: null }, NOW)).toBe(false);
  });

  it('the status shown: RESCUE when late, ACTIVE otherwise, even if RESCUE was stored', () => {
    expect(shownStatus({ status: 'ACTIVE', deadline: d(-DAY) }, NOW)).toBe('RESCUE');
    expect(shownStatus({ status: 'RESCUE', deadline: d(DAY) }, NOW)).toBe('ACTIVE');
    expect(shownStatus({ status: 'RESCUE', deadline: null }, NOW)).toBe('ACTIVE');
    expect(shownStatus({ status: 'NOT_TODAY', deadline: d(-DAY) }, NOW)).toBe('NOT_TODAY');
    expect(shownStatus({ status: 'COMPLETE', deadline: d(-DAY) }, NOW)).toBe('COMPLETE');
  });
});

describe('statusAfterDeadlineEdit (QT3)', () => {
  it('a stored straggler given a future deadline, or none, is ACTIVE again', () => {
    expect(statusAfterDeadlineEdit('RESCUE', d(7 * DAY), NOW)).toBe('ACTIVE');
    expect(statusAfterDeadlineEdit('RESCUE', null, NOW)).toBe('ACTIVE');
  });
  it('leaves everything else alone, and never writes RESCUE', () => {
    expect(statusAfterDeadlineEdit('RESCUE', d(-DAY), NOW)).toBeUndefined();
    expect(statusAfterDeadlineEdit('RESCUE', undefined, NOW)).toBeUndefined();
    expect(statusAfterDeadlineEdit('ACTIVE', d(-DAY), NOW)).toBeUndefined();
    expect(statusAfterDeadlineEdit('NOT_TODAY', d(DAY), NOW)).toBeUndefined();
  });
});

describe('pushedDeadline (QT12)', () => {
  // The member's day ends at 08:00 UTC on Dec 4 (Pacific midnight).
  const todayEnds = Date.parse('2026-12-04T08:00:00.000Z');

  it('a quest 3 days late pushed 3 days lands 3 days after today, not today at 5 PM', () => {
    const old = new Date('2026-12-01T01:00:00.000Z'); // Mon Nov 30, 5 PM Pacific
    const pushed = pushedDeadline(old, 3, NOW, todayEnds);
    expect(pushed.toISOString()).toBe('2026-12-07T07:59:00.000Z'); // Sun Dec 6, 23:59 Pacific
    expect(pushed.getTime()).toBeGreaterThan(NOW);
  });

  it('pushing a late quest by one day always clears it', () => {
    const old = new Date(NOW - 30 * DAY);
    expect(pushedDeadline(old, 1, NOW, todayEnds).getTime()).toBeGreaterThan(NOW + 12 * 3_600_000);
  });

  it('a quest not late yet keeps its time of day and moves on from its deadline', () => {
    const old = d(2 * 3_600_000);
    expect(pushedDeadline(old, 1, NOW, todayEnds).getTime()).toBe(old.getTime() + DAY);
  });

  it('no deadline: counts from the end of today; days are clamped to 1..60', () => {
    expect(pushedDeadline(null, 1, NOW, todayEnds).toISOString()).toBe('2026-12-05T07:59:00.000Z');
    expect(pushedDeadline(null, 0, NOW, todayEnds).toISOString()).toBe('2026-12-05T07:59:00.000Z');
    expect(pushedDeadline(null, 999, NOW, todayEnds).getTime()).toBe(todayEnds - 60_000 + 60 * DAY);
  });
});

describe('routineProblem (QT7)', () => {
  it('refuses a quest with steps, and a step, with what to do instead', () => {
    expect(routineProblem({ hasSteps: true, isStep: false })).toMatch(/^A quest with steps cannot repeat\./);
    expect(routineProblem({ hasSteps: false, isStep: true })).toMatch(/^A step cannot repeat\./);
    expect(routineProblem({ hasSteps: false, isStep: false })).toBeNull();
  });
});

describe('kindProblem: an edit is judged on the quest as it will be', () => {
  const plain: KindAfterEdit = {
    isLog: false,
    isRoutine: false,
    wasRoutine: false,
    isStep: false,
    moves: false,
    hasSteps: false,
    newParent: null,
  };
  const quest = { isRecurring: false, isLog: false };

  it('a step made a main quest and an hour log in one save is allowed (the editor fixer’s case)', () => {
    // parentQuestId: null + openEnded: true on a stored step: no longer a step.
    expect(kindProblem({ ...plain, isLog: true, isStep: false, moves: true })).toBeNull();
  });

  it('a step made an hour log while staying a step is refused', () => {
    expect(kindProblem({ ...plain, isLog: true, isStep: true })).toEqual({ code: 'BAD_HOUR_LOG', message: HOUR_LOG_PROBLEM });
  });

  it('a main quest filed under a parent and made an hour log in one save is refused', () => {
    expect(kindProblem({ ...plain, isLog: true, isStep: true, moves: true, newParent: quest })?.code).toBe('BAD_HOUR_LOG');
  });

  it('an hour log with steps, or that repeats, is refused', () => {
    expect(kindProblem({ ...plain, isLog: true, hasSteps: true })?.code).toBe('BAD_HOUR_LOG');
    expect(kindProblem({ ...plain, isLog: true, isRoutine: true, wasRoutine: true })?.code).toBe('BAD_HOUR_LOG');
  });

  it('a step made a main quest and a routine in one save is allowed', () => {
    expect(kindProblem({ ...plain, isRoutine: true, isStep: false, moves: true })).toBeNull();
  });

  it('a quest made a routine while it stays a step, or is moved under a parent, is refused', () => {
    expect(kindProblem({ ...plain, isRoutine: true, isStep: true })?.code).toBe('BAD_ROUTINE');
    expect(kindProblem({ ...plain, isRoutine: true, isStep: true, moves: true, newParent: quest })?.code).toBe('BAD_ROUTINE');
    // A routine (from before) moved under a parent: refused, it would be a repeating step.
    expect(kindProblem({ ...plain, isRoutine: true, wasRoutine: true, isStep: true, moves: true, newParent: quest })?.code).toBe(
      'BAD_ROUTINE',
    );
  });

  it('a routine that stops repeating can be filed under a parent in the same save', () => {
    expect(kindProblem({ ...plain, isRoutine: false, wasRoutine: true, isStep: true, moves: true, newParent: quest })).toBeNull();
  });

  it('a routine kept as it is is not blocked from other edits', () => {
    expect(kindProblem({ ...plain, isRoutine: true, wasRoutine: true, isStep: true })).toBeNull();
  });

  it('the new parent may not be a routine or an hour log', () => {
    expect(kindProblem({ ...plain, isStep: true, moves: true, newParent: { isRecurring: true, isLog: false } })).toEqual({
      code: 'BAD_PARENT',
      message: PARENT_PROBLEM,
    });
    expect(kindProblem({ ...plain, isStep: true, moves: true, newParent: { isRecurring: false, isLog: true } })?.code).toBe(
      'BAD_PARENT',
    );
    expect(kindProblem({ ...plain, isStep: true, moves: true, newParent: quest })).toBeNull();
  });
});

describe('routineStatus: a put-off routine is listed as put off, not hidden', () => {
  it('NOT_TODAY stays; anything else open is ACTIVE', () => {
    expect(routineStatus({ status: 'NOT_TODAY' })).toBe('NOT_TODAY');
    expect(routineStatus({ status: 'ACTIVE' })).toBe('ACTIVE');
    expect(routineStatus({ status: 'RESCUE' })).toBe('ACTIVE');
  });
});
