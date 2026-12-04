/**
 * getUserConfig (round 2 leftover, fixed in round 3): the days work is
 * planned on come with the rest of the member's settings, so every place that
 * builds a config plans none on a day off.
 */
import { describe, expect, it } from 'vitest';
import { getOverrides, getUserConfig } from './userConfig.js';

describe('getUserConfig reads the days off', () => {
  it('sets workDays from the settings, in order, once each', () => {
    expect(getUserConfig({ schedulerSettings: { workDays: [5, 1, 2, 3, 4, 1] } }).workDays).toEqual([1, 2, 3, 4, 5]);
  });

  it('leaves it unset (every day) when unset, unreadable, or all seven', () => {
    expect(getUserConfig({ schedulerSettings: {} }).workDays).toBeUndefined();
    expect(getUserConfig({ schedulerSettings: { workDays: 'weekdays' } }).workDays).toBeUndefined();
    expect(getUserConfig({ schedulerSettings: { workDays: [0, 1, 2, 3, 4, 5, 6] } }).workDays).toBeUndefined();
    expect(getUserConfig({ schedulerSettings: null }).workDays).toBeUndefined();
  });

  it('keeps the slider end and the working hours beside it, and the Settings page still sees workDays', () => {
    const settings = { workDays: [1, 3], availableUntil: '2026-12-04T20:00:00.000Z', workingHours: { startHour: 8 } };
    const cfg = getUserConfig({ schedulerSettings: settings }, 480);
    expect(cfg).toMatchObject({ workDays: [1, 3], todayEndsAt: Date.parse('2026-12-04T20:00:00.000Z'), tzOffsetMin: 480 });
    expect(cfg.workingHours.startHour).toBe(8);
    expect(getOverrides({ schedulerSettings: settings })).toEqual({ workDays: [1, 3], workingHours: { startHour: 8 } });
  });
});
