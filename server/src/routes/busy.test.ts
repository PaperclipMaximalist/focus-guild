/**
 * The busy-time routes (round 2): GET, POST and DELETE /busy, stored in the
 * member's planner settings JSON, a plain sentence for every refusal, and a
 * re-plan after every change.
 */
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store: { schedulerSettings: unknown } = { schedulerSettings: null };
vi.mock('../db/client.js', () => ({
  db: {
    user: {
      findUnique: async () => ({ schedulerSettings: store.schedulerSettings }),
      update: async ({ data }: { data: { schedulerSettings: unknown } }) => {
        store.schedulerSettings = data.schedulerSettings;
        return {};
      },
    },
  },
}));
const replanMember = vi.fn(async (_userId: string, _tz?: number) => true);
vi.mock('./schedule.js', () => ({ replanMember: (userId: string, tz?: number) => replanMember(userId, tz) }));

const { busy, busyInputProblem } = await import('./busy.js');

function app() {
  const a = new Hono();
  a.use('*', async (c, next) => {
    c.set('user' as never, { id: 'u1', schedulerSettings: store.schedulerSettings } as never);
    await next();
  });
  a.route('/busy', busy);
  return a;
}
const post = (body: unknown) =>
  app().request('/busy', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Tz-Offset': '480' }, body: JSON.stringify(body) });
const message = async (res: Response) => ((await res.json()) as { error: { message: string } }).error.message;
const future = '2099-01-05';

beforeEach(() => {
  store.schedulerSettings = { workingHours: { startHour: 8, endHour: 20 }, availableUntil: '2099-01-01T00:00:00.000Z' };
  replanMember.mockClear();
});

describe('POST /busy', () => {
  it('saves a one-off busy time beside the other settings and re-plans the member in their time', async () => {
    const res = await post({ title: ' Team meeting ', startMin: 600, endMin: 660, date: future });
    expect(res.status).toBe(200);
    const entry = ((await res.json()) as { data: Record<string, unknown> }).data;
    expect(entry).toMatchObject({ title: 'Team meeting', startMin: 600, endMin: 660, date: future });
    expect(typeof entry.id).toBe('string');
    expect(store.schedulerSettings).toMatchObject({ workingHours: { startHour: 8, endHour: 20 }, availableUntil: '2099-01-01T00:00:00.000Z', busy: [entry] });
    expect(replanMember).toHaveBeenCalledWith('u1', 480);
  });

  it('a weekly one, with no name, is called "Busy"; its days are kept in order, once each', async () => {
    const res = await post({ startMin: 540, endMin: 600, days: [3, 1, 1] });
    expect(((await res.json()) as { data: unknown }).data).toMatchObject({ title: 'Busy', days: [1, 3] });
  });

  it('refuses what it cannot keep, in one plain sentence each, and saves nothing', async () => {
    const cases: Array<[unknown, RegExp]> = [
      [{ startMin: 600, endMin: 660 }, /either one day or the weekdays/],
      [{ startMin: 600, endMin: 660, date: future, days: [1] }, /either one day or the weekdays/],
      [{ startMin: 660, endMin: 600, date: future }, /end time must be after the start/],
      [{ startMin: 600, endMin: 600, date: future }, /end time must be after the start/],
      [{ startMin: -5, endMin: 600, date: future }, /within the day/],
      [{ startMin: 600, endMin: 1441, date: future }, /within the day/],
      [{ startMin: 600.5, endMin: 700, date: future }, /within the day/],
      [{ title: 'x'.repeat(61), startMin: 600, endMin: 660, date: future }, /60 characters/],
      [{ startMin: 600, endMin: 660, date: '2026-02-31' }, /could not be read/],
      [{ startMin: 600, endMin: 660, days: [] }, /at least one weekday/],
      [{ startMin: 600, endMin: 660, days: [7] }, /weekdays could not be read/],
      ['nonsense', /could not be read/],
    ];
    for (const [body, pattern] of cases) {
      const res = await post(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      const text = await message(res);
      expect(text, JSON.stringify(body)).toMatch(pattern);
      expect(text).not.toMatch(/[{}[\]"]/);
    }
    expect(store.schedulerSettings).not.toHaveProperty('busy');
    expect(replanMember).not.toHaveBeenCalled();
  });

  it('keeps at most 50, and one-off entries whose day is gone do not count', async () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ id: `e${i}`, title: 'Busy', startMin: 60, endMin: 120, days: [1] }));
    store.schedulerSettings = { busy: many };
    const res = await post({ startMin: 600, endMin: 660, date: future });
    expect(res.status).toBe(400);
    expect(await message(res)).toMatch(/up to 50 busy times/);
    store.schedulerSettings = { busy: [...many.slice(0, 49), { id: 'old', title: 'Old', startMin: 60, endMin: 120, date: '2020-01-01' }] };
    expect((await post({ startMin: 600, endMin: 660, date: future })).status).toBe(200);
    const kept = (store.schedulerSettings as { busy: Array<{ id: string }> }).busy;
    expect(kept.length).toBe(50);
    expect(kept.some((e) => e.id === 'old')).toBe(false);
  });

  it('busyInputProblem is null for a sound entry', () => {
    expect(busyInputProblem({ startMin: 0, endMin: 1440, days: [0, 6] })).toBeNull();
  });
});

