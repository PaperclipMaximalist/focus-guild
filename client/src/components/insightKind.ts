/**
 * What kind of note a plan insight is, so the Plan page can give it the right
 * icon and link. The server sends notes as sentences (server
 * lib/scheduler/insights.ts) with the facts behind them alongside; the kind
 * is worked out from those facts first and the words second, so a change of
 * wording ("overdue" became "past their deadlines") cannot drop a link.
 */

import type { PlanInsights } from '../lib/api';

export type InsightKind = 'overdue' | 'backlog' | 'estimates' | 'other';

const OVERDUE_WORDS = /overdue|past (its|their) deadlines?/i;

export function insightKind(note: string, insights: Pick<PlanInsights, 'overdue'> | null | undefined): InsightKind {
  const overdue = insights?.overdue ?? [];
  if (OVERDUE_WORDS.test(note)) return 'overdue';
  // The overdue note names its quest or its count: match it by those facts.
  if (overdue.length === 1 && note.includes(`"${overdue[0]!.title}"`) && /deadline/i.test(note)) return 'overdue';
  if (overdue.length > 1 && note.startsWith(`${overdue.length} quests`) && /deadline/i.test(note)) return 'overdue';
  if (/weeks|no time this week/i.test(note)) return 'backlog';
  if (/estimates/i.test(note)) return 'estimates';
  return 'other';
}
