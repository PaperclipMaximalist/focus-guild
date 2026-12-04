/**
 * Busy times: meetings, classes, shifts (round 2 of the live fix; SD3, WD6).
 *
 *   GET    /busy        → { entries }
 *   POST   /busy        { title?, startMin, endMin, date } or { title?, startMin, endMin, days } → the entry
 *   DELETE /busy/:id    → { id }
 *
 * Stored in the member's planner settings JSON as `busy` (no table, no
 * migration): see lib/scheduler/busy.ts for the shape and how the planner
 * turns each into a fixed block. After a change the member is re-planned
 * (replanMember), so the plan already works around it when this answers.
 */

import { randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../db/client.js';
import { memberDay, tzHint } from '../lib/memberDay.js';
import { BUSY_DEFAULT_TITLE, BUSY_MAX, BUSY_TITLE_MAX, isDateKey, readBusy, withoutPast, type BusyEntry } from '../lib/scheduler/busy.js';
import { dayKey } from '../lib/scheduler/tz.js';
import { replanMember } from './schedule.js';

export const busy = new Hono();

const NewBusySchema = z.object({
  title: z.string().optional(),
  startMin: z.number(),
  endMin: z.number(),
  date: z.string().optional(),
  days: z.array(z.number()).optional(),
  tzOffsetMin: z.number().int().min(-720).max(840).optional(),
});

/** Why this busy time can't be saved, in one plain sentence; null when it can. */
export function busyInputProblem(input: z.infer<typeof NewBusySchema>): string | null {
  if ((input.title ?? '').trim().length > BUSY_TITLE_MAX) return `Keep the name to ${BUSY_TITLE_MAX} characters or fewer.`;
  const { startMin, endMin } = input;
  if (!Number.isInteger(startMin) || !Number.isInteger(endMin) || startMin < 0 || endMin > 1440)
    return 'Pick a start and an end time within the day.';
  if (startMin >= endMin) return 'The end time must be after the start time.';
  const hasDate = input.date !== undefined;
  const hasDays = input.days !== undefined;
  if (hasDate === hasDays) return 'Choose either one day or the weekdays it repeats on.';
  if (hasDate && !isDateKey(input.date)) return 'That day could not be read. Pick it again.';
  if (hasDays) {
    const days = input.days!;
    if (!days.length) return 'Pick at least one weekday for it to repeat on.';
    if (days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return 'Those weekdays could not be read. Pick them again.';
  }
  return null;
}

function settingsOf(stored: unknown): Record<string, unknown> {
  return typeof stored === 'object' && stored !== null && !Array.isArray(stored) ? { ...(stored as Record<string, unknown>) } : {};
}

function bad(c: any, message: string, status: 400 | 404 = 400) {
  return c.json({ success: false, error: { code: status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST', message } }, status);
}

/** One change to a member's busy list at a time: two quick adds must both land. */
const queue = new Map<string, Promise<unknown>>();
function oneAtATime<T>(userId: string, work: () => Promise<T>): Promise<T> {
  const run = (queue.get(userId) ?? Promise.resolve()).catch(() => undefined).then(work);
  const tail = run.catch(() => undefined);
  queue.set(userId, tail);
  void tail.then(() => {
    if (queue.get(userId) === tail) queue.delete(userId);
  });
  return run;
}

/** The member's stored settings, read fresh (the request's copy may be behind a change just made). */
async function storedSettings(userId: string, fallback: unknown): Promise<Record<string, unknown>> {
  const row = await db.user.findUnique({ where: { id: userId }, select: { schedulerSettings: true } }).catch(() => null);
  return settingsOf(row ? row.schedulerSettings : fallback);
}

busy.get('/', async (c) => {
  const user = c.get('user');
  const today = dayKey(Date.now(), tzHint(c) ?? 0);
  return c.json({ success: true, data: { entries: withoutPast(readBusy(user.schedulerSettings), today) } });
});

busy.post('/', async (c) => {
  const user = c.get('user');
  const parsed = NewBusySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return bad(c, 'That busy time could not be read. Check the times and try again.');
  const problem = busyInputProblem(parsed.data);
  if (problem) return bad(c, problem);
  const tz = tzHint(c, parsed.data.tzOffsetMin);

  const { title, startMin, endMin, date, days } = parsed.data;
  const entry: BusyEntry = {
    id: randomUUID().slice(0, 12),
    title: (title ?? '').trim() || BUSY_DEFAULT_TITLE,
    startMin,
    endMin,
    ...(date !== undefined ? { date } : { days: [...new Set(days!)].sort() }),
  };

  const saved = await oneAtATime(user.id, async () => {
    const settings = await storedSettings(user.id, user.schedulerSettings);
    const today = dayKey(memberDay(Date.now(), tz ?? 0).start, tz ?? 0);
    const kept = withoutPast(readBusy(settings), today);
    if (kept.length >= BUSY_MAX) return null;
    settings.busy = [...kept, entry];
    await db.user.update({ where: { id: user.id }, data: { schedulerSettings: settings as object } });
    return entry;
  });
  if (!saved) return bad(c, `You can keep up to ${BUSY_MAX} busy times. Remove one first.`);

  await replanMember(user.id, tz);
  return c.json({ success: true, data: saved });
});

busy.delete('/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const tz = tzHint(c);
  const gone = await oneAtATime(user.id, async () => {
    const settings = await storedSettings(user.id, user.schedulerSettings);
    const entries = readBusy(settings);
    if (!entries.some((e) => e.id === id)) return false;
    settings.busy = entries.filter((e) => e.id !== id);
    await db.user.update({ where: { id: user.id }, data: { schedulerSettings: settings as object } });
    return true;
  });
  if (!gone) return bad(c, 'That busy time is not there any more. Reload the page.', 404);

  await replanMember(user.id, tz);
  return c.json({ success: true, data: { id } });
});
