/**
 * Round 4, planner core: what the daytime walks found (W4.1, W4.2, N4.1,
 * N4.9, X4.3, W4.7, W4.11, S4.1, S4.8, S4.9, W4.5) and the two contracts
 * this package owns (ReplanOptions.worked, DayInfo.meal). The plans here are
 * made the way the app makes them (getUserConfig: a 5-minute gap, a long
 * break, filled days, rotation, the meal), in Los Angeles unless said.
 */
import { describe, expect, it } from 'vitest';
import { generateSchedule, replan } from './replan.js';
import { buildDayInfo } from './budget.js';
import { orderSteps } from './steps.js';
import { applyFloor } from './floor.js';
import { questsToTasks, type QuestLike } from './adapter.js';
import { plannableQuests } from './questPlan.js';
import { getUserConfig } from '../userConfig.js';
import type { Block, Task, UserConfig } from './types.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const LA = 480;
/** Saturday 5 Dec 2026, local time in Los Angeles. */
const la = (h: number, m = 0, day = 0) => Date.UTC(2026, 11, 5 + day, h + 8, m);

const app = (settings: Record<string, unknown> = {}, tz = LA): UserConfig => getUserConfig({ schedulerSettings: settings }, tz);

function task(id: string, o: Partial<Task> = {}): Task {
  return {
    id, name: id, remainingMin: 30, totalMin: o.remainingMin ?? 30, deadline: la(9, 0, 14), undated: true,
    tediousness: 0.4, cognitiveLoad: 0.5, importance: 0.5, setupCost: 0.3, minChunkMin: 15, maxChunkMin: 50,
    category: 'deep_work', preferredHour: null, dependencies: [], createdAt: la(8) - DAY, lastWorkedAt: null,
    status: 'pending', urgencyMultiplier: 1, ...o,
  };
}
const high = (id: string, o: Partial<Task> = {}) => task(id, { urgencyMultiplier: 1.4, importance: 0.9, ...o });
const dated = (id: string, deadline: number, o: Partial<Task> = {}) => task(id, { deadline, undated: false, ...o });

const isWork = (b: Block) => b.type === 'work' && !!b.taskId;
const mins = (b: Block) => (b.end - b.start) / MIN;
const workOf = (s: Block[]) => s.filter(isWork).sort((a, b) => a.start - b.start);
const firstStart = (s: Block[], id: string, from = -Infinity) => Math.min(...workOf(s).filter((b) => b.taskId === id && b.start >= from).map((b) => b.start));
const aheadOf = (s: Block[], id: string, now: number) =>
  workOf(s).filter((b) => b.taskId === id && b.end > now).reduce((m, b) => m + (b.end - Math.max(b.start, now)) / MIN, 0);
const why = (b: Block) => (b.note ? (JSON.parse(b.note) as { why?: string }).why ?? '' : '');
const work = (id: string, taskId: string, start: number, min: number): Block => ({ id, start, end: start + min * MIN, type: 'work', taskId, locked: false, note: null });
const fixed = (id: string, start: number, end: number, note: string): Block => ({ id, start, end, type: 'fixed', taskId: null, locked: true, note });

