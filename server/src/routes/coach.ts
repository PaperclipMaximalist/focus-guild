/**
 * Getting going again: "I'm stuck" (lib/stuck.ts), the note left for next
 * time, coming back after days away (lib/comeback.ts) and the weekly letter
 * (lib/weekLetter.ts).
 */

import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { db } from '../db/client.js';
import { logActivity } from '../lib/activity.js';
import { NOTE_KIND, readLetter, readNote, readStuck, readToday, repairStreak } from '../lib/coachStore.js';
import { memberDay, tzOf } from '../lib/memberDay.js';
import { STUCK_KIND, WAY_MINUTES, fits, isBlocker } from '../lib/stuck.js';
import { getUserConfig } from '../lib/userConfig.js';

export const coach = new Hono();

const clockOf = (c: Context) => ({ tz: tzOf(c), hours: getUserConfig(c.get('user')).workingHours });
const fail = (c: Context, status: 400 | 404 | 409, code: string, message: string) => c.json({ success: false, error: { code, message } }, status);

/** The member's own open quest, or null. */
async function ownQuest(c: Context, id: string) {
  const quest = await db.quest.findUnique({ where: { id } });
  return quest && quest.userId === c.get('user').id ? quest : null;
}

// GET /coach/today — welcome back, and a paused streak that can be picked up
coach.get('/today', async (c) => {
  const now = Date.now();
  const clock = clockOf(c);
  return c.json({ success: true, data: await readToday(c.get('user').id, memberDay(now, clock.tz, clock.hours), now, clock) });
});

// POST /coach/streak — bring the paused streak back
coach.post('/streak', async (c) => {
  const data = await repairStreak(c.get('user').id, Date.now(), clockOf(c));
  return data ? c.json({ success: true, data }) : fail(c, 409, 'NOTHING_TO_REPAIR', 'There is no paused streak to bring back right now.');
});

// GET /coach/letter — the latest weekly letter, or null
coach.get('/letter', async (c) => c.json({ success: true, data: await readLetter(c.get('user'), Date.now(), clockOf(c)) }));

// GET /coach/quests/:id/stuck — the ways in, best for this member first
coach.get('/quests/:id/stuck', async (c) => {
  const quest = await ownQuest(c, c.req.param('id'));
  if (!quest) return fail(c, 404, 'NOT_FOUND', 'That quest is not there any more.');
  return c.json({ success: true, data: await readStuck(c.get('user').id, quest, Date.now()) });
});

const StuckSchema = z.object({
  blocker: z.string().refine(isBlocker),
  way: z.string(),
  /** The first small thing, in the member's words. */
  first: z.string().trim().max(200).optional(),
  /** The easier quest, when that was the way. */
  startId: z.string().min(1).optional(),
});

// POST /coach/quests/:id/stuck — a way in was picked
coach.post('/quests/:id/stuck', async (c) => {
  const parsed = StuckSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success || !fits(parsed.data.blocker, parsed.data.way)) return fail(c, 400, 'VALIDATION_ERROR', 'Say what is in the way, and pick one of the ways in.');
  const { blocker, way, first, startId } = parsed.data;
  const quest = await ownQuest(c, c.req.param('id'));
  const start = startId && way === 'easier' ? await ownQuest(c, startId) : quest;
  if (!quest || !start) return fail(c, 404, 'NOT_FOUND', 'That quest is not there any more.');
  await logActivity(c.get('user').id, STUCK_KIND, `Found a way into "${quest.title}"${start.id === quest.id ? '' : ` by starting with "${start.title}"`}${first ? `: ${first}` : ''}`, {
    subjectId: start.id,
    data: { blocker, way, ...(first ? { first } : {}), ...(start.id === quest.id ? {} : { insteadOf: quest.id }) },
  });
  return c.json({ success: true, data: { minutes: way === 'easier' ? start.estimatedMinutes : WAY_MINUTES[way] } });
});

// GET /coach/quests/:id/note — where they left off
coach.get('/quests/:id/note', async (c) => c.json({ success: true, data: await readNote(c.get('user').id, c.req.param('id')) }));

const NoteSchema = z.object({ text: z.string().trim().max(200) });

// PUT /coach/quests/:id/note — leave a note for next time; empty clears it
coach.put('/quests/:id/note', async (c) => {
  const parsed = NoteSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return fail(c, 400, 'VALIDATION_ERROR', 'A note can be up to 200 characters.');
  const quest = await ownQuest(c, c.req.param('id'));
  if (!quest) return fail(c, 404, 'NOT_FOUND', 'That quest is not there any more.');
  const { text } = parsed.data;
  // Written here and not through logActivity, which hides a failure: the member's words must not be lost quietly.
  const entry = await db.activityEntry.create({
    data: { userId: c.get('user').id, kind: NOTE_KIND, line: text ? `Next on "${quest.title}": ${text}`.slice(0, 500) : `Cleared the note on "${quest.title}"`.slice(0, 500), subjectId: quest.id, data: { note: text } },
    select: { at: true },
  });
  return c.json({ success: true, data: text ? { text, at: entry.at } : null });
});
