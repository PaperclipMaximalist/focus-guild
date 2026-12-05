import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, type SchedulerConfigShape } from '../lib/api';
import {
  checkWholeNumber,
  createAutosaver,
  diffFromDefault,
  followSettingsSave,
  hoursAreEmpty,
  savedText,
  type PlanFollow,
  knownOverrides,
  mergeConfig,
  normalizeOverrides,
  sameValue,
  settingsBody,
  toggleDay,
  type PlannerOverrides,
  type SaveState,
} from './settingsForm';

const DEFAULTS: SchedulerConfigShape = {
  scoreWeights: { energy: 1.5, urgency: 2, batch: 0.5, monotony: 1.5, tedium: 0.8, cooldown: 0.8, session: 0.5, prefHour: 0.6 },
  workingHours: { startHour: 9, endHour: 18 },
  horizonDays: 7,
  softMaxBlockMin: 90,
  chronotype: 'standard',
};

const flushMicrotasks = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe('settings form: what is saved', () => {
  it('drops the legacy keys an old saved set may carry', () => {
    expect(knownOverrides({ weights: { urgency: 3 }, breakPolicy: {}, horizonDays: 5 })).toEqual({ horizonDays: 5 });
    expect(knownOverrides(null)).toEqual({});
  });

  it('sends only what differs from the defaults', () => {
    const current = mergeConfig(DEFAULTS, { chronotype: 'owl', workingHours: { startHour: 9, endHour: 21 } });
    expect(diffFromDefault(DEFAULTS, current)).toEqual({ chronotype: 'owl', workingHours: { endHour: 21 } });
  });

  it('a move back to a default sends the empty set, which clears the saved value', () => {
    const current = mergeConfig(DEFAULTS, { chronotype: 'standard' });
    expect(diffFromDefault(DEFAULTS, current)).toEqual({});
  });

  it('normalises a saved set that holds a default value, so it is not taken for a change', () => {
    expect(normalizeOverrides(DEFAULTS, { workingHours: { startHour: 9, endHour: 21 } as never, horizonDays: 7 }))
      .toEqual({ workingHours: { endHour: 21 } });
  });

  it('compares sets regardless of key order', () => {
    expect(sameValue({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 })).toBe(true);
    expect(sameValue({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameValue({}, {})).toBe(true);
    expect(sameValue({ chronotype: 'owl' }, {})).toBe(false);
  });

  // NV2, SV4: the old page compared the form with the defaults.
  it('after saving "Night owl" the form equals what is saved; choosing Standard again is a change', () => {
    const saved = normalizeOverrides(DEFAULTS, { chronotype: 'owl' });
    const form = diffFromDefault(DEFAULTS, mergeConfig(DEFAULTS, { chronotype: 'owl' }));
    expect(sameValue(form, saved)).toBe(true); // "Everything saved"
    const backToStandard = diffFromDefault(DEFAULTS, mergeConfig(DEFAULTS, { chronotype: 'standard' }));
    expect(sameValue(backToStandard, saved)).toBe(false); // must be saved
  });

  it('knows hours that leave no time', () => {
    expect(hoursAreEmpty({ startHour: 9, endHour: 9 })).toBe(true);
    expect(hoursAreEmpty({ startHour: 22, endHour: 6 })).toBe(false);
  });
});

describe('settings form: days I plan work (WD12)', () => {
  it('defaults to every day, and an untouched week saves nothing', () => {
    const current = mergeConfig(DEFAULTS, {});
    expect(current.workDays).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(diffFromDefault(DEFAULTS, current)).toEqual({});
  });

  it('a weekend off is saved as the days that are on, in order', () => {
    const current = mergeConfig(DEFAULTS, { workDays: [5, 1, 2, 3, 4] });
    expect(diffFromDefault(DEFAULTS, current)).toEqual({ workDays: [1, 2, 3, 4, 5] });
  });

  it('keeps a saved week, drops a broken one', () => {
    expect(knownOverrides({ workDays: [1, 3, 3, 9, 'x'] })).toEqual({ workDays: [1, 3] });
    expect(knownOverrides({ workDays: [] })).toEqual({});
    expect(normalizeOverrides(DEFAULTS, { workDays: [0, 1, 2, 3, 4, 5, 6] })).toEqual({});
  });

  it('toggles one day, and never turns the last one off', () => {
    expect(toggleDay([0, 1, 2, 3, 4, 5, 6], 6)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(toggleDay([1, 2], 0)).toEqual([0, 1, 2]);
    expect(toggleDay([3], 3)).toEqual([3]);
  });
});

describe('settings form: number fields take what the server takes (SV11)', () => {
  it('takes a whole number in range', () => {
    expect(checkWholeNumber('14', 1, 30, 'Planning horizon', 'days')).toEqual({ ok: true, value: 14 });
    expect(checkWholeNumber(' 30 ', 1, 30, 'Planning horizon', 'days')).toEqual({ ok: true, value: 30 });
  });

  it('refuses a decimal with a plain sentence', () => {
    expect(checkWholeNumber('2.5', 1, 30, 'Planning horizon', 'days')).toEqual({
      ok: false,
      message: 'Planning horizon must be a whole number, from 1 to 30 days.',
    });
  });

  it('refuses out of range and empty', () => {
    expect(checkWholeNumber('0', 1, 30, 'Planning horizon', 'days')).toEqual({
      ok: false,
      message: 'Planning horizon must be from 1 to 30 days.',
    });
    expect(checkWholeNumber('500', 15, 480, 'Longest single block', 'minutes')).toMatchObject({ ok: false });
    expect(checkWholeNumber('', 1, 30, 'Planning horizon', 'days')).toEqual({
      ok: false,
      message: 'Planning horizon needs a number, from 1 to 30 days.',
    });
  });
});

describe('settings form: saving as the member goes (SV5, SD10)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const make = (save: (v: PlannerOverrides) => Promise<void>) => {
    const states: SaveState['kind'][] = [];
    const savedValues: PlannerOverrides[] = [];
    const a = createAutosaver<PlannerOverrides>({
      initial: {},
      save,
      same: sameValue,
      delayMs: 600,
      onState: (s) => states.push(s.kind),
      onSaved: (v) => savedValues.push(v),
    });
    return { a, states, savedValues };
  };

  it('saves once after a pause, however many changes came first', async () => {
    const save = vi.fn(() => Promise.resolve());
    const { a, states, savedValues } = make(save);
    a.change({ horizonDays: 8 });
    a.change({ horizonDays: 9 });
    a.change({ horizonDays: 10 });
    expect(a.dirty()).toBe(true);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ horizonDays: 10 });
    expect(savedValues).toEqual([{ horizonDays: 10 }]);
    expect(a.state().kind).toBe('saved');
    expect(a.dirty()).toBe(false);
    expect(states).toContain('pending');
    expect(states).toContain('saving');
  });

  it('a change back to what is saved sends nothing', async () => {
    const save = vi.fn(() => Promise.resolve());
    const { a } = make(save);
    a.change({ chronotype: 'owl' });
    a.change({});
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).not.toHaveBeenCalled();
    expect(a.state().kind).toBe('idle');
    expect(a.dirty()).toBe(false);
  });

  it('a move back to the defaults after a save is saved (the empty set)', async () => {
    const save = vi.fn(() => Promise.resolve());
    const { a } = make(save);
    a.reset({ chronotype: 'owl' });
    a.change({});
    await vi.advanceTimersByTimeAsync(600);
    expect(save).toHaveBeenCalledWith({});
  });

  it('leaving the page sends a waiting change at once', async () => {
    const save = vi.fn(() => Promise.resolve());
    const { a } = make(save);
    a.change({ workingHours: { startHour: 9, endHour: 23.5 } });
    await a.flush();
    expect(save).toHaveBeenCalledWith({ workingHours: { startHour: 9, endHour: 23.5 } });
    expect(a.dirty()).toBe(false);
  });

  it('a change made while a save is running is sent after it', async () => {
    let finish: () => void = () => undefined;
    const save = vi.fn(() => new Promise<void>((r) => { finish = r; }));
    const { a } = make(save);
    a.change({ horizonDays: 8 });
    await vi.advanceTimersByTimeAsync(600);
    a.change({ horizonDays: 12 });
    expect(save).toHaveBeenCalledTimes(1);
    finish();
    await flushMicrotasks();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith({ horizonDays: 12 });
    finish();
    await flushMicrotasks();
    expect(a.state().kind).toBe('saved');
  });

  it('a failed save says why in a sentence (never raw validation JSON), stays unsaved, and can be tried again', async () => {
    const save = vi.fn()
      .mockRejectedValueOnce(new ApiRequestError('BAD_REQUEST', '[ { "expected": "int", "code": "invalid_type", "path": ["horizonDays"] } ]'))
      .mockResolvedValueOnce(undefined);
    const a = createAutosaver<PlannerOverrides>({ initial: {}, save, same: sameValue, delayMs: 600 });
    a.change({ horizonDays: 8 });
    await vi.advanceTimersByTimeAsync(600);
    const st = a.state();
    expect(st.kind).toBe('error');
    const message = st.kind === 'error' ? st.message : '';
    expect(message).not.toMatch(/[[{]|BAD_REQUEST|invalid_type/);
    expect(message).toMatch(/\.$/);
    expect(a.dirty()).toBe(true);
    await a.retry();
    expect(save).toHaveBeenCalledTimes(2);
    expect(a.state().kind).toBe('saved');
  });

  it('holds while the form is invalid, then saves the next valid change', async () => {
    const save = vi.fn(() => Promise.resolve());
    const { a } = make(save);
    a.change({ workingHours: { startHour: 9, endHour: 20 } });
    a.cancel();
    expect(a.dirty()).toBe(false);
    await a.flush();
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).not.toHaveBeenCalled();
    a.change({ workingHours: { startHour: 9, endHour: 21 } });
    await vi.advanceTimersByTimeAsync(600);
    expect(save).toHaveBeenCalledWith({ workingHours: { startHour: 9, endHour: 21 } });
  });

  it('a reset drops what was waiting, and a save that ends after it does not overwrite it', async () => {
    let finish: () => void = () => undefined;
    const save = vi.fn(() => new Promise<void>((r) => { finish = r; }));
    const { a, savedValues } = make(save);
    a.change({ horizonDays: 8 });
    await vi.advanceTimersByTimeAsync(600);
    a.reset({});
    finish();
    await flushMicrotasks();
    expect(savedValues).toEqual([]);
    expect(a.state().kind).toBe('idle');
    expect(a.dirty()).toBe(false);
  });
});

