/**
 * "I'm stuck": a member names what is in the way of a quest and picks a small
 * way in, and the guild remembers which ways got them going.
 *
 * Not starting is mostly a feeling about the task, and different feelings need
 * different doors: ten minutes helps with "too big" and does nothing for
 * "I don't know what to do first". So the member says which one it is, and
 * each has two ways in. After that the order is the member's own record: a
 * way that got them going before comes first, with the count beside it.
 *
 * "Got going" is a fact, not a rating: five focused minutes on the quest, or
 * finishing it, within a day of asking. The words for all of this are in the
 * client (client/src/coach/stuckWords.ts).
 *
 * Pure: the database side is coachStore.ts.
 */

export const STUCK_KIND = 'quest.stuck';

export const WAYS_FOR = {
  boring: ['pair', 'race'],
  big: ['sliver', 'first'],
  unclear: ['first', 'look'],
  worried: ['rough', 'sliver'],
  tired: ['five', 'easier'],
} as const;
export type Blocker = keyof typeof WAYS_FOR;
export type Way = (typeof WAYS_FOR)[Blocker][number];
export const BLOCKERS = Object.keys(WAYS_FOR) as Blocker[];

/** The deal each way makes, in minutes. `easier` is the length of the easier quest instead. */
export const WAY_MINUTES: Record<Way, number> = { pair: 10, race: 10, sliver: 10, first: 10, look: 5, rough: 10, five: 5, easier: 10 };

export const isBlocker = (v: unknown): v is Blocker => typeof v === 'string' && Object.hasOwn(WAYS_FOR, v);
export const fits = (blocker: Blocker, way: unknown): way is Way => (WAYS_FOR[blocker] as readonly unknown[]).includes(way);

/** Focus that counts as having got going. */
export const GOING_MIN = 5;
/** How long after asking it still counts, and how long a try waits before it is a miss. */
export const GOING_MS = 86_400_000;

export interface StuckTry {
  at: number;
  /** The quest that was started: the easier one, when that was the way. */
  questId: string;
  blocker: Blocker;
  way: Way;
}
/** Focused minutes, or a completion (`done`), on a quest. */
export interface Effort {
  at: number;
  questId: string;
  minutes: number;
  done: boolean;
}

export interface WayRecord {
  way: Way;
  tried: number;
  worked: number;
}

/** Each way for each blocker with the member's record, best first. Ties keep the order above. */
export function wayRecords(tries: readonly StuckTry[], efforts: readonly Effort[], now: number): Record<Blocker, WayRecord[]> {
  const count = new Map<string, { tried: number; worked: number }>();
  for (const t of tries) {
    const after = efforts.filter((e) => e.questId === t.questId && e.at >= t.at && e.at < t.at + GOING_MS);
    const worked = after.some((e) => e.done) || after.reduce((n, e) => n + e.minutes, 0) >= GOING_MIN;
    // Asked a moment ago and not started yet: too soon to call.
    if (!worked && now < t.at + GOING_MS) continue;
    const key = `${t.blocker}:${t.way}`;
    const c = count.get(key) ?? { tried: 0, worked: 0 };
    count.set(key, { tried: c.tried + 1, worked: c.worked + (worked ? 1 : 0) });
  }
  // One lucky try should not outrank three out of four: each way starts at an even one of two.
  const score = (r: WayRecord) => (r.worked + 1) / (r.tried + 2);
  const forBlocker = (b: Blocker) =>
    WAYS_FOR[b].map((way) => ({ way, ...(count.get(`${b}:${way}`) ?? { tried: 0, worked: 0 }) })).sort((x, y) => score(y) - score(x));
  return Object.fromEntries(BLOCKERS.map((b) => [b, forBlocker(b)])) as Record<Blocker, WayRecord[]>;
}

/** The pairing that has earned a mention: tried three times or more, and got them going at least two in three. */
export function bestWay(records: Record<Blocker, WayRecord[]>): (WayRecord & { blocker: Blocker }) | null {
  const all = BLOCKERS.flatMap((blocker) => records[blocker].map((r) => ({ ...r, blocker })));
  return (
    all.filter((r) => r.tried >= 3 && r.worked * 3 >= r.tried * 2).sort((a, b) => b.worked / b.tried - a.worked / a.tried || b.tried - a.tried)[0] ?? null
  );
}

export interface OpenQuest {
  id: string;
  title: string;
  estimatedMinutes: number;
  parentQuestId: string | null;
  isRecurring: boolean;
}

/** The shortest thing that can be finished outright: no steps waiting under it, no hour logs, no routines. */
export function smallestQuest(open: readonly OpenQuest[], shorterThan = Infinity, exceptId?: string): OpenQuest | null {
  const parents = new Set(open.map((q) => q.parentQuestId));
  return (
    open
      .filter((q) => !q.isRecurring && q.estimatedMinutes > 0 && q.estimatedMinutes < shorterThan && q.id !== exceptId && q.parentQuestId !== exceptId && !parents.has(q.id))
      .sort((a, b) => a.estimatedMinutes - b.estimatedMinutes || (a.id < b.id ? -1 : 1))[0] ?? null
  );
}
