/**
 * Days off (round 2; WD12): the planner setting `workDays`, 0 = Sunday to
 * 6 = Saturday, default all seven. No work block and no routine block on the
 * other days; deadlines still count, and are met on the working days before.
 */
import { describe, expect, it } from 'vitest';
import { buildDayInfo } from './budget.js';
import { generateSchedule, replan } from './replan.js';
import { placeDailyFillers, type DailyFiller } from './dailyFiller.js';
import { refreshRoutines } from './routinePlan.js';
import { questsToTasks, type QuestLike } from './adapter.js';
import { getUserConfig } from '../userConfig.js';
import { dayKey, isWorkDay, weekdayOfKey } from './tz.js';
import type { Block, UserConfig } from './types.js';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const tz = 300; // US Eastern
const local = (h: number, day = 0) => Date.UTC(2026, 11, 3, h) + tz * MIN + day * DAY; // Thu 3 Dec 2026
const WEEKDAYS = [1, 2, 3, 4, 5];
const cfgWith = (workDays?: number[], settings: object = {}): UserConfig => ({
  ...getUserConfig({ schedulerSettings: settings }, tz),
  ...(workDays ? { workDays } : {}),
});
const dayOf = (b: Block) => dayKey(b.start, tz);
const weekend = (key: string) => [0, 6].includes(weekdayOfKey(key));

describe('the weekday helpers', () => {
  it('reads the day of the week of a day key', () => {
    expect(weekdayOfKey('2026-12-03')).toBe(4); // Thursday
    expect(weekdayOfKey('2026-12-06')).toBe(0); // Sunday
    expect(isWorkDay('2026-12-06', WEEKDAYS)).toBe(false);
    expect(isWorkDay('2026-12-06', undefined)).toBe(true);
  });
});

describe('days off', () => {
  const quest = (id: string, est: number, due: number | null, load = 5): QuestLike => ({
    id, title: id, estimatedMinutes: est, mentalLoad: load, impact: 5, deadline: due === null ? null : new Date(due),
    status: 'ACTIVE', tags: [], createdAt: new Date(local(9) - DAY), updatedAt: new Date(local(9) - DAY),
  });
  const now = local(9);
  const quests = [
    quest('essay', 360, local(23, 4), 7), // due Monday night
    quest('slides', 180, local(23, 3)), // due Sunday night: a day off
    quest('reading', 120, null),
    quest('forms', 45, local(17, 2), 2), // due Saturday 17:00: a day off
  ];

  it('the plan has no day off in it, and every day still opens on a working day', () => {
    const days = buildDayInfo(cfgWith(WEEKDAYS), now, []);
    expect(days.map((d) => d.key)).toEqual(['2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09']);
    expect(buildDayInfo(cfgWith(), now, []).length).toBe(7);
  });

  it('no work and no routine on a day off; work due on one is done on the working days before it', () => {
    const cfg = cfgWith(WEEKDAYS);
    const tasks = questsToTasks(quests, {}, now, tz, null, cfg.workingHours);
    const walk: DailyFiller = { id: 'recurring:walk', name: 'Walk', durationMin: 30, preferredHour: 12 };
    const routines = placeDailyFillers({ fillers: [walk], now, horizonDays: cfg.horizonDays, workingHours: cfg.workingHours, existingFixed: [], tzOffsetMin: tz, workDays: cfg.workDays });
    expect(routines.map(dayOf).filter(weekend)).toEqual([]);
    expect(routines.length).toBe(5);

    const { schedule, feasibilityReport } = generateSchedule(tasks, routines, cfg, now, [walk]);
    const work = schedule.filter((b) => b.type === 'work');
    expect(work.length).toBeGreaterThan(0);
    expect(work.map(dayOf).filter(weekend)).toEqual([]);
    // The weekend's deadlines still count: met by Friday, and nothing reported short.
    const placed = (id: string, before: number) => work.filter((b) => b.taskId === id && b.end <= before).reduce((m, b) => m + (b.end - b.start) / MIN, 0);
    expect(placed('slides', local(0, 2))).toBe(180);
    expect(placed('forms', local(0, 2))).toBe(45);
    expect(feasibilityReport.issues.map((i) => i.taskId)).not.toContain('slides');
    expect(feasibilityReport.issues.map((i) => i.taskId)).not.toContain('forms');
  });

  it('a re-plan on a day off plans nothing that day (the slider included), and drops its routines', () => {
    const saturday = local(10, 2);
    const cfg = cfgWith(WEEKDAYS, { availableUntil: new Date(local(16, 2)).toISOString() });
    const tasks = questsToTasks(quests, {}, saturday, tz, null, cfg.workingHours);
    const walk: DailyFiller = { id: 'recurring:walk', name: 'Walk', durationMin: 30, preferredHour: 12 };
    // A plan made before Saturday was a day off, routine and all.
    const everyDay = cfgWith();
    const old = generateSchedule(tasks, placeDailyFillers({ fillers: [walk], now: saturday, horizonDays: 7, workingHours: everyDay.workingHours, existingFixed: [], tzOffsetMin: tz }), everyDay, saturday, [walk]).schedule;
    expect(old.some((b) => b.type === 'work' && dayOf(b) === '2026-12-05')).toBe(true);
    const withRoutines = refreshRoutines(old, [walk], new Set(), cfg, saturday);
    const again = replan(withRoutines, tasks, cfg, saturday).schedule;
    expect(again.filter((b) => b.end > saturday && weekend(dayOf(b))).filter((b) => b.type !== 'fixed' || b.note === 'Daily: Walk')).toEqual([]);
    expect(again.some((b) => b.type === 'work' && dayOf(b) === '2026-12-07')).toBe(true);
  });
});
