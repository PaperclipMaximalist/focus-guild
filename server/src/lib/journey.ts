/**
 * The journey: what a quest's XP is for between ranks.
 *
 * The guild's courier carries a letter with no address down a long railway line, and quests
 * are what move the train: 1 XP earned by a quest is 1 km. Each station hands
 * over a postcard that keeps the real quests that covered the distance to it.
 *
 * There is no table for it. The line starts at a `journey.started` entry in
 * the activity log, and everything else is worked out from the XP events
 * since. So Undo and deleted quests are already right: taking a completion
 * back takes its event away, and the train is where it was.
 *
 * Trophy XP does not move it. A trophy pays up to 750 at once, which would
 * carry a member past four stories they never got to read.
 *
 * The stations' names, stories and pictures live in the client
 * (client/src/journey/); here a station is only its number and its distance.
 * Pure: the database side is journeyStore.ts.
 */

export const JOURNEY_STARTED = 'journey.started';

/** Stations with a written story; past them the line goes on with uncharted halts. */
export const WRITTEN_STATIONS = 16;

/**
 * Kilometres to each written station. The first is one small quest away, the
 * next few come within a day or two, and later ones settle at about every
 * other day for somebody finishing a few hours of quests a day.
 */
const WRITTEN_AT: readonly number[] = [5, 30, 70, 120, 190, 280, 390, 520, 670, 840, 1020, 1210, 1410, 1610, 1810, 2010];
/** Between one uncharted halt and the next. */
const UNCHARTED_STEP = 200;

/** Kilometres from the start to station `index` (0 is the first). */
export function stationKm(index: number): number {
  const written = WRITTEN_AT[index];
  if (written !== undefined) return written;
  return WRITTEN_AT[WRITTEN_STATIONS - 1]! + (index - WRITTEN_STATIONS + 1) * UNCHARTED_STEP;
}

/** How many stations have been reached at `km`; also the index of the next one. */
export function stationsReached(km: number): number {
  let n = 0;
  while (stationKm(n) <= km) n += 1;
  return n;
}

/** Trophy events carry this reason, and do not move the train. */
export const TROPHY_REASON = 'achievement:';

/** The stations a stretch of the line brought the train to, in order. Empty when it only moved, or went back. */
export function arrivedBetween(kmBefore: number, kmAfter: number): number[] {
  const from = stationsReached(Math.max(0, kmBefore));
  const to = stationsReached(Math.max(0, kmAfter));
  return Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
}

export interface JourneyEvent {
  amount: number;
  createdAt: Date;
  reason: string;
  questId: string | null;
  /** Null when the quest has been deleted since, or the XP was not for a quest. */
  title: string | null;
}

export interface JourneyStop {
  index: number;
  km: number;
  arrivedAt: Date;
  /** The quests that covered the distance from the stop before, longest stretch first. */
  quests: Array<{ title: string; xp: number }>;
  /** Quests of that stretch beyond the ones listed. */
  more: number;
}

/** Quests named on one postcard. */
export const QUESTS_PER_CARD = 5;

/** Kilometres covered by these events. */
export function kmOf(events: readonly JourneyEvent[]): number {
  return events.reduce((n, e) => (e.reason.startsWith(TROPHY_REASON) ? n : n + e.amount), 0);
}

/**
 * Every station reached, with when, and by which quests. A quest that passes
 * a station counts for the station it reached; one that passes two at once is
 * named on both, so no card is ever blank.
 */
export function journeyStops(events: readonly JourneyEvent[]): JourneyStop[] {
  const ordered = [...events]
    .filter((e) => !e.reason.startsWith(TROPHY_REASON))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const stops: JourneyStop[] = [];
  let at = 0;
  let leg = new Map<string, { title: string; xp: number }>();
  for (const e of ordered) {
    at += e.amount;
    const own = e.questId && e.title ? { id: e.questId, title: e.title } : null;
    if (own) leg.set(own.id, { title: own.title, xp: (leg.get(own.id)?.xp ?? 0) + e.amount });
    while (stationKm(stops.length) <= at) {
      if (leg.size === 0 && own) leg.set(own.id, { title: own.title, xp: e.amount });
      const quests = [...leg.values()].sort((a, b) => b.xp - a.xp);
      stops.push({
        index: stops.length,
        km: stationKm(stops.length),
        arrivedAt: e.createdAt,
        quests: quests.slice(0, QUESTS_PER_CARD),
        more: Math.max(0, quests.length - QUESTS_PER_CARD),
      });
      leg = new Map();
    }
  }
  return stops;
}

const COMPLETIONS = new Set(['quest_complete', 'recurring_complete']);

/** The middle of what the last quests earned, so "about 3 quests away" is honest. Null with none yet. */
export function typicalQuestXP(events: readonly JourneyEvent[], last = 20): number | null {
  const xp = events
    .filter((e) => COMPLETIONS.has(e.reason))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, last)
    .map((e) => e.amount)
    .sort((a, b) => a - b);
  return xp.length ? xp[Math.floor(xp.length / 2)]! : null;
}

export interface JourneyTotals {
  /** Quests and routines finished since the journey began. */
  finished: number;
  /** The first one whose title is still known. */
  first: { title: string; at: Date } | null;
}

/** What the letter at the end of the written line is made of. */
export function journeyTotals(events: readonly JourneyEvent[]): JourneyTotals {
  const done = events.filter((e) => COMPLETIONS.has(e.reason)).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const named = done.find((e) => e.title);
  return { finished: done.length, first: named ? { title: named.title!, at: named.createdAt } : null };
}
