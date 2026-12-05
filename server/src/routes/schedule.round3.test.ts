/**
 * Round 3 of the live fix, the plan routes against a database held in memory:
 *  - the time window starts at the working day when asked in the night
 *    (W3.1, N3.2, X3.1): `available.from`, the slider and the planner agree;
 *  - a plan older than a quest change is made again on a plain read (X3.3);
 *  - an insert that leaves a shortfall is followed by a full re-plan (S3.7);
 *  - summary.today.loggedMin counts focus and hours logged today (R3.2);
 *  - an edit the planner refuses comes back as a plain error (contract 11).
 *
 * The clock: Friday 4 December 2026, 01:00 in Los Angeles (UTC-8), hours 9–18.
 */
import { Hono } from 'hono';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = { quest: [], scheduleBlock: [], activityEntry: [], user: [], dailyCheckIn: [] };
let seq = 0;

/** Enough of Prisma's `where` for the routes under test: equality, in, gt/gte/lt/lte, OR. */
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
vi.mock('../lib/memberDayStore.js', () => ({ roundsDoneToday: async () => new Set<string>(), todaysCheckIn: async () => null }));

// The planner as it is, with its calls counted (the insert's fallback) and an
// edit refusal that can be switched on (contract 11).
const calls = vi.hoisted(() => ({ replan: [] as Array<Record<string, unknown>>, refuse: null as Error | null }));
vi.mock('../lib/scheduler/index.js', async (orig) => {
  const real = await orig<typeof import('../lib/scheduler/index.js')>();
  return {
    ...real,
    replan: (...args: Parameters<typeof real.replan>) => {
      calls.replan.push((args[4] ?? {}) as Record<string, unknown>);
      return real.replan(...args);
    },
    applyEdit: (...args: Parameters<typeof real.applyEdit>) => {
      if (calls.refuse) throw calls.refuse;
      return real.applyEdit(...args);
    },
  };
});

const { schedule, __resetScheduleStateForTests, editRefusal } = await import('./schedule.js');

const MIN = 60_000;
const HOUR = 60 * MIN;
const TZ = 480;
/** 4 December 2026 at `h` o'clock in Los Angeles, as UTC ms. */
const la = (h: number, m = 0) => Date.UTC(2026, 11, 4, h + 8, m);
const USER = 'u-r3';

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
    createdAt: new Date(Date.now() - HOUR), updatedAt: new Date(Date.now()), ...over,
  };
  tables.quest.push(row);
  return row;
}

function app() {
  const a = new Hono();
  a.use('*', async (c, next) => {
    c.set('user' as never, tables.user[0] as never);
    await next();
  });
  a.route('/schedule', schedule);
  return a;
}

type Payload = {
  schedule: Array<{ start: string; end: string; type: string; taskId: string | null }>;
  available: { minutes: number; until: string | null; from: string };
  summary: { today: Record<string, number | boolean> };
  days: unknown[];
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

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(la(1));
  for (const k of Object.keys(tables)) tables[k] = [];
  calls.replan.length = 0;
  calls.refuse = null;
  __resetScheduleStateForTests();
});
afterEach(() => vi.useRealTimers());
afterAll(() => vi.useRealTimers());

describe('the time window starts at the working day when asked in the night (W3.1, X3.1)', () => {
  it('with no time set, the plan starts at 9:00 and `available.from` says so', async () => {
    member();
    quest('Biology reading');
    const { body } = await send('POST', '/generate', {});
    expect(body.data.available.from).toBe(new Date(la(9)).toISOString());
    expect(body.data.available).toMatchObject({ minutes: 540, until: new Date(la(18)).toISOString() });
    expect(work(body.data)[0]!.s).toBe(la(9));
    // The summary measures the same window: 9 hours, not the night.
    expect(body.data.summary.today.availableMin).toBe(540);
    expect(body.data.summary.today.openMin).toBeLessThanOrEqual(540);
  });

  it('three hours on the slider at 01:00 run 9:00 to 12:00, and nothing lands in the night', async () => {
    member();
    for (const t of ['Write report', 'Email lab', 'Slides', 'Budget', 'Review PR']) quest(t);
    const { body } = await send('POST', '/u/available', { minutes: 180 });
    // busyMin is round 4's addition (contract 3): nothing busy here.
    expect(body.data.available).toEqual({ minutes: 180, until: new Date(la(12)).toISOString(), from: new Date(la(9)).toISOString(), set: true, busyMin: 0 });
    expect((tables.user[0]!.schedulerSettings as Row).availableUntil).toBe(new Date(la(12)).toISOString());
    const today = work(body.data).filter((b) => b.s < la(24));
    expect(today.length).toBeGreaterThan(0);
    for (const b of today) {
      expect(b.s).toBeGreaterThanOrEqual(la(9));
      expect(b.e).toBeLessThanOrEqual(la(12));
    }
    expect(body.data.summary.today.availableMin).toBe(180);
  });

  it('during the working hours the window starts now', async () => {
    vi.setSystemTime(la(10, 30));
    member();
    quest('Write report');
    const { body } = await send('POST', '/u/available', { minutes: 60 });
    expect(body.data.available).toMatchObject({ minutes: 60, from: new Date(la(10, 30)).toISOString(), until: new Date(la(11, 30)).toISOString() });
  });

  it('a slider end left over in the night (the old rule) does not plan the night either', async () => {
    member({ availableUntil: new Date(la(4)).toISOString() });
    quest('Write report');
    const { body } = await send('POST', '/generate', {});
    for (const b of work(body.data)) expect(b.s).toBeGreaterThanOrEqual(la(9));
    expect(body.data.available.from).toBe(new Date(la(9)).toISOString());
    expect(body.data.summary.today.availableMin).toBe(540);
  });
});

