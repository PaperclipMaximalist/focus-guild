/**
 * The Plan page's decisions: busy rows, the status word, "Rest of", the
 * "Work until" choice, days off and "Fill the rest of today".
 */

import { describe, expect, it } from 'vitest';
import type { ScheduleBlock } from '../lib/api';
import { energyWord } from '../lib/names';
import {
  backOnText,
  blockTitle,
  busyRowsForDay,
  categoryLabel,
  dayProgress,
  deadlineMarks,
  fillChangedNothing,
  fillNotice,
  firstOnText,
  isMealRow,
  mealRowsForDay,
  rowMeta,
  workUntilFor,
  workdayEndText,
  workedLabel,
  blockLeftText,
  dayChipHours,
  missedCardText,
  tickLabel,
  onNowIds,
  nextWorkDay,
  planDayTabs,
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

describe('Fill the rest of today is honest (S3.2, X3.2)', () => {
  // 1:15 AM, working hours 9:00 to 18:00: the night is not free time.
  const night = new Date(2026, 11, 3, 1, 15).getTime();
  const quests = [{ id: 'q-a', status: 'ACTIVE' as const, deadline: null }];
  const available = { minutes: 9 * 60, until: at(18), from: at(9) };

  it('counts from the start of the working day, not from now in the night', () => {
    expect(spareToday([], available, night)).toBe(9 * 60);
    expect(spareToday([block('m', [10, 0], [11, 30], { type: 'calendar', source: 'busy', busyId: 'e', taskId: null })], available, night)).toBe(7 * 60 + 30);
    // No `from`: from now, as before.
    expect(spareToday([], { minutes: 6 * 60, until: at(18) }, NOW)).toBe(6 * 60);
  });

  it('uses the server’s summary: shown only when it can fill, with its open minutes', () => {
    const summary = { availableMin: 540, plannedMin: 225, openMin: 0, waitingMin: 0, canFill: false };
    expect(offerFill({ schedule: [], available, quests, now: night, summary })).toBeNull();
    expect(offerFill({ schedule: [], available, quests, now: night, summary: { ...summary, openMin: 95, waitingMin: 60, canFill: true } })).toEqual({ spare: 95 });
    expect(offerFill({ schedule: [], available, quests, now: night, summary: { ...summary, openMin: 95, canFill: true, dayOff: true } })).toBeNull();
  });

  it('with the server’s summary it follows canFill even while a quest won’t finish (W4.5); without one it stays hidden then', () => {
    const summary = { availableMin: 540, plannedMin: 0, openMin: 300, waitingMin: 120, canFill: true };
    expect(offerFill({ schedule: [], available, quests, now: night, summary, feasible: false })).toEqual({ spare: 300 });
    expect(offerFill({ schedule: [], available, quests, now: night, feasible: false })).toBeNull();
  });

  it('shows whenever canFill is true, from the free time when openMin is 0 (W4.5)', () => {
    // 6h 30m free, 4h planned, the energy cap holding today back.
    const summary = { availableMin: 390, busyMin: 0, plannedMin: 240, openMin: 0, waitingMin: 130, canFill: true };
    expect(offerFill({ schedule: [], available, quests, now: night, summary })).toEqual({ spare: 150 });
    expect(offerFill({ schedule: [], available, quests, now: night, summary: { ...summary, plannedMin: 390 } })).toBeNull();
  });

  it('after a Fill that brought nothing in, the card hides (X4.4)', () => {
    expect(fillChangedNothing(120, 120)).toBe(true);
    expect(fillChangedNothing(120, 123)).toBe(true);
    expect(fillChangedNothing(120, 150)).toBe(false);
  });

  it('says "keeps the rest for later days" only when work is still waiting', () => {
    expect(fillNotice(0, 345, 0)).toBe('Added 5h 45m of work to today.');
    expect(fillNotice(0, 345, 30)).toMatch(/keeps the rest for later days/);
    expect(fillNotice(60, 60, 0)).toBe('Nothing more to add today: every open quest already has its time.');
  });
});

describe('a missed block already re-planned, or put off', () => {
  it('reads Missed (quietly) when it got a new time, never Moved (S4.3); Later when put off', () => {
    const past = block('p', [9, 0], [10, 0]);
    expect(rowStatus(past, null, NOW, 'refit', null)).toEqual({ label: 'Missed', tone: 'dim' });
    expect(rowStatus(past, null, NOW, 'missed', null)).toEqual({ label: 'Missed', tone: 'warn' });
    expect(rowStatus(past, null, NOW, 'later', null)).toEqual({ label: 'Later', tone: 'dim' });
  });

  it('a worked block reads "Worked 14m" (S4.3, contract 2)', () => {
    const past = block('p', [9, 0], [10, 0], { workedMin: 14 });
    expect(rowStatus(past, null, NOW, 'worked', null)).toEqual({ label: 'Worked 14m', tone: 'ok' });
    expect(workedLabel(75)).toBe('Worked 1h 15m');
    expect(workedLabel(undefined)).toBe('Worked');
  });
});

describe('the header: % done (W4.3, N4.3)', () => {
  it('is doneMin / goalMin from the server, with goalMin as the hours', () => {
    expect(dayProgress({ doneMin: 60, goalMin: 240 }, 300)).toEqual({ hoursText: '4h of work today', pct: 25 });
  });

  it('a missed block is not done: nothing done reads 0%', () => {
    expect(dayProgress({ doneMin: 0, goalMin: 10 }, 10)).toEqual({ hoursText: '0.2h of work today', pct: 0 });
  });

  it('shows no percentage without the server’s numbers', () => {
    expect(dayProgress(null, 276)).toEqual({ hoursText: '4.6h of work today', pct: null });
    expect(dayProgress({ doneMin: 30 }, 276)).toEqual({ hoursText: '4.6h of work today', pct: null });
    expect(dayProgress({ doneMin: 0, goalMin: 0 }, 0)).toEqual({ hoursText: null, pct: null });
  });
});

describe('the Lunch row (W4.8)', () => {
  const days = [{ date: '2026-12-03', dayOff: false, meal: { start: at(12, 30), end: at(13, 0) } }];
  const work = [block('a', [11, 0], [12, 0]), block('b', [13, 0], [14, 0])];

  it('draws the meal the planner keeps free as a dim row', () => {
    const rows = mealRowsForDay(days, NOW, work);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ note: 'Lunch', durationMin: 30, start: at(12, 30), end: at(13, 0), taskId: null });
    expect(isMealRow(rows[0]!)).toBe(true);
    expect(isFixedTime(rows[0]!)).toBe(false);
  });

  it('none without a meal, on another day, on a day with no quest blocks, or under a busy time', () => {
    expect(mealRowsForDay([{ date: '2026-12-03', dayOff: false, meal: null }], NOW, work)).toEqual([]);
    expect(mealRowsForDay(undefined, NOW, work)).toEqual([]);
    expect(mealRowsForDay(days, NOW + 24 * 3_600_000, work)).toEqual([]);
    expect(mealRowsForDay(days, NOW, [])).toEqual([]);
    const lunchMeeting = block('m', [12, 0], [13, 0], { type: 'calendar', source: 'busy', busyId: 'e', taskId: null });
    expect(mealRowsForDay(days, NOW, [...work, lunchMeeting])).toEqual([]);
  });
});

