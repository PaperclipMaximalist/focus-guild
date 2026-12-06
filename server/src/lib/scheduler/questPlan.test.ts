import { describe, expect, it } from 'vitest';
import { plannableQuests, type PlanTreeRow } from './questPlan.js';
import { questsToTasks } from './adapter.js';
import { generateSchedule } from './replan.js';
import { getUserConfig } from '../userConfig.js';

const H = 60;
const tonight = new Date(Date.UTC(2026, 11, 4, 7, 59)); // Thu 23:59 in Pacific time
const nextWeek = new Date(Date.UTC(2026, 11, 12, 20, 0));

function row(id: string, over: Partial<PlanTreeRow> = {}): PlanTreeRow {
  return { id, parentQuestId: null, status: 'ACTIVE', estimatedMinutes: 30, deadline: null, priorityTier: 'MED', ...over };
}

describe('plannableQuests: steps inherit from the quest they belong to (SD2)', () => {
  it('a step takes the earliest deadline and the highest priority among itself and its ancestors', () => {
    const rows = [
      row('lab', { estimatedMinutes: 4 * H, deadline: tonight, priorityTier: 'HIGH' }),
      row('methods', { parentQuestId: 'lab', estimatedMinutes: H }),
      row('data', { parentQuestId: 'lab', estimatedMinutes: H, deadline: nextWeek, priorityTier: 'LOW' }),
      row('graph', { parentQuestId: 'data', estimatedMinutes: 30 }),
    ];
    const out = new Map(plannableQuests(rows).map((r) => [r.id, r]));
    for (const id of ['methods', 'graph']) {
      expect(out.get(id)!.deadline!.getTime(), id).toBe(tonight.getTime());
      expect(out.get(id)!.priorityTier, id).toBe('HIGH');
    }
    // 'data' has a step of its own: it is planned only for what that step leaves (60 − 30).
    expect(out.get('data')!.estimatedMinutes).toBe(30);
    expect(out.get('data')!.deadline!.getTime()).toBe(tonight.getTime());
  });

  it('a step keeps its own deadline when it is the earlier one', () => {
    const early = new Date(tonight.getTime() - 3 * 3600_000);
    const out = plannableQuests([row('p', { deadline: tonight, estimatedMinutes: 60 }), row('s', { parentQuestId: 'p', deadline: early, estimatedMinutes: 60 })]);
    expect(out.find((r) => r.id === 's')!.deadline!.getTime()).toBe(early.getTime());
  });

  it('a quest put off with "Not today" holds its steps back with it', () => {
    const out = plannableQuests([row('p', { status: 'NOT_TODAY', estimatedMinutes: 30 }), row('s', { parentQuestId: 'p', estimatedMinutes: 30 })]);
    expect(out.find((r) => r.id === 's')!.status).toBe('NOT_TODAY');
  });
});

describe('plannableQuests: a quest with steps keeps its own length (QT8)', () => {
  it('plans the part no step has taken as one more piece of the quest', () => {
    const rows = [
      row('lab', { estimatedMinutes: 4 * H }),
      ...['a', 'b', 'c', 'd'].map((id) => row(id, { parentQuestId: 'lab', estimatedMinutes: 30 })),
    ];
    const out = plannableQuests(rows);
    expect(out.map((r) => r.id).sort()).toEqual(['a', 'b', 'c', 'd', 'lab']);
    expect(out.find((r) => r.id === 'lab')!.estimatedMinutes).toBe(2 * H);
    expect(out.reduce((m, r) => m + r.estimatedMinutes, 0)).toBe(4 * H);
  });

  it('the thesis case: 3 h, a 1 h step with a 30 min sub-step, plans 3 h in all', () => {
    const rows = [
      row('thesis', { estimatedMinutes: 3 * H }),
      row('lit', { parentQuestId: 'thesis', estimatedMinutes: H }),
      row('papers', { parentQuestId: 'lit', estimatedMinutes: 30 }),
    ];
    const out = new Map(plannableQuests(rows).map((r) => [r.id, r.estimatedMinutes]));
    expect(out).toEqual(new Map([['thesis', 2 * H], ['lit', 30], ['papers', 30]]));
  });

  it('steps that add up to more than the quest replace it', () => {
    const rows = [row('p', { estimatedMinutes: 60 }), row('a', { parentQuestId: 'p', estimatedMinutes: 45 }), row('b', { parentQuestId: 'p', estimatedMinutes: 45 })];
    expect(plannableQuests(rows).map((r) => r.id).sort()).toEqual(['a', 'b']);
  });

  it('finished steps count toward the total but are not planned', () => {
    const open = [row('p', { estimatedMinutes: 3 * H }), row('b', { parentQuestId: 'p', estimatedMinutes: H })];
    const done = [row('a', { parentQuestId: 'p', estimatedMinutes: H, status: 'COMPLETE' })];
    const out = new Map(plannableQuests(open, done).map((r) => [r.id, r.estimatedMinutes]));
    expect(out).toEqual(new Map([['p', H], ['b', H]]));
  });

  it('a hand-written cycle does not hang', () => {
    const rows = [row('x', { parentQuestId: 'y' }), row('y', { parentQuestId: 'x' })];
    expect(() => plannableQuests(rows)).not.toThrow();
  });
});

describe('the lab report from SD2, planned', () => {
  it('stays 4 h, due tonight and high priority: its steps are all planned before 23:59', () => {
    const tz = 480;
    const now = Date.UTC(2026, 11, 4, 0, 55); // Thu 16:55 in Pacific time
    const base = { mentalLoad: 6, impact: 6, tags: [], createdAt: new Date(now - 86400_000), updatedAt: new Date(now - 86400_000), title: '' };
    const rows = [
      { ...base, ...row('lab', { estimatedMinutes: 4 * H, deadline: tonight, priorityTier: 'HIGH' }), title: 'Lab report' },
      ...['methods', 'data', 'results', 'intro'].map((id) => ({ ...base, ...row(id, { parentQuestId: 'lab', estimatedMinutes: 30 }), title: id })),
      { ...base, ...row('cafe', { estimatedMinutes: 2 * H, deadline: new Date(Date.UTC(2026, 11, 6, 0, 0)) }), title: 'Cafe shift' },
    ] as Array<PlanTreeRow & typeof base>;
    const cfg = getUserConfig({ schedulerSettings: { workingHours: { startHour: 9, endHour: 18 }, availableUntil: tonight.toISOString() } }, tz);
    const tasks = questsToTasks(plannableQuests(rows) as never, {}, now, tz, null, cfg.workingHours);
    const { schedule, feasibilityReport } = generateSchedule(tasks, [], cfg, now);
    const tonightMin = (id: string) =>
      schedule.filter((b) => b.type === 'work' && b.taskId === id && b.end <= tonight.getTime()).reduce((m, b) => m + (b.end - b.start) / 60_000, 0);
    // Each step is planned tonight: since round 5 (S5.6) give or take under 25
    // minutes, as where one ends inside a block moves so none keeps a sliver;
    // all four together keep their 2 h.
    for (const id of ['methods', 'data', 'results', 'intro']) expect(tonightMin(id), id).toBeGreaterThan(30 - 25);
    expect(['methods', 'data', 'results', 'intro'].reduce((m, id) => m + tonightMin(id), 0)).toBeGreaterThanOrEqual(120);
    expect(tonightMin('lab')).toBeGreaterThanOrEqual(2 * H - 1);
    expect(feasibilityReport.issues.filter((i) => ['lab', 'methods', 'data', 'results', 'intro'].includes(i.taskId))).toEqual([]);
  });
});
