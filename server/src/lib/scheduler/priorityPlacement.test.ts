import { describe, it, expect } from 'vitest';
import { generateSchedule, replan } from './replan.js';
import { defaultConfig } from './config.js';
import type { Task, UserConfig } from './types.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 4, 9, 0, 0, 0); // a Friday, 09:00 UTC

function task(id: string, o: Partial<Task> = {}): Task {
  return {
    id, name: id, remainingMin: 30, totalMin: 30,
    deadline: NOW + 14 * DAY, undated: true,
    tediousness: 0.4, cognitiveLoad: 0.5, importance: 0.5, setupCost: 0.3,
    minChunkMin: 15, maxChunkMin: 50, category: 'deep_work', preferredHour: null,
    dependencies: [], createdAt: NOW - DAY, lastWorkedAt: null, status: 'pending',
    urgencyMultiplier: 1, ...o,
  };
}
const high = (id: string, o: Partial<Task> = {}) => task(id, { urgencyMultiplier: 1.4, importance: 0.9, ...o });
const cfg = (): UserConfig => ({ ...defaultConfig(), horizonDays: 7 });

function firstStart(schedule: { taskId: string | null; type: string; start: number }[], id: string): number {
  const s = schedule.filter((b) => b.type === 'work' && b.taskId === id).map((b) => b.start);
  return s.length ? Math.min(...s) : Infinity;
}

const meeting = { id: 'busy-1', start: NOW + HOUR, end: NOW + 2 * HOUR, type: 'fixed' as const, taskId: null, locked: true, note: 'Calendar: Team meeting' };
const workOn = (schedule: { taskId: string | null; type: string; start: number }[], day: number) =>
  schedule.filter((b) => b.type === 'work' && b.start >= NOW - 9 * HOUR + day * DAY && b.start < NOW + 15 * HOUR + day * DAY);

describe('W3.2 High priority placement', () => {
  it('places an undated High quest before normal work with no deadline or one days away', () => {
    const tasks = [
      task('expense', { remainingMin: 120, totalMin: 120, deadline: NOW + 7 * DAY, undated: false, cognitiveLoad: 0.6, createdAt: NOW - 3 * DAY }),
      task('jordan', { remainingMin: 15, totalMin: 15, createdAt: NOW - 2 * DAY }),
      task('plumber', { remainingMin: 10, totalMin: 10, createdAt: NOW - 2 * DAY }),
      high('cfo', { remainingMin: 30, createdAt: NOW - HOUR }),
      high('acme', { remainingMin: 30, createdAt: NOW - 10 * MIN }),
    ];
    const { schedule } = generateSchedule(tasks, [], cfg(), NOW);
    const today = workOn(schedule, 0);
    const highs = ['cfo', 'acme'].map((id) => firstStart(today, id));
    for (const h of highs) expect(h).toBeLessThan(NOW + 9 * HOUR);
    const firstNormal = Math.min(...['expense', 'jordan', 'plumber'].map((id) => firstStart(today, id)));
    expect(Math.max(...highs)).toBeLessThan(firstNormal);
  });

  it('on a busy day an asap quest still lands today, before the week-out report', () => {
    const now = NOW + 40 * MIN;
    const tasks = [
      task('expense', { remainingMin: 120, totalMin: 120, deadline: NOW + 7 * DAY, undated: false, cognitiveLoad: 0.6, createdAt: NOW - 3 * DAY }),
      task('deck', { remainingMin: 180, totalMin: 180, deadline: NOW + 3 * DAY, undated: false, cognitiveLoad: 0.7, createdAt: NOW - 3 * DAY }),
      task('backlog1', { remainingMin: 120, totalMin: 120, createdAt: NOW - 5 * DAY }),
      task('backlog2', { remainingMin: 90, totalMin: 90, createdAt: NOW - 5 * DAY }),
      task('jordan', { remainingMin: 15, totalMin: 15, createdAt: NOW - 2 * DAY, category: 'comms' }),
      high('cfo', { remainingMin: 30, createdAt: NOW - HOUR }),
      high('acme', { remainingMin: 30, createdAt: now }),
    ];
    const { schedule } = generateSchedule(tasks, [meeting], cfg(), now);
    const today = workOn(schedule, 0);
    expect(firstStart(today, 'acme')).toBeLessThan(Infinity);
    expect(firstStart(today, 'cfo')).toBeLessThan(Infinity);
    const normals = today.filter((b) => !['acme', 'cfo'].includes(b.taskId!));
    for (const b of normals) {
      expect(b.start).toBeGreaterThan(firstStart(today, 'acme'));
      expect(b.start).toBeGreaterThan(firstStart(today, 'cfo'));
    }
  });

  it('does not push work due today behind an undated High quest', () => {
    const tasks = [
      task('form', { remainingMin: 30, totalMin: 30, deadline: NOW + 2 * HOUR, undated: false }),
      high('cfo', { remainingMin: 30 }),
    ];
    const { schedule } = generateSchedule(tasks, [], cfg(), NOW);
    expect(firstStart(schedule, 'form')).toBeLessThan(firstStart(schedule, 'cfo'));
    expect(schedule.find((b) => b.taskId === 'form')!.end).toBeLessThanOrEqual(NOW + 2 * HOUR);
  });

  it('puts a Low quest after normal work on the same day', () => {
    const tasks = [
      task('low', { urgencyMultiplier: 0.7, importance: 0.3, createdAt: NOW - 10 * DAY }),
      task('normal', { createdAt: NOW - HOUR }),
    ];
    const { schedule } = generateSchedule(tasks, [], { ...cfg(), horizonDays: 1 }, NOW);
    expect(firstStart(schedule, 'normal')).toBeLessThan(firstStart(schedule, 'low'));
  });
});

