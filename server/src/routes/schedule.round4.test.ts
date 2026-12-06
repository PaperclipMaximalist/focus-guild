/**
 * Round 4 of the live fix, the plan routes against a database held in memory:
 *  - every offset a browser reports is taken (UTC+13, +14), and /replan keeps
 *    "Fill the rest of today" when another field fails (X4.2, R4.1);
 *  - a plan made in another zone is made again on a plain read (X4.1);
 *  - every re-plan tells the planner where work happened today, with the
 *    device's timer as a hint (contracts 1 and 4);
 *  - past blocks say how much of them was worked (contract 2);
 *  - the summary's busy, done and goal minutes, and `days[].meal` (contract 3).
 *
 * The clock: Saturday 5 December 2026, 11:00 in Los Angeles (UTC-8), hours 9–18.
 */
import { Hono } from 'hono';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = { quest: [], scheduleBlock: [], activityEntry: [], user: [], dailyCheckIn: [] };
let seq = 0;

function matches(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, cond]) => {
    if (key === 'OR') return (cond as Row[]).some((w) => matches(row, w));
    const v = row[key];
    if (cond !== null && typeof cond === 'object' && !(cond instanceof Date)) {
      const c = cond as Record<string, unknown>;
      const num = (x: unknown) => (x instanceof Date ? x.getTime() : (x as number));
      if ('in' in c && !(c.in as unknown[]).includes(v)) return false;
      if ('gt' in c && !(v != null && num(v) > num(c.gt))) return false;
      if ('gte' in c && !(v != null && num(v) >= num(c.gte))) return false;
      if ('lt' in c && !(v != null && num(v) < num(c.lt))) return false;
      if ('lte' in c && !(v != null && num(v) <= num(c.lte))) return false;
      return true;
    }
    return v === cond || (v instanceof Date && cond instanceof Date && v.getTime() === cond.getTime());
  });
}

function table(name: string) {
  return {
    findMany: async (q: { where?: Row; take?: number } = {}) => tables[name]!.filter((r) => matches(r, q.where)).slice(0, q.take ?? Infinity),
    findFirst: async (q: { where?: Row; orderBy?: Row } = {}) => {
      const rows = tables[name]!.filter((r) => matches(r, q.where));
      if (q.orderBy && 'createdAt' in q.orderBy) rows.sort((a, b) => (b.createdAt as Date).getTime() - (a.createdAt as Date).getTime());
      return rows[0] ?? null;
    },
    findUnique: async (q: { where: Row }) => tables[name]!.find((r) => matches(r, q.where)) ?? null,
    deleteMany: async (q: { where?: Row } = {}) => {
      const before = tables[name]!.length;
      tables[name] = tables[name]!.filter((r) => !matches(r, q.where));
      return { count: before - tables[name]!.length };
    },
    createMany: async (q: { data: Row[] }) => {
      for (const d of q.data) tables[name]!.push({ id: `row${++seq}`, createdAt: new Date(Date.now()), ...d });
      return { count: q.data.length };
    },
    update: async (q: { where: Row; data: Row }) => {
      const row = tables[name]!.find((r) => matches(r, q.where));
      if (row) Object.assign(row, q.data);
      return row ?? {};
    },
    updateMany: async (q: { where?: Row; data: Row }) => {
      const rows = tables[name]!.filter((r) => matches(r, q.where));
      for (const r of rows) Object.assign(r, q.data);
      return { count: rows.length };
    },
  };
}

vi.mock('../db/client.js', () => ({
  db: {
    quest: table('quest'),
    scheduleBlock: table('scheduleBlock'),
    activityEntry: table('activityEntry'),
    user: table('user'),
    dailyCheckIn: table('dailyCheckIn'),
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  },
}));
vi.mock('../lib/calendar/sync.js', () => ({ syncStaleForUser: async () => undefined, upcomingEvents: async () => [] }));
vi.mock('../lib/deferral.js', () => ({ reviveDeferred: async () => undefined }));
const day = vi.hoisted(() => ({ energy: null as number | null }));
vi.mock('../lib/memberDayStore.js', () => ({
  roundsDoneToday: async () => new Set<string>(),
  todaysCheckIn: async () => (day.energy === null ? null : { energyLevel: day.energy, availableMinutes: 0, createdAt: new Date() }),
}));

