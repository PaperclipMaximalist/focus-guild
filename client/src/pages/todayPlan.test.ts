import { describe, expect, it } from 'vitest';
import type { AvailableTime, Quest, ScheduleBlock } from '../lib/api';
import {
  deadlineTomorrow,
  dueNoTimeTitle,
  dueTodayNoTime,
  finishedToday,
  missedQuests,
  missedSentence,
  noTimeLeftToday,
  routineNoTimeText,
  startedWithoutYou,
  startMinutes,
  takenOut,
  takenOutText,
  workLeftMin,
  workUntilFor,
  workUntilSuggested,
  minutesLeftToday,
  missedStops,
  nextToOffer,
  planOrder,
  spellMinutes,
  todayCountLine,
  todayLists,
  topQuestId,
} from './todayPlan';

const NOW = new Date(2026, 11, 3, 10, 0).getTime();
const at = (h: number, m = 0, dayOffset = 0) => new Date(2026, 11, 3 + dayOffset, h, m).toISOString();

const q = (id: string, extra: Partial<Quest> = {}) =>
  ({ id, title: `Quest ${id}`, status: 'ACTIVE', deadline: null, estimatedMinutes: 30, ...extra }) as Quest;

const block = (taskId: string, start: string, end: string, extra: Partial<ScheduleBlock> = {}): ScheduleBlock => ({
  id: `b-${taskId}-${start}`,
  start,
  end,
  durationMin: Math.round((Date.parse(end) - Date.parse(start)) / 60_000),
  type: 'work',
  taskId,
  locked: false,
  note: null,
  ...extra,
});

describe('todayLists', () => {
  it('puts late quests first (most overdue at the top), leaves put-off ones out of today, and keeps both', () => {
    const quests = [
      q('a'),
      q('late1', { deadline: at(9) }),
      q('off', { status: 'NOT_TODAY' }),
      q('late2', { deadline: at(9, 0, -2), status: 'RESCUE' }),
      q('b', { deadline: at(17) }),
    ];
    const lists = todayLists(quests, [], {}, NOW);
    expect(lists.late.map((x) => x.id)).toEqual(['late2', 'late1']);
    // With no plan, the one with a deadline comes before the one without (W3.2).
    expect(lists.today.map((x) => x.id)).toEqual(['b', 'a']);
    expect(lists.putOff.map((x) => x.id)).toEqual(['off']);
  });

  it('treats a stored RESCUE with a future deadline as an ordinary quest', () => {
    const lists = todayLists([q('r', { status: 'RESCUE', deadline: at(18) })], [], {}, NOW);
    expect(lists.late).toEqual([]);
    expect(lists.today.map((x) => x.id)).toEqual(['r']);
  });

  it('a put-off quest past its deadline stays put off, not late', () => {
    const lists = todayLists([q('x', { status: 'NOT_TODAY', deadline: at(8) })], [], {}, NOW);
    expect(lists.late).toEqual([]);
    expect(lists.putOff.map((x) => x.id)).toEqual(['x']);
  });
});

describe('planOrder', () => {
  it('orders quests by their next stop in the plan, unplanned ones after in list order', () => {
    const quests = [q('essay'), q('chem'), q('loose1'), q('email'), q('loose2')];
    const schedule = [
      block('email', at(14), at(14, 30)),
      block('chem', at(10, 30), at(11)),
      block('essay', at(15), at(16)),
      block('essay', at(8), at(9)), // already over: does not count
    ];
    expect(planOrder(quests, schedule, {}, NOW).map((x) => x.id)).toEqual(['chem', 'email', 'essay', 'loose1', 'loose2']);
  });

  it('before there is a plan, High comes first, then the nearest deadline (W3.2)', () => {
    const quests = [
      q('report', { deadline: at(9, 0, 7) }),
      q('jordan'),
      q('cfo', { priorityTier: 'HIGH' }),
      q('plumber', { deadline: at(17, 0, 1) }),
      q('acme', { priorityTier: 'HIGH', deadline: at(12, 0, 2) }),
      q('someday', { priorityTier: 'LOW', deadline: at(9) }),
    ];
    expect(planOrder(quests, [], {}, NOW).map((x) => x.id)).toEqual(['acme', 'cfo', 'plumber', 'report', 'jordan', 'someday']);
  });

  it('planned quests keep the plan’s order; unplanned ones after, High first', () => {
    const quests = [q('memo'), q('reply', { priorityTier: 'HIGH' }), q('planned')];
    expect(planOrder(quests, [block('planned', at(11), at(12))], {}, NOW).map((x) => x.id)).toEqual(['planned', 'reply', 'memo']);
  });

  it('a step in the plan places its main quest', () => {
    const blockQuests = { s2: q('s2', { parentQuestId: 's1' }), s1: q('s1', { parentQuestId: 'main' }) };
    const order = planOrder([q('other'), q('main')], [block('s2', at(11), at(12))], blockQuests, NOW);
    expect(order.map((x) => x.id)).toEqual(['main', 'other']);
  });
});

