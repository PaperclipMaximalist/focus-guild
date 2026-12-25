import { describe, expect, it } from 'vitest';
import { callFrom, callHabit, judgeCall, readCall } from './timeCall.js';

describe('judging a time call', () => {
  it('pays for a call that lands, the same whether it ran over or under', () => {
    expect(judgeCall({ called: 40, actual: 44 })).toMatchObject({ tier: 'dead-on', xp: 10 });
    expect(judgeCall({ called: 40, actual: 36 })).toMatchObject({ tier: 'dead-on', xp: 10 });
    expect(judgeCall({ called: 40, actual: 50 })).toMatchObject({ tier: 'close', xp: 5 });
    expect(judgeCall({ called: 40, actual: 30 })).toMatchObject({ tier: 'close', xp: 5 });
    expect(judgeCall({ called: 40, actual: 51 })).toMatchObject({ tier: 'off', xp: 0 });
  });

  it('gives short calls a couple of minutes, and does not judge a quest that was already finished', () => {
    expect(judgeCall({ called: 5, actual: 7 })?.tier).toBe('dead-on');
    expect(judgeCall({ called: 5, actual: 8 })?.tier).toBe('close');
    expect(judgeCall({ called: 5, actual: 2 })).toBeNull();
  });

  it('reads a request body, and treats anything unreadable as no call', () => {
    expect(callFrom({ call: { called: 25, actual: 26 } })?.xp).toBe(10);
    for (const odd of [null, {}, 'x', { call: 5 }, { call: { called: 0, actual: 9 } }, { call: { called: 25.5, actual: 9 } }]) {
      expect(callFrom(odd)).toBeNull();
    }
  });

  it('judges a stored call again rather than trusting its XP', () => {
    expect(readCall({ call: { called: 25, actual: 60, tier: 'dead-on', xp: 999 } })).toMatchObject({ tier: 'off', xp: 0 });
    expect(readCall({ xp: 5 })).toBeNull();
  });

  it('states a habit only after five calls', () => {
    const four = [30, 40, 45, 60].map((actual) => ({ called: 30, actual }));
    expect(callHabit(four)).toEqual({ calls: 4, landed: 1, ratio: null });
    expect(callHabit([...four, { called: 30, actual: 42 }])).toEqual({ calls: 5, landed: 1, ratio: 1.4 });
    expect(callHabit([])).toEqual({ calls: 0, landed: 0, ratio: null });
  });
});
