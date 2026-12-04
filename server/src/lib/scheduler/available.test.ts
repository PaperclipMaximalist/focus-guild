import { describe, expect, it } from 'vitest';
import { availableUntilFromCheckIn, availableUntilFromSlider, holdUntilWindow, offerWorkingLater, windowStart, WORK_UNTIL } from './available.js';
import type { Task } from './types.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const tz = 480; // Pacific standard time
const OFFICE = { startHour: 9, endHour: 18 };
/** Thursday 3 December 2026 at `h` o'clock in Pacific time. */
const at = (h: number, m = 0) => Date.UTC(2026, 11, 3, h + 8, m);

const task = (id: string, deadline: number, over: Partial<Task> = {}): Task => ({
  id, name: id, remainingMin: 240, totalMin: 240, deadline, tediousness: 0.4, cognitiveLoad: 0.6, importance: 0.6,
  setupCost: 0.3, minChunkMin: 15, maxChunkMin: 90, category: 'deep_work', preferredHour: null, dependencies: [],
  createdAt: at(8), lastWorkedAt: null, status: 'pending', urgencyMultiplier: 1, ...over,
});

describe('the fuel check sets the time available (SV7, WD3)', () => {
  it('6 free hours at 10:03, inside the working hours, means today stops at 16:03', () => {
    expect(availableUntilFromCheckIn(at(10, 3), 360, tz, OFFICE)).toBe(at(16, 3));
  });

  it('before the working day the hours count from its start (W3.1): 6 hours at 08:03 run to 15:00', () => {
    expect(availableUntilFromCheckIn(at(8, 3), 360, tz, OFFICE)).toBe(at(15));
  });

  it('three hours at 01:00 run 09:00 to 12:00, not through the night (X3.1)', () => {
    expect(availableUntilFromCheckIn(at(1), 180, tz, OFFICE)).toBe(at(12));
    expect(availableUntilFromSlider(at(1), 180, tz, OFFICE)).toBe(at(12));
  });

  it('is capped at the member’s local midnight', () => {
    expect(availableUntilFromCheckIn(at(20), 8 * 60, tz, OFFICE)).toBe(at(24));
  });

  it('0 free hours means today is over now', () => {
    expect(availableUntilFromCheckIn(at(17), 0, tz, OFFICE)).toBe(at(17));
  });

  it('for hours that run past midnight, the cap is the close of the session', () => {
    expect(availableUntilFromCheckIn(at(23), 8 * 60, tz, { startHour: 22, endHour: 6 })).toBe(at(30));
  });
});

describe('where the time available starts (round 3, contract 1)', () => {
  it('at 01:00 with hours 9 to 18: 09:00 the same calendar day', () => {
    expect(windowStart(at(1), tz, OFFICE)).toBe(at(9));
  });

  it('inside the working hours, and after they end (an evening session), it is now', () => {
    expect(windowStart(at(9), tz, OFFICE)).toBe(at(9));
    expect(windowStart(at(13, 20), tz, OFFICE)).toBe(at(13, 20));
    expect(windowStart(at(21), tz, OFFICE)).toBe(at(21));
  });

  it('01:00 inside a 22 to 06 session is now', () => {
    expect(windowStart(at(25), tz, { startHour: 22, endHour: 6 })).toBe(at(25));
  });

  it('the slider is not capped at midnight, the energy check is', () => {
    expect(availableUntilFromSlider(at(23), 120, tz, OFFICE)).toBe(at(25));
    expect(availableUntilFromCheckIn(at(23), 120, tz, OFFICE)).toBe(at(24));
  });

  it('holds every quest to the window start while it is ahead, and leaves later holds alone', () => {
    const later = at(24 + 9);
    const held = holdUntilWindow([task('a', at(30)), task('b', at(30), { notBefore: later })], at(9), at(1));
    expect(held.map((t) => t.notBefore)).toEqual([at(9), later]);
    const same = [task('c', at(30))];
    expect(holdUntilWindow(same, at(13), at(13))).toBe(same);
  });
});

describe('a deadline tonight after work stops: offer working on first (SD4)', () => {
  const issue = (taskId: string) => ({ taskId, shortfallMin: 120, suggestions: ['extend_deadline_by:120m', 'reduce_scope_by:120m', 'drop_lower_priority_task'] });

  it('due 23:59, hours end 18:00, at 16:55: "work until 23:59" comes before moving the deadline', () => {
    const due = at(23, 59);
    const [out] = offerWorkingLater([issue('lab')], [task('lab', due)], { tzOffsetMin: tz, workingHours: OFFICE }, at(16, 55));
    expect(out!.suggestions[0]).toBe(`${WORK_UNTIL}${new Date(due).toISOString()}`);
    expect(out!.suggestions.slice(1)).toEqual(['extend_deadline_by:120m', 'reduce_scope_by:120m', 'drop_lower_priority_task']);
  });

  it('not when the slider already runs to the deadline', () => {
    const due = at(23, 59);
    const [out] = offerWorkingLater([issue('lab')], [task('lab', due)], { tzOffsetMin: tz, workingHours: OFFICE, todayEndsAt: due }, at(16, 55));
    expect(out!.suggestions[0]).toBe('extend_deadline_by:120m');
  });

  it('offered when the slider stops before the deadline', () => {
    const due = at(23, 59);
    const [out] = offerWorkingLater([issue('lab')], [task('lab', due)], { tzOffsetMin: tz, workingHours: OFFICE, todayEndsAt: at(20) }, at(16, 55));
    expect(out!.suggestions[0]).toMatch(/^work_until:/);
  });

  it('not for a deadline tomorrow, inside working hours, or undated', () => {
    const now = at(16, 55);
    const cfg = { tzOffsetMin: tz, workingHours: OFFICE };
    expect(offerWorkingLater([issue('a')], [task('a', at(24 + 12))], cfg, now)[0]!.suggestions[0]).toBe('extend_deadline_by:120m');
    expect(offerWorkingLater([issue('b')], [task('b', at(17, 30))], cfg, now)[0]!.suggestions[0]).toBe('extend_deadline_by:120m');
    expect(offerWorkingLater([issue('c')], [task('c', at(23), { undated: true })], cfg, now)[0]!.suggestions[0]).toBe('extend_deadline_by:120m');
  });
});

describe('the slider set to the deadline, give or take seconds', () => {
  it('does not offer working until a time it already runs to', () => {
    const due = Date.UTC(2026, 11, 4, 7, 59);
    const issue = { taskId: 'lab', shortfallMin: 90, suggestions: ['extend_deadline_by:90m'] };
    const t: Task = { id: 'lab', name: 'lab', remainingMin: 240, totalMin: 240, deadline: due, tediousness: 0.4, cognitiveLoad: 0.6, importance: 0.6, setupCost: 0.3, minChunkMin: 15, maxChunkMin: 90, category: 'deep_work', preferredHour: null, dependencies: [], createdAt: 0, lastWorkedAt: null, status: 'pending', urgencyMultiplier: 1 };
    const [out] = offerWorkingLater([issue], [t], { tzOffsetMin: 480, workingHours: { startHour: 9, endHour: 18 }, todayEndsAt: due - 40_000 }, due - 2 * 3600_000);
    expect(out!.suggestions).toEqual(['extend_deadline_by:90m']);
  });
});