describe('W3.2 a High quest added to a day that already has a plan', () => {
  it('goes first today, ahead of the kept blocks of work that can wait', () => {
    const tasks = [
      task('expense', { remainingMin: 120, totalMin: 120, deadline: NOW + 7 * DAY, undated: false, cognitiveLoad: 0.6, createdAt: NOW - 3 * DAY }),
      task('jordan', { remainingMin: 15, totalMin: 15, createdAt: NOW - 2 * DAY }),
      task('plumber', { remainingMin: 10, totalMin: 10, createdAt: NOW - 2 * DAY }),
    ];
    const first = generateSchedule(tasks, [], cfg(), NOW).schedule;
    const at = NOW + 40 * MIN;
    const withHigh = [...tasks, high('cfo', { remainingMin: 30, createdAt: at })];
    const { schedule } = replan(first, withHigh, cfg(), at, { addTaskIds: ['cfo'] });
    const ahead = workOn(schedule, 0).filter((b) => b.start >= at);
    const cfo = firstStart(ahead, 'cfo');
    expect(cfo).toBeLessThan(NOW + 9 * HOUR);
    for (const b of ahead) if (b.taskId !== 'cfo' && b.start > at) expect(b.start).toBeGreaterThan(cfo);
  });

  it('a replan with nothing changed keeps that plan', () => {
    const tasks = [
      task('expense', { remainingMin: 120, totalMin: 120, deadline: NOW + 7 * DAY, undated: false, createdAt: NOW - 3 * DAY }),
      high('cfo', { remainingMin: 30 }),
    ];
    const first = generateSchedule(tasks, [], cfg(), NOW).schedule;
    // Two minutes into the first block, which the member is working on (round 4:
    // a block nobody started would move whole to now, and the day with it).
    const under = first.find((b) => b.type === 'work' && b.start <= NOW && b.end > NOW)!;
    const worked = [{ taskId: under.taskId!, start: NOW, end: NOW + 2 * MIN }];
    const again = replan(first, tasks, cfg(), NOW + 2 * MIN, { worked }).schedule;
    const key = (s: typeof first) => s.filter((b) => b.type === 'work' && b.start > NOW + 2 * MIN).map((b) => `${b.taskId}@${b.start}`);
    expect(key(again)).toEqual(key(first));
  });
});

describe('W3.2 "why this" for a High quest that sits after other work', () => {
  const why = (b: { note: string | null }) => (JSON.parse(b.note!) as { why?: string }).why;

  it('names the work due sooner that went first', () => {
    const tasks = [
      task('Hand in form', { remainingMin: 30, totalMin: 30, deadline: NOW + 2 * HOUR, undated: false }),
      high('Send CFO the numbers', { remainingMin: 30 }),
    ];
    const { schedule } = generateSchedule(tasks, [], cfg(), NOW);
    const cfo = schedule.find((b) => b.taskId === 'Send CFO the numbers')!;
    expect(why(cfo)).toMatch(/^High priority, after "Hand in form" \(due sooner\)/);
  });

  it('names a sitting under way', () => {
    const tasks = [task('Expense report', { remainingMin: 60, totalMin: 60, deadline: NOW + 7 * DAY, undated: false })];
    const first = generateSchedule(tasks, [], cfg(), NOW).schedule;
    const at = NOW + 20 * MIN;
    // (Under way: the member has worked on it since 9:00. Round 4: a block nobody started gives the High quest its place.)
    const worked = [{ taskId: 'Expense report', start: NOW, end: at }];
    const { schedule } = replan(first, [...tasks, high('Send CFO the numbers', { remainingMin: 30 })], cfg(), at, { addTaskIds: ['Send CFO the numbers'], worked });
    const cfo = schedule.find((b) => b.taskId === 'Send CFO the numbers')!;
    expect(why(cfo)).toMatch(/^High priority, after "Expense report" \(under way\)/);
  });

  it('says only "High priority" when it goes first', () => {
    const { schedule } = generateSchedule([high('cfo'), task('memo')], [], cfg(), NOW);
    const cfo = schedule.find((b) => b.taskId === 'cfo')!;
    expect(why(cfo)).toMatch(/^High priority/);
    expect(why(cfo)).not.toMatch(/after/);
  });
});
