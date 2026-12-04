import { describe, expect, it } from 'vitest';
import { linkedQuestOnPlan } from './linkedQuest';

describe('linkedQuestOnPlan', () => {
  it('counts every open quest as on the plan: current, late and put off', () => {
    expect(linkedQuestOnPlan({ status: 'ACTIVE' })).toBe(true);
    expect(linkedQuestOnPlan({ status: 'RESCUE' })).toBe(true);
    expect(linkedQuestOnPlan({ status: 'NOT_TODAY' })).toBe(true);
  });

  it('a finished or missing quest is not', () => {
    expect(linkedQuestOnPlan({ status: 'COMPLETE' })).toBe(false);
    expect(linkedQuestOnPlan(undefined)).toBe(false);
  });
});
