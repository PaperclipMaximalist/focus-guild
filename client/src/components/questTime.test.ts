import { describe, expect, it } from 'vitest';
import type { ScheduleBlock } from '../lib/api';
import { finishedLine, focusedMinutes, minutesLine, noTimePlanned, plannedWhen, rootOf, rowMinutesLine, treeIds, treeLogged, withStepMinutes, workLeft } from './questTime';

// Saturday 5 December 2026, 11:30 local.
const NOW = new Date(2026, 11, 5, 11, 30);
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).toISOString();
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

const block = (over: Partial<ScheduleBlock>): ScheduleBlock => ({
  id: Math.random().toString(36),
  start: at(5, 14, 15),
  end: at(5, 15, 0),
  durationMin: 45,
  type: 'work',
  taskId: 'q1',
  locked: false,
  note: null,
  ...over,
});

describe('minutesLine and workLeft (S4.7)', () => {
  it('shows only the length while nothing is logged', () => {
    expect(minutesLine({ planned: 240, focused: 0, left: 240 })).toBe('4h');
  });
  it('shows what was focused and what is left once time is logged', () => {
    const left = workLeft({ planned: 240, doneMin: 0, loggedOpen: 14 });
    expect(left).toBe(226);
    expect(minutesLine({ planned: 240, focused: 14, left })).toBe('14m focused · 3h 46m left');
  });
  it('never goes below nothing left', () => {
    expect(workLeft({ planned: 30, doneMin: 20, loggedOpen: 40 })).toBe(0);
    expect(minutesLine({ planned: 30, focused: 40, left: 0 })).toBe('40m focused');
  });
  it('a row counts the quest\'s own logged minutes', () => {
    expect(rowMinutesLine({ estimatedMinutes: 60, actualMinutes: 14 })).toBe('14m focused · 46m left');
    expect(rowMinutesLine({ estimatedMinutes: 60, rolledUpMinutes: 240, actualMinutes: null })).toBe('4h');
  });
});

describe('treeLogged / treeIds', () => {
  const tree = [
    { id: 'a', actualMinutes: 14, status: 'ACTIVE' as const, subQuests: [{ id: 'a1', actualMinutes: 5, status: 'COMPLETE' as const, subQuests: [] }] },
    { id: 'b', actualMinutes: null, status: 'ACTIVE' as const, subQuests: [] },
  ];
  it('sums minutes on every step, and on the open ones', () => {
    expect(treeLogged(tree)).toEqual({ all: 19, open: 14 });
  });
  it('lists every id at every tier', () => {
    expect(treeIds(tree)).toEqual(['a', 'a1', 'b']);
  });
});

describe('plannedWhen (W4.6)', () => {
  const ids = new Set(['q1', 's1']);
  it('says no time is planned when nothing is ahead', () => {
    expect(plannedWhen([block({ start: at(5, 9), end: at(5, 10) })], ids, NOW)).toEqual({ kind: 'none', text: 'No time planned', taskId: null });
  });
  it('names a block later today', () => {
    const r = plannedWhen([block({})], ids, NOW);
    expect(r.kind).toBe('today');
    expect(r.text).toBe(`Planned today ${clock(at(5, 14, 15))}`);
  });
  it('names the day of a block on another day, and finds a step\'s block', () => {
    const r = plannedWhen([block({ taskId: 's1', start: at(6, 11), end: at(6, 12) }), block({ taskId: 'other' })], ids, NOW);
    expect(r.kind).toBe('later');
    expect(r.taskId).toBe('s1');
    expect(r.text).toBe(`Planned tomorrow ${clock(at(6, 11))}`);
    const sun = plannedWhen([block({ start: at(8, 9), end: at(8, 10) })], ids, NOW);
    expect(sun.text).toMatch(/^Planned \S+ /);
    expect(sun.text).not.toContain('today');
  });
  it('says when a block is on now', () => {
    const r = plannedWhen([block({ start: at(5, 11), end: at(5, 12) })], ids, NOW);
    expect(r.kind).toBe('now');
    expect(r.text).toBe(`On now, until ${clock(at(5, 12))}`);
  });
  it('ignores breaks and busy times', () => {
    expect(plannedWhen([block({ type: 'break' }), block({ type: 'fixed' })], ids, NOW).kind).toBe('none');
  });
});

