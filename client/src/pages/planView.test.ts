/**
 * The Plan page's decisions: busy rows, the status word, "Rest of", the
 * "Work until" choice, days off and "Fill the rest of today".
 */

import { describe, expect, it } from 'vitest';
import type { ScheduleBlock } from '../lib/api';
import {
  blockTitle,
  busyRowsForDay,
  fillNotice,
  isDayOff,
  isFixedTime,
  isRestOf,
  nextBlockId,
  offerFill,
  rowStatus,
  spareToday,
  workDaysOf,
  workUntilChoice,
} from './planView';

// Thursday 3 December 2026, 12:00 local.
const NOW = new Date(2026, 11, 3, 12, 0).getTime();
const at = (h: number, m = 0, dayOffset = 0) => new Date(2026, 11, 3 + dayOffset, h, m).toISOString();
const block = (id: string, from: [number, number], to: [number, number], extra: Partial<ScheduleBlock> = {}): ScheduleBlock => ({
  id,
  start: at(...from),
  end: at(...to),
  durationMin: (to[0] - from[0]) * 60 + (to[1] - from[1]),
  type: 'work',
  taskId: `q-${id}`,
  locked: false,
  note: null,
  ...extra,
});

describe('busy rows', () => {
  it('a busy block from the server is a fixed time; a quest block is not', () => {
    expect(isFixedTime(block('b', [10, 0], [11, 0], { type: 'calendar', source: 'busy', busyId: 'e1', taskId: null }))).toBe(true);
    expect(isFixedTime(block('c', [10, 0], [11, 0], { type: 'fixed', note: 'Calendar: Standup', taskId: null }))).toBe(true);
    expect(isFixedTime(block('w', [10, 0], [11, 0]))).toBe(false);
    expect(isFixedTime(block('r', [10, 0], [11, 0], { type: 'fixed', note: 'Daily: Stretch', taskId: null }))).toBe(false);
  });

  it('shows a busy entry the plan does not hold yet, once, at its own time', () => {
    const entries = [
      { id: 'e1', title: 'Lecture', startMin: 10 * 60, endMin: 11 * 60, days: [4] },
      { id: 'e2', title: 'Standup', startMin: 9 * 60, endMin: 9 * 60 + 15, date: '2026-12-03' },
      { id: 'e3', title: 'Gym', startMin: 18 * 60, endMin: 19 * 60, days: [1] },
    ];
    const schedule = [block('s1', [9, 0], [9, 15], { type: 'calendar', source: 'busy', busyId: 'e2', taskId: null })];
    const rows = busyRowsForDay(schedule, entries, NOW);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ busyId: 'e1', note: 'Lecture', type: 'calendar', start: at(10), end: at(11), durationMin: 60 });
  });
});

describe('the status word on a row', () => {
  const day = [block('a', [9, 0], [10, 0]), block('b', [11, 30], [12, 30]), block('c', [13, 0], [14, 0]), block('d', [15, 0], [16, 0])];

  it('Now, Next, Done and Missed', () => {
    const next = nextBlockId(day, NOW);
    expect(next).toBe('c');
    expect(rowStatus(day[0]!, null, NOW, 'done', next).label).toBe('Done');
    expect(rowStatus(day[0]!, null, NOW, 'missed', next).label).toBe('Missed');
    expect(rowStatus(day[1]!, null, NOW, null, next).label).toBe('Now');
    expect(rowStatus(day[2]!, null, NOW, null, next).label).toBe('Next');
    expect(rowStatus(day[3]!, null, NOW, null, next).label).toBe('On time');
  });

  it('a busy time says Busy, a routine Routine, and late beats Next', () => {
    expect(rowStatus(block('x', [14, 0], [15, 0], { type: 'calendar', source: 'busy', busyId: 'e', taskId: null }), null, NOW, null, null).label).toBe('Busy');
    expect(rowStatus(block('r', [14, 0], [15, 0], { type: 'fixed', note: 'Daily: Stretch', taskId: null }), null, NOW, null, null).label).toBe('Routine');
    expect(rowStatus(day[2]!, at(8), NOW, null, 'c').tone).toBe('late');
  });

  it('a quest already ticked is not called Next', () => {
    expect(nextBlockId(day, NOW, new Set(['q-c']))).toBe('d');
  });
});

describe('a quest with open steps', () => {
  it('is "Rest of" its title, and finishing the block does not finish it', () => {
    expect(blockTitle({ title: 'Essay', hasOpenSteps: true }, '—')).toBe('Rest of Essay');
    expect(isRestOf({ title: 'Essay', hasOpenSteps: true })).toBe(true);
    expect(blockTitle({ title: 'Essay' }, '—')).toBe('Essay');
    expect(blockTitle(null, 'Stretch')).toBe('Stretch');
  });
});

describe('"Work until"', () => {
  it('reads the planner’s suggestion and the minutes to set', () => {
    const c = workUntilChoice(['deadline:x', `work_until:${at(23, 59)}`], NOW);
    expect(c).toMatchObject({ minutes: 11 * 60 + 59 });
    expect(c!.label).toMatch(/^Work until (11:59\s?PM|23:59)$/i);
  });

  it('ignores a moment already past, or none', () => {
    expect(workUntilChoice([`work_until:${at(11)}`], NOW)).toBeNull();
    expect(workUntilChoice(['x'], NOW)).toBeNull();
    expect(workUntilChoice(undefined, NOW)).toBeNull();
  });
});

describe('days off', () => {
  it('defaults to every day; Thursday is off when it is not listed', () => {
    expect(workDaysOf(undefined)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(workDaysOf([5, 1, 1, 9])).toEqual([1, 5]);
    expect(workDaysOf([])).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(isDayOff(NOW, [1, 2, 3, 5])).toBe(true);
    expect(isDayOff(NOW, [4])).toBe(false);
  });
});

describe('Fill the rest of today', () => {
  const available = { minutes: 6 * 60, until: at(18) };
  const quests = [
    { id: 'q-a', status: 'ACTIVE' as const, deadline: null },
    { id: 'q-z', status: 'ACTIVE' as const, deadline: at(9, 0, 3) },
  ];

  it('offers it when today has spare time and an open quest is not planned today', () => {
    const schedule = [block('a', [12, 0], [13, 0])];
    expect(spareToday(schedule, available, NOW)).toBe(5 * 60);
    expect(offerFill({ schedule, available, quests, now: NOW })).toEqual({ spare: 300 });
  });

  it('does not when the time is used, or every open quest already has time today', () => {
    const full = [block('a', [12, 0], [17, 45])];
    expect(offerFill({ schedule: full, available, quests, now: NOW })).toBeNull();
    const both = [block('a', [12, 0], [13, 0]), block('z', [13, 0], [14, 0])];
    expect(offerFill({ schedule: both, available, quests, now: NOW })).toBeNull();
    expect(offerFill({ schedule: [], available: null, quests, now: NOW })).toBeNull();
  });

  it('says what the planner did', () => {
    expect(fillNotice(60, 180, 0)).toBe('Added 2h of work to today.');
    expect(fillNotice(60, 90, 120)).toMatch(/^Added 30m of work to today\. The planner keeps the rest/);
    expect(fillNotice(60, 60, 300)).toMatch(/^The planner kept today as it was/);
  });
});