describe('a plan that never heard about a quest change is made again on a plain read (X3.3)', () => {
  it('five quests created after the plan appear on the next GET, and the GET after that does not re-plan', async () => {
    member();
    const first = await send('POST', '/generate', {});
    expect(work(first.body.data)).toHaveLength(0);

    vi.setSystemTime(la(1, 5));
    const made = ['A', 'B', 'C', 'D', 'E'].map((t) => quest(t));
    const read = await send('GET', '/u');
    const planned = new Set(work(read.body.data).map((b) => b.taskId));
    for (const q of made) expect(planned.has(q.id as string)).toBe(true);

    const before = calls.replan.length;
    vi.setSystemTime(la(1, 6));
    const again = await send('GET', '/u');
    expect(calls.replan.length).toBe(before);
    expect(again.body.data.generatedAt).toBe(read.body.data.generatedAt);
  });

  it('a changed quest (any status) counts; nothing changed, nothing re-planned', async () => {
    member();
    const q = quest('A');
    await send('POST', '/generate', {});
    vi.setSystemTime(la(1, 10));
    const n = calls.replan.length;
    await send('GET', '/u');
    expect(calls.replan.length).toBe(n);
    q.status = 'COMPLETE';
    q.updatedAt = new Date(la(1, 10));
    vi.setSystemTime(la(1, 11));
    const read = await send('GET', '/u');
    expect(calls.replan.length).toBeGreaterThan(n);
    expect(work(read.body.data).some((b) => b.taskId === q.id)).toBe(false);
  });

  it('not without the member’s clock offset: it would plan their day in UTC', async () => {
    member();
    await send('POST', '/generate', {});
    __resetScheduleStateForTests();
    quest('A', { updatedAt: new Date(la(2)) });
    vi.setSystemTime(la(2, 1));
    const n = calls.replan.length;
    await send('GET', '/u', undefined, null);
    expect(calls.replan.length).toBe(n);
  });
});

describe('an insert that leaves a shortfall is followed by a full re-plan (S3.7)', () => {
  it('re-plans in full (routines and all) and answers with that plan', async () => {
    member();
    await send('POST', '/generate', {});
    // Due at 9:30 with three hours to do: no plan can fit it.
    const q = quest('Read ch. 7', { estimatedMinutes: 180, deadline: new Date(la(9, 30)) });
    calls.replan.length = 0;
    const { status, body } = await send('POST', `/u/insert/${q.id}`, {});
    expect(status).toBe(200);
    expect(calls.replan[0]).toMatchObject({ addTaskIds: [q.id] });
    expect(calls.replan.length).toBeGreaterThan(1);
    expect(calls.replan.at(-1)).toHaveProperty('routines');
    expect(calls.replan.at(-1)).not.toHaveProperty('addTaskIds');
    expect(body.data.summary.today).toHaveProperty('loggedMin');
  });

  it('an insert that fits answers as before, with no second plan', async () => {
    member();
    await send('POST', '/generate', {});
    const q = quest('Laundry', { estimatedMinutes: 45 });
    calls.replan.length = 0;
    await send('POST', `/u/insert/${q.id}`, {});
    expect(calls.replan).toHaveLength(1);
  });
});

describe('summary.today.loggedMin: focus and hours logged today (R3.2)', () => {
  it('counts today’s focus and hour entries in the member’s day, nothing else', async () => {
    member();
    const row = (kind: string, at: number, minutes: unknown) => tables.activityEntry.push({ id: `a${++seq}`, userId: USER, kind, at: new Date(at), data: { minutes } });
    row('focus', la(0, 30), 25);
    row('quest.hours', la(0, 45), 40);
    row('focus', la(-1), 90); // yesterday, 23:00
    row('quest.completed', la(0, 50), 30); // not time logged
    row('focus', la(0, 55), 'x'); // unreadable
    tables.activityEntry.push({ id: 'other', userId: 'someone-else', kind: 'focus', at: new Date(la(0, 30)), data: { minutes: 60 } });
    const { body } = await send('GET', '/u');
    expect(body.data.summary.today.loggedMin).toBe(65);
    expect(body.data.days).toHaveLength(7);
  });
});

describe('an edit the planner refuses is a plain error (contract 11)', () => {
  it('answers 400 with the planner’s reason', async () => {
    member();
    quest('A');
    const plan = await send('POST', '/generate', {});
    const block = plan.body.data.schedule.find((b) => b.type === 'work') as unknown as { id: string };
    calls.refuse = Object.assign(new Error("Can't move it past Team meeting."), { code: 'EDIT_REFUSED' });
    const { status, body } = await send('POST', '/u/edit', { edit: { kind: 'reorder_block', blockId: block.id, beforeId: 'x' } });
    expect(status).toBe(400);
    expect(body.error).toEqual({ code: 'EDIT_REFUSED', message: "Can't move it past Team meeting." });
  });

  it('editRefusal knows a refusal by its code, flag or name, and nothing else', () => {
    expect(editRefusal(Object.assign(new Error('No room.'), { refused: true }))).toBe('No room.');
    class EditRefusedError extends Error { override name = 'EditRefusedError'; }
    expect(editRefusal(new EditRefusedError('Not past a busy time.'))).toBe('Not past a busy time.');
    expect(editRefusal(new Error('database down'))).toBeNull();
    expect(editRefusal('nope')).toBeNull();
  });
});
