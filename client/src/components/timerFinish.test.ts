import { describe, expect, it } from 'vitest';
import { finishMode, hasOpenSteps, restText } from './timerFinish';

describe('timer finish mode', () => {
  it('an ordinary quest completes', () => {
    expect(finishMode({ id: 'a' }, { id: 'a', subQuestTotal: 0, subQuestDone: 0 })).toBe('complete');
    expect(finishMode(undefined, undefined)).toBe('complete');
  });

  it('a step completes only itself', () => {
    expect(finishMode({ id: 's', parentQuestId: 'p' }, undefined)).toBe('step');
    expect(finishMode(undefined, { id: 's', parentQuestId: 'p' })).toBe('step');
  });

  it('a quest missing from a loaded list (a step started from its parent’s sheet) is a step', () => {
    expect(finishMode(undefined, undefined, true)).toBe('step');
    // Known as a top-level quest from the plan: not a step, whatever the list says.
    expect(finishMode({ id: 'a' }, undefined, true)).toBe('complete');
  });

  it('"Rest of" a quest with open steps only saves the time', () => {
    expect(finishMode({ id: 'p', hasOpenSteps: true }, undefined)).toBe('rest');
    expect(finishMode(undefined, { id: 'p', subQuestTotal: 4, subQuestDone: 1 })).toBe('rest');
    expect(hasOpenSteps({ id: 'p', subQuestTotal: 2, subQuestDone: 2 })).toBe(false);
  });

  it('says what the button does', () => {
    expect(restText(25)).toEqual({
      button: 'Save 25 min',
      note: 'Its steps are still open, so this saves your time and leaves the quest open.',
    });
    expect(restText(0).button).toBe('Done for now');
  });
});