describe('W4.1 a High quest makes room today, whatever else is due today', () => {
  const day = () => [
    dated('report', la(17), { remainingMin: 90, totalMin: 90 }),
    task('vendor', { remainingMin: 60, totalMin: 60, createdAt: la(8) - 3 * DAY }),
    task('flights', { remainingMin: 45, totalMin: 45, createdAt: la(8) - 2 * DAY }),
    dated('timeline', la(17, 0, 2), { remainingMin: 120, totalMin: 120 }),
  ];

  for (const settings of [{}, { checkIn: 'Meh' }]) {
    it(`an urgent quest typed at 11:19 lands today, before the normal work with no deadline (${JSON.stringify(settings)})`, () => {
      const cfg = { ...app(), ...(settings.checkIn ? { todayCapMin: 240 } : {}) };
      const first = generateSchedule(day(), [], cfg, la(11, 6)).schedule;
      const now = la(11, 19);
      const tasks = [...day(), high('invoice', { remainingMin: 20, totalMin: 20, createdAt: now })];
      const { schedule } = replan(first, tasks, cfg, now, { addTaskIds: ['invoice'] });
      const invoice = firstStart(schedule, 'invoice', now);
      expect(invoice).toBeLessThan(la(18));
      for (const id of ['vendor', 'flights']) {
        const later = workOf(schedule).filter((b) => b.taskId === id && b.start >= now && b.start < la(18));
        for (const b of later) expect(b.start).toBeGreaterThan(invoice);
      }
    });
  }

  it('the energy cap cuts work with no deadline before a High quest with none', () => {
    const now = la(10);
    const tasks = [high('cfo', { remainingMin: 30 }), task('memo', { remainingMin: 30 }), dated('soon', la(17), { remainingMin: 30 })];
    const blocks = [work('b1', 'memo', la(10), 30), work('b2', 'soon', la(10, 35), 30), work('b3', 'cfo', la(11, 10), 30)];
    const { schedule } = replan(blocks, tasks, { ...app(), todayCapMin: 60 }, now);
    const today = workOf(schedule).filter((b) => b.start < la(18));
    expect(today.some((b) => b.taskId === 'cfo')).toBe(true);
    expect(today.some((b) => b.taskId === 'soon')).toBe(true);
    expect(today.some((b) => b.taskId === 'memo')).toBe(false);
  });
});

