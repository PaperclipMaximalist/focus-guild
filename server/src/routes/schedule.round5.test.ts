/**
 * Round 5 of the live fix (the last round), the plan routes against a
 * database held in memory:
 *  - the plan's `quests` carry the quests behind feasibility issues and every
 *    ancestor up to the top-level quest (contract 4, decision 3);
 *  - /replan reads `refit` leniently and passes it on (contract 1);
 *  - goalMin keeps a missed block (R5.2, W5.10), through the route;
 *  - a routine made after its usual time today gets today (N5.2);
 *  - summary.today.limit is never 'energy' (the director's note 14, decided in round 5B).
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
const USER = 'u-r5';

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

describe('the plan carries the quests behind its issues, and their ancestors (contract 4)', () => {
  it('a stepped quest with issues on two levels of steps returns the steps, their parent and the root', async () => {
    member();
    const root = quest('Thesis', { estimatedMinutes: 300 });
    const ch1 = quest('Chapter 1', { parentQuestId: root.id, estimatedMinutes: 120 });
    const ch2 = quest('Chapter 2', { parentQuestId: root.id, estimatedMinutes: 120 });
    const draft = quest('Draft', { parentQuestId: ch2.id, estimatedMinutes: 60 });
    const other = quest('Email');
    quest('Unrelated');
    // The stored plan: one block for another quest, and issues on a step
    // (level 2) and a sub-step (level 3), neither with a block.
    const state = getPlanState(USER);
    state.schedule = [{ id: 'b1', start: la(12), end: la(12, 30), type: 'work', taskId: other.id as string, locked: false, note: null }];
    state.feasibilityReport = { ok: false, issues: [
      { taskId: ch1.id as string, shortfallMin: 60, suggestions: [] },
      { taskId: draft.id as string, shortfallMin: 30, suggestions: [] },
    ] };
    state.lastGeneratedAt = Date.now();
    state.planTz = TZ;
    const { status, body } = await send('GET', '/u');
    expect(status).toBe(200);
    expect(calls.replan).toHaveLength(0);
    const quests = (body.data as unknown as { quests: Array<Record<string, unknown>> }).quests;
    const byId = new Map(quests.map((q) => [q.id as string, q]));
    expect([...byId.keys()].sort()).toEqual([root.id, ch1.id, ch2.id, draft.id, other.id].sort());
    expect(byId.get(draft.id as string)).toMatchObject({ parentQuestId: ch2.id, parentTitle: 'Chapter 2', hasOpenSteps: false });
    expect(byId.get(ch2.id as string)).toMatchObject({ parentQuestId: root.id, parentTitle: 'Thesis', hasOpenSteps: true });
    expect(byId.get(ch1.id as string)).toMatchObject({ parentTitle: 'Thesis', hasOpenSteps: false });
    expect(byId.get(root.id as string)).toMatchObject({ parentQuestId: null, parentTitle: null, hasOpenSteps: true });
    expect(byId.get(other.id as string)).toMatchObject({ parentTitle: null, hasOpenSteps: false });
  });

  it('with no blocks and no issues the list is empty, as before', async () => {
    member();
    const state = getPlanState(USER);
    state.schedule = [{ id: 'f1', start: la(12), end: la(13), type: 'fixed', taskId: null, locked: true, note: 'Busy' }];
    state.lastGeneratedAt = Date.now();
    state.planTz = TZ;
    const { body } = await send('GET', '/u');
    expect((body.data as unknown as { quests: unknown[] }).quests).toEqual([]);
  });
});

describe('/replan reads refit leniently (contract 1)', () => {
  it('only refit: true is passed on; absent or anything else means false', async () => {
    member();
    quest('Essay');
    await send('POST', '/u/replan', { refit: true });
    expect(calls.replan.at(-1)).toMatchObject({ refit: true });
    // A field that fails its schema does not drop it.
    await send('POST', '/u/replan', { refit: true, tzOffsetMin: 'nope' });
    expect(calls.replan.at(-1)).toMatchObject({ refit: true });
    await send('POST', '/u/replan', { refit: true, fillToday: true });
    expect(calls.replan.at(-1)).toMatchObject({ refit: true, fillToday: true });
    for (const body of [{}, { refit: 'yes' }, { refit: 1 }, { fillToday: true }]) {
      await send('POST', '/u/replan', body);
      expect(calls.replan.at(-1), JSON.stringify(body)).not.toHaveProperty('refit');
    }
    // The round 3 client's body (no refit) still plans.
    expect((await send('POST', '/u/replan', { tzOffsetMin: 480 })).status).toBe(200);
  });
});

describe('the work goal keeps a missed block, through the route (R5.2, W5.10)', () => {
  it('a block that passes untouched leaves goalMin where it was', async () => {
    member();
    quest('Invoice', { estimatedMinutes: 20, deadline: new Date(la(17)) });
    quest('Essay', { estimatedMinutes: 60 });
    const first = await send('POST', '/generate', {});
    const goal = first.body.data.summary.today.goalMin as number;
    expect(goal).toBe(80);
    const blocks = work(first.body.data);
    // Half an hour after the last block of today ended, nothing done.
    vi.setSystemTime(Math.max(...blocks.map((b) => b.e)) + 30 * MIN);
    const later = await send('GET', '/u');
    expect(later.body.data.summary.today).toMatchObject({ doneMin: 0, plannedMin: 0, goalMin: goal });
  });
});

describe('a routine made after its usual time today gets today (N5.2)', () => {
  it('made at 12:25, it has a block today after 12:25, and 9:00 tomorrow', async () => {
    vi.setSystemTime(la(12, 25));
    member();
    quest('Stretch', { isRecurring: true, estimatedMinutes: 10, createdAt: new Date(la(12, 25)), updatedAt: new Date(la(12, 25)) });
    const { body } = await send('POST', '/generate', {});
    const routines = body.data.schedule.filter((b) => b.type === 'fixed' && /Stretch/.test(String((b as { note?: string }).note)));
    const today = routines.filter((b) => Date.parse(b.start) < la(24));
    expect(today).toHaveLength(1);
    expect(Date.parse(today[0]!.start)).toBeGreaterThanOrEqual(la(12, 25));
    expect(routines.some((b) => Date.parse(b.start) === la(24 + 9))).toBe(true);
  });

  it('made yesterday and opened at 12:25, today is still skipped', async () => {
    vi.setSystemTime(la(12, 25));
    member();
    quest('Stretch', { isRecurring: true, estimatedMinutes: 10, createdAt: new Date(la(-10)), updatedAt: new Date(la(-10)) });
    const { body } = await send('POST', '/generate', {});
    const routines = body.data.schedule.filter((b) => b.type === 'fixed' && /Stretch/.test(String((b as { note?: string }).note)));
    expect(routines.filter((b) => Date.parse(b.start) < la(24))).toHaveLength(0);
    expect(routines.some((b) => Date.parse(b.start) === la(24 + 9))).toBe(true);
  });
});

describe("summary.today.limit is never 'energy' (the director's note 14, round 5B)", () => {
  // The planner sets no energy cap (todayCapMin is never set): the energy
  // check only scales the energy curve, which moves heavy work to other
  // hours, never takes minutes out of today. So the director decided (round
  // 5B) that the summary never names energy: free time left today while work
  // waits reads 'held' whatever the check, and the plan is the same.
  // The director's check added: a quest done in one go that is longer than
  // any free stretch left today does not wait at all, because a fill could
  // not place it. So here nothing is offered, on either check.
  it('a low check, 3 hours left and a 4-hour one-sitting quest: no fill offered, never "energy"; a good check: the same plan', async () => {
    vi.setSystemTime(la(15));
    member();
    quest('Workshop prep', { estimatedMinutes: 240, oneSitting: true });
    day.energy = 2;
    const low = await send('POST', '/generate', {});
    expect(low.body.data.summary.today).toMatchObject({ availableMin: 180, plannedMin: 0, openMin: 180, waitingMin: 0, canFill: false, limit: null });
    day.energy = 4;
    const good = await send('POST', '/u/replan', {});
    expect(good.body.data.summary.today).toMatchObject({ waitingMin: 0, canFill: false, limit: null });
    const span = (p: Payload) => work(p).map((b) => [b.start, b.end]);
    expect(span(good.body.data)).toEqual(span(low.body.data));
    // Tomorrow 13:00 to 17:00, whole, whatever the energy.
    expect(span(low.body.data)).toEqual([[new Date(la(24 + 13)).toISOString(), new Date(la(24 + 17)).toISOString()]]);
  });

  it('next to a 2-hour quest that goes into today, the 4-hour one still does not wait: nothing to fill, never "energy"', async () => {
    vi.setSystemTime(la(15));
    member();
    quest('Workshop prep', { estimatedMinutes: 240, oneSitting: true });
    quest('Call the bank', { estimatedMinutes: 120, oneSitting: true, createdAt: new Date(la(1)), updatedAt: new Date(la(1)) });
    day.energy = 2;
    const low = await send('POST', '/generate', {});
    expect(low.body.data.summary.today).toMatchObject({ plannedMin: 120, waitingMin: 0, canFill: false, limit: null });
  });
});
