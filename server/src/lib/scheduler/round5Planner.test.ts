/**
 * Round 5, planner: follow what the member says (W5.1, W5.2, W5.3, S5.8,
 * W5.4, W5.5, S5.3, S5.6, X5.5, W5.9, the director's decision 2 on the meal).
 * The plans are made the way the app makes them (getUserConfig: a 5-minute
 * gap, a long break, filled days, rotation, the meal).
 */
import { describe, expect, it } from 'vitest';
import { generateSchedule, replan } from './replan.js';
import { getUserConfig } from '../userConfig.js';
import { explainPlan } from './explain.js';
import { buildDayInfo } from './budget.js';
import { orderSteps } from './steps.js';
import type { Block, Task, UserConfig } from './types.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Saturday 5 Dec 2026 in Honolulu (UTC-10), where the worker walked. */
const HNL = 600;
const hn = (h: number, m = 0, day = 0) => Date.UTC(2026, 11, 5 + day, h + 10, m);
/** The same Saturday in Los Angeles. */
const LA = 480;
const la = (h: number, m = 0, day = 0) => Date.UTC(2026, 11, 5 + day, h + 8, m);

const app = (settings: Record<string, unknown> = {}, tz = HNL): UserConfig => getUserConfig({ schedulerSettings: settings }, tz);

function task(id: string, o: Partial<Task> = {}): Task {
  return {
    id, name: id, remainingMin: 30, totalMin: o.remainingMin ?? 30, deadline: hn(9, 0, 14), undated: true,
    tediousness: 0.4, cognitiveLoad: 0.5, importance: 0.5, setupCost: 0.3, minChunkMin: 15, maxChunkMin: 50,
    category: 'deep_work', preferredHour: null, dependencies: [], createdAt: hn(8) - DAY, lastWorkedAt: null,
    status: 'pending', urgencyMultiplier: 1, ...o,
  };
}
const dated = (id: string, deadline: number, o: Partial<Task> = {}) => task(id, { deadline, undated: false, ...o });
const high = (id: string, o: Partial<Task> = {}) => task(id, { urgencyMultiplier: 1.4, importance: 0.9, ...o });
const done = (t: Task): Task => ({ ...t, status: 'done', remainingMin: 0 });

const isWork = (b: Block) => b.type === 'work' && !!b.taskId;
const mins = (b: Block) => (b.end - b.start) / MIN;
const workOf = (s: Block[]) => s.filter(isWork).sort((a, b) => a.start - b.start);
const work = (id: string, taskId: string, start: number, min: number): Block => ({ id, start, end: start + min * MIN, type: 'work', taskId, locked: false, note: null });
const of = (s: Block[], id: string) => workOf(s).filter((b) => b.taskId === id);
const before = (s: Block[], id: string, by: number, from = -Infinity) =>
  of(s, id).reduce((m, b) => m + Math.max(0, (Math.min(b.end, by) - Math.max(b.start, from)) / MIN), 0);
const why = (b: Block) => (b.note ? (JSON.parse(b.note) as { why?: string }).why ?? '' : '');