describe('the block that began before now (W4.2, N4.1, N4.9, X4.3)', () => {
  it('an unstarted 15-minute block re-fitted 5 minutes in stays 15 minutes and starts at now', () => {
    const now = la(11, 13);
    const tasks = [dated('email Dana', la(17), { remainingMin: 15, totalMin: 15 }), task('vendor', { remainingMin: 60, totalMin: 60 })];
    const blocks = [work('b1', 'email Dana', la(11, 8), 15), work('b2', 'vendor', la(11, 28), 50)];
    // (Round 5, W5.1: only a re-fit moves it while its own time runs.)
    const { schedule } = replan(blocks, tasks, app(), now, { refit: true });
    const email = workOf(schedule).filter((b) => b.taskId === 'email Dana');
    expect(email).toHaveLength(1);
    expect(email[0]!.start).toBe(now);
    expect(mins(email[0]!)).toBe(15);
    // No part of it is left behind now (no elapsed stub).
    expect(schedule.some((b) => b.end <= now && b.end > la(11, 8))).toBe(false);
  });

  it('starts at now exactly, not a minute later, when the clock has seconds', () => {
    const clock = la(11, 13) + 20_000;
    const tasks = [dated('email Dana', la(17), { remainingMin: 15, totalMin: 15 })];
    const { schedule } = replan([work('b1', 'email Dana', la(11, 8), 15)], tasks, app(), clock, { refit: true });
    expect(workOf(schedule)[0]!.start).toBe(la(11, 14));
  });

  it('keeps the length capped at what its quest has left', () => {
    const now = la(11, 13);
    const tasks = [dated('email Dana', la(17), { remainingMin: 10, totalMin: 15 })];
    const { schedule } = replan([work('b1', 'email Dana', la(11, 8), 15)], tasks, app(), now, { refit: true });
    expect(workOf(schedule).map(mins)).toEqual([10]);
  });

  it('three re-plans of an unworked block leave no past stubs', () => {
    const tasks = [dated('expense report', la(17), { remainingMin: 30, totalMin: 30 })];
    let schedule = [work('b1', 'expense report', la(11, 10), 30)];
    // While its time runs it stays where it is (W5.1) ...
    for (const t of [la(11, 17), la(11, 23), la(11, 28)]) schedule = replan(schedule, tasks, app(), t).schedule;
    let blocks = workOf(schedule).filter((b) => b.taskId === 'expense report');
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.start).toBe(la(11, 10));
    expect(mins(blocks[0]!)).toBe(30);
    // ... and a re-fit moves it whole to now, leaving nothing behind.
    schedule = replan(schedule, tasks, app(), la(11, 31), { refit: true }).schedule;
    blocks = workOf(schedule).filter((b) => b.taskId === 'expense report');
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.start).toBe(la(11, 31));
    expect(mins(blocks[0]!)).toBe(30);
  });

  it('a worked block keeps the part behind now, and stops a gap before a busy time added in its middle', () => {
    // Noronha-like: 'Finish client report' 1 h, the Now block from 17:00, worked.
    const now = la(17, 17);
    const tasks = [dated('client report', la(23), { remainingMin: 60, totalMin: 60 })];
    const busy = fixed('busy-1', la(17, 30), la(17, 45), 'Busy: Call with landlord');
    const worked = [{ taskId: 'client report', start: la(17), end: now }];
    const { schedule } = replan([work('b1', 'client report', la(17), 60), busy], tasks, app({ workingHours: { startHour: 9, endHour: 22 } }), now, { worked });
    const blocks = workOf(schedule).filter((b) => b.taskId === 'client report');
    // The worked part behind now, as a block of its own.
    expect(blocks.some((b) => b.start === la(17) && b.end === now)).toBe(true);
    // The part ahead stops a gap (5 min) before the busy time ...
    const under = blocks.find((b) => b.start === now)!;
    expect(under.end).toBe(la(17, 25));
    // ... nothing sits on the busy time, and the cut minutes come after it.
    for (const b of blocks) expect(b.end <= busy.start || b.start >= busy.end).toBe(true);
    expect(aheadOf(schedule, 'client report', now)).toBe(60);
    expect(firstStart(schedule, 'client report', busy.end)).toBeLessThan(la(22));
  });

  it('a block at now with the timer on its quest is the sitting under way, cut before a busy time', () => {
    const now = la(13, 14);
    const tasks = [dated('client report', la(23), { remainingMin: 60, totalMin: 60 })];
    const busy = fixed('busy-1', la(13, 29), la(13, 44), 'Busy: Call with landlord');
    const worked = [{ taskId: 'client report', start: now - MIN, end: now }];
    const { schedule } = replan([work('b1', 'client report', now, 60), busy], tasks, app(), now, { worked });
    const under = workOf(schedule).find((b) => b.start === now)!;
    expect(under.taskId).toBe('client report');
    expect(under.end).toBe(la(13, 24));
    expect(aheadOf(schedule, 'client report', now)).toBe(60);
  });

  it('a worked block stays where it is on the next re-plan (it is not laid out again)', () => {
    const now = la(11, 20);
    const tasks = [dated('slides', la(14), { remainingMin: 45, totalMin: 45 }), high('cfo', { remainingMin: 30 })];
    const worked = [{ taskId: 'slides', start: la(11), end: now }];
    const first = replan([work('b1', 'slides', la(11), 45)], tasks, app(), now, { worked }).schedule;
    const slides = workOf(first).find((b) => b.taskId === 'slides' && b.start === now)!;
    expect(slides.end).toBe(la(11, 45));
    const again = replan(first, tasks, app(), now, { worked }).schedule;
    expect(workOf(again).find((b) => b.taskId === 'slides' && b.start === now)?.end).toBe(la(11, 45));
  });

  it('a block nobody started, moved to now, is not "under way" in a High quest\'s reason', () => {
    const now = la(10, 5);
    const tasks = [task('memo', { remainingMin: 30 }), high('cfo', { remainingMin: 30 })];
    const planned = (b: Block): Block => ({ ...b, note: JSON.stringify({ term: 'energy', sign: '+', total: 1 }) });
    const blocks = [planned(work('b1', 'memo', la(10), 30)), planned(work('b2', 'cfo', la(10, 35), 30))];
    const { schedule } = replan(blocks, tasks, app(), now);
    const cfo = workOf(schedule).find((b) => b.taskId === 'cfo')!;
    expect(why(cfo)).toMatch(/^High priority/);
    expect(why(cfo)).not.toMatch(/under way/);
    // Worked, it is.
    const worked = [{ taskId: 'memo', start: la(10), end: now }];
    const busy = replan(blocks, tasks, app(), now, { worked }).schedule;
    expect(why(workOf(busy).find((b) => b.taskId === 'cfo')!)).toMatch(/under way/);
  });

  it('a step worked counts for its quest (contract 1)', () => {
    const now = la(11, 20);
    const tasks = [dated('report', la(17), { remainingMin: 60, totalMin: 60 }), dated('report step', la(17), { remainingMin: 0.4, status: 'done', parentId: 'report' })];
    const worked = [{ taskId: 'report step', start: la(11, 5), end: la(11, 15) }];
    const { schedule } = replan([work('b1', 'report', la(11), 60)], tasks, app(), now, { worked });
    expect(schedule.some((b) => b.taskId === 'report' && b.start === la(11) && b.end === now)).toBe(true);
  });

  it('the run to the first long break counts only time worked', () => {
    const tasks = [task('a', { remainingMin: 300, totalMin: 300 }), task('b', { remainingMin: 300, totalMin: 300 })];
    const cfg = app({ workingHours: { startHour: 9, endHour: 18 } });
    const first = generateSchedule(tasks, [], cfg, la(9)).schedule;
    const later = la(10, 30);
    const breakAfter = (s: Block[]) => s.find((b) => b.type === 'break' && b.start >= later)!.start;
    // Nothing worked: the run starts now, so the break is about two hours from now.
    const idle = replan(first, tasks, cfg, later).schedule;
    expect(breakAfter(idle)).toBeGreaterThanOrEqual(later + 100 * MIN);
    // The morning worked: the break comes about two hours after 9:00.
    const worked = workOf(first).filter((b) => b.start < later).map((b) => ({ taskId: b.taskId!, start: b.start, end: Math.min(b.end, later) }));
    const busy = replan(first, tasks, cfg, later, { worked }).schedule;
    expect(breakAfter(busy)).toBeLessThan(later + 70 * MIN);
  });
});

