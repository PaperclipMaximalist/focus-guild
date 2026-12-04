import { describe, it, expect } from 'vitest';
import { parseRepeat, repeatsOn } from './repeat.js';
import { placeDailyFillers } from './dailyFiller.js';
import { dayKey } from './tz.js';

const MIN = 60_000;
const DAY = 86_400_000;
/** The weekday JavaScript itself gives a calendar date (0 = Sunday). */
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
const dates = (from: string, n: number) =>
  Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * DAY).toISOString().slice(0, 10));

describe('repeatsOn', () => {
  it('with no rule, comes round every day', () => {
    for (const d of dates('2026-10-19', 10)) expect(repeatsOn(null, d)).toBe(true);
  });

  it('weekly: on the chosen weekdays only', () => {
    const rule = { kind: 'weekly' as const, days: [1, 3, 5] };
    for (const d of dates('2026-10-19', 21)) expect(repeatsOn(rule, d), d).toBe([1, 3, 5].includes(weekday(d)));
  });

  it('every second week, counted from the week of its start', () => {
    const rule = { kind: 'weekly' as const, days: [2], every: 2, from: '2026-10-21' }; // a Wednesday; Tuesdays
    const on = dates('2026-10-19', 42).filter((d) => repeatsOn(rule, d));
    expect(on).toEqual(['2026-10-20', '2026-11-03', '2026-11-17']);
  });

  it('every N days from its start, and not before it', () => {
    const rule = { kind: 'interval' as const, every: 3, from: '2026-10-20' };
    expect(dates('2026-10-18', 10).filter((d) => repeatsOn(rule, d))).toEqual(['2026-10-20', '2026-10-23', '2026-10-26']);
  });
});

describe('parseRepeat', () => {
  it('reads a stored rule, and anything malformed as every day', () => {
    expect(parseRepeat({ kind: 'weekly', days: [5, 1, 1, 9] })).toEqual({ kind: 'weekly', days: [1, 5] });
    expect(parseRepeat({ kind: 'interval', every: 2, from: '2026-10-19' })).toEqual({ kind: 'interval', every: 2, from: '2026-10-19' });
    expect(parseRepeat({ kind: 'weekly', days: [] })).toBeNull();
    expect(parseRepeat({ kind: 'weekly', days: [0, 1, 2, 3, 4, 5, 6] })).toBeNull();
    expect(parseRepeat({ kind: 'interval', every: 1, from: '2026-10-19' })).toBeNull();
    expect(parseRepeat({ kind: 'interval', every: 3 })).toBeNull();
    expect(parseRepeat('weekly')).toBeNull();
    expect(parseRepeat(null)).toBeNull();
  });
});

describe('routines that do not come round every day', () => {
  it('are placed on their own days only, by the user’s calendar, not UTC’s', () => {
    // Vancouver: a late-evening routine is the next day in UTC.
    const tz = 420;
    const now = Date.UTC(2026, 9, 19, 15, 0); // Monday 08:00 in Vancouver
    const placed = placeDailyFillers({
      fillers: [
        { id: 'laundry', name: 'Laundry', durationMin: 60, preferredHour: 20, repeat: { kind: 'weekly', days: [0, 3] } },
        { id: 'meds', name: 'Meds', durationMin: 5, preferredHour: 8 },
      ],
      now,
      horizonDays: 7,
      workingHours: { startHour: 8, endHour: 23 },
      existingFixed: [],
      tzOffsetMin: tz,
    });
    const laundry = placed.filter((b) => b.note === 'Daily: Laundry');
    expect(laundry.map((b) => weekday(dayKey(b.start, tz)))).toEqual([3, 0]);
    // 20:00 Vancouver, though that is the next day in UTC.
    for (const b of laundry) expect(new Date(b.start - tz * MIN).getUTCHours()).toBe(20);
    expect(placed.filter((b) => b.note === 'Daily: Meds')).toHaveLength(7);
  });

  it('do not move the everyday routines on the days they come round', () => {
    const now = Date.UTC(2026, 9, 19, 9, 0);
    const base = { now, horizonDays: 7, workingHours: { startHour: 9, endHour: 18 }, existingFixed: [] };
    const daily = [{ id: 'a', name: 'Stretch', durationMin: 15, preferredHour: null }, { id: 'b', name: 'Inbox', durationMin: 15, preferredHour: null }];
    const without = placeDailyFillers({ ...base, fillers: daily });
    const withWeekly = placeDailyFillers({ ...base, fillers: [...daily, { id: 'c', name: 'Plan the week', durationMin: 30, preferredHour: null, repeat: { kind: 'weekly', days: [1] } }] });
    const times = (bs: typeof without, note: string) => bs.filter((b) => b.note === note).map((b) => new Date(b.start).getUTCHours() * 60 + new Date(b.start).getUTCMinutes());
    // Each everyday routine keeps one time of day across the week (it doesn't jump on Mondays).
    for (const note of ['Daily: Stretch', 'Daily: Inbox']) expect(new Set(times(withWeekly, note)).size, note).toBe(1);
    expect(withWeekly.filter((b) => b.note === 'Daily: Plan the week')).toHaveLength(1);
    expect(without.length).toBe(14);
  });
});