describe('W5.1 a block nobody timed stays where it is while its time runs', () => {
  // Jo (Honolulu): the proposal 15:40-16:25, due 17:00, never timed. Jo ticks
  // the small quests on the Quests page as they go.
  const jo = () => [
    dated('proposal', hn(17), { remainingMin: 45, totalMin: 45 }),
    task('inbox', { remainingMin: 15, totalMin: 15 }),
    task('plan week', { remainingMin: 20, totalMin: 20 }),
    task('tickets', { remainingMin: 30, totalMin: 30 }),
    task('review PRs', { remainingMin: 40, totalMin: 40 }),
  ];
  const planned = () => [
    work('b1', 'proposal', hn(15, 40), 45),
    work('b2', 'inbox', hn(16, 30), 15),
    work('b3', 'plan week', hn(16, 50), 20),
    work('b4', 'tickets', hn(17, 15), 30),
  ];

  it('re-planned at 15:51, 16:02 and 16:17 it keeps 15:40-16:25, and nothing says it is short', () => {
    let tasks = jo();
    let schedule = planned();
    const ticks: Array<[number, string]> = [[hn(15, 51), 'inbox'], [hn(16, 2), 'plan week'], [hn(16, 17), 'tickets']];
    for (const [now, ticked] of ticks) {
      tasks = tasks.map((t) => (t.id === ticked ? done(t) : t));
      const out = replan(schedule, tasks, app(), now);
      schedule = out.schedule;
      const proposal = of(schedule, 'proposal');
      expect(proposal.map((b) => [b.start, b.end])).toEqual([[hn(15, 40), hn(16, 25)]]);
      expect(out.feasibilityReport.issues).toEqual([]);
      // The work after it waits for its end.
      for (const b of workOf(schedule).filter((x) => x.taskId !== 'proposal' && x.end > now)) expect(b.start).toBeGreaterThanOrEqual(hn(16, 25));
      // No stub of it behind now.
      expect(schedule.some((b) => b.id.includes('@'))).toBe(false);
    }
  });

  it('at 16:30, its time gone by untouched, it is planned whole again from now', () => {
    const { schedule, feasibilityReport } = replan(planned(), jo(), app(), hn(16, 30));
    const ahead = of(schedule, 'proposal').filter((b) => b.end > hn(16, 30));
    expect(ahead[0]!.start).toBe(hn(16, 30));
    expect(before(schedule, 'proposal', hn(17), hn(16, 30))).toBe(30);
    expect(feasibilityReport.issues.find((i) => i.taskId === 'proposal')?.shortfallMin).toBe(15);
  });

  it('with refit at 15:51 it moves whole to now', () => {
    const { schedule } = replan(planned(), jo(), app(), hn(15, 51), { refit: true });
    expect(of(schedule, 'proposal').map((b) => [b.start, mins(b)])).toEqual([[hn(15, 51), 45]]);
  });

  it('the generated plan, re-planned while the first block is on, keeps that block', () => {
    const tasks = jo();
    const first = generateSchedule(tasks, [], app(), hn(15, 40)).schedule;
    const head = workOf(first)[0]!;
    const now = Math.min(head.end - MIN, hn(15, 51));
    const again = replan(first, tasks, app(), now).schedule;
    const kept = workOf(again).find((b) => b.end > now)!;
    expect([kept.taskId, kept.start, kept.end]).toEqual([head.taskId, head.start, head.end]);
  });
});

describe('decision 1 / W5.2: a High quest with no date goes before work that can wait', () => {
  const tasksLA = () => [
    task('Email Dana', { remainingMin: 15, totalMin: 15, deadline: la(9, 0, 14), createdAt: la(8) - DAY }),
    high('Send CFO the numbers', { remainingMin: 30, totalMin: 30, deadline: la(9, 0, 14), createdAt: la(8) - DAY }),
  ];
  const cfgLA = () => app({}, LA);

  it('the first plan at 13:47, with room today, puts the CFO numbers today and ahead of Dana', () => {
    const now = la(13, 47);
    const { schedule } = generateSchedule(tasksLA(), [], cfgLA(), now);
    const cfo = of(schedule, 'Send CFO the numbers');
    expect(cfo.length).toBeGreaterThan(0);
    expect(cfo[0]!.start).toBeLessThan(la(18));
    const dana = of(schedule, 'Email Dana');
    if (dana.length) expect(dana[0]!.start).toBeGreaterThan(cfo[0]!.start);
  });

  it('on a full day (round 4 verifier): the first plan puts it today, and work with no date waits', () => {
    // Today 13:47-18:00 with a lecture 15-16: a late errand, an invoice due
    // at 5, a lab report due tomorrow evening, and quests with no date.
    const now = la(13, 47);
    const lecture: Block = { id: 'lec', start: la(15), end: la(16), type: 'fixed', taskId: null, locked: true, note: 'Busy: Lecture' };
    const L = (id: string, o: Partial<Task> = {}) => task(id, { deadline: la(9, 0, 14), createdAt: la(8) - DAY, ...o });
    const tasks = [
      L('lab', { remainingMin: 240, totalMin: 240, cognitiveLoad: 0.7, importance: 0.8, deadline: la(21, 0, 1), undated: false }),
      high('cfo', { remainingMin: 30, totalMin: 30, deadline: la(9, 0, 14), createdAt: la(8) - DAY }),
      L('invoice', { remainingMin: 20, totalMin: 20, deadline: la(17), undated: false }),
      L('books', { remainingMin: 15, totalMin: 15, deadline: la(17, 0, -1), undated: false }),
      L('dana', { remainingMin: 15, totalMin: 15, cognitiveLoad: 0.2 }),
      L('vendor', { remainingMin: 20, totalMin: 20, cognitiveLoad: 0.3 }),
      L('slides', { remainingMin: 90, totalMin: 90, cognitiveLoad: 0.7, deadline: la(9, 0, 2), undated: false }),
    ];
    const { schedule } = generateSchedule(tasks, [lecture], cfgLA(), now);
    const cfo = of(schedule, 'cfo')[0]!;
    expect(cfo.start).toBeLessThan(la(18));
    for (const id of ['dana', 'vendor']) for (const b of of(schedule, id).filter((x) => x.start < la(18))) expect(b.start).toBeGreaterThan(cfo.start);
  });

  it('an urgent quest added at 15:37 with time left today lands today, before work with no date', () => {
    const cfg = app();
    const tasks = [
      dated('slides', hn(9, 0, 1), { remainingMin: 40, totalMin: 40 }),
      task('plumber', { remainingMin: 15, totalMin: 15 }),
      task('Mark', { remainingMin: 10, totalMin: 10 }),
      task('expenses', { remainingMin: 30, totalMin: 30, deadline: hn(17, 0, 6), undated: false }),
    ];
    const first = generateSchedule(tasks, [], cfg, hn(15, 31)).schedule;
    const now = hn(15, 37);
    const all = [...tasks, high('client', { remainingMin: 15, totalMin: 15, createdAt: now })];
    const { schedule } = replan(first, all, cfg, now, { addTaskIds: ['client'] });
    const client = of(schedule, 'client')[0]!;
    expect(client.start).toBeLessThan(hn(18));
    for (const id of ['plumber', 'Mark', 'expenses']) for (const b of of(schedule, id).filter((x) => x.start >= now && x.start < hn(18))) expect(b.start).toBeGreaterThan(client.start);
  });
});

