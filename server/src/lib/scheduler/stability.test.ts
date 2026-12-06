/**
 * WD7: a re-plan with nothing changed gives the same plan. Sam opened the
 * Route at 9:06, 9:12 and 9:44 and "prep slides" moved from 1:00 PM to 11:27
 * AM to 5:13 PM. Part of that was the client re-planning on every visit; the
 * server's half is that the same inputs, a few minutes later, keep the stops
 * where they were.
 */
import { describe, expect, it } from 'vitest';
import { generateSchedule, replan } from './replan.js';
import { questsToTasks, type QuestLike } from './adapter.js';
import { getUserConfig } from '../userConfig.js';
import { placeDailyFillers, type DailyFiller } from './dailyFiller.js';
import { refreshRoutines } from './routinePlan.js';
import { busyBlocks } from './busy.js';
import type { Block } from './types.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const tz = 300; // US Eastern standard time
const at = (h: number, m = 0) => Date.UTC(2026, 11, 3, h + 5, m); // Thu 3 Dec, local time

function quests(now: number): QuestLike[] {
  const q = (id: string, est: number, dueH: number | null, load = 5, tier: 'HIGH' | 'MED' | 'LOW' = 'MED'): QuestLike => ({
    id, title: id, estimatedMinutes: est, mentalLoad: load, impact: 5, deadline: dueH === null ? null : new Date(at(dueH)),
    status: 'ACTIVE', tags: [], createdAt: new Date(now - DAY), updatedAt: new Date(now - DAY), priorityTier: tier,
  });
  return [
    q('prep slides', 60, 14, 6, 'HIGH'),
    q('budget deck', 150, 24 + 17, 7),
    q('emails', 30, 17, 2),
    q('expense report', 45, 48 + 12, 3),
    q('read paper', 90, null, 6),
    q('call plumber', 15, 18, 1),
  ];
}

const future = (s: Block[], from: number) =>
  s.filter((b) => b.type === 'work' && b.start >= from).map((b) => `${b.taskId}@${new Date(b.start).toISOString().slice(11, 16)}-${new Date(b.end).toISOString().slice(11, 16)}`);

/** The focus spans of a member who followed the plan up to `now` (ReplanOptions.worked). */
const spansBefore = (s: Block[], now: number) =>
  s.filter((b) => b.type === 'work' && b.taskId && b.start < now).map((b) => ({ taskId: b.taskId!, start: b.start, end: Math.min(b.end, now) }));

/** Minutes of `id` the plan had before `now`: what a member who followed it has logged. */
const workedBefore = (s: Block[], id: string, now: number) =>
  s.filter((b) => b.type === 'work' && b.taskId === id && b.start < now).reduce((m, b) => m + (Math.min(b.end, now) - b.start) / MIN, 0);

