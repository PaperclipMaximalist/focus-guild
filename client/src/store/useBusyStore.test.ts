/**
 * Busy times (SD3, WD6): which fall on a day, the Energy check's one line,
 * the sheet's checks, and that a change says the plan's inputs changed.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  (globalThis as { window?: unknown }).window = new EventTarget();
});

vi.mock('../lib/api', () => ({
  api: { busy: { list: vi.fn(), add: vi.fn(), remove: vi.fn() } },
  errorText: () => 'Something went wrong. Try again.',
}));

import { api } from '../lib/api';
import { onPlanInputsChanged } from '../lib/planEvents';
import {
  busyLine,
  checkBusyForm,
  defaultStart,
  entriesOn,
  fallsOn,
  hhmmOf,
  isoDay,
  minutesOf,
  repeatsText,
  useBusyStore,
} from './useBusyStore';

// Thursday 3 December 2026.
const THU = new Date(2026, 11, 3, 12, 0);

describe('which busy times fall on a day', () => {
  it('pads the date the way the contract stores it', () => {
    expect(isoDay(new Date(2026, 2, 4))).toBe('2026-03-04');
  });

  it('a one-off falls on its own date only; a repeat on its weekdays', () => {
    expect(fallsOn({ date: '2026-12-03' }, THU)).toBe(true);
    expect(fallsOn({ date: '2026-12-04' }, THU)).toBe(false);
    expect(fallsOn({ days: [1, 4] }, THU)).toBe(true);
    expect(fallsOn({ days: [1, 3] }, THU)).toBe(false);
  });

  it('lists the day’s entries earliest first', () => {
    const on = entriesOn(
      [
        { id: 'b', startMin: 14 * 60, endMin: 15 * 60, days: [4] },
        { id: 'x', startMin: 9 * 60, endMin: 10 * 60, days: [1] },
        { id: 'a', startMin: 10 * 60, endMin: 11 * 60, date: '2026-12-03' },
      ],
      THU,
    );
    expect(on.map((e) => e.id)).toEqual(['a', 'b']);
  });
});

describe('the Energy check’s line', () => {
  it('names how many and when', () => {
    const line = busyLine(
      [
        { startMin: 14 * 60, endMin: 15 * 60, days: [4] },
        { startMin: 10 * 60, endMin: 11 * 60, date: '2026-12-03' },
      ],
      THU,
    );
    expect(line).toMatch(/^2 busy times today: 10:00\s?(AM)? to 11:00\s?(AM)?, 2:00\s?(PM)? to 3:00\s?(PM)?$|^2 busy times today: 10:00 to 11:00, 14:00 to 15:00$/);
  });

  it('says nothing on a day with none', () => {
    expect(busyLine([{ startMin: 60, endMin: 120, days: [1] }], THU)).toBeNull();
  });

  it('one is "1 busy time"', () => {
    expect(busyLine([{ startMin: 600, endMin: 660, days: [4] }], THU)).toMatch(/^1 busy time today: /);
  });
});

describe('the sheet', () => {
  const base = { title: '', start: '10:00', end: '11:00', repeat: false, days: [] as number[], date: THU, defaultTitle: 'Busy' };

  it('a meeting with no name is "Busy" on the day being looked at', () => {
    expect(checkBusyForm(base)).toEqual({ ok: true, entry: { title: 'Busy', startMin: 600, endMin: 660, date: '2026-12-03' } });
  });

  it('a repeat sends its weekdays, in order, once each', () => {
    expect(checkBusyForm({ ...base, title: ' Lecture ', repeat: true, days: [3, 1, 3] })).toEqual({
      ok: true,
      entry: { title: 'Lecture', startMin: 600, endMin: 660, days: [1, 3] },
    });
  });

  it('refuses an end before the start, a repeat with no day, and an empty time', () => {
    expect(checkBusyForm({ ...base, end: '09:00' })).toMatchObject({ ok: false, message: 'The end must be after the start.' });
    expect(checkBusyForm({ ...base, repeat: true })).toMatchObject({ ok: false });
    expect(checkBusyForm({ ...base, start: '' })).toMatchObject({ ok: false, message: 'Pick a start time.' });
  });

  it('reads and writes the time boxes', () => {
    expect(minutesOf('09:30')).toBe(570);
    expect(minutesOf('25:00')).toBeNull();
    expect(hhmmOf(570)).toBe('09:30');
    expect(hhmmOf(1440)).toBe('00:00');
  });

  it('starts at the next half hour today, at 9:00 on another day', () => {
    expect(defaultStart(new Date(2026, 11, 3).getTime(), new Date(2026, 11, 3, 10, 5).getTime())).toBe(10 * 60 + 30);
    expect(defaultStart(new Date(2026, 11, 3).getTime(), new Date(2026, 11, 3, 10, 30).getTime())).toBe(11 * 60);
    expect(defaultStart(new Date(2026, 11, 4).getTime(), new Date(2026, 11, 3, 10, 5).getTime())).toBe(9 * 60);
  });

  it('says when a repeat comes round', () => {
    expect(repeatsText({ days: [1, 3] })).toBe('every Mon, Wed');
    expect(repeatsText({ days: [0, 1, 2, 3, 4, 5, 6] })).toBe('every day');
  });
});

describe('the store', () => {
  beforeEach(() => {
    vi.mocked(api.busy.add).mockReset();
    vi.mocked(api.busy.remove).mockReset();
    vi.mocked(api.busy.list).mockReset();
    useBusyStore.setState({ entries: [], loaded: false, loading: false, error: null });
  });

  it('adding saves, keeps the entry and tells the plan (calendar)', async () => {
    const heard: string[] = [];
    const stop = onPlanInputsChanged((r) => heard.push(r));
    vi.mocked(api.busy.add).mockResolvedValue({ id: 'e1', title: 'Busy', startMin: 600, endMin: 660, date: '2026-12-03' });
    await useBusyStore.getState().add({ title: 'Busy', startMin: 600, endMin: 660, date: '2026-12-03' });
    stop();
    expect(useBusyStore.getState().entries.map((e) => e.id)).toEqual(['e1']);
    expect(heard).toEqual(['calendar']);
  });

  it('a failed add rejects and changes nothing', async () => {
    const heard: string[] = [];
    const stop = onPlanInputsChanged((r) => heard.push(r));
    vi.mocked(api.busy.add).mockRejectedValue(new Error('down'));
    await expect(useBusyStore.getState().add({ title: 'Busy', startMin: 600, endMin: 660, days: [1] })).rejects.toThrow();
    stop();
    expect(useBusyStore.getState().entries).toEqual([]);
    expect(heard).toEqual([]);
  });

  it('removing drops it and tells the plan', async () => {
    useBusyStore.setState({ entries: [{ id: 'e1', title: 'Busy', startMin: 600, endMin: 660, days: [1] }] });
    const heard: string[] = [];
    const stop = onPlanInputsChanged((r) => heard.push(r));
    vi.mocked(api.busy.remove).mockResolvedValue(null);
    await useBusyStore.getState().remove('e1');
    stop();
    expect(api.busy.remove).toHaveBeenCalledWith('e1');
    expect(useBusyStore.getState().entries).toEqual([]);
    expect(heard).toEqual(['calendar']);
  });

  it('a failed load is an error, never "none"', async () => {
    vi.mocked(api.busy.list).mockRejectedValue(new Error('down'));
    await useBusyStore.getState().load();
    expect(useBusyStore.getState()).toMatchObject({ loaded: false, error: 'Something went wrong. Try again.' });
  });
});