describe('topQuestId', () => {
  it('stops on a loop rather than spinning', () => {
    const blockQuests = { a: q('a', { parentQuestId: 'b' }), b: q('b', { parentQuestId: 'a' }) };
    expect(['a', 'b']).toContain(topQuestId('a', blockQuests));
  });
});

describe('missedStops (the Plan page rule, W3.7)', () => {
  const blockQuests = { deck: q('deck'), cfo: q('cfo'), vendor: q('vendor'), gone: undefined, done: q('done', { status: 'COMPLETE' }) };
  const schedule = [
    block('cfo', at(9, 7), at(9, 13)),
    block('deck', at(9, 13), at(9, 37)),
    block('done', at(9, 37), at(9, 50)),
    block('vendor', at(9, 50), at(9, 55)),
    block('vendor', at(10, 30), at(11)), // still ahead: vendor already has a new time
    block('deck', at(16, 0, -1), at(17, 0, -1)), // yesterday
  ];

  it('counts today’s ended blocks whose quest is still open, not done, and not planned again', () => {
    expect(missedStops(schedule, blockQuests, new Set(['cfo']), NOW)).toEqual({ count: 1, minutes: 24 });
  });

  it('a quest with a block still ahead has been fitted back in already', () => {
    const r = missedStops(schedule, blockQuests, new Set(['cfo', 'deck']), NOW);
    expect(r).toEqual({ count: 0, minutes: 0 });
  });

  it('agrees with the Plan page on the same plan', async () => {
    const { missedStops: planRule } = await import('../store/routePlan');
    const lookup = { ...blockQuests, cfo: q('cfo', { status: 'COMPLETE' }) };
    const plan = planRule(schedule, lookup, NOW);
    expect(missedStops(schedule, blockQuests, new Set(['cfo']), NOW)).toEqual({ count: plan.count, minutes: plan.minutes });
  });

  it('a block the timer was started on is not missed', () => {
    const started = schedule[1]!.id;
    expect(missedStops(schedule, blockQuests, new Set(['cfo']), NOW, { startedBlockId: started }).count).toBe(0);
  });

  it('reads put off and finished from the open list, which is newer than the plan’s copy', () => {
    const openQuests = [q('deck', { status: 'NOT_TODAY' })];
    expect(missedStops(schedule, blockQuests, new Set(['cfo']), NOW, { openQuests }).count).toBe(0);
  });

  it('ignores breaks and fixed blocks', () => {
    const r = missedStops([block('deck', at(9), at(9, 30), { type: 'break' })], blockQuests, new Set(), NOW);
    expect(r.count).toBe(0);
  });
});

describe('todayCountLine (the director\'s round 3 note: the heading counts Tock\'s quests)', () => {
  it('reads "<N> for today · <L> late · <D> done", N being Tock\'s set (late ones included)', () => {
    expect(todayCountLine({ forToday: 6, late: 1, doneToday: 2, open: 8 })).toBe('6 for today · 1 late · 2 done');
  });
  it('leaves out the parts that are zero', () => {
    expect(todayCountLine({ forToday: 2, late: 0, doneToday: 0, open: 6 })).toBe('2 for today');
    expect(todayCountLine({ forToday: 1, late: 1, doneToday: 0, open: 1 })).toBe('1 for today · 1 late');
  });
  it('says plainly when nothing is for today', () => {
    expect(todayCountLine({ forToday: 0, late: 0, doneToday: 0, open: 3 })).toBe('Nothing left for today');
    expect(todayCountLine({ forToday: 0, late: 0, doneToday: 2, open: 0 })).toBe('Nothing left for today · 2 done');
    expect(todayCountLine({ forToday: 0, late: 0, doneToday: 0, open: 0 })).toBe('Nothing on the list yet');
  });
});