describe('W5.3 / S5.8: a quest due today that cannot fit whole gets the time before its deadline', () => {
  const sam = () => [
    dated('status report', hn(17), { remainingMin: 60, totalMin: 60 }),
    dated('Dana', hn(17), { remainingMin: 15, totalMin: 15 }),
    dated('tracker', hn(17), { remainingMin: 20, totalMin: 20 }),
    dated('slides', hn(17), { remainingMin: 30, totalMin: 30 }),
    task('Mark', { remainingMin: 10, totalMin: 10 }),
    task('plumber', { remainingMin: 30, totalMin: 30 }),
  ];

  it('(a) four quests due 17:00 and 90 minutes: every minute before 17:00 goes to them, and the hour-long one gets the rest', () => {
    const now = hn(15, 30);
    const { schedule, feasibilityReport } = generateSchedule(sam(), [], app(), now);
    for (const id of ['Mark', 'plumber']) expect(before(schedule, id, hn(17))).toBe(0);
    const due = ['status report', 'Dana', 'tracker', 'slides'];
    const worked = due.reduce((m, id) => m + before(schedule, id, hn(17)), 0);
    // 90 minutes less the 5-minute gaps between the blocks.
    expect(worked).toBeGreaterThanOrEqual(90 - 5 * 4);
    expect(before(schedule, 'status report', hn(17))).toBeGreaterThan(0);
    const short = feasibilityReport.issues.find((i) => i.taskId === 'status report')!.shortfallMin;
    expect(short).toBe(60 - before(schedule, 'status report', hn(17)));
  });

  it('(a) on a re-plan too: a quest due at 16:00 added at 15:41 does not take everything from the report', () => {
    const first = generateSchedule(sam(), [], app(), hn(15, 30)).schedule;
    const reportBefore = before(first, 'status report', hn(17));
    expect(reportBefore).toBeGreaterThan(0);
    const now = hn(15, 41);
    const tasks = [...sam(), dated('Lee', hn(16), { remainingMin: 15, totalMin: 15, createdAt: now })];
    const { schedule } = replan(first, tasks, app(), now, { addTaskIds: ['Lee'] });
    expect(before(schedule, 'status report', hn(17), now)).toBeGreaterThan(0);
    for (const id of ['Mark', 'plumber']) expect(before(schedule, id, hn(17))).toBe(0);
  });

  it('(b) at 17:32 with the window ending 18:00, the 28 minutes go to the quest due tonight, not one due Friday', () => {
    const cfg = app({}, LA);
    const tasks = [
      high('lab report', { remainingMin: 240, totalMin: 240, cognitiveLoad: 0.8, deadline: la(23, 59), undated: false, createdAt: la(9) }),
      dated('problem set 5', la(23, 59, 6), { remainingMin: 180, totalMin: 180, createdAt: la(9) }),
    ];
    const now = la(17, 32);
    for (const result of [generateSchedule(tasks, [], cfg, now), replan([work('p', 'problem set 5', now, 15)], tasks, cfg, now)]) {
      expect(before(result.schedule, 'lab report', la(18), now)).toBe(28);
      expect(before(result.schedule, 'problem set 5', la(18), now)).toBe(0);
      expect(result.feasibilityReport.issues.find((i) => i.taskId === 'lab report')?.shortfallMin).toBe(240 - 28);
    }
  });
});

