/**
 * The journey, the bounty board and time calls (lib/journey.ts, lib/bounty.ts,
 * lib/timeCall.ts). The XP they pay is awarded where every quest is finished,
 * in routes/quests.ts, so one Undo takes all of it back.
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../db/client.js';
import { logActivity } from '../lib/activity.js';
import { BOUNTY_TAKEN } from '../lib/bounty.js';
import { reviveDeferred } from '../lib/deferral.js';
import { journeyStops, journeyTotals, kmOf, stationKm, typicalQuestXP } from '../lib/journey.js';
import { bountyFor, journeyEvents, journeyStart, readBounty, recentCalls } from '../lib/journeyStore.js';
import { memberDay, tzHint } from '../lib/memberDay.js';
import { updateStreak } from '../lib/streak.js';
import { callHabit } from '../lib/timeCall.js';
import { getUserConfig } from '../lib/userConfig.js';
import { computeXP } from '../lib/xp.js';

export const journey = new Hono();

/** Quests named as "finish this and you arrive". */
const REACH = 3;

// GET /journey — where the train is, every stop so far, and what would reach the next one
journey.get('/', async (c) => {
  const user = c.get('user');
  const now = Date.now();
  const tz = tzHint(c);
  const { workingHours } = getUserConfig(user);
  const day = memberDay(now, tz ?? 0, workingHours);

  const startedAt = await journeyStart(user.id);
  const [events, calls, open, last] = await Promise.all([
    journeyEvents(user.id, startedAt),
    recentCalls(user.id, startedAt),
    db.quest.findMany({
      where: {
        userId: user.id,
        status: { in: ['ACTIVE', 'RESCUE'] },
        parentQuestId: null,
        isRecurring: false,
        estimatedMinutes: { gt: 0 },
        // One with open steps pays for what its steps have not: not a promise to make here.
        subQuests: { none: {} },
      },
      select: { id: true, title: true, estimatedMinutes: true, mentalLoad: true },
    }),
    db.xPEvent.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
  ]);

  const km = kmOf(events);
  const stops = journeyStops(events);
  const nextKm = stationKm(stops.length);
  const toGo = Math.max(1, nextKm - km);

  // What each quest would earn at least: no time pressure, and the streak as a completion now would leave it.
  const { newMultiplier } = updateStreak({
    currentStreak: user.currentStreak,
    lastActivityDate: last?.createdAt ?? null,
    today: new Date(now),
    completedQuestToday: true,
    tzOffsetMin: tz ?? 0,
    workingHours,
  });
  const reach = open.map((q) => ({
    id: q.id,
    title: q.title,
    minutes: q.estimatedMinutes,
    xp: computeXP({ estimatedMinutes: q.estimatedMinutes, mentalLoad: q.mentalLoad, timePressure: 0, streakMultiplier: newMultiplier }).xp,
  }));
  const mark = await readBounty(user.id, day, now);
  for (const q of reach) if (mark.state === 'taken' && mark.mark?.id === q.id) q.xp += mark.xp;

  return c.json({
    success: true,
    data: {
      startedAt,
      km,
      stops,
      next: { index: stops.length, km: nextKm, toGo, fromKm: stops.length ? stationKm(stops.length - 1) : 0 },
      reach: reach
        .filter((q) => q.xp >= toGo)
        .sort((a, b) => a.minutes - b.minutes)
        .slice(0, REACH),
      typicalXP: typicalQuestXP(events),
      totals: journeyTotals(events),
      calls: callHabit(calls),
    },
  });
});

// GET /journey/bounty — today's board
journey.get('/bounty', async (c) => {
  const user = c.get('user');
  const now = Date.now();
  const tz = tzHint(c);
  const { workingHours } = getUserConfig(user);
  // Yesterday's "Not today" is over: those quests belong on this morning's board.
  await reviveDeferred(user.id, tz, now, workingHours);
  return c.json({ success: true, data: await readBounty(user.id, memberDay(now, tz ?? 0, workingHours), now) });
});

const TakeSchema = z.object({ questId: z.string().min(1) });

// POST /journey/bounty — pick one of the quests on the board, or swap for another
journey.post('/bounty', async (c) => {
  const parsed = TakeSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Say which quest to pick.' } }, 400);
  }
  const user = c.get('user');
  const now = Date.now();
  const { workingHours } = getUserConfig(user);
  const day = memberDay(now, tzHint(c) ?? 0, workingHours);
  const board = await readBounty(user.id, day, now);
  if (board.state === 'claimed') {
    return c.json(
      { success: false, error: { code: 'ALREADY_CLAIMED', message: 'You have claimed today’s bounty. There is a new board tomorrow.' } },
      409,
    );
  }
  const offer = board.offers.find((o) => o.id === parsed.data.questId);
  if (!offer) {
    return c.json({ success: false, error: { code: 'NOT_OFFERED', message: 'That quest is not on today’s board any more.' } }, 409);
  }
  if ((await bountyFor(user.id, offer.id, day)) === 0) {
    await logActivity(user.id, BOUNTY_TAKEN, `Took the bounty on "${offer.title}"`, {
      subjectId: offer.id,
      data: { why: offer.why, parentTitle: offer.parentTitle, sitting: offer.sitting },
    });
  }
  return c.json({ success: true, data: await readBounty(user.id, day, now) });
});
