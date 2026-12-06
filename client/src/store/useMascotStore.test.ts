import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MASCOT_EVENTS, linesFor } from '../lib/mascotLines';
import { DAILY_SEAL, dockSpeaks, duckReact, noteSeal, noteSealFailed, resetSeals, takeBack, useMascotStore } from './useMascotStore';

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

  it('remembers which event a line is for, and forgets it with the line (R5.5)', () => {
    duckReact('undo');
    expect(useMascotStore.getState().event).toBe('undo');
    vi.advanceTimersByTime(6000);
    expect(useMascotStore.getState().event).toBeNull();
  });
});

describe('one Tock speaks on Today (R5.5, N5.8)', () => {
  const panelSays = 'first up: Draft notes. i’ve got the stamp.';
  it('keeps the dock quiet on Today for a seal, an undo and the hello', () => {
    for (const event of ['questDone', 'undo', 'welcome', 'greetAfternoon', 'greetWorkEvening', 'greetEvening'] as const) {
      expect(dockSpeaks({ message: 'x', event, onMainPage: true, panelSays })).toBe(false);
      // every other page keeps the bubble
      expect(dockSpeaks({ message: 'x', event, onMainPage: false, panelSays: null })).toBe(true);
    }
  });

  it('still answers a tap and says news the panel does not say on Today', () => {
    for (const event of ['poke', 'levelUp', 'achievement', 'streak', 'timeLogged'] as const) {
      expect(dockSpeaks({ message: 'x', event, onMainPage: true, panelSays })).toBe(true);
    }
  });

  it('never says the very words the panel shows', () => {
    expect(dockSpeaks({ message: panelSays, event: 'poke', onMainPage: true, panelSays })).toBe(false);
    expect(dockSpeaks({ message: null, event: null, onMainPage: false, panelSays: null })).toBe(false);
  });

  it('holds the panel’s line, and lets it go', () => {
    useMascotStore.getState().setPanelSays(panelSays);
    expect(useMascotStore.getState().panelSays).toBe(panelSays);
    useMascotStore.getState().setPanelSays(null);
    expect(useMascotStore.getState().panelSays).toBeNull();
  });
});

describe('an Undo takes down the reward line its completion raised (round 5B)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useMascotStore.getState().dismiss();
    reset();
    resetSeals();
  });
  afterEach(() => vi.useRealTimers());

  /** One completion as the app runs it: the seal at the tap, then the answer's lines. */
  const seal = (id: string, ...rewards: Array<'achievement' | 'levelUp' | 'streak'>) => {
    noteSeal(id);
    duckReact('questDone');
    for (const r of rewards) duckReact(r, r === 'achievement' ? 1 : 3);
  };
  /** useCompleteQuest's Undo: the undo line, then "fg:quest-uncompleted". */
  const undo = (id: string) => {
    duckReact('undo');
    takeBack(id);
  };

  it('takes a trophy line down at once when its quest is undone, and says the undo line', () => {
    seal('a', 'achievement');
    expect(useMascotStore.getState().event).toBe('achievement');
    expect(useMascotStore.getState().source).toBe('a');
    undo('a');
    const s = useMascotStore.getState();
    expect(s.event).toBe('undo');
    expect(linesFor('undo', undefined)).toContain(s.message);
    expect(s.source).toBeNull();
    // On Today the dock keeps the undo bubble closed: the panel says "taken back" alone.
    expect(dockSpeaks({ message: s.message, event: s.event, onMainPage: true, panelSays: null })).toBe(false);
  });

  it('takes down a quest-done line and a level-up line of the undone quest too', () => {
    seal('a');
    expect(useMascotStore.getState().event).toBe('questDone');
    undo('a');
    expect(useMascotStore.getState().event).toBe('undo');

    useMascotStore.getState().dismiss();
    seal('b');
    vi.advanceTimersByTime(500);
    duckReact('levelUp');
    expect(useMascotStore.getState().event).toBe('levelUp');
    undo('b');
    expect(useMascotStore.getState().event).toBe('undo');
  });

  it('keeps a trophy line for something that was not undone', () => {
    seal('a', 'achievement');
    noteSeal('b');
    duckReact('questDone'); // b's line stays quiet under the trophy
    undo('b');
    const s = useMascotStore.getState();
    expect(s.event).toBe('achievement');
    expect(s.source).toBe('a');
  });

  it('gives a trophy from elsewhere, long after a seal, to no completion', () => {
    seal('a');
    useMascotStore.getState().dismiss();
    vi.advanceTimersByTime(4000);
    duckReact('achievement', 2); // a check-in's trophy, say
    expect(useMascotStore.getState().source).toBeNull();
    undo('a');
    expect(useMascotStore.getState().event).toBe('achievement');
  });

  it('takes down a routine’s reward line when that routine is undone', () => {
    duckReact('questDone'); // a routine: no seal at the tap
    duckReact('achievement', 1);
    expect(useMascotStore.getState().source).toBe(DAILY_SEAL);
    undo('routine-1');
    expect(useMascotStore.getState().event).toBe('undo');
  });

  it('keeps a routine’s reward line when a sealed quest is undone', () => {
    noteSeal('a');
    noteSealFailed('a');
    duckReact('questDone');
    duckReact('achievement', 1);
    undo('a');
    expect(useMascotStore.getState().event).toBe('achievement');
  });

  it('matches answers to seals in order, even when a seal fails', () => {
    noteSeal('a');
    noteSeal('b');
    noteSealFailed('a');
    duckReact('questDone');
    expect(useMascotStore.getState().source).toBe('b');
  });
});
