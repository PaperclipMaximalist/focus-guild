/**
 * The extra things the command palette can find besides top-level quests,
 * worked out without React so it is tested (paletteIndex.test.ts):
 *
 *   - open steps of the member's quests, each labelled "Step of <parent>";
 *   - hour logs, labelled "Hour log".
 *
 * GET /quests lists top-level quests only, so steps come from each parent's
 * sub-quest tree (GET /quests/:id/subquests), read when the palette opens.
 */

import type { HourLog, Quest, QuestNode } from '../lib/api';

export interface StepEntry {
  step: QuestNode;
  parent: Quest;
}

/** Parents worth reading steps for: open, top level, with at least one open step. At most `limit`. */
export function parentsWithOpenSteps(quests: readonly Quest[], limit = 40): Quest[] {
  return quests
    .filter((q) => q.status !== 'COMPLETE' && !q.parentQuestId && (q.subQuestTotal ?? 0) > (q.subQuestDone ?? 0))
    .slice(0, limit);
}

/** Every open step under a parent, at any depth, in list order. */
export function openSteps(parent: Quest, tree: readonly QuestNode[]): StepEntry[] {
  const out: StepEntry[] = [];
  const walk = (nodes: readonly QuestNode[]) => {
    for (const n of nodes) {
      if (n.status !== 'COMPLETE') out.push({ step: n, parent });
      if (n.subQuests?.length) walk(n.subQuests);
    }
  };
  walk(tree);
  return out;
}

export const stepDetail = (parent: Pick<Quest, 'title'>): string => `Step of ${parent.title}`;
export const HOUR_LOG_DETAIL = 'Hour log';

/** Hour logs the palette lists, without any already listed as quests. */
export function hourLogEntries(logs: readonly HourLog[], alreadyListed: ReadonlySet<string>): HourLog[] {
  return logs.filter((l) => !alreadyListed.has(l.id));
}
