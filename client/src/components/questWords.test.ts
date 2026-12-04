import { describe, expect, it } from 'vitest';
import { backDay, loadWord, priorityWords, questFacts } from './questWords';

describe('questFacts (W3.10 / N3.10)', () => {
  it('says the priority the member chose and the load in words, never the score', () => {
    expect(questFacts({ priorityTier: 'HIGH', mentalLoad: 5 })).toBe('High priority · Load: medium');
    expect(questFacts({ priorityTier: undefined, mentalLoad: 8 })).toBe('Normal priority · Load: high');
    expect(questFacts({ priorityTier: 'LOW', mentalLoad: 2 })).toBe('Low priority · Load: low');
  });
  it('reads a missing load as medium', () => {
    expect(loadWord(undefined)).toBe('medium');
    expect(priorityWords({ priorityTier: 'MED' })).toBe('Normal priority');
  });
});

describe('backDay (W3.12)', () => {
  // Friday 4 December 2026.
  const FRI = new Date(2026, 11, 4, 10, 0);

  it('is tomorrow when tomorrow is a work day, or the plan has not said', () => {
    expect(backDay([{ date: '2026-12-05', dayOff: false }], FRI)).toBe('tomorrow');
    expect(backDay([], FRI)).toBe('tomorrow');
    expect(backDay(null, FRI)).toBe('tomorrow');
  });

  it('names Monday when the weekend is off', () => {
    const days = [
      { date: '2026-12-04', dayOff: false },
      { date: '2026-12-05', dayOff: true },
      { date: '2026-12-06', dayOff: true },
      { date: '2026-12-07', dayOff: false },
    ];
    expect(backDay(days, FRI)).toBe(new Date(2026, 11, 7).toLocaleDateString(undefined, { weekday: 'long' }));
  });
});
