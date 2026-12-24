import { describe, expect, it } from 'vitest';
import { callChoices, callText, habitText, legPct, questsAway, sittingText } from './journeyWords';

describe('journey words', () => {
  it('counts quests to go from what quests usually earn', () => {
    expect(questsAway(30, null)).toBeNull();
    expect(questsAway(3, 8)).toBe('About one quest');
    expect(questsAway(17, 8)).toBe('About 3 quests');
  });

  it('measures the current stretch only', () => {
    expect(legPct({ km: 50, next: { index: 2, km: 70, fromKm: 30, toGo: 20 } })).toBe(50);
    expect(legPct({ km: 0, next: { index: 0, km: 5, fromKm: 0, toGo: 5 } })).toBe(0);
  });

  it('states a miss as a fact', () => {
    expect(callText({ called: 25, actual: 27, tier: 'dead-on', xp: 10 })).toBe('Called 25 min, took 27. Dead on, +10 XP');
    expect(callText({ called: 25, actual: 60, tier: 'off', xp: 0 })).toBe('Called 25 min, took 60');
  });

  it('describes the habit once there is one', () => {
    expect(habitText({ calls: 4, landed: 1, ratio: null })).toMatch(/^1 more call /);
    expect(habitText({ calls: 9, landed: 3, ratio: 1.4 })).toBe('Things usually take you 1.4 times as long as you call.');
    expect(habitText({ calls: 9, landed: 3, ratio: 0.7 })).toContain('70%');
    expect(habitText({ calls: 9, landed: 8, ratio: 1 })).toContain('about right');
  });

  it('offers five different round times, the planned one among them', () => {
    expect(callChoices(30)).toEqual([15, 25, 30, 45, 60]);
    expect(callChoices(5)).toEqual([5, 10, 15, 20, 25]);
    for (const n of [5, 10, 15, 25, 45, 60, 90, 120, 240]) {
      const c = callChoices(n);
      expect(new Set(c).size).toBe(5);
      expect(c).toContain(n);
      expect(Math.min(...c)).toBeGreaterThanOrEqual(5);
    }
  });
});

describe('a sitting', () => {
  it('says what claims the bounty, and what is left of it once some is in', () => {
    expect(sittingText({ minutes: 25, done: 0 })).toBe('for 25 min on it, finished or not');
    expect(sittingText({ minutes: 25, done: 15 })).toBe('for 10 min more on it');
  });
});