describe('W4.7 late and High work go first in the morning', () => {
  it('the morning after late work opens with it, not an easy start on something with no deadline', () => {
    // Cape Verde (UTC-1), 18:31: the Q4 report and the expense report went late at 17:00.
    const tz = 60;
    const cv = (h: number, m = 0, day = 0) => Date.UTC(2026, 11, 5 + day, h + 1, m);
    const now = cv(18, 31);
    const cfg = app({}, tz);
    const tasks = [
      dated('Q4 report', cv(17), { remainingMin: 120, totalMin: 120, cognitiveLoad: 0.6 }),
      dated('expense report', cv(17), { remainingMin: 45, totalMin: 45, cognitiveLoad: 0.3 }),
      task('vendor contract', { remainingMin: 30, totalMin: 30, cognitiveLoad: 0.3, deadline: now + 14 * DAY }),
    ];
    const { schedule } = generateSchedule(tasks, [], cfg, now);
    const tomorrow = workOf(schedule).filter((b) => b.start >= cv(0, 0, 1) && b.start < cv(0, 0, 2));
    expect(['Q4 report', 'expense report']).toContain(tomorrow[0]!.taskId);
    const vendor = firstStart(tomorrow, 'vendor contract');
    for (const id of ['Q4 report', 'expense report']) expect(firstStart(tomorrow, id)).toBeLessThan(vendor);
    expect(schedule.some((b) => b.taskId === 'vendor contract' && why(b).includes('easy start'))).toBe(false);
  });

  it('a High quest opens a day not yet begun', () => {
    const now = la(19, 30);
    const tasks = [task('timeline', { remainingMin: 40, cognitiveLoad: 0.3, deadline: la(17, 0, 2), undated: false }), high('invoice', { remainingMin: 20 })];
    const { schedule } = generateSchedule(tasks, [], app(), now);
    const tomorrow = workOf(schedule).filter((b) => b.start >= la(0, 0, 1) && b.start < la(0, 0, 2));
    expect(tomorrow[0]!.taskId).toBe('invoice');
  });
});

