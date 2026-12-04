/**
 * Which quests the planner plans, and as what, once quests have steps.
 *
 * The planner plans leaves: a step carries real minutes, and planning its
 * parent as well would book the same work twice. Two things were lost that
 * way (SD2, QT8):
 *
 *   - A step knew nothing of the quest it belongs to. "Lab report, 4 h, due
 *     tonight, high priority" broken into four steps became four undated
 *     MED steps of 30 minutes, planned after anything that was dated.
 *     Now a step inherits the earliest deadline and the highest priority
 *     among itself and its ancestors, and a quest put off with "Not today"
 *     holds its steps back with it.
 *   - A quest's own length vanished the moment it got a step: a 3 h thesis
 *     with one 30 min step was planned as 30 minutes. Now a quest with steps
 *     is planned for the larger of its own length and its steps' total
 *     (the rule lib/questTree.ts uses for the rows on screen): the part no
 *     step has taken yet is planned as one more piece of the quest itself,
 *     under its own id and title.
 *
 * Pure: rows in, rows out.
 */

import type { PriorityTier } from './adapter.js';

export interface PlanTreeRow {
  id: string;
  parentQuestId: string | null;
  status: string;
  estimatedMinutes: number;
  deadline: Date | null;
  priorityTier?: PriorityTier | null;
}

/** A remainder shorter than this is rounding, not work: the steps cover the quest. */
export const MIN_REMAINDER_MIN = 5;

const RANK: Record<PriorityTier, number> = { LOW: 0, MED: 1, HIGH: 2 };
const tierOf = (row: PlanTreeRow): PriorityTier => row.priorityTier ?? 'MED';

/**
 * The open quests to plan, ready for questsToTasks.
 *
 * `open` are the member's open, plannable quests (not routines, not hour
 * logs). `others` are any further rows of the same trees (finished steps,
 * ancestors that are not in `open`): they count toward a parent's steps
 * total and pass on their deadline and priority, but are never planned.
 *
 * Leaves come back with the inherited deadline, priority and status. A quest
 * with steps comes back only when its own length is more than its steps'
 * total, as a piece of that difference. Every other field is the row's own.
 */
export function plannableQuests<T extends PlanTreeRow>(open: T[], others: PlanTreeRow[] = []): T[] {
  const byId = new Map<string, PlanTreeRow>();
  for (const r of others) byId.set(r.id, r);
  for (const r of open) byId.set(r.id, r);

  const childrenOf = new Map<string, PlanTreeRow[]>();
  for (const r of byId.values()) {
    if (!r.parentQuestId || !byId.has(r.parentQuestId)) continue;
    const list = childrenOf.get(r.parentQuestId) ?? [];
    list.push(r);
    childrenOf.set(r.parentQuestId, list);
  }

  // A quest's minutes: the larger of its own length and its steps' total.
  const rolled = new Map<string, number>();
  const rollup = (id: string, seen: Set<string>): number => {
    const known = rolled.get(id);
    if (known !== undefined) return known;
    const row = byId.get(id)!;
    if (seen.has(id)) return row.estimatedMinutes; // a cycle written by hand
    seen.add(id);
    const kids = childrenOf.get(id) ?? [];
    const steps = kids.reduce((m, k) => m + rollup(k.id, seen), 0);
    const total = kids.length ? Math.max(row.estimatedMinutes, steps) : row.estimatedMinutes;
    rolled.set(id, total);
    return total;
  };

  /** The ancestors of a row, nearest first, stopping at a cycle. */
  const ancestors = (row: PlanTreeRow): PlanTreeRow[] => {
    const out: PlanTreeRow[] = [];
    const seen = new Set<string>([row.id]);
    let cursor = row.parentQuestId;
    while (cursor && !seen.has(cursor)) {
      const up = byId.get(cursor);
      if (!up) break;
      out.push(up);
      seen.add(cursor);
      cursor = up.parentQuestId;
    }
    return out;
  };

  const out: T[] = [];
  for (const row of open) {
    const kids = childrenOf.get(row.id) ?? [];
    let minutes = row.estimatedMinutes;
    if (kids.length) {
      const steps = kids.reduce((m, k) => m + rollup(k.id, new Set()), 0);
      minutes = row.estimatedMinutes - steps;
      if (minutes < MIN_REMAINDER_MIN) continue;
    }

    const line = [row, ...ancestors(row)];
    const deadlines = line.map((r) => r.deadline).filter((d): d is Date => d instanceof Date && Number.isFinite(d.getTime()));
    const deadline = deadlines.length ? new Date(Math.min(...deadlines.map((d) => d.getTime()))) : null;
    const tier = line.map(tierOf).reduce((best, t) => (RANK[t] > RANK[best] ? t : best), tierOf(row));
    // Put off with "Not today": the steps wait with the quest.
    const putOff = row.status !== 'NOT_TODAY' && line.some((r) => r.status === 'NOT_TODAY');

    out.push({
      ...row,
      estimatedMinutes: minutes,
      deadline,
      priorityTier: tier,
      ...(putOff ? { status: 'NOT_TODAY' } : {}),
    });
  }
  return out;
}
