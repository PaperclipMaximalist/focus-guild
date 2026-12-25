import { describe, expect, it } from 'vitest';
import { repaired, streakRepair } from './comeback.js';

const T = 1000;
/** Active days given as days before today. */
const on = (...ago: number[]) => new Set(ago.map((n) => T - n));

describe('streakRepair', () => {
  it('has nothing to say about a streak that is going', () => {
    expect(streakRepair(on(0, 1, 2, 3), [], T)).toBeNull();
    // This morning, before anything is finished: yesterday still counts.
    expect(streakRepair(on(1, 2, 3), [], T)).toBeNull();
  });

  it('asks for two days running, today first', () => {
    const before = [5, 6, 7, 8];
    expect(streakRepair(on(...before), [], T)).toMatchObject({ was: 4, toGo: 2 });
    expect(streakRepair(on(0, ...before), [], T)).toMatchObject({ was: 4, toGo: 1 });
    expect(streakRepair(on(1, ...before), [], T)).toMatchObject({ was: 4, toGo: 1 });
    expect(streakRepair(on(0, 1, ...before), [], T)).toMatchObject({ was: 4, toGo: 0 });
  });

  it('says whether today is already counted', () => {
    expect(streakRepair(on(0, 5, 6, 7), [], T)?.today).toBe(true);
    expect(streakRepair(on(1, 5, 6, 7), [], T)?.today).toBe(false);
  });

  it('works for a single missed day', () => {
    expect(streakRepair(on(2, 3, 4), [], T)).toMatchObject({ was: 3, toGo: 2 });
    expect(streakRepair(on(0, 1, 3, 4, 5), [], T)).toMatchObject({ was: 3, toGo: 0 });
  });

  it('starts over if the days back are broken again', () => {
    // Back for one day, then away: the run before now is that one day.
    expect(streakRepair(on(2, 5, 6, 7, 8), [], T)).toBeNull();
  });

  it('leaves short streaks and long absences alone', () => {
    expect(streakRepair(on(3, 4), [], T)).toBeNull();
    expect(streakRepair(on(16, 17, 18, 19), [], T)).toBeNull();
    expect(streakRepair(on(14, 15, 16, 17), [], T)).toMatchObject({ was: 4, toGo: 2 });
    expect(streakRepair(new Set(), [], T)).toBeNull();
  });

  it('gives one repair a fortnight', () => {
    const days = on(0, 1, 4, 5, 6);
    expect(streakRepair(days, [T], T)).toBeNull();
    expect(streakRepair(days, [T - 13], T)).toBeNull();
    expect(streakRepair(days, [T - 14], T)).toMatchObject({ was: 3, toGo: 0 });
  });
});

it('adds the old days to the new ones', () => {
  expect(repaired(1, 9)).toEqual({ currentStreak: 10, multiplier: 2.5 });
});