describe('a row’s quiet line (S4.11, Deep work only when true)', () => {
  it('puts the deadline first, then the quest a step belongs to', () => {
    const m = rowMeta({ parentTitle: 'Chem lab report 2', category: 'deep_work', reason: 'Due today · this finishes it', isPast: false });
    expect(m.lead).toEqual(['Due today', 'Chem lab report 2']);
    expect(m.category).toBe('Deep work');
    expect(m.rest).toEqual(['this finishes it']);
  });

  it('never makes up "Deep work" for a quest with no kind', () => {
    expect(rowMeta({ category: null, reason: 'High priority', isPast: false })).toEqual({ lead: [], category: null, rest: ['High priority'] });
    expect(categoryLabel(undefined)).toBeNull();
    // The app's one set of category words (N5.4, contract 5).
    expect(categoryLabel('comms')).toBe('Messages');
    expect(categoryLabel('admin')).toBe('Admin');
    expect(categoryLabel('side_quest')).toBe('side quest');
  });

  it('leaves the reason out of a past block, and reads "2d late" as a deadline', () => {
    expect(rowMeta({ parentTitle: 'Essay', reason: 'Due today', isPast: true }).lead).toEqual(['Essay']);
    expect(rowMeta({ reason: 'Past deadline · 2d late', isPast: false }).lead).toEqual(['2d late']);
  });
});

