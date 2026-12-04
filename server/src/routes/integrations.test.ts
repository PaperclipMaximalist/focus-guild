import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const feed = { fail: null as Error | null, body: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n' };
const state = { created: 0, replanned: [] as string[], deleted: 0 };

vi.mock('../db/client.js', () => ({
  db: {
    calendarSource: {
      count: async () => 0,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        state.created += 1;
        return { id: 's1', lastSyncAt: null, lastError: null, eventCount: 0, ...data };
      },
      findUniqueOrThrow: async () => ({ id: 's1', name: 'School', url: 'https://example.org/a.ics', lastSyncAt: new Date(), lastError: null, eventCount: 0 }),
      update: async () => ({}),
      delete: async () => void (state.deleted += 1),
    },
    activityEntry: { create: async () => ({}) },
  },
}));
vi.mock('../lib/calendar/sync.js', async (orig) => {
  const real = await orig<typeof import('../lib/calendar/sync.js')>();
  return {
    ...real,
    fetchFeed: async () => {
      if (feed.fail) throw feed.fail;
      return feed.body;
    },
    syncSource: async () => ({ count: 3, changed: true }),
    replanAfterCalendarChange: async (id: string) => void state.replanned.push(id),
  };
});

const { integrations } = await import('./integrations.js');
const app = new Hono();
app.use('*', async (c, next) => {
  c.set('user' as never, { id: 'u1' } as never);
  await next();
});
app.route('/integrations', integrations);
const add = () =>
  app.request('/integrations/calendars', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'School', url: 'https://example.org/a.ics' }),
  });

beforeEach(() => {
  feed.fail = null;
  state.created = 0;
  state.replanned = [];
  state.deleted = 0;
});

describe('POST /integrations/calendars', () => {
  it('does not save a calendar whose first read fails, and says why in plain words', async () => {
    feed.fail = new Error('Google did not recognise this address. It may have been reset: copy the secret address in iCal format again.');
    const res = await add();
    const j = (await res.json()) as { success: boolean; error: { message: string } };
    expect(res.status).toBe(422);
    expect(j.success).toBe(false);
    expect(j.error.message).toMatch(/copy the secret address in iCal format again/);
    expect(state.created).toBe(0);
  });
  it('saves a readable calendar and asks the planner to take its events in', async () => {
    const res = await add();
    expect(res.status).toBe(201);
    expect(state.created).toBe(1);
    expect(state.replanned).toEqual(['u1']);
  });
});
