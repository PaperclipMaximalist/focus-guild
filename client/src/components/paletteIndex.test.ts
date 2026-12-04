import { describe, expect, it } from 'vitest';
import type { HourLog, Quest, QuestNode } from '../lib/api';
import { hourLogEntries, openSteps, parentsWithOpenSteps, stepDetail } from './paletteIndex';
import { search } from './paletteSearch';

const quest = (over: Partial<Quest>): Quest => ({
  id: 'q', userId: 'u', title: 'Q', estimatedMinutes: 30, mentalLoad: 3, impact: 3, deadline: null,
  status: 'ACTIVE', tags: [], completedAt: null, createdAt: '2026-12-01T00:00:00Z', ...over,
});
const node = (over: Partial<QuestNode>): QuestNode => ({
  ...quest(over),
  subQuests: [],
  rollup: { total: 0, done: 0, childCount: 0, estimatedMinutes: 30, doneMinutes: 0, depth: 2, canNest: true },
  ...over,
});

describe('palette index', () => {
  it('reads steps only for open parents that still have open steps', () => {
    const list = [
      quest({ id: 'a', subQuestTotal: 4, subQuestDone: 1 }),
      quest({ id: 'b', subQuestTotal: 2, subQuestDone: 2 }),
      quest({ id: 'c' }),
      quest({ id: 'd', subQuestTotal: 2, subQuestDone: 0, status: 'COMPLETE' }),
      quest({ id: 'e', subQuestTotal: 1, subQuestDone: 0, status: 'NOT_TODAY' }),
    ];
    expect(parentsWithOpenSteps(list).map((q) => q.id)).toEqual(['a', 'e']);
    expect(parentsWithOpenSteps(list, 1).map((q) => q.id)).toEqual(['a']);
  });

  it('lists open steps at any depth, skipping finished ones, labelled by their parent', () => {
    const parent = quest({ id: 'p', title: 'Chem lab report' });
    const tree = [
      node({ id: 's1', title: 'Write methods', status: 'COMPLETE' }),
      node({ id: 's2', title: 'Analyse results', subQuests: [node({ id: 's2a', title: 'Proofread tables' })] }),
    ];
    const steps = openSteps(parent, tree);
    expect(steps.map((s) => s.step.id)).toEqual(['s2', 's2a']);
    expect(stepDetail(steps[0]!.parent)).toBe('Step of Chem lab report');
  });

  it('a step is found by its title', () => {
    const steps = openSteps(quest({ title: 'Chem' }), [node({ id: 's', title: 'Analyse results' })]);
    const found = search('analyse', steps.map((s) => ({ label: s.step.title, id: s.step.id })));
    expect(found.map((f) => f.id)).toEqual(['s']);
  });

  it('hour logs already in the quest list are not listed twice', () => {
    const logs = [
      { ...quest({ id: 'h1', title: 'Piano practice', estimatedMinutes: 0 }), loggedMinutes: 0, todayMinutes: 0, weekMinutes: 0, lastLoggedAt: null },
      { ...quest({ id: 'h2', title: 'Japanese self-study', estimatedMinutes: 0 }), loggedMinutes: 0, todayMinutes: 0, weekMinutes: 0, lastLoggedAt: null },
    ] as HourLog[];
    expect(hourLogEntries(logs, new Set(['h1'])).map((l) => l.id)).toEqual(['h2']);
    expect(search('self-study', logs.map((l) => ({ label: l.title }))).length).toBe(1);
  });
});