describe('minutesLeftToday', () => {
  it('reads the end of today against the clock', () => {
    const available: AvailableTime = { minutes: 600, until: at(13, 45), set: false };
    expect(minutesLeftToday(available, NOW)).toBe(225);
    expect(spellMinutes(225)).toBe('3h 45m');
  });
  it('never goes below zero, and is zero before the plan has loaded', () => {
    expect(minutesLeftToday({ minutes: 30, until: at(9), set: false }, NOW)).toBe(0);
    expect(minutesLeftToday(null, NOW)).toBe(0);
    expect(minutesLeftToday({ minutes: 45, until: null, set: true }, NOW)).toBe(45);
  });
});

describe('nextToOffer', () => {
  const lists = { late: [q('late')], today: [q('email'), q('read')], putOff: [q('off', { status: 'NOT_TODAY' })] };
  it('offers the plan’s next stop when it is still open', () => {
    expect(nextToOffer(lists, 'read', {})?.id).toBe('read');
  });
  it('offers a planned step as itself', () => {
    const blockQuests = { st: q('st', { parentQuestId: 'email' }) };
    expect(nextToOffer(lists, 'st', blockQuests)?.id).toBe('st');
  });
  it('otherwise the first late quest, and never a put-off one', () => {
    expect(nextToOffer(lists, 'off', {})?.id).toBe('late');
    expect(nextToOffer({ late: [], today: [], putOff: lists.putOff }, null, {})).toBeNull();
  });
});

describe('finishedToday (the completed list’s Not done)', () => {
  const now = new Date(2026, 11, 3, 21, 30).getTime();
  it('is true for anything finished earlier the same day, not only the last minutes', () => {
    expect(finishedToday(new Date(2026, 11, 3, 0, 5).toISOString(), now)).toBe(true);
    expect(finishedToday(new Date(2026, 11, 3, 21, 29).toISOString(), now)).toBe(true);
  });
  it('is false for yesterday, or a row with no time', () => {
    expect(finishedToday(new Date(2026, 11, 2, 23, 59).toISOString(), now)).toBe(false);
    expect(finishedToday(null, now)).toBe(false);
  });
});

describe('startMinutes (S4.2 / W4.4: Start runs to the block\'s end)', () => {
  // 12:28 to 12:59, read at 12:41: 18 minutes left.
  const b = block('data', at(12, 28), at(12, 59));
  const t = new Date(2026, 11, 3, 12, 41).getTime();
  it('once the block has begun, runs until its end, not its whole length', () => {
    expect(startMinutes(b, q('data', { estimatedMinutes: 120 }), t)).toBe(18);
  });
  it('never longer than the work left on the quest', () => {
    expect(startMinutes(b, q('data', { estimatedMinutes: 60, actualMinutes: 50 }), t)).toBe(10);
    expect(workLeftMin(q('x', { estimatedMinutes: 60, actualMinutes: 50 }))).toBe(10);
  });
  it('never under five minutes', () => {
    const late = new Date(2026, 11, 3, 12, 57).getTime();
    expect(startMinutes(b, q('data', { estimatedMinutes: 120 }), late)).toBe(5);
    expect(startMinutes(b, q('data', { estimatedMinutes: 60, actualMinutes: 60 }), t)).toBe(5);
  });
  it('before the block begins, its whole length (capped by the work left)', () => {
    const early = new Date(2026, 11, 3, 12, 0).getTime();
    expect(startMinutes(b, q('data', { estimatedMinutes: 120 }), early)).toBe(31);
    expect(startMinutes(b, q('data', { estimatedMinutes: 20 }), early)).toBe(20);
  });
  it('a quest with no estimate (an hour log) is capped by the block only', () => {
    expect(startMinutes(b, q('log', { estimatedMinutes: 0 }), t)).toBe(18);
  });
});

