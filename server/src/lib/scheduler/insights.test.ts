import { describe, expect, it } from 'vitest';
import { defaultConfig } from './config.js';
import { calibrateEstimates, computeInsights, multiplierFor, suggestWorkingHours } from './insights.js';
import type { Block, Task } from './types.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const now = Date.UTC(2026, 8, 28, 7, 0); // Monday 07:00 UTC
const cfg = { ...defaultConfig(), tzOffsetMin: 0 };

const block = (start: number, mins: number, type: Block['type'], taskId: string | null = null): Block => ({
  id: `${type}-${start}`, start, end: start + mins * MIN, type, taskId, locked: type === 'fixed', note: null,
});

const task = (id: string, remainingMin: number): Task => ({
  id, name: id, remainingMin, totalMin: remainingMin, deadline: now + 14 * DAY, tediousness: 0.4, cognitiveLoad: 0.5,
  importance: 0.5, setupCost: 0.3, minChunkMin: 15, maxChunkMin: 90, category: 'deep_work', preferredHour: null,
  dependencies: [], createdAt: now - DAY, lastWorkedAt: null, status: 'pending', urgencyMultiplier: 1,
});

describe('calibrateEstimates', () => {
  const s = (category: string, est: number, act: number) => ({ category, estimatedMinutes: est, actualMinutes: act });

  it('has nothing to say before a quest is finished', () => {
    expect(calibrateEstimates([])).toBeNull();
    expect(calibrateEstimates([s('deep_work', 30, 2)])).toBeNull(); // under 5 logged minutes
  });

  it('learns from the first finished quest, but only half-way', () => {
    // It used to wait for five; a new user's whole first week ran on raw estimates.
    expect(calibrateEstimates([s('deep_work', 30, 60)])!.global).toBe(1.5);
    expect(calibrateEstimates([s('deep_work', 30, 60), s('deep_work', 30, 60)])!.global).toBe(1.67);
    const five = calibrateEstimates(Array.from({ length: 5 }, () => s('deep_work', 30, 60)))!;
    expect(five.global).toBe(1.83);
    expect(five.sample).toBe(5);
  });

  it('ignores a first quest that ran a little over', () => {
    expect(calibrateEstimates([s('deep_work', 60, 75)])!.global).toBe(1);
  });

  it('never plans shorter than the estimate from partly timed quests', () => {
    // The timer ran for 25 minutes of each 60-minute quest; the rest was done without it.
    expect(calibrateEstimates([s('deep_work', 60, 25)])!.global).toBe(1);
    const three = calibrateEstimates(Array.from({ length: 3 }, () => s('deep_work', 60, 25)))!;
    expect(three.global).toBe(1);
    expect(multiplierFor(three, 'deep_work')).toBe(1);
  });

  it('plans for the slower quests, not the middle one', () => {
    // Median 1.1 (inside the deadband: no change); a quarter took 1.3× or more.
    const cal = calibrateEstimates([80, 90, 100, 100, 120, 130, 130, 140].map((a) => s('deep_work', 100, a)))!;
    expect(cal.global).toBe(1.27);
  });

  it('leaves exact estimates alone', () => {
    expect(calibrateEstimates(Array.from({ length: 12 }, () => s('deep_work', 45, 45)))!.global).toBe(1);
  });

  it('learns per category where it can', () => {
    const cal = calibrateEstimates([
      s('deep_work', 30, 45), s('deep_work', 60, 90), s('deep_work', 20, 30), s('deep_work', 40, 60),
      s('admin', 10, 10), s('admin', 20, 19), s('admin', 15, 16),
    ])!;
    expect(cal.global).toBe(1.44);
    expect(cal.byCategory['deep_work']).toBe(1.49); // 1.5 seen, starting from the overall 1.44
    expect(cal.byCategory['admin']).toBe(1); // within the ±15% deadband
    expect(cal.sample).toBe(7);
    expect(multiplierFor(cal, 'deep_work')).toBe(1.49);
    expect(multiplierFor(cal, 'creative')).toBe(cal.global);
  });

  it('is not moved by one wild outlier and stays within bounds', () => {
    const cal = calibrateEstimates([
      s('deep_work', 30, 30), s('deep_work', 30, 33), s('deep_work', 30, 30), s('deep_work', 30, 31),
      s('deep_work', 30, 3000),
    ])!;
    expect(cal.global).toBe(1);
    // A timer left running on the very first quest: bounded, and only half-trusted.
    expect(calibrateEstimates([s('deep_work', 10, 1000)])!.global).toBe(1.75);
    const wild = calibrateEstimates(Array.from({ length: 6 }, () => s('deep_work', 10, 100)))!;
    expect(wild.global).toBe(2.29); // clamped at 2.5, six quests' worth of trust
  });
});

