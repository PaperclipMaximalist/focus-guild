import { Hono } from 'hono';
import { z } from 'zod';
import { logActivity } from '../lib/activity.js';
import { db } from '../db/client.js';
import { memberDay, tzOf } from '../lib/memberDay.js';
import { todaysCheckIn } from '../lib/memberDayStore.js';
import { getUserConfig } from '../lib/userConfig.js';
import { availableMinutesNow, settingsWithCheckIn } from './schedule.js';

export const checkin = new Hono();

const CheckInSchema = z.object({
  clerkId: z.string().optional(), // legacy; ignored
  energyLevel: z.number().int().min(1).max(5),
  /**
   * The free time, in minutes from the window's start (today's work start
   * while it is ahead, else now). null: the member left the time alone, so
   * it stays as it was (the working hours, or the slider's earlier end).
   */
  availableMinutes: z.number().int().min(0).max(1440).nullable(),
});

// POST /checkin — record today's energy level and available hours
checkin.post('/', async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const parsed = CheckInSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'The energy check could not be read. Pick your energy and free time, then save again.' } },
      400,
    );
  }

  const { energyLevel, availableMinutes } = parsed.data;

  // Filed under the member's own date. A row already on that key may be an
  // old one (keyed by the UTC date: yesterday evening, Pacific); it is
  // overwritten and re-stamped, so it reads as today's from now on.
  const day = memberDay(Date.now(), tzOf(c), getUserConfig(user).workingHours);
  // Left alone, the time is not changed: a new record files the time the
  // plan reads now (the working hours from their start), an earlier one
  // keeps its value (W3.1, N3.2).
  const record = await db.dailyCheckIn.upsert({
    where: { userId_date: { userId: user.id, date: day.key } },
    create: { userId: user.id, date: day.key, energyLevel, availableMinutes: availableMinutes ?? availableMinutesNow(user, tzOf(c)) },
    update: { energyLevel, ...(availableMinutes !== null ? { availableMinutes } : {}), createdAt: new Date() },
  });
  // One value for "the time I have today" (SV7, SD4, WD3, NV4): the free
  // hours set the Plan's "Time available" slider, from the window's start
  // (today's work start while it is ahead, else now) and never past the end
  // of the member's day, so the plan, the slider and this answer agree.
  // The client re-plans after a save (planInputsChanged).
  const settings = settingsWithCheckIn(user, availableMinutes, tzOf(c));
  if (availableMinutes !== null) await db.user.update({ where: { id: user.id }, data: { schedulerSettings: settings as object } });
  void logActivity(user.id, 'checkin', `Checked in: energy ${energyLevel}` + (availableMinutes !== null ? `, ${availableMinutes} min available` : ''));

  // `availableUntil`: when today's work now stops, the slider's value.
  return c.json({ success: true, data: { ...record, availableUntil: settings.availableUntil ?? null } });
});

// GET /checkin/today — fetch today's check-in if it exists (auth via middleware)
// Param :clerkId kept in URL for back-compat but ignored — user comes from middleware.
checkin.get('/today/:clerkId', async (c) => {
  const user = c.get('user');

  const day = memberDay(Date.now(), tzOf(c), getUserConfig(user).workingHours);
  const record = await todaysCheckIn(user.id, day);

  return c.json({ success: true, data: record ?? null });
});
