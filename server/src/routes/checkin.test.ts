/**
 * POST /checkin (round 3, W3.1, N3.2, X3.1, contract 1): the free time counts
 * from the working day's start when saved in the night, and a check that
 * leaves the time alone (`availableMinutes: null`) saves the energy only.
 *
 * The clock: Friday 4 December 2026, 01:00 in Los Angeles (UTC-8), hours 9–18.
 */
import { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({
  settings: null as unknown,
  userUpdates: 0,
  record: null as null | Record<string, unknown>,
  upserts: [] as Array<{ create: Record<string, unknown>; update: Record<string, unknown> }>,
}));
vi.mock('../db/client.js', () => ({
  db: {
    user: {
      update: async ({ data }: { data: { schedulerSettings: unknown } }) => {
        store.settings = data.schedulerSettings;
        store.userUpdates += 1;
        return {};
      },
    },
    dailyCheckIn: {
      upsert: async (q: { create: Record<string, unknown>; update: Record<string, unknown> }) => {
        store.upserts.push(q);
        store.record = store.record ? { ...store.record, ...q.update } : { id: 'c1', ...q.create };
        return store.record;
      },
    },
  },
}));
vi.mock('../lib/activity.js', () => ({ logActivity: async () => undefined }));
vi.mock('../lib/memberDayStore.js', () => ({ todaysCheckIn: async () => null }));

const { checkin } = await import('./checkin.js');

/** 4 December 2026 at `h` o'clock in Los Angeles, as UTC ms. */
const la = (h: number, m = 0) => Date.UTC(2026, 11, 4, h + 8, m);

function post(body: unknown, settings: Record<string, unknown> = {}) {
  const user = { id: 'u1', schedulerSettings: { workingHours: { startHour: 9, endHour: 18 }, ...settings } };
  store.settings = user.schedulerSettings;
  const app = new Hono();
  app.use('*', async (c, next) => {
    c.set('user' as never, user as never);
    await next();
  });
  app.route('/checkin', checkin);
  return app.request('/checkin', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Tz-Offset': '480' }, body: JSON.stringify(body) });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(la(1));
  store.userUpdates = 0;
  store.record = null;
  store.upserts = [];
});
afterEach(() => vi.useRealTimers());

describe('POST /checkin in the night', () => {
  it('180 minutes at 01:00 run from 9:00: today stops at 12:00', async () => {
    const res = await post({ energyLevel: 1, availableMinutes: 180 });
    expect(res.status).toBe(200);
    const data = (await res.json()).data;
    expect(data.availableUntil).toBe(new Date(la(12)).toISOString());
    expect(store.settings).toMatchObject({ availableUntil: new Date(la(12)).toISOString() });
    expect(data).toMatchObject({ energyLevel: 1, availableMinutes: 180 });
  });

  it('null leaves the time alone: no slider end is written, the energy is saved, the working hours are filed', async () => {
    const res = await post({ energyLevel: 2, availableMinutes: null });
    expect(res.status).toBe(200);
    const data = (await res.json()).data;
    expect(store.userUpdates).toBe(0);
    expect(data.availableUntil).toBeNull();
    // A first check of the day files the working hours, 9:00 to 18:00.
    expect(data).toMatchObject({ energyLevel: 2, availableMinutes: 540 });
  });

  it('null keeps an earlier slider end and an earlier record’s minutes', async () => {
    const earlier = new Date(la(13)).toISOString();
    await post({ energyLevel: 4, availableMinutes: 240 }, { availableUntil: earlier });
    const res = await post({ energyLevel: 2, availableMinutes: null }, { availableUntil: earlier });
    const data = (await res.json()).data;
    expect(store.upserts.at(-1)!.update).not.toHaveProperty('availableMinutes');
    expect(data).toMatchObject({ energyLevel: 2, availableMinutes: 240 });
    expect(data.availableUntil).toBe(earlier);
  });

  it('during the day the time still counts from now', async () => {
    vi.setSystemTime(la(10, 30));
    const data = (await (await post({ energyLevel: 3, availableMinutes: 60 })).json()).data;
    expect(data.availableUntil).toBe(new Date(la(11, 30)).toISOString());
  });

  it('refuses what it cannot read, in words', async () => {
    const res = await post({ energyLevel: 9, availableMinutes: null });
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toMatch(/could not be read/);
  });
});
