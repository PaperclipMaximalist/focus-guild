import { describe, expect, it } from 'vitest';
import type { QuestNode } from '../lib/api';
import { findStep, stepAsQuest } from './stepTree';

const node = (id: string, subQuests: QuestNode[] = [], minutes = 30): QuestNode =>
  ({
    id,
    userId: 'u',
    title: id,
    estimatedMinutes: minutes,
    mentalLoad: 5,
    impact: 5,
    deadline: null,
    status: 'ACTIVE',
    tags: [],
    completedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    subQuests,
    rollup: {
      total: subQuests.length,
      done: 0,
      childCount: subQuests.length,
      estimatedMinutes: subQuests.length ? subQuests.reduce((s, k) => s + k.estimatedMinutes, 0) : minutes,
      doneMinutes: 0,
      depth: 2,
      canNest: true,
    },
  }) as QuestNode;

describe('stepTree', () => {
  const tree = [node('a', [node('a1', [], 20), node('a2', [], 40)]), node('b')];

  it('finds a step at any tier', () => {
    expect(findStep(tree, 'a2')?.title).toBe('a2');
    expect(findStep(tree, 'b')?.title).toBe('b');
    expect(findStep(tree, 'zz')).toBeUndefined();
  });

  it("reads a step as a quest with its steps' totals, for the sheet", () => {
    const q = stepAsQuest(findStep(tree, 'a')!);
    expect(q.rolledUpMinutes).toBe(60);
    expect(q.subQuestTotal).toBe(2);
    expect(q.subQuestDone).toBe(0);
  });
});