describe('single-digit months and days (QT1)', () => {
  it('the day key is zero padded, so a repeat rule can read it', () => {
    expect(dayKey(Date.UTC(2026, 2, 4, 12))).toBe('2026-03-04');
    expect(dayKey(Date.UTC(2026, 11, 4, 12))).toBe('2026-12-04');
    // Pacific time: 03:00 UTC on 5 March is still 4 March in Vancouver.
    expect(dayKey(Date.UTC(2026, 2, 5, 3), 480)).toBe('2026-03-04');
  });

  it('weekly, every-N-days and every-N-weeks rules hold on dates like 2026-03-04', () => {
    const gym = { kind: 'weekly' as const, days: [1, 3] }; // Mon, Wed
    expect(dates('2026-03-01', 9).filter((d) => repeatsOn(gym, d))).toEqual(['2026-03-02', '2026-03-04', '2026-03-09']);
    const water = { kind: 'interval' as const, every: 3, from: '2026-12-03' };
    expect(dates('2026-12-01', 10).filter((d) => repeatsOn(water, d))).toEqual(['2026-12-03', '2026-12-06', '2026-12-09']);
    const laundry = { kind: 'weekly' as const, days: [4], every: 2, from: '2026-12-03' }; // Thursdays, every other week
    expect(dates('2026-12-01', 21).filter((d) => repeatsOn(laundry, d))).toEqual(['2026-12-03', '2026-12-17']);
  });

  it('reads an unpadded date the same as a padded one', () => {
    const gym = { kind: 'weekly' as const, days: [1, 3] };
    expect(repeatsOn(gym, '2026-3-4')).toBe(true);
    expect(repeatsOn(gym, '2026-3-5')).toBe(false);
    expect(parseRepeat({ kind: 'interval', every: 3, from: '2026-1-5' })).toEqual({ kind: 'interval', every: 3, from: '2026-01-05' });
  });

  it('a date it cannot read is "not today", never "every day"', () => {
    const gym = { kind: 'weekly' as const, days: [1, 3] };
    for (const bad of ['', 'tomorrow', '2026-02-31', '2026-13-01', '04/03/2026']) expect(repeatsOn(gym, bad), bad).toBe(false);
    // No rule at all still means every day.
    expect(repeatsOn(null, 'tomorrow')).toBe(true);
  });

  it('the planner places a Mon/Wed routine on Mon and Wed only, in December (QT1 repro)', () => {
    const tz = 480; // Pacific standard time
    const now = Date.UTC(2026, 11, 3, 17, 0); // Thu 3 Dec, 09:00 local
    const placed = placeDailyFillers({
      fillers: [
        { id: 'gym', name: 'Gym', durationMin: 60, preferredHour: 9, repeat: { kind: 'weekly', days: [1, 3] } },
        { id: 'water', name: 'Water plants', durationMin: 10, preferredHour: 12, repeat: { kind: 'interval', every: 3, from: '2026-12-03' } },
        { id: 'laundry', name: 'Laundry day', durationMin: 60, preferredHour: 15, repeat: { kind: 'weekly', days: [4], every: 2, from: '2026-12-03' } },
      ],
      now,
      horizonDays: 14,
      workingHours: { startHour: 8, endHour: 22 },
      existingFixed: [],
      tzOffsetMin: tz,
    });
    const on = (note: string) => placed.filter((b) => b.note === note).map((b) => dayKey(b.start, tz));
    expect(on('Daily: Gym')).toEqual(['2026-12-07', '2026-12-09', '2026-12-14', '2026-12-16']);
    expect(on('Daily: Water plants')).toEqual(['2026-12-03', '2026-12-06', '2026-12-09', '2026-12-12', '2026-12-15']);
    expect(on('Daily: Laundry day')).toEqual(['2026-12-03']); // the 17th is past the 14-day horizon
  });
});
