/**
 * The summary of today (round 3): the same window as the time available, so
 * the night before the working day is never "free" (W3.1, S3.2, X3.2), and
 * the minutes logged today (R3.2, contract 2).
 */
import { describe, expect, it } from 'vitest';
import { getUserConfig } from '../userConfig.js';
import { windowStart } from './available.js';
import { loggedMinutes, todaySummary } from './todaySummary.js';
import type { Block, Task } from './types.js';

const TZ = 480;
/** Friday 4 December 2026 at `h` o'clock in Los Angeles, as UTC ms. */
const la = (h: number, m = 0) => Date.UTC(2026, 11, 4, h + 8, m);

const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, name: id, remainingMin: 600, totalMin: 600, deadline: la(24 * 4), tediousness: 0.4, cognitiveLoad: 0.5, importance: 0.5,
  setupCost: 0.3, minChunkMin: 15, maxChunkMin: 50, category: 'deep_work', preferredHour: null, dependencies: [],
  createdAt: la(0), lastWorkedAt: null, status: 'pending', urgencyMultiplier: 1, ...over,
});
const block = (taskId: string, start: number, end: number): Block => ({ id: `${taskId}@${start}`, start, end, type: 'work', taskId, locked: false, note: null });

const hours = { workingHours: { startHour: 9, endHour: 18 } };

describe('summary.today counts the window that starts at the working day (W3.1)', () => {
  it('at 01:00 with the slider set to 12:00, only 09:00 to 12:00 counts: the night is not open time', () => {
    const cfg = getUserConfig({ schedulerSettings: { ...hours, availableUntil: new Date(la(12)).toISOString() } }, TZ);
    const now = la(1);
    const from = windowStart(now, TZ, cfg.workingHours);
    const plan = [block('a', la(9), la(10)), block('a', la(10, 5), la(11))];
    const s = todaySummary(plan, [task('a')], cfg, now, { from });
    expect(s.availableMin).toBe(180);
    expect(s.plannedMin).toBe(115);
    // 11:00 to 12:00 is open (less the gap after the last block), never 01:00 to 09:00.
    expect(s.openMin).toBeLessThanOrEqual(60);
    expect(s.openMin).toBeGreaterThan(0);
  });

  it('without the window start the night would be counted: that was the bug', () => {
    const cfg = getUserConfig({ schedulerSettings: { ...hours, availableUntil: new Date(la(12)).toISOString() } }, TZ);
    const s = todaySummary([], [task('a')], cfg, la(1));
    expect(s.availableMin).toBe(11 * 60);
  });

  it('with no slider at 01:00 it is the working hours, 9 hours', () => {
    const cfg = getUserConfig({ schedulerSettings: hours }, TZ);
    const s = todaySummary([], [task('a')], cfg, la(1), { from: windowStart(la(1), TZ, cfg.workingHours) });
    expect(s).toMatchObject({ availableMin: 540, plannedMin: 0, canFill: true, loggedMin: 0 });
    // All of it open, less the meal the planner keeps free.
    expect(s.openMin).toBeGreaterThan(420);
    expect(s.openMin).toBeLessThanOrEqual(540);
  });

  it('a busy night block before 9:00 does not count as planned or open', () => {
    const cfg = getUserConfig({ schedulerSettings: { ...hours, availableUntil: new Date(la(12)).toISOString() } }, TZ);
    const s = todaySummary([block('a', la(2), la(3))], [task('a')], cfg, la(1), { from: la(9) });
    expect(s.plannedMin).toBe(0);
    expect(s.availableMin).toBe(180);
  });

  it('carries loggedMin, also on a day off, and the old boolean form still works', () => {
    const cfg = getUserConfig({ schedulerSettings: hours }, TZ);
    expect(todaySummary([], [], cfg, la(10), { dayOff: true, loggedMin: 25 })).toMatchObject({ dayOff: true, availableMin: 0, loggedMin: 25 });
    expect(todaySummary([], [], cfg, la(10), true)).toMatchObject({ dayOff: true, loggedMin: 0 });
    expect(todaySummary([], [task('a')], cfg, la(10), { loggedMin: 40.4 }).loggedMin).toBe(40);
  });
});

describe('loggedMinutes: the minutes in focus and hour rows', () => {
  it('adds data.minutes, skipping what cannot be read', () => {
    expect(loggedMinutes([{ data: { minutes: 25 } }, { data: { minutes: 40, note: 'x' } }, { data: null }, { data: { minutes: 'x' } }, { data: { minutes: -5 } }, { data: 3 }])).toBe(65);
    expect(loggedMinutes([])).toBe(0);
  });
});
