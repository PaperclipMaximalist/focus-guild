import { describe, expect, it } from 'vitest';
import { ALL_LIT, NONE_LIT, worldsFor } from './worlds';

describe('worldsFor', () => {
  it('gives each quest its own world on a day of five or fewer', () => {
    expect(worldsFor(0, 3)).toEqual({ shown: 3, lit: 0 });
    expect(worldsFor(2, 3)).toEqual({ shown: 3, lit: 2 });
    expect(worldsFor(5, 5)).toEqual(ALL_LIT);
  });

  it('shares five worlds out on a longer day', () => {
    expect(worldsFor(0, 12)).toEqual(NONE_LIT);
    expect(worldsFor(1, 12).lit).toBe(1); // the first quest always lights one
    expect(worldsFor(6, 12).lit).toBe(2);
    expect(worldsFor(11, 12).lit).toBe(4); // the last world waits for the last quest
    expect(worldsFor(12, 12)).toEqual(ALL_LIT);
  });

  it('never goes backwards as quests are completed', () => {
    for (const total of [1, 4, 5, 6, 9, 30]) {
      let was = 0;
      for (let done = 0; done <= total; done++) {
        const { shown, lit } = worldsFor(done, total);
        expect(lit).toBeGreaterThanOrEqual(was);
        expect(lit).toBeLessThanOrEqual(shown);
        was = lit;
      }
    }
  });

  it('shows five waiting worlds on an empty day, and survives odd numbers', () => {
    expect(worldsFor(0, 0)).toEqual(NONE_LIT);
    expect(worldsFor(3, 0)).toEqual(NONE_LIT);
    expect(worldsFor(NaN, 4)).toEqual({ shown: 4, lit: 0 });
    expect(worldsFor(9, 4)).toEqual({ shown: 4, lit: 4 });
  });
});
