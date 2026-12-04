import { describe, expect, it } from 'vitest';
import type { AvailableTime, Quest, ScheduleBlock } from '../lib/api';
import {
  finishedToday,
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

describe('todayCountLine (W3.9 / N3.14: one count)', () => {
  it('counts a late quest once, as late', () => {
    expect(todayCountLine({ today: 3, late: 1, putOff: 0, doneToday: 1 })).toBe("3 on today's list · 1 late · 1 done today");
  });
  it('with only a late quest left, says just that', () => {
    expect(todayCountLine({ today: 0, late: 1, putOff: 0, doneToday: 1 })).toBe('1 late · 1 done today');
  });
  it('leaves put-off quests out of the count', () => {
    expect(todayCountLine({ today: 2, late: 0, putOff: 4, doneToday: 0 })).toBe("2 on today's list");
  });
  it('says plainly when nothing is left', () => {
    expect(todayCountLine({ today: 0, late: 0, putOff: 1, doneToday: 0 })).toBe('Nothing left for today');
    expect(todayCountLine({ today: 0, late: 0, putOff: 0, doneToday: 2 })).toBe('Nothing left for today · 2 done today');
    expect(todayCountLine({ today: 0, late: 0, putOff: 0, doneToday: 0 })).toBe('Nothing on the list yet');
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
