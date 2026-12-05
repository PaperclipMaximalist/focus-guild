import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { markPlanSeen, markWelcomeStarted, planSeen, showWelcome, subscribePlanSeen, welcomeStarted } from './welcome';

const base = { hidden: false, newcomer: false, started: false, checkedIn: false, planSeen: false };

describe('showWelcome (N4.4: the guide stays until steps 2 and 3 are done)', () => {
  it('shows for a newcomer with nothing yet', () => {
    expect(showWelcome({ ...base, newcomer: true })).toBe(true);
  });
  it('stays after the first quest once it has started, with the energy check or the Plan still to do', () => {
    expect(showWelcome({ ...base, started: true })).toBe(true);
    expect(showWelcome({ ...base, started: true, checkedIn: true })).toBe(true);
    expect(showWelcome({ ...base, started: true, planSeen: true })).toBe(true);
  });
  it('goes once the energy check is done and the Plan has been seen', () => {
    expect(showWelcome({ ...base, started: true, checkedIn: true, planSeen: true })).toBe(false);
  });
  it('never comes back once closed', () => {
    expect(showWelcome({ ...base, newcomer: true, hidden: true })).toBe(false);
    expect(showWelcome({ ...base, started: true, hidden: true })).toBe(false);
  });
  it('is never shown to a member who was not a newcomer when it would have started', () => {
    expect(showWelcome({ ...base })).toBe(false);
  });
});

describe('what the guide remembers, per member', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => void (store[k] = v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('remembers that it started, and that the Plan was seen, for that member only', () => {
    markWelcomeStarted('u1');
    expect(welcomeStarted('u1')).toBe(true);
    expect(welcomeStarted('u2')).toBe(false);
    markPlanSeen('u1');
    expect(planSeen('u1')).toBe(true);
    expect(planSeen('u2')).toBe(false);
  });
  it('tells Today when the Plan is first seen, once, and ignores a member not yet known', () => {
    const cb = vi.fn();
    const off = subscribePlanSeen(cb);
    markPlanSeen(null);
    markPlanSeen('u3');
    markPlanSeen('u3');
    off();
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
