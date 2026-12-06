/**
 * Settings, Reset all (SV10): only the Settings page's own values go back to
 * the defaults; what the Route owns (time available, rests) stays.
 */
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const saved = vi.hoisted(() => ({
  schedulerSettings: null as unknown,
  /** Round 4: serve the stored value to the settings store's fresh read, slowly; off, it falls back to the request's copy. */
  live: false,
}));
const pause = () => new Promise((r) => setTimeout(r, 3));
vi.mock('../db/client.js', () => ({
  db: {
    user: {
      findUnique: async () => {
        if (!saved.live) return null;
        await pause();
        return { schedulerSettings: saved.schedulerSettings };
      },
      update: async ({ data }: { data: { schedulerSettings: unknown } }) => {
        if (saved.live) await pause();
        saved.schedulerSettings = data.schedulerSettings;
        return {};
      },
    },
  },
}));

// The plan follows a save on the server (round 3, S3.3, contract 3).
const replanMember = vi.fn(async (_userId: string, _tz?: number) => true);
vi.mock('./schedule.js', () => ({ replanMember: (userId: string, tz?: number) => replanMember(userId, tz) }));

const { settings, routeOwned } = await import('./settings.js');
const { busy } = await import('./busy.js');

function appFor(stored: unknown) {
  const app = new Hono();
  app.use('*', async (c, next) => {
    c.set('user' as never, { id: 'u1', schedulerSettings: stored } as never);
    await next();
  });
  app.route('/settings', settings);
  return app;
}

beforeEach(() => {
  saved.schedulerSettings = 'untouched';
  saved.live = false;
  replanMember.mockClear();
  replanMember.mockImplementation(async () => true);
});