describe('after hours: work until when (N4.2, N4.7)', () => {
  it('takes the planner’s suggestion for one of these quests first', () => {
    const issues = [
      { taskId: 'other', suggestions: [`work_until:${at(22, 0)}`] },
      { taskId: 'mine', suggestions: [`work_until:${at(23, 0)}`] },
    ];
    expect(workUntilFor({ issues, taskIds: ['mine'], needMin: 10, now: NOW })?.until).toBe(Date.parse(at(23, 0)));
    expect(workUntilFor({ issues, taskIds: ['none'], needMin: 10, now: NOW })?.until).toBe(Date.parse(at(22, 0)));
  });

  it('else long enough for the missed work, on the next quarter hour, never past today', () => {
    const c = workUntilFor({ issues: [], taskIds: ['x'], needMin: 10, now: new Date(2026, 11, 3, 18, 4).getTime() });
    expect(c?.until).toBe(new Date(2026, 11, 3, 18, 30).getTime());
    expect(c?.label).toMatch(/^Work until /);
    expect(workUntilFor({ issues: [], taskIds: ['x'], needMin: 90, now: new Date(2026, 11, 3, 23, 0).getTime() })).toBeNull();
    expect(workUntilFor({ issues: [], taskIds: [], needMin: 0, now: NOW })).toBeNull();
  });

  it('says when the working day ended', () => {
    expect(workdayEndText({ endHour: 18 }, null, NOW)).toMatch(/^(6:00\s?PM|18:00)$/);
    expect(workdayEndText(null, at(17, 30), NOW)).toMatch(/^(5:30\s?PM|17:30)$/);
    expect(workdayEndText(null, null, NOW)).toBeNull();
  });
});

describe('"First thing <day>" (W4.6)', () => {
  it('says where the block landed on that day', () => {
    const sun = new Date(2026, 11, 6).getTime();
    const plan = [
      block('x', [9, 0], [9, 30], { start: new Date(2026, 11, 6, 9).toISOString(), end: new Date(2026, 11, 6, 9, 30).toISOString(), taskId: 'cfo' }),
      block('y', [9, 30], [10, 0], { start: new Date(2026, 11, 6, 9, 30).toISOString(), end: new Date(2026, 11, 6, 10).toISOString(), taskId: 'other' }),
    ];
    expect(firstOnText(plan, { id: 'old', taskId: 'cfo' }, sun)).toMatch(/^First on Sunday (9:00\s?AM|09:00)$/);
    expect(firstOnText(plan, { id: 'gone', taskId: 'nope' }, sun)).toBeNull();
    // The planner kept the High quest first: it says so rather than "First on".
    expect(firstOnText(plan, { id: 'y', taskId: 'other' }, sun, (id) => (id === 'cfo' ? 'Send CFO the numbers' : undefined)))
      .toMatch(/^Sunday (9:30\s?AM|09:30), after Send CFO the numbers$/);
  });
});

