/**
 * Using the time a member has (round 2).
 *
 *   - A hard quest on its own was never planned: the day's opening "starter
 *     push" was cut to 25 minutes, shorter than the quest's own smallest
 *     sitting, and refused as a sliver, every day.
 *   - "Fill the rest of today" (ReplanOptions.fillToday): today may take work
 *     up to the time it has, and the plan's summary says how much of today
 *     the plan uses, so the client can offer it.
 */
import { describe, expect, it } from 'vitest';
import { generateSchedule, replan } from './replan.js';
import { defaultConfig } from './config.js';
import { todaySummary } from './todaySummary.js';
import { questsToTasks, type QuestLike } from './adapter.js';
import { getUserConfig } from '../userConfig.js';
import type { Block, Task, UserConfig } from './types.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const MIDNIGHT = Date.UTC(2026, 11, 7); // Monday, UTC
const at = (h: number, day = 0) => MIDNIGHT + day * DAY + h * HOUR;
const work = (s: Block[]) => s.filter((b) => b.type === 'work' && b.taskId).sort((a, b) => a.start - b.start);
const minutesOn = (s: Block[], day: number, from = at(0, day)) =>
  work(s).filter((b) => b.start >= from && b.start < at(24, day)).reduce((m, b) => m + (b.end - b.start) / MIN, 0);

function task(id: string, o: Partial<Task> = {}): Task {
  return {
    id, name: id, remainingMin: 60, totalMin: o.remainingMin ?? 60, deadline: at(17, 5), tediousness: 0.4, cognitiveLoad: 0.5,
    importance: 0.5, setupCost: 0.3, minChunkMin: 15, maxChunkMin: 90, category: 'deep_work', preferredHour: null, dependencies: [],
    createdAt: at(9, -2), lastWorkedAt: null, status: 'pending', urgencyMultiplier: 1, ...o,
  };
}

describe('a hard quest on its own is planned', () => {
  const quest = (load: number): QuestLike => ({
    id: 'chapter', title: 'chapter', estimatedMinutes: 360, mentalLoad: load, impact: 5, deadline: new Date(at(17, 14)),
    status: 'ACTIVE', tags: [], createdAt: new Date(at(9, -1)), updatedAt: new Date(at(9, -1)),
  });
  for (const load of [5, 7, 8, 10]) {
    it(`mental load ${load}: today gets real sittings of it, and so does tomorrow`, () => {
      const cfg = getUserConfig({ schedulerSettings: { availableUntil: new Date(at(18)).toISOString() } }, 0);
      const now = at(15);
      const tasks = questsToTasks([quest(load)], {}, now, 0, null, cfg.workingHours);
      const { schedule } = generateSchedule(tasks, [], cfg, now);
      expect(minutesOn(schedule, 0)).toBeGreaterThanOrEqual(120);
      expect(minutesOn(schedule, 1)).toBeGreaterThanOrEqual(60);
      // The day still opens with a short first push: one sitting, not the whole stretch.
      expect(work(schedule)[0]!.end - work(schedule)[0]!.start).toBeLessThanOrEqual(90 * MIN);
    });
  }
});

describe('fill the rest of today', () => {
  // The library's own pacing (no fillDays): today doesn't grow once its plan is done.
  const paced = (): UserConfig => ({ ...defaultConfig(), tzOffsetMin: 0, workingHours: { startHour: 9, endHour: 18 }, mealGap: undefined });
  const pile = () => [
    task('report', { remainingMin: 60, deadline: at(17, 5) }),
    task('essay', { remainingMin: 240, deadline: at(17, 9), cognitiveLoad: 0.6 }),
    task('reading', { remainingMin: 180, deadline: at(17, 10), category: 'learning' }),
    task('forms', { remainingMin: 45, deadline: at(17, 8), category: 'admin', cognitiveLoad: 0.2 }),
  ];

  it('without it, finishing today\'s plan early is not answered with more work; with it, today takes more', () => {
    const cfg = paced();
    const first = generateSchedule(pile(), [], cfg, at(9)).schedule;
    const planned = work(first).filter((b) => b.start < at(18));
    expect(planned.length).toBeGreaterThan(0);
    // The member does today's blocks by 11:00 and opens the plan again.
    const done = new Map<string, number>();
    for (const b of planned) done.set(b.taskId!, (done.get(b.taskId!) ?? 0) + (b.end - b.start) / MIN);
    const lived = pile().map((t) => ({ ...t, remainingMin: t.remainingMin - (done.get(t.id) ?? 0) })).filter((t) => t.remainingMin > 0);
    const now = at(11);
    const kept = first.filter((b) => b.start >= at(24));
    const plain = replan(kept, lived, cfg, now).schedule;
    const filled = replan(kept, lived, cfg, now, { fillToday: true }).schedule;
    const today = (s: Block[]) => minutesOn(s, 0, now);
    expect(today(filled)).toBeGreaterThan(today(plain));
    // Up to the time today has: never past its end, and nothing placed twice.
    for (const b of work(filled)) expect(b.end <= at(18) || b.start >= at(9, 1)).toBe(true);
    const total = (s: Block[]) => work(s).reduce((m, b) => m + (b.end - b.start) / MIN, 0);
    expect(total(filled)).toBeLessThanOrEqual(lived.reduce((m, t) => m + t.remainingMin, 0) + 0.5);
    // The summary offers it before, and says how much of today is used after.
    const before = todaySummary(plain, lived, cfg, now);
    const after = todaySummary(filled, lived, cfg, now);
    expect(before.canFill).toBe(true);
    expect(before.openMin).toBeGreaterThan(after.openMin);
    expect(after.plannedMin).toBeGreaterThan(before.plannedMin);
    expect(after.usedShare).toBeGreaterThan(before.usedShare);
    expect(after.availableMin).toBe(7 * 60);
  });

  it('as the app plans (filled days), it keeps today\'s blocks and never does worse', () => {
    const cfg = getUserConfig({ schedulerSettings: { availableUntil: new Date(at(15)).toISOString() } }, 0);
    const now = at(11);
    const first = generateSchedule(pile(), [], cfg, now).schedule;
    const filled = replan(first, pile(), cfg, now, { fillToday: true }).schedule;
    const todays = (s: Block[]) => work(s).filter((b) => b.start < at(15)).map((b) => `${b.taskId}@${b.start}-${b.end}`);
    expect(todays(filled)).toEqual(todays(first));
    const summary = todaySummary(filled, pile(), cfg, now);
    expect(summary.availableMin).toBe(240);
    expect(summary.openMin).toBeLessThan(FILL_OPEN_MAX);
    expect(summary.canFill).toBe(false);
  });

  it('the summary of a day off, or of a day already over, offers nothing', () => {
    const cfg = { ...getUserConfig({ schedulerSettings: {} }, 0) };
    expect(todaySummary([], pile(), cfg, at(20))).toMatchObject({ availableMin: 0, openMin: 0, canFill: false });
    expect(todaySummary([], pile(), cfg, at(10), true)).toMatchObject({ dayOff: true, availableMin: 0, canFill: false });
    // An empty working day with quests waiting: all of it open.
    const empty = todaySummary([], pile(), cfg, at(10));
    expect(empty.availableMin).toBe(8 * 60);
    expect(empty.canFill).toBe(true);
  });
});

/** Open minutes the app's own plan may leave today (a gap at the end too short for a sitting). */
const FILL_OPEN_MAX = 15;
