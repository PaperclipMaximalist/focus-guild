import { describe, expect, it } from 'vitest';
import { busyDefaults, busySaveLabel, workStartMin } from './busyDefaults';

// Friday 4 December 2026, local times.
const at = (h: number, m = 0, d = 4) => new Date(2026, 11, d, h, m).getTime();
const TODAY = at(0);
const hours = { startHour: 9, endHour: 18 };

describe('the Busy sheet starts inside the working hours (S3.13)', () => {
  it('at 1:13 AM it starts at the working day’s start, for an hour', () => {
    expect(busyDefaults(TODAY, at(1, 13), hours)).toEqual({ startMin: 9 * 60, endMin: 10 * 60 });
  });

  it('after the working day it starts at the working day’s start too', () => {
    expect(busyDefaults(TODAY, at(21, 5), hours)).toEqual({ startMin: 9 * 60, endMin: 10 * 60 });
  });

  it('inside the hours it is the next half hour, as before', () => {
    expect(busyDefaults(TODAY, at(10, 10), hours)).toEqual({ startMin: 10 * 60 + 30, endMin: 11 * 60 + 30 });
  });

  it('another day starts at the working day’s start; half-hours count', () => {
    expect(busyDefaults(at(0, 0, 5), at(1, 13), { startHour: 8.5, endHour: 17 })).toEqual({ startMin: 8 * 60 + 30, endMin: 9 * 60 + 30 });
  });

  it('with no hours known, the plan’s window start is used, else the old rule', () => {
    expect(workStartMin(null, new Date(at(9)).toISOString(), at(1, 13))).toBe(9 * 60);
    expect(busyDefaults(TODAY, at(1, 13), null, new Date(at(9)).toISOString())).toEqual({ startMin: 9 * 60, endMin: 10 * 60 });
    expect(busyDefaults(TODAY, at(1, 13), null)).toEqual({ startMin: 90, endMin: 150 });
  });
});

describe('the Save button names the days of a weekly busy time (S5.9)', () => {
  it('says plain Save for one day, or before a day is picked', () => {
    expect(busySaveLabel(false, [6])).toBe('Save');
    expect(busySaveLabel(true, [])).toBe('Save');
  });
  it('names one day in full, several in the week’s order', () => {
    expect(busySaveLabel(true, [6])).toBe('Save · every Saturday');
    expect(busySaveLabel(true, [5, 1, 3])).toBe('Save · every Mon, Wed and Fri');
    expect(busySaveLabel(true, [0, 1])).toBe('Save · every Mon and Sun');
    expect(busySaveLabel(true, [0, 1, 2, 3, 4, 5, 6])).toBe('Save · every day');
  });
});
