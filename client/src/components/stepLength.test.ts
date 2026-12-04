import { describe, expect, it } from 'vitest';
import { DEFAULT_STEP_MINUTES, lengthChoices, splitForNewStep, type StepLike } from './stepLength';

const step = (id: string, estimatedMinutes: number, status = 'ACTIVE'): StepLike => ({ id, estimatedMinutes, status });

describe('splitForNewStep', () => {
  it('gives the first step all that is left of the quest', () => {
    expect(splitForNewStep({ estimatedMinutes: 240 }, [])).toEqual({ minutes: 240, rebalance: [] });
  });

  it('shares a 4h quest out evenly as steps are added one by one (SD2: 4 steps = 1h each)', () => {
    const parent = { estimatedMinutes: 240 };
    let steps: StepLike[] = [];
    for (let i = 0; i < 4; i += 1) {
      const { minutes, rebalance } = splitForNewStep(parent, steps);
      steps = steps.map((s) => ({ ...s, estimatedMinutes: rebalance.find((r) => r.id === s.id)?.minutes ?? s.estimatedMinutes }));
      steps.push(step(`s${i}`, minutes));
    }
    expect(steps.map((s) => s.estimatedMinutes)).toEqual([60, 60, 60, 60]);
    expect(steps.reduce((a, s) => a + s.estimatedMinutes, 0)).toBe(240);
  });

  it('takes off time already logged on the quest', () => {
    expect(splitForNewStep({ estimatedMinutes: 120, actualMinutes: 30 }, []).minutes).toBe(90);
  });

  it('stops splitting once a step has a length set by hand, and takes what is still uncovered', () => {
    const r = splitForNewStep({ estimatedMinutes: 240 }, [step('a', 120)]);
    expect(r).toEqual({ minutes: 120, rebalance: [] });
  });

  it('falls back to 30 minutes when nothing of the quest is left to share', () => {
    expect(splitForNewStep({ estimatedMinutes: 60 }, [step('a', 45), step('b', 30)]).minutes).toBe(DEFAULT_STEP_MINUTES);
    expect(splitForNewStep({ estimatedMinutes: 0 }, []).minutes).toBe(DEFAULT_STEP_MINUTES);
  });

  it('leaves finished steps alone and splits only what they did not cover', () => {
    const r = splitForNewStep({ estimatedMinutes: 240 }, [step('done', 60, 'COMPLETE'), step('a', 180)]);
    expect(r.minutes).toBe(90);
    expect(r.rebalance).toEqual([{ id: 'a', minutes: 90 }]);
  });

  it('rounds to five minutes', () => {
    const r = splitForNewStep({ estimatedMinutes: 100 }, [step('a', 50), step('b', 50)]);
    expect(r.minutes % 5).toBe(0);
    expect(r.rebalance.every((x) => x.minutes % 5 === 0)).toBe(true);
  });
});

describe('lengthChoices', () => {
  it('keeps an odd current length in order', () => {
    const c = lengthChoices(70);
    expect(c).toContain(70);
    expect([...c].sort((a, b) => a - b)).toEqual(c);
  });
  it('does not duplicate a standard length', () => {
    expect(lengthChoices(60).filter((m) => m === 60)).toHaveLength(1);
  });
});