const calls = vi.hoisted(() => ({ replan: [] as Array<Record<string, unknown>> }));
vi.mock('../lib/scheduler/index.js', async (orig) => {
  const real = await orig<typeof import('../lib/scheduler/index.js')>();
  return {
    ...real,
    replan: (...args: Parameters<typeof real.replan>) => {
      calls.replan.push((args[4] ?? {}) as Record<string, unknown>);
      return real.replan(...args);
    },
  };
});

const { schedule, __resetScheduleStateForTests, timingOf, workedFrom, workedMinutesIn } = await import('./schedule.js');
const { getPlanState } = await import('../lib/scheduler/planState.js');

const MIN = 60_000;
const HOUR = 60 * MIN;
const TZ = 480;
/** Saturday 5 December 2026 at `h` o'clock in Los Angeles, as UTC ms. */
const la = (h: number, m = 0) => Date.UTC(2026, 11, 5, h + 8, m);
const USER = 'u-r4';

function member(settings: Row = {}) {
  const user = { id: USER, schedulerSettings: { workingHours: { startHour: 9, endHour: 18 }, ...settings } };
  tables.user = [user];
  return user;
}

function quest(title: string, over: Row = {}): Row {
  const row = {
    id: `q${++seq}`, userId: USER, title, estimatedMinutes: 50, mentalLoad: 5, impact: 5,
    deadline: new Date(la(24 * 4 + 17)), status: 'ACTIVE', parentQuestId: null, tags: [], tediousness: null,
    category: null, preferredHour: null, minChunkMin: null, maxChunkMin: null, setupCost: null, urgencyMult: 1,
    isRecurring: false, repeat: null, oneSitting: false, priorityTier: 'MED', actualMinutes: null, completedAt: null,
    createdAt: new Date(Date.now() - HOUR), updatedAt: new Date(Date.now() - HOUR), ...over,
  };
  tables.quest.push(row);
  return row;
}

const logRow = (kind: string, subjectId: string | null, at: number, minutes: number) =>
  tables.activityEntry.push({ id: `a${++seq}`, userId: USER, kind, subjectId, at: new Date(at), data: { minutes } });

function app() {
  const a = new Hono();
  a.use('*', async (c, next) => {
    c.set('user' as never, tables.user[0] as never);
    await next();
  });
  a.route('/schedule', schedule);
  return a;
}