describe('GET and DELETE /busy', () => {
  it('lists the entries, removes one, re-plans, and says so plainly when it is already gone', async () => {
    store.schedulerSettings = {
      gapMin: 10,
      busy: [
        { id: 'a', title: 'Lecture', startMin: 540, endMin: 660, days: [1, 3] },
        { id: 'b', title: 'Dentist', startMin: 900, endMin: 960, date: future },
      ],
    };
    const list = await app().request('/busy');
    expect(((await list.json()) as { data: { entries: Array<{ id: string }> } }).data.entries.map((e) => e.id)).toEqual(['a', 'b']);

    const del = await app().request('/busy/a', { method: 'DELETE', headers: { 'X-Tz-Offset': '-540' } });
    expect(del.status).toBe(200);
    expect(store.schedulerSettings).toEqual({ gapMin: 10, busy: [{ id: 'b', title: 'Dentist', startMin: 900, endMin: 960, date: future }] });
    expect(replanMember).toHaveBeenCalledWith('u1', -540);

    const again = await app().request('/busy/a', { method: 'DELETE' });
    expect(again.status).toBe(404);
    expect(await message(again)).toBe('That busy time is not there any more. Reload the page.');
  });
});

describe('round 4: every offset a browser reports (X4.2, R4.1)', () => {
  const postTz = (body: unknown) => app().request('/busy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  it('a busy time from UTC+13 or UTC+14 (tzOffsetMin -780, -840) is saved and planned in that zone', async () => {
    for (const tz of [-780, -840]) {
      replanMember.mockClear();
      const res = await postTz({ title: 'Standup', startMin: 600, endMin: 630, days: [0, 1, 2, 3, 4, 5, 6], tzOffsetMin: tz });
      expect(res.status, String(tz)).toBe(200);
      expect(replanMember).toHaveBeenCalledWith('u1', tz);
    }
    expect((await postTz({ startMin: 600, endMin: 630, days: [1], tzOffsetMin: -841 })).status).toBe(400);
  });
});

describe('round 4: one settings write at a time (PD6)', () => {
  it('ten quick adds all land, each reading what the one before saved', async () => {
    store.schedulerSettings = { gapMin: 10 };
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => post({ title: `B${i}`, startMin: 600 + i, endMin: 660, date: future })));
    for (const r of results) expect(r.status).toBe(200);
    expect((store.schedulerSettings as { busy: unknown[]; gapMin: number }).busy).toHaveLength(10);
    expect(store.schedulerSettings).toMatchObject({ gapMin: 10 });
  });
});