describe('noTimePlanned (S4.6)', () => {
  const quests = { s1: { parentQuestId: 'q1' }, ss1: { parentQuestId: 's1' } };
  it('is true when the quest does not fit and nothing is planned for it', () => {
    expect(noTimePlanned('q1', { schedule: [], issues: [{ taskId: 'q1' }], quests: {} }, NOW)).toBe(true);
  });
  it('is false when part of it is planned, or there is no issue', () => {
    expect(noTimePlanned('q1', { schedule: [block({})], issues: [{ taskId: 'q1' }], quests: {} }, NOW)).toBe(false);
    expect(noTimePlanned('q1', { schedule: [], issues: [], quests: {} }, NOW)).toBe(false);
    expect(noTimePlanned('q1', { schedule: [], issues: [{ taskId: 'q2' }], quests: {} }, NOW)).toBe(false);
  });
  it('counts a step of the quest', () => {
    expect(noTimePlanned('q1', { schedule: [], issues: [{ taskId: 'ss1' }], quests }, NOW)).toBe(true);
    expect(rootOf('ss1', quests)).toBe('q1');
  });
  it('a block that already ended does not count as planned', () => {
    expect(noTimePlanned('q1', { schedule: [block({ start: at(5, 9), end: at(5, 10) })], issues: [{ taskId: 'q1' }], quests: {} }, NOW)).toBe(true);
  });
});

describe('finishedLine (S4.4)', () => {
  it('says when it was finished and the time focused', () => {
    expect(finishedLine({ completedAt: at(5, 9, 6), actualMinutes: 150, estimatedMinutes: 180 }, NOW)).toBe(
      `Finished today ${clock(at(5, 9, 6))} · 2h 30m focused`,
    );
  });
  it('falls back to the estimate, said as such', () => {
    expect(finishedLine({ completedAt: at(4, 18), actualMinutes: null, estimatedMinutes: 45 }, NOW)).toBe(
      `Finished yesterday ${clock(at(4, 18))} · 45m estimated`,
    );
  });
});

describe('rows show the minutes focused on the quest and its steps (decision 4, contract 6)', () => {
  it('reads rolledUpActualMinutes when the server sends it', () => {
    // 10m on the quest itself, 35m on its steps.
    expect(rowMinutesLine({ estimatedMinutes: 30, rolledUpMinutes: 120, actualMinutes: 10, rolledUpActualMinutes: 45 })).toBe('45m focused · 1h 15m left');
    expect(focusedMinutes({ actualMinutes: 10, rolledUpActualMinutes: 45 })).toBe(45);
  });
  it('falls back to the quest’s own minutes from a server without the field', () => {
    expect(rowMinutesLine({ estimatedMinutes: 60, actualMinutes: 14 })).toBe('14m focused · 46m left');
    expect(focusedMinutes({ actualMinutes: null })).toBe(0);
  });
  it('a finished quest says the minutes of its steps too', () => {
    expect(finishedLine({ completedAt: at(5, 9, 6), actualMinutes: 0, rolledUpActualMinutes: 50, estimatedMinutes: 180 }, NOW)).toBe(
      `Finished today ${clock(at(5, 9, 6))} · 50m focused`,
    );
  });
  it('the finished quest’s sheet adds the minutes of the steps it has read (round 5B: /quests/completed has no rolled-up field)', () => {
    // The walk: Lab write-up, 20m of its own, 35m on its step; the sheet said "20m focused" over "55m focused" under Steps.
    const lab = { completedAt: at(5, 10, 3), actualMinutes: 20, estimatedMinutes: 30 };
    expect(finishedLine(withStepMinutes(lab, 35), NOW)).toBe(`Finished today ${clock(at(5, 10, 3))} · 55m focused`);
    // Steps not read yet: the quest as the server sent it.
    expect(withStepMinutes(lab, null)).toBe(lab);
    expect(withStepMinutes<{ actualMinutes: number | null; rolledUpActualMinutes?: number }>({ actualMinutes: null }, 15).rolledUpActualMinutes).toBe(15);
  });
});
