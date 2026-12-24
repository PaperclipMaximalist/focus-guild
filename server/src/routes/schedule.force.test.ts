/**
 * Rearranging the Plan by hand, through the routes (owner, 2026-12-23): a
 * held drag, a swap and its list, and Undo, against a database in memory.
 *
 * The clock: Saturday 5 December 2026, 11:00 in Los Angeles (UTC-8), hours 9–18.
 */
import { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

const { schedule, __resetScheduleStateForTests } = await import('./schedule.js');

const MIN = 60_000;
const HOUR = 60 * MIN;
const TZ = 480;
/** Saturday 5 December 2026 at `h` o'clock in Los Angeles, as UTC ms. */
const la = (h: number, m = 0) => Date.UTC(2026, 11, 5, h + 8, m);
const USER = 'u-force';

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

function app() {
  const a = new Hono();
  a.use('*', async (c, next) => {
    c.set('user' as never, tables.user[0] as never);
    await next();
  });
  a.route('/schedule', schedule);
  return a;
}

type Block = { id: string; start: string; end: string; type: string; taskId: string | null; locked: boolean };
type Payload = {
  schedule: Block[];
  outcome?: { blockId: string; start: string; pinned: boolean; asked: boolean; swappedOut?: { questId: string; start: string | null } | null };
  options: Array<{ questId: string; title: string; parentTitle: string | null; deadline: string | null; minutes: number; plannedAt: string | null; why: string | null }>;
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
  vi.setSystemTime(la(11));
  for (const k of Object.keys(tables)) tables[k] = [];
  day.energy = null;
  __resetScheduleStateForTests();
});


afterEach(() => { vi.useRealTimers(); });

const edit = (e: Row) => send('POST', '/me/edit', { edit: e });
async function planned() {
  member();
  const root = quest('Science fair board', { deadline: new Date(la(24 * 5 + 17)) });
  quest('Pick the photos', { parentQuestId: root.id, deadline: null });
  quest('Write the captions', { parentQuestId: root.id, deadline: null, createdAt: new Date(Date.now() - HOUR + MIN) });
  for (const t of ['Math', 'English', 'Chemistry', 'History']) quest(t);
  const r = await send('POST', '/generate', {});
  expect(r.body.success).toBe(true);
  return r.body.data;
}
const ahead = (p: Payload) => work(p).filter((b) => b.s > Date.now());

describe('a held drag', () => {
  it('lands beside the quest it was dropped next to, says where, and Undo gives the plan back exactly', async () => {
    const before = await planned();
    const [a, , , d] = ahead(before);
    const r = await edit({ kind: 'reorder_block', hold: true, blockId: d!.id, beforeId: a!.id });
    expect(r.status).toBe(200);
    const o = r.body.data.outcome!;
    const w = ahead(r.body.data);
    const at = w.findIndex((b) => b.start === o.start);
    expect(w[at]!.taskId).toBe(d!.taskId);
    if (o.asked) expect(w[at + 1]!.taskId).toBe(a!.taskId);
    expect(w[at]!.locked).toBe(o.pinned);

    const back = await edit({ kind: 'undo_edit' });
    const flat = (p: Payload) => p.schedule.map((b) => [b.type, b.taskId, b.start, b.end, !!b.locked]);
    expect(flat(back.body.data)).toEqual(flat(before));
  });

  it('Undo after another edit has nothing to give back', async () => {
    const [a, , , d] = ahead(await planned());
    await edit({ kind: 'reorder_block', hold: true, blockId: d!.id, beforeId: a!.id });
    await edit({ kind: 'pin_block', blockId: a!.id });
    expect((await edit({ kind: 'undo_edit' })).status).toBe(400);
  });

  it('without `hold`, a reorder answers as it always did: no outcome', async () => {
    const [a, b] = ahead(await planned());
    const r = await edit({ kind: 'reorder_block', blockId: b!.id, beforeId: a!.id });
    expect(r.body.data.outcome).toBeUndefined();
  });

  it('nothing to undo is refused in words', async () => {
    await planned();
    const r = await edit({ kind: 'undo_edit' });
    expect(r.status).toBe(400);
    expect(r.body.error!.message).toBeTruthy();
  });
});

describe('a swap', () => {
  it('lists the other quests, a stepped one by its next step with its quest\'s deadline', async () => {
    const p = await planned();
    const math = tables.quest!.find((q) => q.title === 'Math')!;
    const block = ahead(p).find((b) => b.taskId === math.id) ?? ahead(p)[0]!;
    const { body } = await send('GET', `/me/swap-options?blockId=${block.id}`);
    const titles = body.data.options.map((o) => o.title);
    expect(titles).toContain('Pick the photos');
    expect(titles).not.toContain('Write the captions');
    expect(titles).not.toContain('Science fair board');
    const photos = body.data.options.find((o) => o.title === 'Pick the photos')!;
    expect(photos.parentTitle).toBe('Science fair board');
    expect(photos.deadline).toBe(new Date(la(24 * 5 + 17)).toISOString());
  });

  it('puts the picked quest in the block, pinned, and says where the other went', async () => {
    const p = await planned();
    const block = ahead(p)[0]!;
    const { body } = await send('GET', `/me/swap-options?blockId=${block.id}`);
    const pick = body.data.options.find((o) => !o.why)!;
    const r = await edit({ kind: 'swap_quest', blockId: block.id, questId: pick.questId });
    const into = r.body.data.schedule.find((b) => b.start === block.start)!;
    expect(into).toMatchObject({ taskId: pick.questId, locked: true });
    expect(r.body.data.outcome).toMatchObject({ start: block.start, pinned: true, swappedOut: { questId: block.taskId } });
    expect(r.body.data.outcome!.swappedOut!.start).toBeTruthy();
  });

  it('refuses a block that is not on the plan', async () => {
    await planned();
    expect((await send('GET', '/me/swap-options?blockId=nope')).status).toBe(400);
    expect((await send('GET', '/me/swap-options')).status).toBe(400);
  });
});
