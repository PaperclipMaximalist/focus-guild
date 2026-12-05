import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MASCOT_EVENTS, linesFor } from '../lib/mascotLines';
import { duckReact, useMascotStore } from './useMascotStore';

const reset = () => useMascotStore.setState({ enabled: true, mood: 'idle', message: null, beat: 0, priority: 0 });

describe('the mascot store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useMascotStore.getState().dismiss();
    reset();
  });
  afterEach(() => vi.useRealTimers());

  it('says a line for an event, with its mood, and bumps the beat', () => {
    duckReact('questDone');
    const s = useMascotStore.getState();
    expect(linesFor('questDone', undefined)).toContain(s.message);
    expect(s.mood).toBe(MASCOT_EVENTS.questDone.mood);
    expect(s.beat).toBe(1);
  });

  it('clears the line by itself after a few seconds', () => {
    duckReact('logged');
    vi.advanceTimersByTime(6000);
    const s = useMascotStore.getState();
    expect(s.message).toBeNull();
    expect(s.mood).toBe('idle');
  });

  it('lets only a more important event cut in, but always answers a tap', () => {
    duckReact('questDone'); // priority 2
    const first = useMascotStore.getState().message;
    duckReact('logged'); // priority 1: waits
    expect(useMascotStore.getState().message).toBe(first);
    duckReact('levelUp'); // priority 3: cuts in
    expect(linesFor('levelUp', undefined)).toContain(useMascotStore.getState().message);
    duckReact('poke'); // equal priority, but asked for
    expect(linesFor('poke', undefined)).toContain(useMascotStore.getState().message);
  });

  it('is silent when turned off', () => {
    useMascotStore.getState().setEnabled(false);
    duckReact('questDone');
    const s = useMascotStore.getState();
    expect(s.enabled).toBe(false);
    expect(s.message).toBeNull();
    expect(s.beat).toBe(0);
  });

  it('dismisses at once', () => {
    duckReact('achievement');
    useMascotStore.getState().dismiss();
    expect(useMascotStore.getState().message).toBeNull();
    expect(useMascotStore.getState().priority).toBe(0);
  });

  it('keeps the panel’s resting face for the dock, and lets it go (R3.10)', () => {
    useMascotStore.getState().setRestingFace('sleepy');
    expect(useMascotStore.getState().restingFace).toBe('sleepy');
    duckReact('poke'); // a reaction does not change the resting face
    expect(useMascotStore.getState().restingFace).toBe('sleepy');
    useMascotStore.getState().setRestingFace(null);
    expect(useMascotStore.getState().restingFace).toBeNull();
  });

  it('says a time-logged line, not a seal line, for time logged (S4.13, contract 9)', () => {
    duckReact('timeLogged', 75);
    const s = useMascotStore.getState();
    expect(linesFor('timeLogged', 75)).toContain(s.message);
    expect(s.message).not.toMatch(/seal/);
    expect(s.mood).toBe(MASCOT_EVENTS.timeLogged.mood);
  });
});
