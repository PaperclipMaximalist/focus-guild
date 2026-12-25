/**
 * The database side of the journey (journey.ts), the bounty board (bounty.ts)
 * and time calls (timeCall.ts). All three keep what little they must remember
 * in the activity log, so none of them needed a table.
 */

import { db } from '../db/client.js';
import { JOURNEY_STARTED, TROPHY_REASON, arrivedBetween, type JourneyEvent } from './journey.js';
import { BOUNTY_SITTING, BOUNTY_SITTING_MIN, BOUNTY_TAKEN, BOUNTY_XP, bountyOffers, type Avoidance, type BountyOffer } from './bounty.js';
import { FOCUS_KIND, minutesOf } from './hourLog.js';
import { readCall, type TimeCall } from './timeCall.js';
import type { User } from '../../generated/prisma/client.js';
import { withKeyLock } from './idempotency.js';
import type { MemberDay } from './memberDay.js';
import { updateStreak } from './streak.js';
import { SITTING_REASON } from './undoCompletion.js';
import { getUserConfig } from './userConfig.js';

/**
 * When the member's journey began; begun now if it has not. Call it before
 * awarding XP, so the first quest already moves the train. Two first requests
 * at once may both write an entry: the earliest counts, for both.
 */
export async function journeyStart(userId: string): Promise<Date> {
  const find = () =>
    db.activityEntry.findFirst({
      where: { userId, kind: JOURNEY_STARTED },
      orderBy: { at: 'asc' },
      select: { at: true },
    });
  const known = await find();
  if (known) return known.at;
  const made = await db.activityEntry.create({
    data: { userId, kind: JOURNEY_STARTED, line: 'Boarded the train' },
    select: { at: true },
  });
  return (await find())?.at ?? made.at;
}

/** The stations an award of `xp`, already written, brought the train to. */
export async function arrivals(userId: string, since: Date, xp: number): Promise<number[]> {
  const { _sum } = await db.xPEvent.aggregate({
    where: { userId, createdAt: { gte: since }, NOT: { reason: { startsWith: TROPHY_REASON } } },
    _sum: { amount: true },
  });
  const km = _sum.amount ?? 0;
  return arrivedBetween(km - xp, km);
}

/** Every XP event since the journey began, with its quest's title. */
export async function journeyEvents(userId: string, since: Date): Promise<JourneyEvent[]> {
  const rows = await db.xPEvent.findMany({
    where: { userId, createdAt: { gte: since } },
    orderBy: { createdAt: 'asc' },
    select: { amount: true, createdAt: true, reason: true, questId: true, quest: { select: { title: true } } },
  });
  return rows.map(({ quest, ...e }) => ({ ...e, title: quest?.title ?? null }));
}

export interface Bounty {
  /** open: pick one. taken: one is picked and unfinished. claimed: today's is finished. empty: nothing to offer. */
  state: 'open' | 'taken' | 'claimed' | 'empty';
  xp: number;
  /** The quest picked today, while it is open or once it is claimed. `done`: minutes focused on it since. */
  mark: (BountyOffer & { done: number }) | null;
  offers: BountyOffer[];
}

const AVOIDED = ['quest.not_today', 'quest.extended'];
/** How far back putting off is counted. */
const AVOIDED_DAYS = 60;

/** The quest picked today, by the latest `bounty.taken` entry of the member's day. */
async function markToday(userId: string, day: MemberDay) {
  const entry = await db.activityEntry.findFirst({
    where: { userId, kind: BOUNTY_TAKEN, at: { gte: new Date(day.start), lt: new Date(day.end) } },
    orderBy: { at: 'desc' },
    select: { subjectId: true, data: true },
  });
  if (!entry?.subjectId) return null;
  // Claimed by a sitting: settled, whatever has become of the quest since.
  const claim = await db.activityEntry.findFirst({
    where: { userId, kind: BOUNTY_SITTING, at: { gte: new Date(day.start), lt: new Date(day.end) } },
    select: { subjectId: true, data: true },
  });
  if (claim) {
    const title = (claim.data as { title?: unknown } | null)?.title;
    const offer = {
      id: claim.subjectId ?? entry.subjectId, title: typeof title === 'string' ? title : 'A sitting',
      minutes: BOUNTY_SITTING_MIN, sitting: true, parentTitle: null, why: '', done: BOUNTY_SITTING_MIN,
    };
    return { quest: null, offer, claimed: true };
  }
  const quest = await db.quest.findUnique({ where: { id: entry.subjectId } });
  if (!quest || quest.userId !== userId) return null;
  const data = entry.data as Partial<BountyOffer> | null;
  const sitting = data?.sitting === true;
  const offer = {
    id: quest.id,
    title: quest.title,
    minutes: sitting ? BOUNTY_SITTING_MIN : quest.estimatedMinutes,
    sitting,
    done: sitting ? await focusedSincePicked(userId, quest.id, day) : 0,
    parentTitle: typeof data?.parentTitle === 'string' ? data.parentTitle : null,
    why: typeof data?.why === 'string' ? data.why : '',
  };
  return { quest, offer, claimed: quest.status === 'COMPLETE' };
}