type Block = { id: string; start: string; end: string; type: string; taskId: string | null; workedMin?: number };
type Payload = {
  schedule: Block[];
  available: Record<string, unknown>;
  summary: { today: Record<string, unknown> };
  days: Array<Record<string, unknown>>;
  generatedAt: string | null;
};
async function send(method: string, path: string, body?: unknown, tz: string | null = String(TZ)) {
  const res = await app().request(`/schedule${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(tz !== null ? { 'X-Tz-Offset': tz } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: (await res.json()) as { success: boolean; data: Payload; error?: { code: string; message: string } } };
}
const work = (p: Payload) => p.schedule.filter((b) => b.type === 'work').map((b) => ({ ...b, s: Date.parse(b.start), e: Date.parse(b.end) }));
const lastWorked = () => (calls.replan.at(-1)?.worked ?? []) as Array<{ taskId: string; start: number; end: number }>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(la(11));
  for (const k of Object.keys(tables)) tables[k] = [];
  calls.replan.length = 0;
  day.energy = null;
  __resetScheduleStateForTests();
});
afterEach(() => vi.useRealTimers());
afterAll(() => vi.useRealTimers());

describe('every offset a browser reports is taken (X4.2, R4.1)', () => {
  it('"Add time now" at UTC+13 and UTC+14 saves and re-plans; past 14 hours is refused', async () => {
    member();
    quest('Essay');
    for (const tz of [-780, -840]) {
      const { status } = await send('POST', '/u/available', { minutes: 120, tzOffsetMin: tz }, null);
      expect(status, String(tz)).toBe(200);
    }
    expect((await send('POST', '/u/available', { minutes: 120, tzOffsetMin: -841 }, null)).status).toBe(400);
  });

  it('the rests and an edit take -840 too', async () => {
    member();
    quest('Essay');
    expect((await send('POST', '/u/rests', { gapMin: 10, tzOffsetMin: -840 }, null)).status).toBe(200);
    const plan = await send('POST', '/generate', { tzOffsetMin: -780 }, null);
    expect(plan.status).toBe(200);
    const block = plan.body.data.schedule.find((b) => b.type === 'work')!;
    expect((await send('POST', '/u/edit', { edit: { kind: 'pin_block', blockId: block.id }, tzOffsetMin: -840 }, null)).status).toBe(200);
  });

  it('/replan keeps "Fill the rest of today" when another field cannot be read', async () => {
    member();
    quest('Essay');
    await send('POST', '/u/replan', { tzOffsetMin: 'not a number', fillToday: true });
    expect(calls.replan.at(-1)).toMatchObject({ fillToday: true });
    await send('POST', '/u/replan', { tzOffsetMin: -780, fillToday: true }, null);
    expect(calls.replan.at(-1)).toMatchObject({ fillToday: true });
    await send('POST', '/u/replan', { fillToday: 'yes' });
    expect(calls.replan.at(-1)).not.toHaveProperty('fillToday');
  });
});

describe('a plan made in another zone is made again on a plain read (X4.1)', () => {
  it('planned in Los Angeles, read in Kolkata: work starts at 9:00 Kolkata time; the next read keeps it', async () => {
    member();
    quest('Expense report');
    quest('Client proposal draft');
    const la1 = await send('POST', '/generate', {});
    expect(work(la1.body.data)[0]!.s).toBe(la(11));
    expect(getPlanState(USER).planTz).toBe(480);

    vi.setSystemTime(la(11, 30)); // 01:00 on Sunday in Kolkata
    const n = calls.replan.length;
    const kol = await send('GET', '/u', undefined, '-330');
    expect(calls.replan.length).toBe(n + 1);
    expect(getPlanState(USER).planTz).toBe(-330);
    // 9:00 on Sunday 6 December in Kolkata is 03:30 UTC.
    const kolNine = Date.UTC(2026, 11, 6, 3, 30);
    for (const b of work(kol.body.data)) expect(b.s).toBeGreaterThanOrEqual(kolNine);

    vi.setSystemTime(la(11, 31));
    await send('GET', '/u', undefined, '-330');
    expect(calls.replan.length).toBe(n + 1);
  });

  it('a plan read back after a restart has no zone: the first read with one re-plans', async () => {
    member();
    quest('Essay');
    await send('POST', '/generate', {});
    __resetScheduleStateForTests(); // the server restarted; the rows are still there
    vi.setSystemTime(la(11, 5));
    const n = calls.replan.length;
    await send('GET', '/u');
    expect(calls.replan.length).toBe(n + 1);
    expect(getPlanState(USER).planTz).toBe(480);
  });

  it('with no zone known it waits, and with no plan at all there is nothing to re-plan', async () => {
    member();
    quest('Essay');
    await send('POST', '/generate', {});
    __resetScheduleStateForTests();
    const n = calls.replan.length;
    await send('GET', '/u', undefined, null);
    expect(calls.replan.length).toBe(n);

    for (const k of Object.keys(tables)) tables[k] = [];
    member();
    __resetScheduleStateForTests();
    await send('GET', '/u', undefined, '-330');
    expect(calls.replan.length).toBe(n);
  });
});

describe('every re-plan says where work happened today (contracts 1 and 4)', () => {
  it('focus and hours logged today become spans on their quests; yesterday’s and other kinds do not', async () => {
    member();
    const q = quest('Essay');
    logRow('focus', q.id as string, la(10, 30), 25);
    logRow('quest.hours', q.id as string, la(9, 40), 40);
    logRow('focus', q.id as string, la(-2), 60); // yesterday, 22:00
    logRow('quest.completed', q.id as string, la(10), 30);
    await send('POST', '/u/replan', {});
    expect(lastWorked()).toEqual([
      { taskId: q.id, start: la(10, 5), end: la(10, 30) },
      { taskId: q.id, start: la(9), end: la(9, 40) },
    ]);
  });

  it('the timer hint adds the last minute on its quest, from a body or ?timing= on a read', async () => {
    member();
    const q = quest('Essay');
    await send('POST', '/u/replan', { timingQuestId: q.id });
    expect(lastWorked()).toEqual([{ taskId: q.id, start: la(11) - MIN, end: la(11) }]);

    await send('POST', '/u/available', { minutes: 120, timingQuestId: q.id });
    expect(lastWorked()).toContainEqual({ taskId: q.id, start: la(11) - MIN, end: la(11) });

    const plan = await send('POST', '/generate', {});
    const block = plan.body.data.schedule.find((b) => b.type === 'work')!;
    await send('POST', '/u/edit', { edit: { kind: 'pin_block', blockId: block.id }, timingQuestId: q.id });
    expect(lastWorked()).toContainEqual({ taskId: q.id, start: la(11) - MIN, end: la(11) });

    const other = quest('Laundry', { updatedAt: new Date(la(11, 1)) });
    vi.setSystemTime(la(11, 2));
    await send('POST', `/u/insert/${other.id}`, { timingQuestId: q.id });
    expect(lastWorked()).toContainEqual({ taskId: q.id, start: la(11, 2) - MIN, end: la(11, 2) });

    quest('Read', { updatedAt: new Date(la(11, 3)) });
    vi.setSystemTime(la(11, 4));
    const n = calls.replan.length;
    await send('GET', `/u?timing=${q.id}`);
    expect(calls.replan.length).toBeGreaterThan(n);
    expect(lastWorked()).toContainEqual({ taskId: q.id, start: la(11, 4) - MIN, end: la(11, 4) });
  });

  it('a round 3 client sends no hint: nothing logged means no worked spans, and no error', async () => {
    member();
    quest('Essay');
    const { status } = await send('POST', '/u/replan', { fillToday: false });
    expect(status).toBe(200);
    expect(calls.replan.at(-1)).not.toHaveProperty('worked');
  });

  it('timingOf, workedFrom and workedMinutesIn', () => {
    expect(timingOf({ timingQuestId: ' q1 ' })).toBe('q1');
    for (const v of [{}, null, 'q1', { timingQuestId: 5 }, { timingQuestId: '' }, { timingQuestId: 'x'.repeat(201) }]) expect(timingOf(v)).toBeUndefined();
    const now = la(12);
    expect(workedFrom([{ subjectId: 'a', at: new Date(la(11)), data: { minutes: 30 } }, { subjectId: null, at: new Date(la(11)), data: { minutes: 5 } }, { subjectId: 'b', at: new Date(la(11)), data: {} }], now, 'c')).toEqual([
      { taskId: 'a', start: la(10, 30), end: la(11) },
      { taskId: 'c', start: now - MIN, end: now },
    ]);
    const spans = [{ taskId: 'a', start: la(10), end: la(10, 30) }, { taskId: 'a', start: la(10, 20), end: la(10, 40) }, { taskId: 'step', start: la(10, 50), end: la(11, 10) }];
    // Overlaps once; only the part inside the block; a step's time counts on its quest's block.
    expect(workedMinutesIn(spans, 'a', la(10, 10), la(11))).toBe(30);
    expect(workedMinutesIn(spans, 'a', la(10, 10), la(11), new Map([['step', 'a']]))).toBe(40);
    expect(workedMinutesIn(spans, 'b', la(10), la(11))).toBe(0);
  });
});

describe('a past block says how much of it was worked (contract 2)', () => {
  it('stamps workedMin on a worked past block, and on no other', async () => {
    member();
    const q = quest('Essay', { estimatedMinutes: 120 });
    vi.setSystemTime(la(9));
    const plan = await send('POST', '/generate', {});
    const first = work(plan.body.data)[0]!;
    expect(first.taskId).toBe(q.id);
    // 20 minutes of focus inside the first block, logged at its end.
    vi.setSystemTime(first.e + 2 * MIN);
    logRow('focus', q.id as string, first.s + 25 * MIN, 20);
    const read = await send('GET', '/u');
    const blocks = read.body.data.schedule;
    expect(blocks.find((b) => b.id === first.id)?.workedMin).toBe(20);
    for (const b of blocks) if (b.id !== first.id) expect(b).not.toHaveProperty('workedMin');
  });
});

describe('the summary’s new numbers and the meal (contract 3)', () => {
  it('busyMin counts a busy time inside the window; `available.minutes` keeps its meaning', async () => {
    member({ busy: [{ id: 'lec', title: 'Lecture', startMin: 13 * 60, endMin: 15 * 60, date: '2026-12-05' }] });
    quest('Essay');
    const { body } = await send('POST', '/generate', {});
    expect(body.data.available).toMatchObject({ minutes: 420, busyMin: 120 });
    expect(body.data.summary.today).toMatchObject({ availableMin: 420, busyMin: 120 });
  });

  it('doneMin: a quest finished today at its estimate or its logged time, plus time on open quests; goalMin adds the work ahead', async () => {
    member();
    const open = quest('Essay', { estimatedMinutes: 120 });
    const quick = quest('Email', { status: 'COMPLETE', completedAt: new Date(la(10)), estimatedMinutes: 30 });
    const long = quest('Slides', { status: 'COMPLETE', completedAt: new Date(la(10, 30)), estimatedMinutes: 30 });
    quest('Old', { status: 'COMPLETE', completedAt: new Date(la(-20)), estimatedMinutes: 90 });
    logRow('focus', long.id as string, la(10, 30), 45);
    logRow('focus', open.id as string, la(10, 50), 20);
    void quick;
    const { body } = await send('POST', '/generate', {});
    const today = body.data.summary.today as Record<string, number>;
    expect(today.doneMin).toBe(30 + 45 + 20);
    expect(today.goalMin).toBe(today.doneMin + today.plannedMin);
    expect(today.loggedMin).toBe(65);
  });

  it('every day carries `meal` (null until the planner says where it is), and with nothing waiting there is no limit', async () => {
    member();
    const { body } = await send('POST', '/generate', {});
    expect(body.data.summary.today).toMatchObject({ limit: null, canFill: false });
    expect(body.data.days).toHaveLength(7);
    for (const d of body.data.days) {
      expect(d).toHaveProperty('meal');
      const meal = d.meal as { start: string; end: string } | null;
      if (meal) expect(Date.parse(meal.end)).toBeGreaterThan(Date.parse(meal.start));
    }
  });

  // Round 5B (director's decision): the energy check never limits today, so
  // a low one with free time and waiting work reads "held", never "energy".
  it('a low energy check with free time and waiting work reads limit "held", never "energy"', async () => {
    member();
    quest('Essay', { estimatedMinutes: 600 });
    day.energy = 2;
    const { body } = await send('POST', '/generate', {});
    const today = body.data.summary.today;
    expect(today.limit).not.toBe('energy');
    if (today.canFill) expect(today.limit).toBe('held');
    else expect(today.limit).toBeNull();
  });
});