describe('day tabs: the plan’s horizon (S3.6, W3.12)', () => {
  // Friday 4 December 2026.
  const fri = new Date(2026, 11, 4, 1, 0).getTime();
  const days = ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'].map((date, i) => ({ date, dayOff: i === 1 || i === 2 }));

  it('one tab for each day the plan holds, days off marked', () => {
    const tabs = planDayTabs({ days, schedule: [], workDays: [0, 1, 2, 3, 4, 5, 6], now: fri });
    expect(tabs).toHaveLength(7);
    expect(tabs[0]!.ts).toBe(new Date(2026, 11, 4).getTime());
    expect(tabs.map((t) => t.dayOff)).toEqual([false, true, true, false, false, false, false]);
  });

  it('without the server’s days: today to the last planned day, at least three', () => {
    expect(planDayTabs({ days: null, schedule: [], workDays: [1, 2, 3, 4, 5], now: fri }).map((t) => t.dayOff)).toEqual([false, true, true]);
    const later = [block('x', [9, 0], [10, 0], { start: new Date(2026, 11, 9, 9).toISOString(), end: new Date(2026, 11, 9, 10).toISOString() })];
    expect(planDayTabs({ days: undefined, schedule: later, workDays: [1, 2, 3, 4, 5], now: fri })).toHaveLength(6);
  });

  it('a quest put off on Friday is back Monday when the weekend is off; tomorrow otherwise', () => {
    expect(nextWorkDay(days, [0, 1, 2, 3, 4, 5, 6], fri)).toBe(new Date(2026, 11, 7).getTime());
    expect(backOnText(days, [0, 1, 2, 3, 4, 5, 6], fri)).toMatch(/^Monday$/);
    expect(backOnText(null, [1, 2, 3, 4, 5], fri)).toMatch(/^Monday$/);
    expect(backOnText(null, [0, 1, 2, 3, 4, 5, 6], fri)).toBe('tomorrow');
  });
});

describe('deadlines on the month calendar (S3.6)', () => {
  it('marks each day an open quest is due, with its title and time', () => {
    const marks = deadlineMarks([
      { title: 'Problem set 3', status: 'ACTIVE', deadline: new Date(2026, 11, 11, 17).toISOString() },
      { title: 'Lab', status: 'ACTIVE', deadline: new Date(2026, 11, 11, 9, 30).toISOString() },
      { title: 'Done one', status: 'COMPLETE', deadline: new Date(2026, 11, 12, 9).toISOString() },
      { title: 'No date', status: 'ACTIVE', deadline: null },
    ]);
    expect([...marks.keys()]).toEqual(['2026-12-11']);
    expect(marks.get('2026-12-11')![0]).toMatch(/^Problem set 3 due 5\s?PM$|^Problem set 3 due 17$/);
    expect(marks.get('2026-12-11')![1]).toMatch(/^Lab due (9:30\s?AM|09:30)$/);
  });
});

describe('the energy level from the check (W3.8)', () => {
  it('names the level the member chose', () => {
    expect(energyWord(2)).toBe('Low');
    expect(energyWord(5)).toBe('Peak');
    expect(energyWord(0)).toBeNull();
    expect(energyWord(undefined)).toBeNull();
  });
});

describe('the block that is on now (W5.7, N5.6, contract 2)', () => {
  const sec = (h: number, m: number, s: number) => new Date(2026, 11, 3, h, m, s).getTime();
  it('counts a block starting within the minute as on now, and never as Next', () => {
    const blocks = [block('a', [12, 1], [12, 30]), block('b', [12, 40], [13, 0])];
    const now = sec(12, 0, 30);
    const on = onNowIds(blocks, now, null);
    expect([...on]).toEqual(['a']);
    expect(rowStatus(blocks[0]!, null, now, null, null, on.has('a'))).toEqual({ label: 'Now', tone: 'now' });
    expect(nextBlockId(blocks, now, new Set(), on)).toBe('b');
    // Without the rule the same block would be "Next" (the old "NEXT · in 1m").
    expect(nextBlockId(blocks, now)).toBe('a');
  });

  it('a block a minute or more ahead is not on now; one ended is not either', () => {
    const blocks = [block('a', [11, 0], [12, 0]), block('b', [12, 1], [12, 30])];
    expect(onNowIds(blocks, NOW, null).size).toBe(0);
  });

  it('this device’s timer makes its quest’s first open block on now, only that one', () => {
    const blocks = [
      block('a', [12, 20], [12, 40], { taskId: 'q1' }),
      block('b', [14, 0], [14, 30], { taskId: 'q1' }),
      block('c', [12, 0], [12, 20], { type: 'break', taskId: null }),
    ];
    expect([...onNowIds(blocks, NOW, 'q1')]).toEqual(['a']);
    expect(onNowIds(blocks, NOW, 'other').size).toBe(0);
  });

  it('says the minutes left in Today’s words', () => {
    const b = block('a', [11, 30], [12, 25]);
    expect(blockLeftText(b, NOW)).toBe('25m left in this block');
    expect(blockLeftText(block('l', [11, 0], [13, 5]), NOW)).toBe('1h 5m left in this block');
    // Not begun yet (within the minute): its whole length.
    expect(blockLeftText(block('n', [12, 1], [12, 31]), NOW - 30_000)).toBe('30m left in this block');
  });
});