describe('settings form: "Plan updated" only when a re-plan answered (S3.3)', () => {
  const follow = (over: Partial<PlanFollow> & { stamps?: Array<{ generatedAt: string | null; error: string | null }> } = {}) => {
    const stamps = over.stamps ?? [{ generatedAt: 'a', error: null }, { generatedAt: 'b', error: null }];
    let i = 0;
    return {
      fetch: vi.fn(async () => true),
      notify: vi.fn(),
      whenPlanned: vi.fn(async () => undefined),
      stamp: vi.fn(() => stamps[Math.min(i++, stamps.length - 1)]!),
      ...over,
    };
  };

  it('the server re-planned: reads the plan once, asks for no second re-plan, and says Plan updated', async () => {
    const p = follow();
    expect(await followSettingsSave(true, p)).toBe(true);
    expect(p.fetch).toHaveBeenCalledTimes(1);
    expect(p.notify).not.toHaveBeenCalled();
  });

  it('the server did not: asks for a re-plan and says Plan updated once a new plan answered', async () => {
    const p = follow();
    expect(await followSettingsSave(false, p)).toBe(true);
    expect(p.notify).toHaveBeenCalledTimes(1);
    expect(p.whenPlanned).toHaveBeenCalledTimes(1);
    expect(p.fetch).not.toHaveBeenCalled();
  });

  it('no new plan, or a failed one, is only "Saved."', async () => {
    expect(await followSettingsSave(false, follow({ stamps: [{ generatedAt: 'a', error: null }] }))).toBe(false);
    expect(await followSettingsSave(false, follow({ stamps: [{ generatedAt: null, error: null }] }))).toBe(false);
    expect(
      await followSettingsSave(false, follow({ stamps: [{ generatedAt: 'a', error: null }, { generatedAt: 'b', error: 'Offline' }] })),
    ).toBe(false);
  });

  it('the bar’s words', () => {
    expect(savedText(true)).toBe('Saved. Plan updated.');
    expect(savedText(false)).toBe('Saved.');
  });
});

describe('settingsBody: a save always says which days are on (PD1)', () => {
  it('sends all seven days when none is off, so clearing a day off reaches the server', () => {
    expect(settingsBody(DEFAULTS, {})).toEqual({ workDays: [0, 1, 2, 3, 4, 5, 6] });
    expect(settingsBody(null, { chronotype: 'owl' })).toEqual({ chronotype: 'owl', workDays: [0, 1, 2, 3, 4, 5, 6] });
  });

  it('keeps the member’s own days, cleaned', () => {
    expect(settingsBody(DEFAULTS, { workDays: [5, 1, 2, 3, 4] })).toEqual({ workDays: [1, 2, 3, 4, 5] });
  });

  it('falls back to the server’s default week when it has one', () => {
    expect(settingsBody({ ...DEFAULTS, workDays: [1, 2, 3, 4, 5] } as never, {})).toEqual({ workDays: [1, 2, 3, 4, 5] });
  });
});
