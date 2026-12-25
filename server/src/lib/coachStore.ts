/**
 * The database side of "I'm stuck" (stuck.ts), pick-up notes, coming back
 * (comeback.ts) and the weekly letter (weekLetter.ts). Like the journey, all
 * of it lives in the activity log and the XP events, so none needed a table.
 */

import { db } from '../db/client.js';
import type { User } from '../../generated/prisma/client.js';
import { AWAY_DAYS, repairReason, repaired, streakRepair, type StreakRepair } from './comeback.js';
import { FOCUS_KIND, HOURS_KIND, minutesOf } from './hourLog.js';
import { withKeyLock } from './idempotency.js';
import { TROPHY_REASON, journeyStops } from './journey.js';
import { journeyEvents, journeyStart, recentCalls } from './journeyStore.js';
import { MS_PER_DAY, memberDay, type MemberDay } from './memberDay.js';
import type { HoursWindow } from './scheduler/tz.js';
import { STUCK_KIND, bestWay, fits, isBlocker, smallestQuest, wayRecords, type Effort, type OpenQuest, type StuckTry } from './stuck.js';
import { callHabit } from './timeCall.js';
import { STREAK_REASONS, STREAK_REPAIR } from './undoCompletion.js';
import { bestHours, letterWeek, longWait } from './weekLetter.js';

export const NOTE_KIND = 'quest.pick_up';

/** How far back the member's record with each way in is read. */
const STUCK_DAYS = 120;
const COMPLETIONS = ['quest.completed', 'quest.daily'];

interface Clock {
  tz: number;
  hours: HoursWindow;
}

/** Completions since a time, without the ones that were taken back. */
async function completionsSince(userId: string, since: Date) {
  const entries = await db.activityEntry.findMany({
    where: { userId, kind: { in: [...COMPLETIONS, 'quest.uncompleted'] }, at: { gte: since } },
    select: { id: true, at: true, kind: true, subjectId: true, data: true },
  });
  const takenBack = new Set(entries.filter((e) => e.kind === 'quest.uncompleted').map((e) => (e.data as { receiptId?: unknown } | null)?.receiptId));
  return entries.filter((e) => e.kind !== 'quest.uncompleted' && !takenBack.has(e.id));
}

const loggedSince = (userId: string, since: Date) =>
  db.activityEntry.findMany({ where: { userId, kind: { in: [FOCUS_KIND, HOURS_KIND] }, at: { gte: since } }, select: { at: true, subjectId: true, data: true } });

async function records(userId: string, now: number) {
  const since = new Date(now - STUCK_DAYS * MS_PER_DAY);
  const rows = await db.activityEntry.findMany({
    where: { userId, kind: STUCK_KIND, at: { gte: since } },
    select: { at: true, subjectId: true, data: true },
  });
  const tries: StuckTry[] = rows.flatMap((r) => {
    const d = r.data as { blocker?: unknown; way?: unknown } | null;
    return r.subjectId && isBlocker(d?.blocker) && fits(d.blocker, d.way) ? [{ at: r.at.getTime(), questId: r.subjectId, blocker: d.blocker, way: d.way }] : [];
  });
  // Nothing tried yet, which is most opens: no need to read a log for it.
  const [logged, done] = tries.length ? await Promise.all([loggedSince(userId, since), completionsSince(userId, since)]) : [[], []];
  const efforts: Effort[] = [
    ...logged.map((e) => ({ at: e.at.getTime(), questId: e.subjectId ?? '', minutes: minutesOf(e.data), done: false })),
    ...done.map((e) => ({ at: e.at.getTime(), questId: e.subjectId ?? '', minutes: 0, done: true })),
  ];
  return wayRecords(tries, efforts, now);
}

const openQuests = (userId: string): Promise<OpenQuest[]> =>
  db.quest.findMany({
    where: { userId, status: { in: ['ACTIVE', 'RESCUE'] } },
    select: { id: true, title: true, estimatedMinutes: true, parentQuestId: true, isRecurring: true },
  });

const offer = (q: OpenQuest | null) => (q ? { id: q.id, title: q.title, minutes: q.estimatedMinutes } : null);

/** An easier quest is one that fits in a short sitting. */
const EASY_MAX = 30;

/** What the "stuck" sheet needs for one quest. */
export async function readStuck(userId: string, quest: { id: string; estimatedMinutes: number }, now: number) {
  const [ways, open] = await Promise.all([records(userId, now), openQuests(userId)]);
  const below = Math.min(EASY_MAX + 1, quest.estimatedMinutes || EASY_MAX + 1);
  return { ways, easier: offer(smallestQuest(open, below, quest.id)) };
}

/** The note the member left on a quest when they last stopped. Working on it again uses it up. */
export async function readNote(userId: string, questId: string): Promise<{ text: string; at: Date } | null> {
  const e = await db.activityEntry.findFirst({
    where: { userId, kind: NOTE_KIND, subjectId: questId },
    orderBy: { at: 'desc' },
    select: { at: true, data: true },
  });
  const text = (e?.data as { note?: unknown } | null)?.note;
  if (!e || typeof text !== 'string' || !text) return null;
  const since = await db.activityEntry.count({ where: { userId, kind: { in: [FOCUS_KIND, HOURS_KIND] }, subjectId: questId, at: { gt: e.at } } });
  return since === 0 ? { text, at: e.at } : null;
}

const dayNumber = (at: number, { tz, hours }: Clock) => Math.round(memberDay(at, tz, hours).key.getTime() / MS_PER_DAY);