describe('W4.11 no work block under five minutes', () => {
  it('a missed 10-minute quest due in 3 minutes gets no 2-minute block, and is reported short', () => {
    // Sao Paulo (UTC-3), 16:52: "file timesheet 10m by 4:55pm", its block 16:39-16:49 passed untouched.
    const tz = 180;
    const sp = (h: number, m = 0) => Date.UTC(2026, 11, 5, h + 3, m);
    const now = sp(16, 52);
    const tasks = [dated('timesheet', sp(16, 55), { remainingMin: 10, totalMin: 10 }), task('crm', { remainingMin: 30 })];
    const { schedule, feasibilityReport } = replan([work('b1', 'timesheet', sp(16, 39), 10)], tasks, app({}, tz), now);
    for (const b of workOf(schedule).filter((x) => x.end > now)) expect(mins(b)).toBeGreaterThanOrEqual(5);
    expect(feasibilityReport.issues.find((i) => i.taskId === 'timesheet')?.shortfallMin).toBe(10);
  });

  it('holds on the fill path too', () => {
    const now = la(17, 50);
    const tasks = [dated('tiny', la(17, 54), { remainingMin: 10, totalMin: 10 }), task('other', { remainingMin: 60 })];
    const { schedule } = replan([], tasks, app(), now, { fillToday: true });
    for (const b of workOf(schedule)) expect(mins(b)).toBeGreaterThanOrEqual(5);
  });

  it('the floor keeps all that is left of a quest, a pin and the sitting under way; drops a sliver and reports it', () => {
    const now = la(10);
    const tasks = [task('wrap up', { remainingMin: 3 }), dated('report', la(17), { remainingMin: 60 }), task('pinned', { remainingMin: 60 }), task('going', { remainingMin: 60 })];
    const blocks = [
      work('w', 'wrap up', la(10), 3),
      work('r1', 'report', la(10, 10), 50),
      work('r2', 'report', la(11), 2),
      { ...work('p', 'pinned', la(12), 3), locked: true },
      work('g', 'going', la(10), 4),
    ];
    const days = buildDayInfo(app(), now, []);
    const out = applyFloor(blocks, tasks, [], now, days, (b) => b.id === 'g');
    expect(out.blocks.map((b) => b.id)).toEqual(['w', 'r1', 'p', 'g']);
    expect(out.issues).toEqual([expect.objectContaining({ taskId: 'report', shortfallMin: 2 })]);
  });
});