describe('startedWithoutYou (W4.4: "started 18 min ago without you: re-fit?")', () => {
  const b = block('slides', at(11, 31), at(12, 3));
  const t = new Date(2026, 11, 3, 11, 49).getTime();
  it('gives the minutes since the start once it is ten or more, with no timer', () => {
    expect(startedWithoutYou(b, t, false)).toBe(18);
    expect(startedWithoutYou(b, new Date(2026, 11, 3, 11, 41).getTime(), false)).toBe(10);
  });
  it('is null under ten minutes, with a timer on it, or with work logged inside it', () => {
    expect(startedWithoutYou(b, new Date(2026, 11, 3, 11, 40).getTime(), false)).toBeNull();
    expect(startedWithoutYou(b, t, true)).toBeNull();
    expect(startedWithoutYou({ ...b, workedMin: 6 }, t, false)).toBeNull();
  });
  it('is null once the block has ended', () => {
    expect(startedWithoutYou(b, new Date(2026, 11, 3, 12, 5).getTime(), false)).toBeNull();
  });
});

describe('noTimeLeftToday (contract 10)', () => {
  it('is true when the server counts no time, or the window has run out', () => {
    expect(noTimeLeftToday({ availableMin: 0 }, { minutes: 30, until: at(11), set: false }, NOW)).toBe(true);
    expect(noTimeLeftToday(null, { minutes: 0, until: null, set: false }, NOW)).toBe(true);
    expect(noTimeLeftToday(undefined, { minutes: 60, until: at(9, 30), set: false }, NOW)).toBe(true);
  });
  it('is false with time left, or before anything has loaded', () => {
    expect(noTimeLeftToday({ availableMin: 120 }, { minutes: 120, until: at(12), set: false }, NOW)).toBe(false);
    expect(noTimeLeftToday(null, null, NOW)).toBe(false);
  });
});

describe('dueTodayNoTime (N4.6)', () => {
  const evening = new Date(2026, 11, 3, 18, 2).getTime();
  const reply = q('reply', { title: 'Reply to emails', deadline: new Date(2026, 11, 3, 23, 0).toISOString(), estimatedMinutes: 20 });
  const issue = { taskId: 'reply', shortfallMin: 20, suggestions: [`work_until:${new Date(2026, 11, 3, 23, 0).toISOString()}`] };
  it('lists an open quest due later today that the plan has no time for', () => {
    const r = dueTodayNoTime([issue], [reply], [], evening);
    expect(r.map((x) => x.quest.id)).toEqual(['reply']);
    expect(dueNoTimeTitle(reply)).toBe('Reply to emails is due tonight and has no time');
  });
  it('names the hour for a deadline before the evening', () => {
    expect(dueNoTimeTitle(q('x', { title: 'Call bank', deadline: new Date(2026, 11, 3, 15, 0).toISOString() }))).toMatch(
      /^Call bank is due at 3:00\s?PM and has no time$/,
    );
  });
  it('leaves out quests due tomorrow, late ones, put-off ones, and ones with some time before the deadline', () => {
    const tomorrow = q('t', { deadline: at(17, 0, 1) });
    const late = q('l', { deadline: at(9) });
    const off = q('o', { status: 'NOT_TODAY', deadline: at(23) });
    const some = q('s', { deadline: at(23) });
    const issues = ['t', 'l', 'o', 's'].map((id) => ({ taskId: id, shortfallMin: 10, suggestions: [] }));
    expect(dueTodayNoTime(issues, [tomorrow, late, off, some], [block('s', at(20), at(20, 20))], NOW)).toEqual([]);
  });
  it('the planner\'s "work until" suggestion becomes the button', () => {
    expect(workUntilSuggested(issue.suggestions, evening)?.label).toMatch(/^Work until 11:00\s?PM$/);
    expect(workUntilSuggested(['deadline:x'], evening)).toBeNull();
  });
  it('"Move to tomorrow" keeps the hour, a day later', () => {
    expect(deadlineTomorrow(reply, evening)).toBe(new Date(2026, 11, 4, 23, 0).toISOString());
  });
});

