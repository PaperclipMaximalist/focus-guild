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

  it('routeOwned reads only the four keys, from any stored value', () => {
    expect(routeOwned(null)).toEqual({});
    expect(routeOwned([1, 2])).toEqual({});
    expect(routeOwned({ gapMin: 0, horizonDays: 7 })).toEqual({ gapMin: 0 });
  });
});
