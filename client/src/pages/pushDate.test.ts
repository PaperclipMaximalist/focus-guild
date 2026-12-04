import { describe, expect, it } from 'vitest';
import { pushedDeadline, pushLabel } from './pushDate';

// Thursday 3 December 2026, 5:20 pm local.
const now = new Date(2026, 11, 3, 17, 20);

describe('pushedDeadline', () => {
  it('moves a quest days late to N days from today, so it is no longer late (QT12)', () => {
    const due = new Date(2026, 10, 30, 17, 0); // Mon Nov 30, 5 PM
    const d = pushedDeadline(due.toISOString(), 3, now);
    expect(d.getTime()).toBeGreaterThan(now.getTime());
    expect([d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([11, 6, 17, 0]);
  });

  it('a one-day push of a late quest lands tomorrow, never today', () => {
    const due = new Date(2026, 10, 1, 9, 0);
    const d = pushedDeadline(due, 1, now);
    expect([d.getDate(), d.getHours()]).toEqual([4, 9]);
  });

  it('moves a deadline still ahead N days on from where it is', () => {
    const due = new Date(2026, 11, 5, 12, 0);
    const d = pushedDeadline(due, 7, now);
    expect([d.getMonth(), d.getDate(), d.getHours()]).toEqual([11, 12, 12]);
  });

  it('gives a quest with no deadline the end of the day N days out', () => {
    const d = pushedDeadline(null, 1, now);
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([4, 23, 59]);
  });
});

describe('pushLabel', () => {
  it('says Tomorrow for the next day', () => {
    expect(pushLabel(new Date(2026, 11, 4, 9), now)).toBe('Tomorrow');
  });
  it('names the date otherwise', () => {
    const d = new Date(2026, 11, 6, 9);
    expect(pushLabel(d, now)).toBe(d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }));
  });
  it('adds the year when it is not this one', () => {
    expect(pushLabel(new Date(2027, 0, 2), now)).toMatch(/2027/);
  });
});