describe('the missed banner after hours (N4.7)', () => {
  it('names the quest: "You missed Pack gym bag."', () => {
    expect(missedSentence(['Pack gym bag'])).toBe('You missed Pack gym bag.');
    expect(missedSentence(['A', 'B'])).toBe('You missed A and B.');
    expect(missedSentence(['A', 'B', 'C'])).toBe('You missed A and 2 more.');
  });
  it('lists the missed quests once each, in the plan\'s order', () => {
    const blockQuests = { gym: q('gym', { title: 'Pack gym bag' }), deck: q('deck', { title: 'Deck' }) };
    const schedule = [block('deck', at(9, 20), at(9, 30)), block('gym', at(9), at(9, 10)), block('deck', at(9, 40), at(9, 50))];
    expect(missedQuests(schedule, blockQuests, new Set(), NOW)).toEqual([
      { id: 'gym', title: 'Pack gym bag' },
      { id: 'deck', title: 'Deck' },
    ]);
  });
  it('"Work until" holds the missed minutes and a gap, ending on a quarter hour', () => {
    const t = new Date(2026, 11, 3, 18, 4).getTime();
    const w = workUntilFor(10, t);
    expect(w.until).toBe(new Date(2026, 11, 3, 18, 30).getTime());
    expect(w.minutes).toBe(26);
    expect(w.label).toMatch(/^Work until 6:30\s?PM$/);
  });
});

describe('takenOut (S4.5: what "3h 45m free" took out)', () => {
  // The server's busy block: fixed, with the planner's "Calendar: " prefix on its note.
  const lecture = block('x', at(13), at(15), { type: 'fixed', taskId: null, note: 'Calendar: Lecture: Calculus II', source: 'busy' });
  const work = block('w', at(11), at(12));
  it('names busy times inside the window, not work', () => {
    const items = takenOut([work, lecture], {}, NOW, new Date(2026, 11, 3, 18).getTime());
    expect(items.map((i) => i.title)).toEqual(['Lecture: Calculus II']);
    expect(takenOutText(items)).toMatch(/^Lecture: Calculus II 1:00\s?PM–3:00\s?PM taken out$/);
  });
  it('a routine is named by its quest; outside the window, nothing', () => {
    const gym = block('gym', at(17), at(18), { type: 'fixed' });
    expect(takenOut([gym], { gym: q('gym', { title: 'Gym' }) }, NOW, new Date(2026, 11, 3, 18).getTime())[0]!.title).toBe('Gym');
    const filler = block('f', at(16), at(16, 15), { type: 'fixed', taskId: null, note: 'Daily: Stretch' });
    expect(takenOut([filler], {}, NOW, new Date(2026, 11, 3, 18).getTime())[0]!.title).toBe('Stretch');
    expect(takenOut([lecture], {}, NOW, new Date(2026, 11, 3, 12).getTime())).toEqual([]);
    expect(takenOutText([])).toBeNull();
  });
});

describe('routineNoTimeText (N4.14)', () => {
  const t = new Date(2026, 11, 3, 17, 14).getTime();
  it('a routine with no block today says when its first one is', () => {
    const schedule = [block('stretch', at(9, 0, 1), at(9, 15, 1), { type: 'fixed' })];
    expect(routineNoTimeText('stretch', schedule, t)).toMatch(/^No time today · first one tomorrow 9:00\s?AM$/);
  });
  it('reads the planner’s routine blocks, which carry the routine in their id, not as taskId', () => {
    const filler = block('x', at(9, 0, 1), at(9, 15, 1), { type: 'fixed', taskId: null, id: 'filler-17965-recurring:stretch-1-1', note: 'Daily: Stretch' });
    expect(routineNoTimeText('stretch', [filler], t)).toMatch(/^No time today · first one tomorrow 9:00\s?AM$/);
    const today = { ...filler, id: 'filler-17965-recurring:stretch-0-0', start: at(18), end: at(18, 15) };
    expect(routineNoTimeText('stretch', [today, filler], t)).toBeNull();
  });
  it('null with a block today (even a past one), or with no plan to read', () => {
    expect(routineNoTimeText('stretch', [block('stretch', at(8), at(8, 15), { type: 'fixed' })], t)).toBeNull();
    expect(routineNoTimeText('stretch', [], t)).toBeNull();
  });
  it('just "No time today" when the plan has none ahead', () => {
    expect(routineNoTimeText('stretch', [block('other', at(9, 0, 1), at(10, 0, 1))], t)).toBe('No time today');
  });
});
