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
import { memberDay, TZ_OFFSET, tzHint } from '../lib/memberDay.js';
import { editSettings } from '../lib/settingsStore.js';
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
  tzOffsetMin: TZ_OFFSET.optional(),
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

function bad(c: any, message: string, status: 400 | 404 = 400) {
  return c.json({ success: false, error: { code: status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST', message } }, status);
}

// One write of the settings at a time, the stored value read inside the
// turn (lib/settingsStore.ts, PD6): two quick adds, or an add and a Settings
// save, must both land.

busy.get('/', async (c) => {
  const user = c.get('user');
  const today = dayKey(Date.now(), tzHint(c) ?? 0);
  return c.json({ success: true, data: { entries: withoutPast(readBusy(user.schedulerSettings), today) } });
});

busy.post('/', async (c) => {
  const user = c.get('user');
  const raw: unknown = await c.req.json().catch(() => null);
  const parsed = NewBusySchema.safeParse(raw);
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

  const { result: saved } = await editSettings(user.id, user.schedulerSettings, (settings) => {
    const today = dayKey(memberDay(Date.now(), tz ?? 0).start, tz ?? 0);
    const kept = withoutPast(readBusy(settings), today);
    if (kept.length >= BUSY_MAX) return { save: null, result: null };
    return { save: { ...settings, busy: [...kept, entry] }, result: entry };
  });
  if (!saved) return bad(c, `You can keep up to ${BUSY_MAX} busy times. Remove one first.`);

  // The device's timer quest (contract 4), so the re-plan keeps that sitting under way.
  await replanMember(user.id, tz, raw);
  return c.json({ success: true, data: saved });
});

busy.delete('/:id', async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const tz = tzHint(c);
  const { result: gone } = await editSettings(user.id, user.schedulerSettings, (settings) => {
    const entries = readBusy(settings);
    if (!entries.some((e) => e.id === id)) return { save: null, result: false };
    return { save: { ...settings, busy: entries.filter((e) => e.id !== id) }, result: true };
  });
  if (!gone) return bad(c, 'That busy time is not there any more. Reload the page.', 404);

  await replanMember(user.id, tz);
  return c.json({ success: true, data: { id } });
});