describe('W5.4 a quest asked for again (insert, Undo) goes first among the same deadline', () => {
  it('Dana (15m, due 17:00) inserted at 15:37 with 85 free minutes and three others due 17:00 gets a block today', () => {
    const others = () => [
      dated('status report', hn(17), { remainingMin: 60, totalMin: 60 }),
      dated('tracker', hn(17), { remainingMin: 20, totalMin: 20 }),
      dated('slides', hn(17), { remainingMin: 30, totalMin: 30 }),
      task('Mark', { remainingMin: 10, totalMin: 10 }),
    ];
    const first = generateSchedule(others(), [], app(), hn(15, 35)).schedule;
    const now = hn(15, 37);
    const tasks = [...others(), dated('Dana', hn(17), { remainingMin: 15, totalMin: 15 })];
    const { schedule, feasibilityReport } = replan(first, tasks, app(), now, { addTaskIds: ['Dana'] });
    expect(before(schedule, 'Dana', hn(17), now)).toBe(15);
    expect(feasibilityReport.issues.map((i) => i.taskId)).not.toContain('Dana');
  });
});

describe('W5.5 a late quest ranks as due now', () => {
  // Sam at 16:01: "send Lee the signed form 15m by 4pm" was planned 15:42-15:57 and left untouched.
  const sam = () => [
    dated('Lee form', hn(16), { remainingMin: 15, totalMin: 15, createdAt: hn(15, 42) }),
    task('Mark', { remainingMin: 10, totalMin: 10 }),
    dated('expense report', hn(17, 0, 6), { remainingMin: 30, totalMin: 30 }),
    task('plumber', { remainingMin: 15, totalMin: 15 }),
  ];
  const planned = () => [
    work('l', 'Lee form', hn(15, 42), 15),
    work('m', 'Mark', hn(16, 47), 10),
    work('e', 'expense report', hn(17, 2), 30),
    work('p', 'plumber', hn(17, 37), 15),
  ];
  const now = hn(16, 1);

  for (const [label, options] of [['Fit them back in', { fillToday: true }], ['a plain re-plan', {}]] as const) {
    it(`goes first, before work with no date and work due later (${label})`, () => {
      const { schedule } = replan(planned(), sam(), app(), now, options);
      const lee = of(schedule, 'Lee form').filter((b) => b.end > now);
      expect(lee.length).toBeGreaterThan(0);
      const firstAhead = workOf(schedule).filter((b) => b.end > now)[0]!;
      expect(firstAhead.taskId).toBe('Lee form');
      expect(why(lee[0]!)).not.toBe('');
    });
  }
});

