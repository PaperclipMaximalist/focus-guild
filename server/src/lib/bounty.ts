/**
 * The bounty board: once a day, the quests a member keeps walking round are
 * the ones worth the most.
 *
 * The board offers up to three open quests that have been put off, had their
 * deadline moved, gone late, or simply sat there. The member picks one, and
 * finishing it before their day ends pays a flat bonus on top of its own XP.
 *
 * What the rules protect:
 * - The bonus is flat. If it grew with every day a quest was avoided, waiting
 *   would be the winning move.
 * - One a day, chosen by the member, and free to swap until it is finished.
 *   Not finishing it costs nothing and is never mentioned: tomorrow there is a
 *   new board.
 * - Only things that can be done today: a quest with steps offers its next
 *   step, and one longer than BOUNTY_MAX_MIN is offered as a sitting. The big
 *   ones are what gets avoided most, and what they need is a start, so
 *   BOUNTY_SITTING_MIN focused minutes on it claim the bounty.
 *
 * Pure: the database side is journeyStore.ts.
 */

export const BOUNTY_TAKEN = 'bounty.taken';
/** Written when a sitting claimed the day's bounty. */
export const BOUNTY_SITTING = 'bounty.sitting';
export const BOUNTY_XP = 40;
export const BOUNTY_OFFERS = 3;
/** Finishing something longer than this is not a fair thing to ask of today: a sitting on it is. */
export const BOUNTY_MAX_MIN = 90;
export const BOUNTY_SITTING_MIN = 25;
/** An untouched quest starts to count as avoided after this many days. */
const STALE_DAYS = 3;
const MS_PER_DAY = 86_400_000;

export interface BountyQuest {
  id: string;
  title: string;
  status: string;
  parentQuestId: string | null;
  isRecurring: boolean;
  estimatedMinutes: number;
  deadline: Date | null;
  createdAt: Date;
}

export interface Avoidance {
  /** Times "Not today" was pressed. */
  putOff: number;
  /** Times its deadline was pushed back. */
  pushed: number;
}

export interface BountyOffer {
  id: string;
  title: string;
  /** What the bounty asks for: the whole quest, or the length of the sitting. */
  minutes: number;
  /** Too long for one day: `minutes` of focus on it claim the bounty, finished or not. */
  sitting: boolean;
  /** The quest this is a step of, if it is one. */
  parentTitle: string | null;
  /** Why it is on the board, as plain fact: "Put off 4 times". */
  why: string;
}

const NONE: Avoidance = { putOff: 0, pushed: 0 };
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

function facts(q: BountyQuest, a: Avoidance, now: number) {
  const age = Math.max(0, Math.floor((now - q.createdAt.getTime()) / MS_PER_DAY));
  const late = q.deadline && q.deadline.getTime() < now ? Math.max(1, Math.floor((now - q.deadline.getTime()) / MS_PER_DAY)) : 0;
  return { ...a, age, late };
}

function weigh(f: ReturnType<typeof facts>): number {
  if (f.putOff === 0 && f.pushed === 0 && f.late === 0 && f.age < STALE_DAYS) return 0;
  // Age and lateness are capped, so one ancient quest does not own the board forever.
  return f.putOff * 3 + f.pushed * 2 + Math.min(f.late, 14) / 3 + Math.min(f.age, 45) / 7;
}

/** The fact that says most about it. Never a scolding: what happened, not what should have. */
function whyOf(f: ReturnType<typeof facts>): string {
  if (f.putOff > 0) return `Put off ${times(f.putOff)}`;
  if (f.pushed > 0) return `Deadline moved ${times(f.pushed)}`;
  if (f.late > 0) return `${days(f.late)} past its deadline`;
  return `On your list for ${days(f.age)}`;
}

/** Today's board, most avoided first. The same input always gives the same board. */
export function bountyOffers(quests: readonly BountyQuest[], avoidance: ReadonlyMap<string, Avoidance>, now: number): BountyOffer[] {
  const open = quests.filter((q) => q.status === 'ACTIVE' || q.status === 'RESCUE');
  const childrenOf = new Map<string, BountyQuest[]>();
  for (const q of open) {
    if (!q.parentQuestId) continue;
    const list = childrenOf.get(q.parentQuestId) ?? [];
    list.push(q);
    childrenOf.set(q.parentQuestId, list);
  }
  for (const list of childrenOf.values()) list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  const offers: Array<BountyOffer & { weight: number; at: number }> = [];
  for (const root of open) {
    if (root.parentQuestId || root.isRecurring) continue;
    // A quest with steps is offered as its next step, however deep that is.
    let doable = root;
    for (let next = childrenOf.get(root.id)?.[0]; next; next = childrenOf.get(next.id)?.[0]) doable = next;
    // 0 minutes is an hour log, which has no finish line.
    if (doable.estimatedMinutes <= 0) continue;
    const own = avoidance.get(root.id) ?? NONE;
    const step = doable === root ? NONE : avoidance.get(doable.id) ?? NONE;
    const f = facts(root, { putOff: own.putOff + step.putOff, pushed: own.pushed + step.pushed }, now);
    const weight = weigh(f);
    if (weight === 0) continue;
    const sitting = doable.estimatedMinutes > BOUNTY_MAX_MIN;
    offers.push({
      id: doable.id,
      title: doable.title,
      minutes: sitting ? BOUNTY_SITTING_MIN : doable.estimatedMinutes,
      sitting,
      parentTitle: doable === root ? null : root.title,
      why: whyOf(f),
      weight,
      at: root.createdAt.getTime(),
    });
  }
  return offers
    .sort((a, b) => b.weight - a.weight || a.at - b.at || (a.id < b.id ? -1 : 1))
    .slice(0, BOUNTY_OFFERS)
    .map(({ weight: _w, at: _a, ...offer }) => offer);
}