describe('the same inputs give the same plan (WD7)', () => {
  for (const settings of [{}, { workingHours: { startHour: 8, endHour: 22 } }, { availableUntil: new Date(at(17)).toISOString() }]) {
    it(`re-plans at 9:12 and 9:44 keep every stop after them where 9:06 put it (${JSON.stringify(settings)})`, () => {
      const t0 = at(9, 6);
      const cfg = getUserConfig({ schedulerSettings: settings }, tz);
      // The member works the plan and the focus timer logs it: nothing else changes.
      const tasksAt = (now: number, plan: Block[]) =>
        questsToTasks(quests(t0).map((q) => ({ ...q, actualMinutes: Math.round(workedBefore(plan, q.id, now)) })), {}, now, tz, null, cfg.workingHours);
      const first = generateSchedule(tasksAt(t0, []), [], cfg, t0).schedule;
      // (Round 4: the routes hand the planner where work happened; a block worked keeps its place.)
      const second = replan(first, tasksAt(at(9, 12), first), cfg, at(9, 12), { worked: spansBefore(first, at(9, 12)) }).schedule;
      const third = replan(second, tasksAt(at(9, 44), first), cfg, at(9, 44), { worked: spansBefore(first, at(9, 44)) }).schedule;
      expect(future(second, at(9, 12) + MIN)).toEqual(future(first, at(9, 12) + MIN));
      expect(future(third, at(9, 44) + MIN)).toEqual(future(first, at(9, 44) + MIN));
    });
  }

  it('with nothing logged, the sitting nobody started moves whole to now and the stops keep their order (round 4)', () => {
    const t0 = at(9, 6);
    const cfg = getUserConfig({ schedulerSettings: {} }, tz);
    // Since round 3 (W3.2) the High quest "prep slides" opens the day. Due at
    // 14:00 after a morning with no time to spare, the minutes not logged of
    // its sitting under way would be a deadline to rescue (reflow's deadline
    // safety, which outranks stability). Due tomorrow it is the case this test
    // is about: minutes not logged with room to go after the other stops.
    const list = quests(t0).map((q) => (q.id === 'prep slides' ? { ...q, deadline: new Date(at(24 + 14)) } : q));
    const tasks = questsToTasks(list, {}, t0, tz, null, cfg.workingHours);
    const first = generateSchedule(tasks, [], cfg, t0).schedule;
    // (Round 5, W5.1: while its own time runs a plain re-plan keeps it where it
    // is; "Re-fit" is what moves it whole to now.)
    const second = replan(first, tasks, cfg, at(9, 12)).schedule;
    const third = replan(second, tasks, cfg, at(9, 44), { refit: true }).schedule;
    // Round 4 (W4.2): nothing was logged, so the first sitting was never begun.
    // It is not kept as "12 minutes left": it starts at now with its whole
    // length, and the stops after it keep their order.
    const firstStop = first.filter((b) => b.type === 'work' && b.start >= t0).sort((a, b) => a.start - b.start)[0]!;
    // At 9:12 it is still on: it stays where it is, whole (W5.1).
    const kept = second.filter((b) => b.type === 'work' && b.end > at(9, 12)).sort((a, b) => a.start - b.start)[0]!;
    expect([kept.taskId, kept.start, kept.end]).toEqual([firstStop.taskId, firstStop.start, firstStop.end]);
    const opening = third.filter((b) => b.type === 'work' && b.end > at(9, 44)).sort((a, b) => a.start - b.start)[0]!;
    expect(opening.taskId).toBe(firstStop.taskId);
    expect(opening.start).toBe(at(9, 44));
    expect(opening.end - opening.start).toBe(firstStop.end - firstStop.start);
    // No part of it is left behind now as a block of its own (X4.3).
    expect(third.some((b) => b.type === 'work' && b.end <= at(9, 44) && b.end > t0)).toBe(false);
    const order = (s: Block[], from: number, n: number) =>
      [...new Set(s.filter((b) => b.type === 'work' && b.start >= from).sort((a, b) => a.start - b.start).map((b) => b.taskId))].slice(0, n);
    expect(order(third, at(9, 44), 4)).toEqual(order(first, t0, 4));
  });

  it('the order quests are handed in does not change the plan', () => {
    const t0 = at(9, 6);
    const cfg = getUserConfig({ schedulerSettings: {} }, tz);
    const a = questsToTasks(quests(t0), {}, t0, tz, null, cfg.workingHours);
    const b = [...a].reverse();
    expect(future(generateSchedule(b, [], cfg, t0).schedule, t0)).toEqual(future(generateSchedule(a, [], cfg, t0).schedule, t0));
  });

  it('re-planning twice with routines, a busy time, a late quest and a session under way gives the same order (round 2)', () => {
    const t0 = at(9, 6);
    const cfg = getUserConfig({ schedulerSettings: { availableUntil: new Date(at(17)).toISOString() } }, tz);
    const routines: DailyFiller[] = [
      { id: 'recurring:walk', name: 'Walk', durationMin: 30, preferredHour: 12 },
      { id: 'recurring:piano', name: 'Piano', durationMin: 45, preferredHour: null },
    ];
    const busy = busyBlocks([{ id: 'm', title: 'Meeting', startMin: 14 * 60, endMin: 15 * 60, days: [1, 2, 3, 4, 5] }], t0, cfg.horizonDays, tz);
    const late: QuestLike = {
      id: 'late form', title: 'late form', estimatedMinutes: 40, mentalLoad: 3, impact: 5, deadline: new Date(t0 - DAY),
      status: 'ACTIVE', tags: [], createdAt: new Date(t0 - 3 * DAY), updatedAt: new Date(t0 - 3 * DAY),
    };
    const tasksAt = (now: number, plan: Block[]) =>
      questsToTasks([...quests(t0), late].map((q) => ({ ...q, actualMinutes: Math.round(workedBefore(plan, q.id, now)) })), {}, now, tz, null, cfg.workingHours);
    const fixed = [...busy, ...placeDailyFillers({ fillers: routines, now: t0, horizonDays: cfg.horizonDays, workingHours: cfg.workingHours, existingFixed: busy, tzOffsetMin: tz })];
    const first = generateSchedule(tasksAt(t0, []), fixed, cfg, t0, routines).schedule;
    // 9:20: the first sitting is under way.
    const now = at(9, 20);
    const underWay = first.find((b) => b.type === 'work' && b.start <= now && b.end > now);
    expect(underWay).toBeDefined();
    const tasks = tasksAt(now, first);
    const replanAt = (plan: Block[], when: number) => {
      const withRoutines = refreshRoutines(plan, routines, new Set(), cfg, when, 'filler-fixed');
      return replan(withRoutines, tasks, cfg, when, { routines }).schedule;
    };
    const order = (s: Block[]) => s.filter((b) => b.end > now && b.type !== 'fixed').map((b) => `${b.type}:${b.taskId}@${b.start}-${b.end}`);
    const a = replanAt(first, now);
    const b = replanAt(first, now);
    const c = replanAt(a, now);
    expect(order(b)).toEqual(order(a));
    expect(order(c)).toEqual(order(a));
    // The sitting under way is still where it was, and the late quest is in the plan.
    expect(a.some((x) => x.taskId === underWay!.taskId && x.start <= now && x.end > now)).toBe(true);
    expect(a.some((x) => x.type === 'work' && x.taskId === 'late form')).toBe(true);
  });
});
