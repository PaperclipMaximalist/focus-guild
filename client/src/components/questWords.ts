/**
 * Plain words for a quest's numbers, for the quest sheet (QuestDetail).
 *
 *   - Priority is what the member chose (Low, Normal, High), never the
 *     planner's score ("2.6") they never set.
 *   - Mental load is low, medium or high, from the 1 to 10 the editor stores.
 *   - "Back tomorrow" names the next work day when tomorrow is a day off.
 *
 * Pure; tested in questWords.test.ts.
 */

import type { Quest } from '../lib/api';

/** "High priority", "Normal priority", "Low priority". */
export function priorityWords(q: Pick<Quest, 'priorityTier'>): string {
  return q.priorityTier === 'HIGH' ? 'High priority' : q.priorityTier === 'LOW' ? 'Low priority' : 'Normal priority';
}

/** "low", "medium" or "high", from the 1 to 10 mental load. */
export function loadWord(mentalLoad: number | null | undefined): string {
  const n = mentalLoad ?? 5;
  return n <= 3 ? 'low' : n >= 7 ? 'high' : 'medium';
}

/** "High priority · Load: medium". */
export function questFacts(q: Pick<Quest, 'priorityTier' | 'mentalLoad'>): string {
  return `${priorityWords(q)} · Load: ${loadWord(q.mentalLoad)}`;
}

const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * When a quest put off today comes back: "tomorrow" when tomorrow is a work
 * day (or the plan has not said), else the next work day's name ("Monday").
 * `days` is the plan's horizon (useScheduleStore `days`).
 */
export function backDay(days: ReadonlyArray<{ date: string; dayOff: boolean }> | null | undefined, now: Date = new Date()): string {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const off = new Set((days ?? []).filter((d) => d.dayOff).map((d) => d.date));
  if (!off.has(dayKey(tomorrow))) return 'tomorrow';
  for (let i = 2; i <= 14; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (!off.has(dayKey(d))) {
      // Within the week the weekday is enough; further out, the date too.
      return d.toLocaleDateString(undefined, i < 7 ? { weekday: 'long' } : { weekday: 'long', month: 'short', day: 'numeric' });
    }
  }
  return 'tomorrow';
}