describe('computeInsights', () => {
  it('names overdue quests that fell out of the plan', () => {
    const r = computeInsights({
      schedule: [], tasks: [], routineBlocks: [], calendarBlocks: [], config: cfg, now, calibration: null,
      quests: [{ id: 'a', title: 'Lab report', deadline: new Date(now - 2 * DAY) }],
    });
    expect(r.overdue).toEqual([{ id: 'a', title: 'Lab report', daysOverdue: 2 }]);
    // In the app's own words: the page is Late quests, and nothing on screen says "overdue".
    expect(r.notes[0]).toBe('"Lab report" is past its deadline and has no time in the plan. Give it a new date in Late quests.');
    expect(r.notes[0]).not.toMatch(/overdue|Rescue|Stragglers/i);
  });

  it('says nothing of a late quest that has time in the plan, its own or a step’s (N3.3)', () => {
    const late = new Date(now - DAY);
    const r = computeInsights({
      schedule: [block(now + HOUR, 60, 'work', 'a'), block(now + 2 * HOUR, 30, 'work', 's1')],
      tasks: [task('a', 60), { ...task('s1', 30), parentId: 'b' }],
      routineBlocks: [], calendarBlocks: [], config: cfg, now, calibration: null,
      quests: [
        { id: 'a', title: 'Hand in lab report', deadline: late },
        { id: 'b', title: 'Essay', deadline: late },
        { id: 'c', title: 'Form', deadline: late },
        { id: 'd', title: 'Poster', deadline: late },
      ],
    });
    expect(r.overdue.map((q) => q.id).sort()).toEqual(['c', 'd']);
    expect(r.notes[0]).toBe('2 quests are past their deadlines and have no time in the plan. Give them new dates in Late quests.');
  });

  it('says when routines crowd out quest time', () => {
    const routineBlocks: Block[] = [];
    for (let d = 0; d < 7; d++) routineBlocks.push(block(now + d * DAY + 2 * HOUR, 6 * 60, 'fixed'));
    const r = computeInsights({
      schedule: [], tasks: [], quests: [], calendarBlocks: [], config: cfg, now, calibration: null, routineBlocks,
    });
    expect(r.capacity.routines).toBe(360);
    expect(r.notes.join(' ')).toMatch(/routines take 6h of your 9h day/);
  });

  it('turns an undated backlog into a pace', () => {
    const tasks = [task('big', 50 * 60)];
    const schedule = Array.from({ length: 7 }, (_, d) => block(now + d * DAY + 3 * HOUR, 60, 'work', 'big'));
    const r = computeInsights({
      schedule, tasks, routineBlocks: [], calendarBlocks: [], config: cfg, now, calibration: null,
      quests: [{ id: 'big', title: 'Novel', deadline: null }],
    });
    expect(r.backlog).toEqual({ undatedMin: 3000, plannedThisWeekMin: 420, weeksToClear: 8 });
    expect(r.notes.join(' ')).toMatch(/about 8 weeks/);
  });

  it('stays quiet on a healthy plan', () => {
    const r = computeInsights({
      schedule: [], tasks: [], quests: [], routineBlocks: [], calendarBlocks: [], config: cfg, now, calibration: null,
    });
    expect(r.notes).toEqual([]);
    expect(r.hoursSuggestion).toBeNull();
  });
});

describe('suggestWorkingHours', () => {
  it('suggests after-school hours when school fills the default day', () => {
    // School 08:40–15:10 on five days of the plan.
    const school = Array.from({ length: 5 }, (_, d) => block(now + d * DAY + 1 * HOUR + 40 * MIN, 390, 'fixed'));
    const s = suggestWorkingHours(school, cfg, now)!;
    expect(s.startHour).toBe(15.5);
    expect(s.endHour).toBe(22);
    expect(s.reason).toMatch(/9:00–18:00 on 5 days/);
  });

  it('does not suggest anything for a normal calendar', () => {
    const meetings = Array.from({ length: 5 }, (_, d) => block(now + d * DAY + 3 * HOUR, 60, 'fixed'));
    expect(suggestWorkingHours(meetings, cfg, now)).toBeNull();
  });
});

describe('insights carry a kind (NV8)', () => {
  it('the "past their deadline" note comes with kind overdue and the count, so the client can link Late quests', () => {
    const quests = [
      { id: 'a', title: 'Essay', deadline: new Date(now - 2 * DAY) },
      { id: 'b', title: 'Lab', deadline: new Date(now - DAY) },
      { id: 'c', title: 'Read', deadline: new Date(now - HOUR) },
      { id: 'd', title: 'Later', deadline: new Date(now + DAY) },
    ];
    const out = computeInsights({ schedule: [], tasks: [], quests, routineBlocks: [], calendarBlocks: [], config: cfg, now, calibration: null });
    const overdue = out.items.find((i) => i.kind === 'overdue')!;
    expect(overdue.count).toBe(3);
    expect(overdue.text).toMatch(/3 quests are past their deadlines/);
    // `notes` stays the same list of sentences, in the same order.
    expect(out.notes).toEqual(out.items.map((i) => i.text));
  });

  it('one late quest: count 1', () => {
    const out = computeInsights({ schedule: [], tasks: [], quests: [{ id: 'a', title: 'Essay', deadline: new Date(now - DAY) }], routineBlocks: [], calendarBlocks: [], config: cfg, now, calibration: null });
    expect(out.items).toEqual([{ kind: 'overdue', text: expect.stringMatching(/"Essay" is past its deadline/), count: 1 }]);
  });
});