describe('the header while something due today is short (S5.4)', () => {
  it('shows no % done, and says how short instead', () => {
    expect(dayProgress({ doneMin: 490, goalMin: 505 }, 505, 240)).toEqual({ hoursText: '8.4h of work today · short 4h', pct: null });
    expect(dayProgress(null, 0, 90)).toEqual({ hoursText: 'No work planned today · short 1h 30m', pct: null });
  });
  it('keeps doneMin / goalMin when nothing due today is short', () => {
    expect(dayProgress({ doneMin: 60, goalMin: 240 }, 300, 0)).toEqual({ hoursText: '4h of work today', pct: 25 });
  });
});

describe('the day chips (decision 9)', () => {
  it('today says what is still ahead, with the word; other days the plain figure', () => {
    expect(dayChipHours(222, 156)).toBe('2.6h left');
    expect(dayChipHours(78, null)).toBe('1.3h');
    expect(dayChipHours(222, 0)).toBeNull();
    expect(dayChipHours(0, null)).toBeNull();
  });
});

describe('the missed card names the quests (W5.6)', () => {
  it('one quest, with its deadline when that has passed', () => {
    const due = new Date(2026, 11, 3, 11, 0).toISOString();
    const time = new Date(due).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    expect(missedCardText([{ title: 'Send Lee the form', deadline: due }], NOW)).toBe(`You missed Send Lee the form (due ${time}, now late).`);
    expect(missedCardText([{ title: 'Send Lee the form', deadline: at(17) }], NOW)).toBe('You missed Send Lee the form.');
    expect(missedCardText([{ title: 'Stretch' }], NOW)).toBe('You missed Stretch.');
  });
  it('two by name; more as "A, B and N more"', () => {
    expect(missedCardText([{ title: 'A' }, { title: 'B' }], NOW)).toBe('You missed A and B.');
    expect(missedCardText([{ title: 'A' }, { title: 'B' }, { title: 'C' }, { title: 'D' }], NOW)).toBe('You missed A, B and 2 more.');
    expect(missedCardText([], NOW)).toBe('');
  });
});

describe('a past row’s tick says which block it is (X5.4, decision 2)', () => {
  it('names a past Missed row and a worked row apart from the live block', () => {
    expect(tickLabel('Call the bank', { done: false, workedMin: null, past: true, status: 'Missed' })).toBe('Complete Call the bank (missed earlier)');
    expect(tickLabel('Fix invoice', { done: false, workedMin: 5, past: true, status: 'Worked 5m' })).toBe('Complete Fix invoice (worked earlier)');
    expect(tickLabel('Call the bank', { done: false, workedMin: null, past: false, status: 'Next' })).toBe('Complete Call the bank');
  });

  it('says done for a finished quest, past or not', () => {
    expect(tickLabel('Call the bank', { done: true, workedMin: null, past: true, status: 'Missed' })).toBe('Call the bank is done');
    expect(tickLabel('Call the bank', { done: true, workedMin: null, past: false, status: 'Done' })).toBe('Call the bank is done');
  });
});
