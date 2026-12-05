import { describe, expect, it } from 'vitest';
import type { Quest } from '../lib/api';
import {
  dayLabel,
  doneMinutesLabel,
  groupDoneByDay,
  groupQuests,
  matchesFilter,
  questsCountLine,
  routineCountLabel,
  routineDay,
  routineNextText,
  tagCounts,
} from './questGroups';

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

describe('By priority (W3.2)', () => {
  it('puts High first, then the nearest deadline, then the score', () => {
    const report = q({ title: 'expense report', deadline: '2099-01-08T12:00:00.000Z', priorityScore: 8 });
    const cfo = q({ title: 'send CFO the numbers', priorityTier: 'HIGH', priorityScore: 2 });
    const acme = q({ title: 'fix Acme invoice', priorityTier: 'HIGH', deadline: '2099-01-05T12:00:00.000Z', priorityScore: 1 });
    const jordan = q({ title: 'reply to Jordan', priorityScore: 9 });
    const low = q({ title: 'tidy desk', priorityTier: 'LOW', deadline: '2099-01-02T12:00:00.000Z', priorityScore: 10 });
    const g = groupQuests({ quests: [report, cfo, acme, jordan, low], recurring: [], completed: [] }, none);
    expect(g.active.map((x) => x.title)).toEqual(['fix Acme invoice', 'send CFO the numbers', 'expense report', 'reply to Jordan', 'tidy desk']);
  });
});

describe('questsCountLine (W3.9, round 4)', () => {
  it('counts every open quest, then names the parts', () => {
    expect(questsCountLine({ late: 0, active: 9, routines: 1, later: 2, done: 1, open: 12, all: 13 })).toBe(
      '11 open · 2 later · 1 routine · 1 done',
    );
    expect(questsCountLine({ late: 2, active: 1, routines: 3, later: 0, done: 0, open: 6, all: 6 })).toBe(
      '3 open · 2 late · 3 routines',
    );
  });
  it('says when nothing is open', () => {
    expect(questsCountLine({ late: 0, active: 0, routines: 0, later: 0, done: 4, open: 0, all: 4 })).toBe('Nothing open · 4 done');
  });
});

describe('put-off routines (round 2 leftover)', () => {
  it('sit under Later with Bring back, not under Routines', () => {
    const gym = q({ title: 'gym', isRecurring: true, status: 'NOT_TODAY' });
    const walk = q({ title: 'walk', isRecurring: true });
    const g = groupQuests({ quests: [], recurring: [gym, walk], completed: [] }, none);
    expect(g.routines.map((x) => x.title)).toEqual(['walk']);
    expect(g.later.map((x) => [x.title, x.isRecurring])).toEqual([['gym', true]]);
    expect(g.total.open).toBe(2);
  });
});

describe('doneMinutesLabel (S3.5)', () => {
  it('shows the time focused when known, else the estimate, said as such', () => {
    expect(doneMinutesLabel({ actualMinutes: 40, estimatedMinutes: 45 })).toBe('40m focused');
    expect(doneMinutesLabel({ actualMinutes: null, estimatedMinutes: 45 })).toBe('45m estimated');
    expect(doneMinutesLabel({ actualMinutes: 0, estimatedMinutes: 90, rolledUpMinutes: 120 })).toBe('2h estimated');
    expect(doneMinutesLabel({ actualMinutes: 0, estimatedMinutes: 0 })).toBeNull();
  });
});

describe('Routines on Today (W3.10 / N3.14)', () => {
  // 2026-12-04 is a Friday.
  const FRI = '2026-12-04';
  const monThu = { kind: 'weekly' as const, days: [1, 4] };

  it('a Mon/Thu routine on a Friday: none due today, and Mon is not said twice', () => {
    const gym = q({ title: 'gym', isRecurring: true, repeat: monThu });
    const day = routineDay([gym], FRI);
    expect(day.later.map((x) => x.title)).toEqual(['gym']);
    expect(routineCountLabel(day)).toBe('None due today');
    expect(routineNextText(monThu, FRI)).toBe('Next: Mon');
  });

  it('names the rule when the next day is not in it', () => {
    expect(routineNextText({ kind: 'weekly', days: [6, 0] }, FRI)).toBe('Next: Tomorrow (Weekends)');
    expect(routineNextText({ kind: 'interval', every: 3, from: '2026-12-03' }, FRI)).toBe('Next: Sun (Every 3 days)');
  });

  it('leaves a put-off routine out of the due count', () => {
    const a = q({ title: 'stretch', isRecurring: true, doneToday: true });
    const b = q({ title: 'journal', isRecurring: true, status: 'NOT_TODAY' });
    const c = q({ title: 'read', isRecurring: true });
    const day = routineDay([a, b, c], FRI);
    expect(day.putOff.map((x) => x.title)).toEqual(['journal']);
    expect(routineCountLabel(day)).toBe('1 of 2 done');
  });
});
