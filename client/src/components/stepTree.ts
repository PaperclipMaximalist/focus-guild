/** Steps as the tree (GET /quests/:id/subquests) gives them, read as quests. */

import type { Quest, QuestNode } from '../lib/api';

/** A step from the tree, in the shape a quest's sheet reads. */
export function stepAsQuest(node: QuestNode): Quest {
  return {
    ...node,
    rolledUpMinutes: node.rollup.estimatedMinutes,
    subQuestTotal: node.rollup.total,
    subQuestDone: node.rollup.done,
  };
}

/** Finds a step anywhere in the tree. */
export function findStep(tree: QuestNode[], id: string): QuestNode | undefined {
  for (const n of tree) {
    if (n.id === id) return n;
    const below = findStep(n.subQuests, id);
    if (below) return below;
  }
  return undefined;
}
