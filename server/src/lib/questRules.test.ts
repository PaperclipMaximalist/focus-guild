import { describe, expect, it } from 'vitest';
import { isLate, pushedDeadline, routineProblem, shownStatus, statusAfterDeadlineEdit } from './questRules.js';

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