describe('S4.1 steps', () => {
  // The student: "Chem lab report 2 4h by tonight !high", Denver (UTC-7), 12:11.
  const tz = 420;
  const den = (h: number, m = 0) => Date.UTC(2026, 11, 5, h + 7, m);
  const now = den(12, 11);
  const quest = (o: Partial<QuestLike>): QuestLike => ({
    id: 'lab', title: 'Chem lab report 2', estimatedMinutes: 240, mentalLoad: 6, impact: 6, deadline: new Date(den(23, 59)),
    status: 'ACTIVE', tags: ['chem'], createdAt: new Date(den(12, 11)), updatedAt: new Date(den(12, 11)), priorityTier: 'HIGH', ...o,
  });
  const steps: Array<[string, string, number]> = [
    ['s1', 'Data analysis', 60], ['s2', 'Write methods', 45], ['s3', 'Results and graphs', 75], ['s4', 'Discussion and references', 60],
  ];
  const stepRows = steps.map(([id, title, est], i) =>
    quest({ id, title, estimatedMinutes: est, deadline: null, priorityTier: 'MED', parentQuestId: 'lab', createdAt: new Date(den(12, 20) + i * 1000) }),
  );
  const cfg = () => app({ workingHours: { startHour: 8, endHour: 22 } }, tz);
  const plan = (rows: QuestLike[]) => {
    const c = cfg();
    const tasks = questsToTasks(plannableQuests(rows), {}, now, tz, null, c.workingHours);
    return { tasks, schedule: generateSchedule(tasks, [], c, now).schedule };
  };
  const todayMin = (s: Block[], ids: string[]) =>
    workOf(s).filter((b) => ids.includes(b.taskId!) && b.start < den(23, 59)).reduce((m, b) => m + mins(b), 0);

  it("today's total for the quest does not drop because it has steps", () => {
    const before = todayMin(plan([quest({})]).schedule, ['lab']);
    const after = todayMin(plan([quest({}), ...stepRows]).schedule, ['lab', ...steps.map((s) => s[0])]);
    expect(after).toBeGreaterThanOrEqual(before);
  });

  it('each step gets all it has left before the next one starts, in list order, in real sittings', () => {
    const { schedule } = plan([quest({}), ...stepRows]);
    const blocks = workOf(schedule).filter((b) => steps.some((s) => s[0] === b.taskId));
    const order = blocks.map((b) => steps.findIndex((s) => s[0] === b.taskId));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Every step before the last one placed is planned in full: give or take
    // under 25 minutes since round 5 (S5.6, X5.5), where a step ends inside a
    // block moves so no step keeps a piece under 25 minutes there.
    const last = Math.max(...order);
    for (let i = 0; i < last; i += 1) {
      const got = blocks.filter((b) => b.taskId === steps[i]![0]).reduce((m, b) => m + mins(b), 0);
      expect(Math.abs(got - steps[i]![2])).toBeLessThan(25);
    }
    // Nothing under five minutes, and no step cut into 15-minute pieces:
    // a step is a few sittings (a piece may share a sitting with the step before it).
    for (const b of blocks) expect(mins(b)).toBeGreaterThanOrEqual(5);
    for (const [id, , est] of steps) expect(blocks.filter((b) => b.taskId === id).length).toBeLessThanOrEqual(Math.ceil(est / 25) + 1);
  });

  it('orderSteps hands the minutes out by what each step has left', () => {
    const t = (id: string, rem: number, at: number) => task(id, { remainingMin: rem, parentId: 'p', createdAt: at, deadline: la(23), undated: false });
    const tasks = [t('a', 60, 1), t('b', 45, 2), t('c', 75, 3)];
    // The planner starved "a" (15) and gave "b" and "c" more.
    const blocks = [work('x1', 'b', la(13), 50), work('x2', 'a', la(14), 15), work('x3', 'c', la(14, 20), 50), work('x4', 'b', la(15, 15), 30)];
    let n = 0;
    const out = orderSteps(blocks, tasks, la(12), (p) => ({ ...p, id: `m${(n += 1)}` }));
    const by = (id: string) => out.filter((b) => b.taskId === id).reduce((m, b) => m + mins(b), 0);
    // Round 5 (S5.6): "a" ends with the whole 15-minute block (65, not 60,
    // which would leave "b" 5 minutes there), and "b" ends with the 14:20 block
    // (115 minutes along, not 105, which would leave "c" 10 minutes in it).
    expect(by('a')).toBe(65);
    expect(by('b')).toBe(50);
    expect(by('c')).toBe(30);
    expect(out.every((b) => mins(b) >= 5)).toBe(true);
    // In list order through the day.
    const seq = out.map((b) => b.taskId);
    expect(seq.join('')).toMatch(/^a+b+c+$/);
  });

  it('a piece under five minutes joins its neighbour', () => {
    const t = (id: string, rem: number, at: number) => task(id, { remainingMin: rem, parentId: 'p', createdAt: at, deadline: la(23), undated: false });
    const tasks = [t('a', 48, 1), t('b', 60, 2)];
    const blocks = [work('x1', 'b', la(13), 50), work('x2', 'a', la(14), 50)];
    const out = orderSteps(blocks, tasks, la(12), (p) => ({ ...p, id: 'm' }));
    expect(out.every((b) => mins(b) >= 5)).toBe(true);
    expect(out.reduce((m, b) => m + mins(b), 0)).toBe(100);
  });

  it('the reasons speak for the whole quest: one "short after this", on its last block (S4.9)', () => {
    const tight = steps.map(([id, title, est], i) =>
      quest({ id, title, estimatedMinutes: est, deadline: null, priorityTier: 'MED', parentQuestId: 'lab', createdAt: new Date(den(12, 20) + i * 1000) }),
    );
    const c = app({ workingHours: { startHour: 8, endHour: 22 }, availableUntil: new Date(den(15)).toISOString() }, tz);
    const rows = plannableQuests([quest({ deadline: new Date(den(15)) }), ...tight]);
    const tasks = questsToTasks(rows, {}, now, tz, null, c.workingHours);
    const { schedule, feasibilityReport } = generateSchedule(tasks, [], c, now);
    const ids = new Set(steps.map((s) => s[0]));
    const blocks = workOf(schedule).filter((b) => ids.has(b.taskId!));
    const shortTotal = feasibilityReport.issues.filter((i) => ids.has(i.taskId)).reduce((m, i) => m + i.shortfallMin, 0);
    expect(shortTotal).toBeGreaterThan(0);
    const saying = blocks.filter((b) => /short after this/.test(why(b)));
    expect(saying.length).toBeLessThanOrEqual(1);
    if (saying.length) expect(saying[0]).toBe(blocks[blocks.length - 1]);
  });
});

