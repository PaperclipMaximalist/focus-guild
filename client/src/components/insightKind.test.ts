import { describe, expect, it } from 'vitest';
import { insightKind } from './insightKind';

const overdue = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `q${i}`, title: `Quest ${i}`, daysOverdue: 1 }));

describe('insightKind (NV8): the overdue note links to Late quests whatever its wording', () => {
  it('knows "past their deadline" in the singular, with any page name in it', () => {
    const note = '3 quests are past their deadline and are not in the plan. Give them new dates in Late quests.';
    expect(insightKind(note, { overdue: overdue(3) })).toBe('overdue');
  });

  it('knows the server’s "past their deadlines" note', () => {
    const note = '4 quests are past their deadlines and aren\'t in the plan. Give them new dates in Stragglers.';
    expect(insightKind(note, { overdue: overdue(4) })).toBe('overdue');
  });

  it('knows the one-quest wording', () => {
    const note = '"Quest 0" is past its deadline and isn\'t in the plan. Give it a new date in Stragglers.';
    expect(insightKind(note, { overdue: overdue(1) })).toBe('overdue');
  });

  it('still knows the old "overdue" wording, and leaves other notes alone', () => {
    expect(insightKind('2 quests are overdue.', { overdue: overdue(2) })).toBe('overdue');
    expect(insightKind('Your estimates run 20% short.', { overdue: [] })).toBe('estimates');
    expect(insightKind('At this pace the backlog takes 3 weeks.', null)).toBe('backlog');
    expect(insightKind('Routines take most of your hours.', { overdue: [] })).toBe('other');
  });
});