describe('W5.2 the reason says "due sooner" only when it is true', () => {
  const now = hn(15, 30);
  const tasks = [
    dated('email Dana', hn(17), { remainingMin: 15, totalMin: 15 }),
    task('call the plumber', { remainingMin: 15, totalMin: 15 }),
    high('Send CFO the numbers', { remainingMin: 30, totalMin: 30 }),
  ];
  const reasonOf = (blocks: Block[]) => {
    const noted = blocks.map((b) => ({ ...b, note: JSON.stringify({ term: 'energy', sign: '+', total: 1 }) }));
    const out = explainPlan(noted, tasks, buildDayInfo(app(), now, []), [], app(), now);
    return why(out.find((b) => b.taskId === 'Send CFO the numbers')!);
  };

  it('names the quest due sooner when only that went first', () => {
    expect(reasonOf([work('d', 'email Dana', hn(15, 40), 15), work('c', 'Send CFO the numbers', hn(16), 30)])).toMatch(/^High priority, after "email Dana" \(du/);
  });

  it('does not, when a quest with no date went first as well', () => {
    const r = reasonOf([work('d', 'email Dana', hn(15, 40), 15), work('p', 'call the plumber', hn(16), 15), work('c', 'Send CFO the numbers', hn(16, 20), 30)]);
    expect(r).toMatch(/^High priority/);
    expect(r).not.toMatch(/due sooner/);
  });
});

describe('S5.3 due before the next working window counts as due today', () => {
  // Saturday 18:00 in Los Angeles, Sunday a day off, "Work until 11:59 PM" pressed.
  const now = la(18, 0);
  const cfg = () => app({ workDays: [1, 2, 3, 4, 5, 6], availableUntil: new Date(la(23, 59)).toISOString() }, LA);
  const L = (id: string, o: Partial<Task> = {}) => task(id, { deadline: la(9, 0, 14), createdAt: la(8) - DAY, ...o });

  for (const labLeft of [210, 250]) {
    it(`Reading (due Sun 22:00) is placed tonight and Laundry (no date) is not put ahead of it (lab ${labLeft}m left)`, () => {
      const tasks = [
        L('lab report', { remainingMin: labLeft, totalMin: 300, deadline: la(23, 59), undated: false, urgencyMultiplier: 1.4, importance: 0.9, cognitiveLoad: 0.7 }),
        L('Reading', { remainingMin: 60, totalMin: 60, deadline: la(22, 0, 1), undated: false }),
        L('Laundry', { remainingMin: 45, totalMin: 45, cognitiveLoad: 0.2 }),
      ];
      // The plan as it stood: Laundry in the middle of the evening.
      const current = [work('a', 'lab report', la(17, 30), 30), work('b', 'lab report', la(18), 50), work('l', 'Laundry', la(18, 55), 45), work('c', 'lab report', la(19, 45), 50)];
      const { schedule } = replan(current, tasks, cfg(), now);
      const reading = of(schedule, 'Reading').filter((b) => b.start >= now && b.start < la(23, 59));
      expect(reading.length).toBeGreaterThan(0);
      const laundry = of(schedule, 'Laundry').filter((b) => b.start < la(23, 59));
      for (const b of laundry) expect(b.start).toBeGreaterThan(reading[reading.length - 1]!.start);
    });
  }
});

describe('S5.6 / X5.5 no step slivers', () => {
  const stepsOk = (s: Block[], steps: Array<[string, number]>) => {
    const blocks = workOf(s).filter((b) => steps.some(([id]) => id === b.taskId));
    // In list order through the plan.
    const seq = blocks.map((b) => steps.findIndex(([id]) => id === b.taskId));
    expect(seq).toEqual([...seq].sort((a, b) => a - b));
    // No piece of a step under 25 minutes, unless the step itself is shorter
    // (then the piece is all of it).
    for (const b of blocks) {
      const own = steps.find(([id]) => id === b.taskId)![1];
      expect(mins(b), `${b.taskId} ${new Date(b.start).toISOString()}`).toBeGreaterThanOrEqual(Math.min(25, own));
    }
    return blocks;
  };

  // (Steps sit at least 25 minutes, or all they have, as questsToTasks makes them: adapter.ts.)
  it('Mai: steps 60/60/90/30 with "Work until 11:59 PM" around the long break', () => {
    // Saturday 17:00 in Los Angeles, the lab report due tonight.
    const now = la(17, 0);
    const steps: Array<[string, number]> = [['Data analysis', 60], ['Write methods', 60], ['Results and discussion', 90], ['Abstract', 30]];
    const tasks = steps.map(([id, m], i) =>
      dated(id, la(23, 59), { remainingMin: m, totalMin: m, parentId: 'lab', minChunkMin: 25, createdAt: la(16) + i * 1000, urgencyMultiplier: 1.4, importance: 0.9 }),
    );
    const cfg = app({ availableUntil: new Date(la(23, 59)).toISOString() }, LA);
    const { schedule } = generateSchedule(tasks, [], cfg, now);
    const blocks = stepsOk(schedule, steps);
    // There is a long break among them, and the quest keeps all its minutes.
    expect(schedule.some((b) => b.type === 'break' && b.start > now && b.start < la(23, 59) && mins(b) >= 30)).toBe(true);
    expect(blocks.reduce((m, b) => m + mins(b), 0)).toBe(240);
  });

  it('X5.5: Make graphs (25m) is never cut into a 5-minute crumb on Sunday', () => {
    // r5x-la at 14:10: Chem lab report due Mon 9:00 with three steps, other quests and a 3:30 PM call.
    const now = la(14, 10);
    const steps: Array<[string, number]> = [['Write method', 30], ['Make graphs', 25], ['Conclusion', 20]];
    const tasks = [
      ...steps.map(([id, m], i) => dated(id, la(9, 0, 2), { remainingMin: m, totalMin: m, parentId: 'chem', minChunkMin: Math.min(25, m), createdAt: la(13) + i * 1000 })),
      dated('Essay draft', la(17, 0, 1), { remainingMin: 60, totalMin: 60 }),
      task('Email Dana', { remainingMin: 15, totalMin: 15 }),
      task('Sort photos', { remainingMin: 45, totalMin: 45, cognitiveLoad: 0.2 }),
    ];
    const call: Block = { id: 'call', start: la(15, 30), end: la(16), type: 'fixed', taskId: null, locked: true, note: 'Busy: Call' };
    const { schedule } = generateSchedule(tasks, [call], app({}, LA), now);
    stepsOk(schedule, steps);
    const graphs = of(schedule, 'Make graphs');
    expect(graphs.reduce((m, b) => m + mins(b), 0)).toBeGreaterThan(0);
    for (const b of graphs) expect(mins(b)).toBeGreaterThanOrEqual(25);
  });

  it('orderSteps moves where a step ends rather than leave a sliver either side', () => {
    // Two blocks of 70 around a break; steps 60/60/90/30 laid on 140 minutes.
    const t = (id: string, rem: number, at: number) => task(id, { remainingMin: rem, totalMin: rem, parentId: 'p', createdAt: at, deadline: la(23), undated: false });
    const tasks = [t('a', 60, 1), t('b', 60, 2), t('c', 90, 3), t('d', 30, 4)];
    const blocks = [work('x1', 'a', la(17), 70), work('x2', 'a', la(18, 40), 70)];
    let n = 0;
    const out = orderSteps(blocks, tasks, la(12), (p) => ({ ...p, id: `m${(n += 1)}` }));
    // a 60 then b would have 10 in the first block: a takes the whole first block instead.
    expect(out.map((b) => [b.taskId, mins(b)])).toEqual([['a', 70], ['b', 45], ['c', 25]]);
  });
});

describe("decision 2: today's meal keeps its place once it has one", () => {
  // Honolulu: the lab report due tonight, planned at 12:20, then re-planned as the member goes.
  const cfg = () => app({}, HNL);
  const tasks = () => [dated('lab report', hn(23, 59), { remainingMin: 180, totalMin: 180 }), task('inbox', { remainingMin: 30, totalMin: 30 })];
  // As the routes read it (planDays): what can't move and work under way.
  const mealAt = (s: Block[], now: number) =>
    buildDayInfo(cfg(), now, s.filter((b) => b.end > now && (b.type === 'fixed' || b.locked || b.start <= now)))[0]?.meal ?? null;

  it('re-plans at 12:40 and 12:52 keep the 12:30 start, nothing is planned over it, and at 13:05 it is not drawn again', () => {
    let { schedule } = generateSchedule(tasks(), [], cfg(), hn(12, 20));
    const first = mealAt(schedule, hn(12, 20));
    expect(first?.start).toBe(hn(12, 30));
    for (const now of [hn(12, 31), hn(12, 34), hn(12, 40), hn(12, 52)]) {
      schedule = replan(schedule, tasks(), cfg(), now).schedule;
      const meal = mealAt(schedule, now);
      expect(meal, new Date(now).toISOString()).toEqual(first);
      // No quest in what is left of it.
      for (const b of workOf(schedule)) expect(b.end <= now || b.start >= meal!.end).toBe(true);
    }
    schedule = replan(schedule, tasks(), cfg(), hn(13, 5)).schedule;
    expect(mealAt(schedule, hn(13, 5))).toBeNull();
    // Work is not pushed back by a meal drawn at now.
    expect(workOf(schedule).some((b) => b.end > hn(13, 5) && b.start < hn(13, 15))).toBe(true);
  });

  it('a first plan made at 12:40 sees the meal the same way', () => {
    const { schedule } = generateSchedule(tasks(), [], cfg(), hn(12, 40));
    expect(mealAt(schedule, hn(12, 40))).toEqual({ start: hn(12, 30), end: hn(13) });
    for (const b of workOf(schedule)) expect(b.start).toBeGreaterThanOrEqual(hn(13));
  });
});