async function repairFor(userId: string, now: number, clock: Clock): Promise<StreakRepair | null> {
  const read = async (days: number) => {
    const rows = await db.xPEvent.findMany({
      where: { userId, createdAt: { gte: new Date(now - days * MS_PER_DAY) }, OR: [{ reason: { in: [...STREAK_REASONS] } }, { reason: { startsWith: STREAK_REPAIR } }] },
      select: { createdAt: true, reason: true },
    });
    const isRepair = (r: { reason: string }) => r.reason.startsWith(STREAK_REPAIR);
    const day = (r: { createdAt: Date }) => dayNumber(r.createdAt.getTime(), clock);
    return streakRepair(new Set(rows.filter((r) => !isRepair(r)).map(day)), rows.filter(isRepair).map(day), dayNumber(now, clock));
  };
  // A month shows whether there is anything to repair at all; only then is the old streak counted to its start.
  return (await read(35)) && read(400);
}

/** What to say to a member today about coming back: nothing, for most people on most days. */
export async function readToday(userId: string, day: MemberDay, now: number, clock: Clock) {
  const [last, repair] = await Promise.all([
    db.activityEntry.findFirst({ where: { userId, at: { lt: new Date(day.start) } }, orderBy: { at: 'desc' }, select: { at: true } }),
    repairFor(userId, now, clock),
  ]);
  const away = last ? dayNumber(now, clock) - dayNumber(last.at.getTime(), clock) : 0;
  const back = away >= AWAY_DAYS;
  return { away: back ? away : 0, small: back ? offer(smallestQuest(await openQuests(userId))) : null, repair };
}

/** Brings a paused streak back, when two days running have earned it. Null when there is nothing to bring back. */
export async function repairStreak(userId: string, now: number, clock: Clock) {
  return withKeyLock(`repair:${userId}`, async () => {
    const [repair, user] = await Promise.all([repairFor(userId, now, clock), db.user.findUnique({ where: { id: userId } })]);
    if (!user || !repair || repair.toGo > 0) return null;
    const next = repaired(user.currentStreak, repair.was);
    const [updated] = await db.$transaction([
      db.user.update({ where: { id: userId }, data: next }),
      db.xPEvent.create({ data: { userId, amount: 0, reason: repairReason(repair.was) } }),
      db.activityEntry.create({
        data: { userId, kind: 'streak.repaired', line: `Brought back a streak of ${repair.was} days, now ${next.currentStreak}`, data: { was: repair.was } },
      }),
    ]);
    return { totalXP: updated.totalXP, currentStreak: updated.currentStreak, multiplier: updated.multiplier };
  });
}

/** Weeks of finished quests read for the hours pattern. */
const PATTERN_DAYS = 42;

/** The latest weekly letter, or null when nothing was finished that week. */
export async function readLetter(user: Pick<User, 'id'>, now: number, { tz }: Clock) {
  const week = letterWeek(now, tz);
  const inWeek = (at: Date) => at.getTime() >= week.start && at.getTime() < week.end;
  const done = (await completionsSince(user.id, new Date(week.end - PATTERN_DAYS * MS_PER_DAY))).filter((e) => e.at.getTime() < week.end);
  const mine = done.filter((e) => inWeek(e.at));
  const since = await journeyStart(user.id);
  const [logged, events, calls, ways] = await Promise.all([
    loggedSince(user.id, new Date(week.start)),
    journeyEvents(user.id, since),
    recentCalls(user.id, since),
    records(user.id, now),
  ]);
  const minutes = logged.filter((e) => inWeek(e.at)).reduce((n, e) => n + minutesOf(e.data), 0);
  if (mine.length === 0 && minutes === 0) return null;

  const questIds = [...new Set(mine.filter((e) => e.kind === 'quest.completed').flatMap((e) => (e.subjectId ? [e.subjectId] : [])))];
  const [quests, putOff] = await Promise.all([
    db.quest.findMany({ where: { id: { in: questIds }, userId: user.id }, select: { id: true, title: true, createdAt: true, completedAt: true } }),
    db.activityEntry.groupBy({ by: ['subjectId'], where: { userId: user.id, kind: 'quest.not_today', subjectId: { in: questIds } }, _count: { _all: true } }),
  ]);
  const times = new Map(putOff.map((p) => [p.subjectId, p._count._all]));
  const lastWeek = done.filter((e) => e.at.getTime() >= week.start - 7 * MS_PER_DAY && e.at.getTime() < week.start).length;
  const habit = callHabit(calls);
  return {
    week: week.key,
    finished: mine.length,
    /** Said only when it is more. */
    moreThanLastWeek: lastWeek > 0 && mine.length > lastWeek ? mine.length - lastWeek : 0,
    minutes,
    days: new Set([...mine, ...logged.filter((e) => inWeek(e.at))].map((e) => Math.floor((e.at.getTime() - week.start) / MS_PER_DAY))).size,
    km: events.filter((e) => inWeek(e.createdAt) && !e.reason.startsWith(TROPHY_REASON)).reduce((n, e) => n + e.amount, 0),
    /** Stations reached that week, by number. */
    stations: journeyStops(events).filter((s) => inWeek(s.arrivedAt)).map((s) => s.index),
    longWait: longWait(
      quests.flatMap((q) => (q.completedAt ? [{ title: q.title, createdAt: q.createdAt.getTime(), finishedAt: q.completedAt.getTime(), putOff: times.get(q.id) ?? 0 }] : [])),
    ),
    noticed: {
      hours: bestHours(done.filter((e) => e.kind === 'quest.completed').map((e) => e.at.getTime()), tz),
      way: bestWay(ways),
      calls: habit.ratio === null ? null : habit,
    },
  };
}