describe('DELETE /settings keeps what the Route owns (SV10)', () => {
  it('keeps the slider and the rests, drops the rest', async () => {
    const stored = { workingHours: { startHour: 7, endHour: 21 }, chronotype: 'owl', availableUntil: '2026-12-04T02:00:00.000Z', gapMin: 15, breakMin: 20, breakEveryMin: 90 };
    const res = await appFor(stored).request('/settings', { method: 'DELETE' });
    expect(res.status).toBe(200);
    expect(saved.schedulerSettings).toEqual({ availableUntil: '2026-12-04T02:00:00.000Z', gapMin: 15, breakMin: 20, breakEveryMin: 90 });
    expect((await res.json()).data).toEqual({ overrides: {}, replanned: true });
  });

  it('with nothing the Route owns, clears the column as before', async () => {
    await appFor({ chronotype: 'lark' }).request('/settings', { method: 'DELETE' });
    expect(saved.schedulerSettings).not.toEqual({});
    expect(saved.schedulerSettings).not.toBe('untouched');
    expect(typeof saved.schedulerSettings === 'object' && saved.schedulerSettings !== null && Object.keys(saved.schedulerSettings as object).length).toBeFalsy();
  });

  it('PUT keeps them too, and a bad value is answered in words', async () => {
    const stored = { availableUntil: '2026-12-04T02:00:00.000Z', gapMin: 15 };
    await appFor(stored).request('/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chronotype: 'owl' }) });
    expect(saved.schedulerSettings).toEqual({ chronotype: 'owl', availableUntil: '2026-12-04T02:00:00.000Z', gapMin: 15 });
    const bad = await appFor(stored).request('/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ horizonDays: 99 }) });
    expect(bad.status).toBe(400);
    const msg = (await bad.json()).error.message as string;
    expect(msg).not.toMatch(/[{}[\]"]/);
  });

  it('routeOwned reads only the keys the Settings page does not own, from any stored value', () => {
    expect(routeOwned(null)).toEqual({});
    expect(routeOwned([1, 2])).toEqual({});
    expect(routeOwned({ gapMin: 0, horizonDays: 7 })).toEqual({ gapMin: 0 });
  });
});

describe('round 2: busy times survive Settings, days off are a Settings value', () => {
  const busy = [{ id: 'a', title: 'Lecture', startMin: 540, endMin: 660, days: [1, 3] }];
  const put = (stored: unknown, body: unknown) =>
    appFor(stored).request('/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  it('a save keeps the busy times, even when the form sends something else under busy', async () => {
    expect((await put({ busy, chronotype: 'lark' }, { chronotype: 'owl' })).status).toBe(200);
    expect(saved.schedulerSettings).toEqual({ chronotype: 'owl', busy });
    expect((await put({ busy }, { chronotype: 'owl', busy: [] })).status).toBe(200);
    expect(saved.schedulerSettings).toEqual({ chronotype: 'owl', busy });
  });

  it('a reset keeps the busy times and puts the days off back to every day', async () => {
    await appFor({ busy, workDays: [1, 2, 3, 4, 5], gapMin: 10 }).request('/settings', { method: 'DELETE' });
    expect(saved.schedulerSettings).toEqual({ gapMin: 10, busy });
  });

  it('saves the days work is planned on, in order, once each; refuses none or a day that is not one', async () => {
    expect((await put({}, { workDays: [5, 1, 2, 3, 4, 1] })).status).toBe(200);
    expect(saved.schedulerSettings).toEqual({ workDays: [1, 2, 3, 4, 5] });
    const none = await put({}, { workDays: [] });
    expect(none.status).toBe(400);
    expect((await none.json()).error.message).toBe('Pick at least one day to plan work on.');
    expect((await put({}, { workDays: [7] })).status).toBe(400);
  });

  it('GET shows the days off with the other settings, all seven as the default, and not the busy times', async () => {
    const res = await appFor({ busy, workDays: [1, 2, 3, 4, 5], chronotype: 'owl', gapMin: 10 }).request('/settings');
    const data = (await res.json()).data;
    expect(data.overrides).toEqual({ workDays: [1, 2, 3, 4, 5], chronotype: 'owl' });
    expect(data.defaults.workDays).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

describe('round 3: a save re-plans on the server and says so (S3.3, contract 3)', () => {
  const put = (body: unknown, tz = '480') =>
    appFor({ busy: [] }).request('/settings', { method: 'PUT', headers: { 'content-type': 'application/json', 'X-Tz-Offset': tz }, body: JSON.stringify(body) });

  it('PUT re-plans the member in their time, after saving, and answers replanned: true', async () => {
    replanMember.mockImplementation(async () => {
      // The settings are saved before the re-plan reads them.
      expect(saved.schedulerSettings).toMatchObject({ workDays: [1, 2, 3, 4, 5] });
      return true;
    });
    const res = await put({ workDays: [1, 2, 3, 4, 5] });
    expect(res.status).toBe(200);
    expect(replanMember).toHaveBeenCalledWith('u1', 480);
    expect((await res.json()).data).toEqual({ overrides: { workDays: [1, 2, 3, 4, 5] }, replanned: true });
  });

  it('when no re-plan happened (no clock offset known yet), it says replanned: false', async () => {
    replanMember.mockImplementation(async () => false);
    const res = await put({ chronotype: 'owl' });
    expect((await res.json()).data).toEqual({ overrides: { chronotype: 'owl' }, replanned: false });
  });

  it('a refused save re-plans nothing', async () => {
    const res = await put({ horizonDays: 99 });
    expect(res.status).toBe(400);
    expect(replanMember).not.toHaveBeenCalled();
  });

  it('a reset re-plans too', async () => {
    const res = await appFor({ chronotype: 'owl' }).request('/settings', { method: 'DELETE', headers: { 'X-Tz-Offset': '-60' } });
    expect(replanMember).toHaveBeenCalledWith('u1', -60);
    expect((await res.json()).data).toEqual({ overrides: {}, replanned: true });
  });
});

describe('round 5: a body with no workDays means every day, as in round 3 (X5.1, PD1 gone)', () => {
  const put = (stored: unknown, body: unknown) =>
    appFor(stored).request('/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  it('a body with no workDays key clears the stored days off (every day)', async () => {
    const res = await put({ workDays: [1, 2, 3, 4, 5], chronotype: 'lark' }, { chronotype: 'owl', workingHours: { startHour: 8, endHour: 17 } });
    expect(res.status).toBe(200);
    expect(saved.schedulerSettings).toEqual({ chronotype: 'owl', workingHours: { startHour: 8, endHour: 17 } });
    expect((await res.json()).data.overrides).toEqual({ chronotype: 'owl', workingHours: { startHour: 8, endHour: 17 } });
  });

  it('{} after [1..5] leaves no workDays', async () => {
    const res = await put({ workDays: [1, 2, 3, 4, 5] }, {});
    expect(res.status).toBe(200);
    expect(saved.schedulerSettings).not.toHaveProperty('workDays');
    expect((await res.json()).data.overrides).toEqual({});
  });

  it('round 3 replay: PUT {workDays:[1..5]}, then PUT {}, then GET has no workDays', async () => {
    // Each request reads what the last one stored, as the server does.
    const app = () => appFor(saved.schedulerSettings === 'untouched' ? null : saved.schedulerSettings);
    const json = (body: unknown) => ({ method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    expect((await app().request('/settings', json({ workDays: [1, 2, 3, 4, 5] }))).status).toBe(200);
    expect(saved.schedulerSettings).toEqual({ workDays: [1, 2, 3, 4, 5] });
    expect((await app().request('/settings', json({}))).status).toBe(200);
    const got = (await (await app().request('/settings')).json()).data;
    expect(got.overrides).not.toHaveProperty('workDays');
    expect(got.defaults.workDays).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('a body that sends workDays replaces them (all seven clears the days off)', async () => {
    await put({ workDays: [1, 2, 3, 4, 5] }, { workDays: [0, 1, 2, 3, 4, 5, 6] });
    expect(saved.schedulerSettings).toEqual({ workDays: [0, 1, 2, 3, 4, 5, 6] });
  });

  it('with no stored days off, nothing is added', async () => {
    await put({ chronotype: 'lark' }, { chronotype: 'owl' });
    expect(saved.schedulerSettings).toEqual({ chronotype: 'owl' });
  });
});

describe('round 4: a busy time and a Settings save at once both land (PD6)', () => {
  function both() {
    const app = new Hono();
    // Each request carries the copy read when it started, as in the server.
    const stale = saved.schedulerSettings;
    app.use('*', async (c, next) => {
      c.set('user' as never, { id: 'u1', schedulerSettings: stale } as never);
      await next();
    });
    app.route('/settings', settings);
    app.route('/busy', busy);
    return app;
  }
  const json = (method: string, body: unknown) => ({ method, headers: { 'content-type': 'application/json', 'X-Tz-Offset': '480' }, body: JSON.stringify(body) });

  it('in either order, ten times over: the busy time, the new hours and the days off are all kept', async () => {
    saved.live = true;
    for (let i = 0; i < 10; i += 1) {
      saved.schedulerSettings = { workDays: [1, 2, 3, 4, 5], gapMin: 10 };
      const app = both();
      const busyReq = () => app.request('/busy', json('POST', { title: `Meet ${i}`, startMin: 600, endMin: 660, date: '2099-01-05' }));
      // The round 4 page always sends workDays with a save.
      const saveReq = () => app.request('/settings', json('PUT', { chronotype: 'owl', workDays: [1, 2, 3, 4, 5] }));
      const results = i % 2 ? await Promise.all([busyReq(), saveReq()]) : await Promise.all([saveReq(), busyReq()]);
      for (const r of results) expect(r.status).toBe(200);
      expect(saved.schedulerSettings).toMatchObject({ chronotype: 'owl', workDays: [1, 2, 3, 4, 5], gapMin: 10, busy: [{ title: `Meet ${i}` }] });
    }
  });

  it('a reset at the same moment as a busy time keeps the busy time', async () => {
    saved.live = true;
    saved.schedulerSettings = { chronotype: 'owl' };
    const app = both();
    const [a, b] = await Promise.all([
      app.request('/busy', json('POST', { startMin: 600, endMin: 660, date: '2099-01-05' })),
      app.request('/settings', { method: 'DELETE' }),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(saved.schedulerSettings).toMatchObject({ busy: [{ title: 'Busy' }] });
    expect(saved.schedulerSettings).not.toHaveProperty('chronotype');
  });
});
