/** Where an open quest stands: the same answer on every page (QT2, QT3, NV1). */

import { describe, expect, it } from 'vitest';
import { isCurrent, isLate, isPutOff } from './questState';

const NOW = Date.parse('2026-12-03T12:00:00Z');
const past = '2026-12-02T23:59:00Z';
const future = '2026-12-04T23:59:00Z';

describe('questState', () => {
  it('an active quest is current, and late once its deadline has passed', () => {
    expect(isCurrent({ status: 'ACTIVE', deadline: future })).toBe(true);
    expect(isLate({ status: 'ACTIVE', deadline: future }, NOW)).toBe(false);
    expect(isLate({ status: 'ACTIVE', deadline: past }, NOW)).toBe(true);
    expect(isLate({ status: 'ACTIVE', deadline: null }, NOW)).toBe(false);
  });

  it('a stored RESCUE means the same as ACTIVE: late only by its deadline', () => {
    expect(isCurrent({ status: 'RESCUE', deadline: past })).toBe(true);
    expect(isLate({ status: 'RESCUE', deadline: past }, NOW)).toBe(true);
    expect(isLate({ status: 'RESCUE', deadline: future }, NOW)).toBe(false);
  });

  it('a put-off quest is neither current nor late', () => {
    const q = { status: 'NOT_TODAY' as const, deadline: past };
    expect(isPutOff(q)).toBe(true);
    expect(isCurrent(q)).toBe(false);
    expect(isLate(q, NOW)).toBe(false);
  });

  it('a finished quest is none of them', () => {
    const q = { status: 'COMPLETE' as const, deadline: past };
    expect([isPutOff(q), isCurrent(q), isLate(q, NOW)]).toEqual([false, false, false]);
  });

  it('a deadline it cannot read is not late', () => {
    expect(isLate({ status: 'ACTIVE', deadline: 'soon' }, NOW)).toBe(false);
  });
});
