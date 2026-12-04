import { describe, expect, it } from 'vitest';
import type { Quest } from '../lib/api';
import { dayLabel, groupDoneByDay, groupQuests, matchesFilter, tagCounts } from './questGroups';

let n = 0;
const q = (over: Partial<Quest>): Quest => ({
  id: `q${(n += 1)}`,
  userId: 'u',
  title: `Quest ${n}`,
  estimatedMinutes: 30,
  mentalLoad: 5,
  impact: 5,
  deadline: null,
  status: 'ACTIVE',
  tags: [],
  completedAt: null,
  createdAt: '2026-11-01T10:00:00.000Z',
  ...over,
});

const PAST = '2020-01-01T12:00:00.000Z';
const FUTURE = '2099-01-01T12:00:00.000Z';
const none = { search: '', tags: new Set<string>(), sort: 'priority' as const };

describe('groupQuests', () => {
  // QT4 / SD7: a member with a routine, an overdue quest and a put-off one is not "0 active".
  const late = q({ title: 'Submit visa form', deadline: PAST, status: 'RESCUE' });
  const lateStillActive = q({ title: 'Math problem set 7', deadline: PAST, status: 'ACTIVE' });
  const active = q({ title: 'Lab report', deadline: FUTURE });
  const later = q({ title: 'Clean garage', status: 'NOT_TODAY' });
  const routine = q({ title: 'Daily journaling', isRecurring: true });
  const done = q({ title: 'Problem set 5', status: 'COMPLETE', completedAt: new Date().toISOString() });
  const doneStep = q({ title: 'A step', status: 'COMPLETE', completedAt: new Date().toISOString(), parentQuestId: done.id });
  const source = { quests: [late, lateStillActive, active, later], recurring: [routine], completed: [done, doneStep] };

  it('puts every open quest in exactly one group, and the counts add up', () => {
    const g = groupQuests(source, none);
    expect(g.late.map((x) => x.title).sort()).toEqual(['Math problem set 7', 'Submit visa form']);
    expect(g.active.map((x) => x.title)).toEqual(['Lab report']);
    expect(g.later.map((x) => x.title)).toEqual(['Clean garage']);
    expect(g.routines.map((x) => x.title)).toEqual(['Daily journaling']);
    expect(g.done.flatMap((d) => d.quests).map((x) => x.title)).toEqual(['Problem set 5']);
    expect(g.total).toEqual({ late: 2, active: 1, routines: 1, later: 1, done: 1, open: 5, all: 6 });
    expect(g.total.late + g.total.active + g.total.routines + g.total.later).toBe(g.total.open);
  });

  it('a put-off quest is under Later even when its deadline has passed', () => {
    const g = groupQuests({ quests: [q({ status: 'NOT_TODAY', deadline: PAST })], recurring: [], completed: [] }, none);
    expect(g.later).toHaveLength(1);
    expect(g.late).toHaveLength(0);
  });

  it('one search finds late, active, routine, later and done quests alike (NV1, SD6, SD7)', () => {
    const find = (search: string) => groupQuests(source, { ...none, search }).shown;
    expect(find('math').late).toBe(1);
    expect(find('garage').later).toBe(1);
    expect(find('journal').routines).toBe(1);
    expect(find('problem set 5').done).toBe(1);
    expect(find('nothing like this').all).toBe(0);
    // The totals do not move with the search.
    expect(groupQuests(source, { ...none, search: 'math' }).total.all).toBe(6);
  });

  it('lists the latest late quest first', () => {
    const older = q({ title: 'older', deadline: '2019-01-01T00:00:00.000Z' });
    const newer = q({ title: 'newer', deadline: '2021-01-01T00:00:00.000Z' });
    const g = groupQuests({ quests: [newer, older], recurring: [], completed: [] }, none);
    expect(g.late.map((x) => x.title)).toEqual(['older', 'newer']);
  });

  it('sorts Active by the chosen order', () => {
    const a = q({ title: 'b', priorityScore: 1 });
    const b = q({ title: 'a', priorityScore: 9 });
    expect(groupQuests({ quests: [a, b], recurring: [], completed: [] }, none).active.map((x) => x.title)).toEqual(['a', 'b']);
    expect(
      groupQuests({ quests: [b, a], recurring: [], completed: [] }, { ...none, sort: 'title' }).active.map((x) => x.title),
    ).toEqual(['a', 'b']);
  });
});

describe('matchesFilter', () => {
  it('matches title or tag, and needs every chosen tag', () => {
    const x = { title: 'Write report', tags: ['work', 'chem'] };
    expect(matchesFilter(x, 'report', new Set())).toBe(true);
    expect(matchesFilter(x, '#chem', new Set())).toBe(true);
    expect(matchesFilter(x, '', new Set(['work']))).toBe(true);
    expect(matchesFilter(x, '', new Set(['work', 'home']))).toBe(false);
  });
});

describe('groupDoneByDay', () => {
  const now = new Date(2026, 11, 3, 18, 0);
  it('groups by local day, newest first, with plain labels', () => {
    const days = groupDoneByDay(
      [
        q({ title: 'mon', completedAt: new Date(2026, 10, 30, 9).toISOString() }),
        q({ title: 'today-early', completedAt: new Date(2026, 11, 3, 8).toISOString() }),
        q({ title: 'yesterday', completedAt: new Date(2026, 11, 2, 22).toISOString() }),
        q({ title: 'today-late', completedAt: new Date(2026, 11, 3, 17).toISOString() }),
      ],
      now,
    );
    expect(days.map((d) => d.label)).toEqual(['Today', 'Yesterday', dayLabel(new Date(2026, 10, 30), now)]);
    expect(days[0]!.quests.map((x) => x.title)).toEqual(['today-late', 'today-early']);
  });
});

describe('tagCounts', () => {
  it('counts tags across every list', () => {
    expect(tagCounts([[q({ tags: ['a'] })], [q({ tags: ['a', 'b'] })]])).toEqual([
      ['a', 2],
      ['b', 1],
    ]);
  });
});