/** Minutes the timer logged on a quest since it was first picked in the member's day. */
async function focusedSincePicked(userId: string, questId: string, day: MemberDay): Promise<number> {
  const picked = await db.activityEntry.findFirst({
    where: { userId, kind: BOUNTY_TAKEN, subjectId: questId, at: { gte: new Date(day.start), lt: new Date(day.end) } },
    orderBy: { at: 'asc' },
    select: { at: true },
  });
  if (!picked) return 0;
  const rows = await db.activityEntry.findMany({
    where: { userId, kind: FOCUS_KIND, subjectId: questId, at: { gte: picked.at, lt: new Date(day.end) } },
    select: { data: true },
  });
  return rows.reduce((n, r) => n + minutesOf(r.data), 0);
}

export interface SittingClaim {
  xp: number;
  totalXP: number;
  newStreak: number;
  newMultiplier: number;
  /** Stations of the journey this XP reached. */
  arrived: number[];
}

/**
 * Pays today's bounty when it is a sitting on this quest and its minutes are
 * in; null otherwise. Called after focus time is logged. Showing up for the
 * thing they dread keeps the member's streak, as time on an hour log does, and
 * the claim stays when the quest itself is finished and taken back.
 */
export async function claimSitting(user: User, questId: string, day: MemberDay, tz: number, now: number): Promise<SittingClaim | null> {
  // One at a time per member, so two sends at once cannot both be paid.
  return withKeyLock(`bounty:${user.id}`, async () => {
    const mark = await markToday(user.id, day);
    if (!mark || mark.claimed || !mark.offer.sitting || mark.offer.id !== questId || mark.offer.done < BOUNTY_SITTING_MIN) return null;
    const since = await journeyStart(user.id);
    const last = await db.xPEvent.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
    const streak = updateStreak({
      currentStreak: user.currentStreak,
      lastActivityDate: last?.createdAt ?? null,
      today: new Date(now),
      completedQuestToday: true,
      tzOffsetMin: tz,
      workingHours: getUserConfig(user).workingHours,
    });
    const [updated] = await db.$transaction([
      db.user.update({
        where: { id: user.id },
        data: { totalXP: { increment: BOUNTY_XP }, currentStreak: streak.newStreak, multiplier: streak.newMultiplier },
      }),
      db.xPEvent.create({ data: { userId: user.id, questId, amount: BOUNTY_XP, reason: SITTING_REASON } }),
      db.activityEntry.create({
        data: {
          userId: user.id,
          kind: BOUNTY_SITTING,
          line: `Claimed the bounty on "${mark.offer.title}" with a sitting (+${BOUNTY_XP} XP)`.slice(0, 500),
          subjectId: questId,
          data: { title: mark.offer.title, xp: BOUNTY_XP },
        },
      }),
    ]);
    return {
      xp: BOUNTY_XP,
      totalXP: updated.totalXP,
      newStreak: streak.newStreak,
      newMultiplier: streak.newMultiplier,
      arrived: await arrivals(user.id, since, BOUNTY_XP),
    };
  });
}

/** The bounty finishing `questId` pays right now: BOUNTY_XP for today's pick, else 0. */
export async function bountyFor(userId: string, questId: string, day: MemberDay): Promise<number> {
  const mark = await markToday(userId, day);
  return mark?.quest?.id === questId ? BOUNTY_XP : 0;
}

export async function readBounty(userId: string, day: MemberDay, now: number): Promise<Bounty> {
  const mark = await markToday(userId, day);
  if (mark?.claimed) return { state: 'claimed', xp: BOUNTY_XP, mark: mark.offer, offers: [] };

  const [quests, avoided] = await Promise.all([
    db.quest.findMany({
      where: { userId, status: { in: ['ACTIVE', 'RESCUE'] } },
      select: {
        id: true, title: true, status: true, parentQuestId: true, isRecurring: true,
        estimatedMinutes: true, deadline: true, createdAt: true,
      },
    }),
    db.activityEntry.findMany({
      where: { userId, kind: { in: AVOIDED }, at: { gte: new Date(now - AVOIDED_DAYS * 86_400_000) } },
      select: { subjectId: true, kind: true },
    }),
  ]);
  const counts = new Map<string, Avoidance>();
  for (const a of avoided) {
    if (!a.subjectId) continue;
    const c = counts.get(a.subjectId) ?? { putOff: 0, pushed: 0 };
    if (a.kind === 'quest.not_today') c.putOff += 1;
    else c.pushed += 1;
    counts.set(a.subjectId, c);
  }
  const offers = bountyOffers(quests, counts, now);
  // Put off for today after it was picked: the pick lapses and the board is open again.
  if (mark?.quest && mark.quest.status !== 'NOT_TODAY') return { state: 'taken', xp: BOUNTY_XP, mark: mark.offer, offers };
  return { state: offers.length ? 'open' : 'empty', xp: BOUNTY_XP, mark: null, offers };
}

/** The member's recent time calls, newest first, without completions that were taken back. */
export async function recentCalls(userId: string, since: Date): Promise<TimeCall[]> {
  const entries = await db.activityEntry.findMany({
    where: { userId, kind: { in: ['quest.completed', 'quest.daily', 'quest.uncompleted'] }, at: { gte: since } },
    orderBy: { at: 'desc' },
    take: 300,
    select: { id: true, kind: true, data: true },
  });
  const takenBack = new Set(
    entries
      .filter((e) => e.kind === 'quest.uncompleted')
      .map((e) => (e.data as { receiptId?: unknown } | null)?.receiptId)
      .filter((id): id is string => typeof id === 'string'),
  );
  return entries
    .filter((e) => e.kind !== 'quest.uncompleted' && !takenBack.has(e.id))
    .map((e) => readCall(e.data))
    .filter((c) => c !== null)
    .slice(0, 30);
}
