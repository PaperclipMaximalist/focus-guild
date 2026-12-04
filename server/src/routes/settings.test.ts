/**
 * Settings, Reset all (SV10): only the Settings page's own values go back to
 * the defaults; what the Route owns (time available, rests) stays.
 */
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const saved: { schedulerSettings: unknown } = { schedulerSettings: null };
vi.mock('../db/client.js', () => ({
  db: {
    user: {
      update: async ({ data }: { data: { schedulerSettings: unknown } }) => {
        saved.schedulerSettings = data.schedulerSettings;
        return {};
      },
    },
  },
}));

const { settings, routeOwned } = await import('./settings.js');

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
});

describe('DELETE /settings keeps what the Route owns (SV10)', () => {
  it('keeps the slider and the rests, drops the rest', async () => {
    const stored = { workingHours: { startHour: 7, endHour: 21 }, chronotype: 'owl', availableUntil: '2026-12-04T02:00:00.000Z', gapMin: 15, breakMin: 20, breakEveryMin: 90 };
    const res = await appFor(stored).request('/settings', { method: 'DELETE' });
    expect(res.status).toBe(200);
    expect(saved.schedulerSettings).toEqual({ availableUntil: '2026-12-04T02:00:00.000Z', gapMin: 15, breakMin: 20, breakEveryMin: 90 });
    expect((await res.json()).data).toEqual({ overrides: {} });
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