describe('S4.8 a routine and a lecture', () => {
  // Monday: lectures 9-11 and 13-15, Gym 12:00-12:45.
  const mon = (h: number, m = 0) => la(h, m, 2);
  const busy = [
    fixed('lec1', mon(9), mon(11), 'Busy: Lecture'),
    fixed('gym', mon(12), mon(12, 45), 'Daily: Gym'),
    fixed('lec2', mon(13), mon(15), 'Busy: Lecture'),
  ];
  const cfg = () => app({ workingHours: { startHour: 8, endHour: 20 } });

  it('no crumb of a long quest squeezed between them', () => {
    const tasks = [dated('problem set', mon(23), { remainingMin: 180, totalMin: 180, cognitiveLoad: 0.6 })];
    const { schedule } = generateSchedule(tasks, busy, cfg(), la(10));
    const between = workOf(schedule).filter((b) => b.start >= mon(12, 45) && b.end <= mon(13));
    expect(between).toEqual([]);
  });

  it('the meal is still kept on that day', () => {
    const day = buildDayInfo(cfg(), la(10), busy).find((d) => d.workStart >= mon(0) && d.workStart < mon(24))!;
    expect(day.meal).toBeDefined();
    expect(day.meal!.end - day.meal!.start).toBe(30 * MIN);
    for (const b of busy) expect(day.meal!.end <= b.start || day.meal!.start >= b.end).toBe(true);
  });

  it('"Back to it after a break" never follows a routine', () => {
    const tasks = [dated('problem set', mon(23), { remainingMin: 300, totalMin: 300, cognitiveLoad: 0.6, maxChunkMin: 90 })];
    const { schedule } = generateSchedule(tasks, [fixed('walk', mon(16), mon(16, 30), 'Daily: Walk')], cfg(), la(10));
    const after = workOf(schedule).find((b) => b.start >= mon(16, 30) && b.start < mon(17));
    if (after) expect(why(after)).not.toMatch(/after a break/i);
  });
});

describe('contract 3: the meal', () => {
  it('buildDayInfo says where the meal is kept', () => {
    const [day] = buildDayInfo(app({ workingHours: { startHour: 9, endHour: 18 } }), la(8), []);
    expect(day!.meal).toEqual({ start: la(12, 30), end: la(13) });
  });

  it('and gives none when a lunch is already there', () => {
    const lunch = fixed('cal', la(12), la(13), 'Calendar: Lunch with Sam');
    const [day] = buildDayInfo(app({ workingHours: { startHour: 9, endHour: 18 } }), la(8), [lunch]);
    expect(day!.meal).toBeUndefined();
  });
});

describe('W4.5 Fill ignores the energy cap', () => {
  it('pressing Fill brings in more than the check-in allowed', () => {
    const cfg = { ...app(), todayCapMin: 60 };
    const now = la(11);
    const tasks = [task('a', { remainingMin: 120 }), task('b', { remainingMin: 120 }), task('c', { remainingMin: 120 })];
    const first = generateSchedule(tasks, [], cfg, now).schedule;
    const today = (s: Block[]) => workOf(s).filter((b) => b.start < la(18)).reduce((m, b) => m + mins(b), 0);
    expect(today(first)).toBeLessThanOrEqual(65);
    const filled = replan(first, tasks, cfg, now, { fillToday: true }).schedule;
    expect(today(filled)).toBeGreaterThan(120);
  });
});
