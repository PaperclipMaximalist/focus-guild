import { describe, expect, it } from 'vitest';
import type { Quest, ScheduleBlock } from '../../lib/api';
import {
  dayQuestIds,
  dueTonightShort,
  nextPending,
  shortTitle,
  faceForMood,
  panelLook,
  panelState,
  ringsAsked,
  ringWords,
  routinesTicked,
  spellFocus,
  spellStart,
  tockDay,
  type TockDayInput,
} from './tockDay';

// Thursday 3 December 2026, 14:00 on this machine's clock.
const NOW = new Date(2026, 11, 3, 14, 0).getTime();
const at = (h: number, m = 0, dayOffset = 0) => new Date(2026, 11, 3 + dayOffset, h, m).toISOString();

const quest = (id: string, extra: Partial<Quest> = {}): Quest =>
  ({
    id, userId: 'u', title: id, estimatedMinutes: 30, mentalLoad: 3, impact: 3, deadline: null,
    status: 'ACTIVE', tags: [], completedAt: null, createdAt: at(8, 0, -3), ...extra,
  }) as Quest;

const block = (id: string, taskId: string | null, startH: number, durationMin: number, extra: Partial<ScheduleBlock> = {}): ScheduleBlock => ({
  id, start: at(startH), end: new Date(new Date(at(startH)).getTime() + durationMin * 60_000).toISOString(),
  durationMin, type: 'work', taskId, locked: false, note: null, ...extra,
});

const input = (over: Partial<TockDayInput> = {}): TockDayInput => ({
  quests: [], completed: [], recurring: [], schedule: [], blockQuests: {}, now: NOW, ...over,
});

describe('tockDay', () => {
  it('knows a member with nothing at all', () => {
    const day = tockDay(input());
    expect(day.hasAnything).toBe(false);
    expect(day.allClosed).toBe(false);
    expect([day.quests.value, day.focus.value, day.routines.value]).toEqual([0, 0, 0]);
  });

  it('counts quests sealed today out of sealed plus still planned for today', () => {
    const open = [quest('a'), quest('b'), quest('c')];
    const day = tockDay(input({
      quests: open,
      completed: [
        quest('d', { status: 'COMPLETE', completedAt: at(9) }),
        quest('e', { status: 'COMPLETE', completedAt: at(10) }),
        quest('old', { status: 'COMPLETE', completedAt: at(10, 0, -1) }), // yesterday: not today's
      ],
      // a and b planned today (a twice); c only tomorrow
      schedule: [block('1', 'a', 15, 30), block('2', 'a', 17, 30), block('3', 'b', 16, 45), block('4', 'c', 10 + 24, 30), block('5', null, 12, 15, { type: 'break' })],
      blockQuests: Object.fromEntries(open.map((q) => [q.id, q])),
    }));
    expect(day.quests).toMatchObject({ done: 2, total: 4, closed: false });
    expect(day.quests.value).toBe(0.5);
  });

  it('counts a step the plan knows is done before the completed list reloads', () => {
    const step = quest('step', { parentQuestId: 'main', status: 'COMPLETE' });
    const day = tockDay(input({ quests: [quest('main')], schedule: [block('1', 'step', 9, 25)], blockQuests: { step } }));
    expect(day.quests).toMatchObject({ done: 1, total: 1, closed: true });
    // nothing was focused: the plan's 25 minutes are the goal, none done
    expect(day.focus).toMatchObject({ done: 0, total: 25 });
  });

  it('counts focus as minutes really focused today, out of today’s planned work (R3.2)', () => {
    const a = quest('a', { status: 'COMPLETE', completedAt: at(10) });
    const b = quest('b');
    const day = tockDay(input({
      quests: [b],
      completed: [a],
      schedule: [block('1', 'a', 9, 60), block('2', 'a', 10, 40), block('3', 'b', 15, 80), block('4', null, 12, 30, { type: 'fixed' })],
      blockQuests: { a, b },
      loggedMin: 62,
    }));
    // a finished quest's planned minutes are not focus; the 62 logged are
    expect(day.focus).toMatchObject({ done: 62, total: 180 });
    expect(ringWords(day)[1]).toBe('1h 2m of 3h focus');
  });

  it('never counts the estimates of finished quests, and the goal is never less than what was done', () => {
    const main = quest('main', { status: 'COMPLETE', completedAt: at(11), estimatedMinutes: 90 });
    const step = quest('step', { status: 'COMPLETE', completedAt: at(10), parentQuestId: 'main', estimatedMinutes: 25 });
    const quick = quest('quick', { status: 'COMPLETE', completedAt: at(9), estimatedMinutes: 15 });
    const day = tockDay(input({ quests: [quest('b')], completed: [main, step, quick], schedule: [block('1', 'b', 15, 60)], blockQuests: { b: quest('b') } }));
    expect(day.focus).toMatchObject({ done: 0, total: 60 });
    expect(day.quests).toMatchObject({ done: 3, total: 4 });
    // more focused than planned, nothing left open: the goal is what was done
    const sealedB = quest('b', { status: 'COMPLETE', completedAt: at(13) });
    const over = tockDay(input({ completed: [sealedB], schedule: [block('1', 'b', 9, 60)], blockQuests: { b: sealedB }, loggedMin: 75 }));
    expect(over.focus).toMatchObject({ done: 75, total: 75, closed: true });
    // partly focused: the plan keeps only the minutes left, the goal stays whole
    const partly = tockDay(input({ quests: [quest('b')], schedule: [block('1', 'b', 15, 5)], blockQuests: { b: quest('b') }, loggedMin: 25 }));
    expect(partly.focus).toMatchObject({ done: 25, total: 30 });
    // a member with no plan who focused: the ring holds what was done
    expect(tockDay(input({ quests: [quest('b')], loggedMin: 1 })).focus).toMatchObject({ done: 1, total: 1 });
  });

  it('keeps a sealed quest’s planned minutes in the goal after a re-plan drops its blocks (N3.7)', () => {
    const a = quest('a');
    const b = quest('b');
    const before = tockDay(input({ quests: [a, b], schedule: [block('1', 'a', 15, 30), block('2', 'b', 16, 60)], blockQuests: { a, b } }));
    expect(before.focus.total).toBe(90);
    expect(before.plannedById).toEqual({ a: 30, b: 60 });
    const sealedA = quest('a', { status: 'COMPLETE', completedAt: at(14) });
    const after = tockDay(input({
      quests: [b],
      completed: [sealedA],
      schedule: [block('2', 'b', 16, 60)],
      blockQuests: { b },
      plannedEarlier: before.plannedById,
      loggedMin: 20,
    }));
    expect(after.focus).toMatchObject({ done: 20, total: 90 });
    // without the memory the goal would shrink to what the plan still holds
    expect(tockDay(input({ quests: [b], completed: [sealedA], schedule: [block('2', 'b', 16, 60)], blockQuests: { b } })).focus.total).toBe(60);
  });

  it('leaves out quests put off since the plan was made', () => {
    const b = quest('b', { status: 'NOT_TODAY' });
    const day = tockDay(input({ quests: [b], schedule: [block('1', 'b', 15, 30)], blockQuests: { b: quest('b') } }));
    expect(day.quests.total).toBe(0);
    expect(day.focus.total).toBe(0);
  });

  it('counts routines done out of those due today', () => {
    const recurring = [
      quest('daily', { isRecurring: true, doneToday: true }),
      quest('thu', { isRecurring: true, repeat: { kind: 'weekly', days: [4] } }),
      quest('mon', { isRecurring: true, repeat: { kind: 'weekly', days: [1] } }), // not due on a Thursday
      quest('monDone', { isRecurring: true, repeat: { kind: 'weekly', days: [1] }, doneToday: true }), // done anyway: counts
    ];
    const day = tockDay(input({ recurring, schedule: [block('1', 'daily', 8, 20), block('2', 'thu', 18, 30)], blockQuests: {} }));
    expect(day.routines).toMatchObject({ done: 2, total: 3 });
    expect(day.quests.total).toBe(0); // routines are not quests here
    // routines move the routines ring only (R3.3)
    expect(day.focus).toMatchObject({ done: 0, total: 0 });
    expect(ringWords(day)[2]).toBe('2 of 3 routines');
  });

  it('closes the day on routines alone when nothing else asks anything (R4.8, was R3.3)', () => {
    const day = tockDay(input({ recurring: [quest('stretch', { isRecurring: true, doneToday: true })], schedule: [block('1', 'stretch', 8, 10)] }));
    expect(day.routines.closed).toBe(true);
    // a routines-only day with every routine done earns the cheer
    expect(day.allClosed).toBe(true);
    expect(ringsAsked(day)).toEqual([false, false, true]);
    expect(ringWords(day)).toEqual(['No quests today', 'No focus time planned', '1 of 1 routine']);
    expect(panelState(day, { now: NOW })).toBe('closed');
    expect(panelLook(day, { phase: null, hour: 14, reduce: false })).toEqual({ pose: 'cheer', face: 'delighted' });
    // a routine still to do: not closed
    const open = tockDay(input({ recurring: [quest('stretch', { isRecurring: true })], schedule: [block('1', 'stretch', 8, 10)] }));
    expect(open.allClosed).toBe(false);
    expect(panelState(open, { now: NOW })).toBe('routinesOnly');
    // ticking a routine leaves the focus goal where it was
    const q = quest('a');
    const before = tockDay(input({ quests: [q], recurring: [quest('r', { isRecurring: true })], schedule: [block('1', 'a', 15, 90)], blockQuests: { a: q } }));
    const after = tockDay(input({ quests: [q], recurring: [quest('r', { isRecurring: true, doneToday: true })], schedule: [block('1', 'a', 15, 90)], blockQuests: { a: q } }));
    expect(after.focus).toEqual(before.focus);
  });

  it('closes the day when the quests ring and every other ring that asks something are closed', () => {
    const a = quest('a', { status: 'COMPLETE', completedAt: at(10) });
    const day = tockDay(input({
      completed: [a],
      recurring: [quest('r', { isRecurring: true, doneToday: true })],
      schedule: [block('1', 'a', 9, 30)],
      blockQuests: { a },
      loggedMin: 30,
    }));
    expect([day.quests.closed, day.focus.closed, day.routines.closed]).toEqual([true, true, true]);
    expect(day.allClosed).toBe(true);
    // the quests are done but the focus is short of the plan: not every ring
    const short = tockDay(input({ completed: [a], schedule: [block('1', 'a', 9, 30)], blockQuests: { a }, loggedMin: 5 }));
    expect(short.allClosed).toBe(false);
    expect(panelState(short, { now: NOW })).toBe('delivered');
    // with nothing done, nothing is closed
    expect(tockDay(input({ quests: [quest('x')] })).allClosed).toBe(false);
  });

  it('says the rings in plain words', () => {
    const empty = tockDay(input({ quests: [quest('x')] }));
    expect(ringWords(empty)).toEqual(['No quests today', 'No focus time planned', 'No routines today']);
    const one = tockDay(input({ quests: [quest('x')], schedule: [block('1', 'x', 15, 40)], blockQuests: { x: quest('x') } }));
    expect(ringWords(one)[0]).toBe('0 of 1 quest today');
    expect(ringWords(one)[1]).toBe('0m of 40m focus');
    // 25 minutes focused on x: the plan keeps x's last 5
    const three = tockDay(input({
      quests: [quest('x'), quest('y'), quest('z')],
      schedule: [block('1', 'x', 15, 5), block('2', 'y', 16, 30), block('3', 'z', 17, 30)],
      blockQuests: { x: quest('x'), y: quest('y'), z: quest('z') },
      loggedMin: 25,
    }));
    expect(ringWords(three).slice(0, 2)).toEqual(['0 of 3 quests today', '25m of 1h 30m focus']);
  });
});

describe('spellFocus', () => {
  it.each([[0, '0m'], [40, '40m'], [60, '1h'], [62, '1h 2m'], [100, '1h 40m'], [185, '3h 5m']])('%i minutes is "%s"', (m, s) => {
    expect(spellFocus(m)).toBe(s);
  });
});

describe('spellStart', () => {
  it('says when the plan starts, plainly', () => {
    expect(spellStart(new Date(2026, 11, 3, 9, 0))).toBe('9 am');
    expect(spellStart(new Date(2026, 11, 3, 8, 30))).toBe('8:30 am');
    expect(spellStart(new Date(2026, 11, 3, 13, 0))).toBe('1 pm');
    expect(spellStart(new Date(2026, 11, 3, 0, 0))).toBe('12 am');
  });
});

describe('which line Tock says (panelState)', () => {
  const nine = new Date(2026, 11, 3, 9, 0).getTime();
  const at00 = (h: number, m = 0) => new Date(2026, 11, 3, h, m).getTime();
  const planned = (over: Partial<TockDayInput> = {}) => {
    const x = quest('x');
    return tockDay(input({ quests: [x], schedule: [block('1', 'x', 15, 40)], blockQuests: { x }, ...over }));
  };

  it('greets a newcomer, and tells anyone with nothing what to do first', () => {
    expect(panelState(tockDay(input()), { now: NOW, newcomer: true })).toBe('welcome');
    expect(panelState(tockDay(input()), { now: NOW })).toBe('empty');
  });

  it('is "still up?" only before 5, and a morning line from 5 until the working day (R4.4)', () => {
    const day = planned({ now: at00(0, 15) });
    expect(panelState(day, { now: at00(0, 15), workStart: nine })).toBe('preDawn');
    expect(panelState(day, { now: at00(4, 59) })).toBe('preDawn');
    expect(panelState(planned({ now: at00(6, 29) }), { now: at00(6, 29), workStart: nine })).toBe('beforeWork');
    expect(panelState(planned({ now: at00(10) }), { now: at00(10), workStart: at00(10) })).toBe('start');
    // something already done: no early line
    expect(panelState(planned({ now: at00(6, 29), loggedMin: 5 }), { now: at00(6, 29), workStart: nine })).toBe('goingFocus');
  });

  it('says night only from 22:00, and never “it can wait” with something due today (S3.8)', () => {
    expect(panelState(planned({ now: at00(23) }), { now: at00(23) })).toBe('night');
    const due = quest('x', { deadline: at(23, 30) });
    const day = tockDay(input({ quests: [due], schedule: [block('1', 'x', 15, 40)], blockQuests: { x: due }, now: at00(22, 30) }));
    expect(day.urgent).toBe(true);
    expect(panelState(day, { now: at00(22, 30) })).toBe('nightDue');
    const late = quest('x', { deadline: at(9, 0, -1) });
    expect(tockDay(input({ quests: [late], now: at00(22, 30) })).urgent).toBe(true);
  });

  it('knows a day off, an unplanned day, and quests all done with routines left', () => {
    expect(panelState(tockDay(input({ quests: [quest('x')] })), { now: NOW, dayOff: true })).toBe('dayoff');
    expect(panelState(tockDay(input({ quests: [quest('x')] })), { now: NOW })).toBe('nothingPlanned');
    const a = quest('a', { status: 'COMPLETE', completedAt: at(10) });
    const day = tockDay(input({ completed: [a], recurring: [quest('r', { isRecurring: true })], schedule: [block('1', 'a', 9, 30)], blockQuests: { a } }));
    expect(panelState(day, { now: NOW })).toBe('questsDone');
  });

  it('starts, then goes, then closes', () => {
    expect(panelState(planned(), { now: NOW })).toBe('start');
    // time logged, nothing stamped: not "stamped and filed" (R4.9)
    expect(panelState(planned({ loggedMin: 10 }), { now: NOW })).toBe('goingFocus');
    const y = quest('y', { status: 'COMPLETE', completedAt: at(10) });
    const x = quest('x');
    const going = tockDay(input({ quests: [x], completed: [y], schedule: [block('1', 'x', 15, 40)], blockQuests: { x } }));
    expect(panelState(going, { now: NOW })).toBe('going');
    const a = quest('a', { status: 'COMPLETE', completedAt: at(10) });
    const closed = tockDay(input({ completed: [a], schedule: [block('1', 'a', 9, 30)], blockQuests: { a }, loggedMin: 30 }));
    expect(panelState(closed, { now: NOW })).toBe('closed');
  });
});

describe('how Tock looks', () => {
  const base = tockDay(input({ quests: [quest('x')] }));
  const done = tockDay(input({
    completed: [quest('a', { status: 'COMPLETE', completedAt: at(10) })],
    schedule: [block('1', 'a', 9, 30)],
    blockQuests: { a: quest('a', { status: 'COMPLETE' }) },
    loggedMin: 30,
  }));

  it('waves at a member with no quests', () => {
    expect(panelLook(tockDay(input()), { phase: null, hour: 14, reduce: false })).toEqual({ pose: 'hero', face: 'happy' });
  });

  it('stamps on a seal, then looks proud', () => {
    expect(panelLook(base, { phase: 'stamp', hour: 14, reduce: false })).toEqual({ pose: 'stamp', face: 'focused' });
    expect(panelLook(base, { phase: 'proud', hour: 14, reduce: false })).toEqual({ pose: 'hero', face: 'proud' });
  });

  it('cheers when all rings are closed', () => {
    expect(panelLook(done, { phase: null, hour: 14, reduce: false })).toEqual({ pose: 'cheer', face: 'delighted' });
  });

  it('never changes pose under reduced motion', () => {
    for (const phase of ['stamp', 'proud', null] as const) {
      expect(panelLook(done, { phase, hour: 14, reduce: true }).pose).toBe('hero');
      expect(panelLook(base, { phase, hour: 14, reduce: true }).pose).toBe('hero');
    }
  });

  it('is sleepy late at night, calm before anything is done', () => {
    expect(panelLook(base, { phase: null, hour: 23, reduce: false }).face).toBe('sleepy');
    expect(panelLook(base, { phase: null, hour: 10, reduce: false }).face).toBe('idle');
  });

  it('shows the mascot store’s moods as faces', () => {
    expect(faceForMood('idle')).toBe('idle');
    expect(faceForMood('happy')).toBe('happy');
    expect(faceForMood('party')).toBe('delighted');
    expect(faceForMood('sleepy')).toBe('sleepy');
    expect(faceForMood('sweat')).toBe('worried');
  });
});

describe('routinesTicked', () => {
  const r = (id: string, doneToday: boolean) => quest(id, { isRecurring: true, doneToday });
  it('counts routines ticked since the last state', () => {
    expect(routinesTicked([r('a', false), r('b', true)], [r('a', true), r('b', true)], true)).toBe(1);
  });
  it('ignores the first load and routines that only appeared', () => {
    expect(routinesTicked([], [r('a', true)], false)).toBe(0);
    expect(routinesTicked([r('a', false)], [r('a', false), r('b', true)], true)).toBe(0);
  });
});

// ─── Round 4 ────────────────────────────────────────────────────────────────

describe('dayQuestIds (round 4 contract 7)', () => {
  it('takes open, current, non-routine quests planned today, late, or due before today ends', () => {
    const quests = [
      quest('planned'),
      quest('late', { deadline: at(9, 0, -1) }),
      quest('dueTonight', { deadline: at(23, 0) }),
      quest('dueTomorrow', { deadline: at(12, 0, 1) }),
      quest('tomorrowOnly'),
      quest('putOff', { status: 'NOT_TODAY', deadline: at(9, 0, -1) }),
      quest('routine', { isRecurring: true }),
      quest('done', { status: 'COMPLETE' }),
    ];
    const schedule = [block('1', 'planned', 16, 30), block('2', 'tomorrowOnly', 10 + 24, 30), block('3', 'routine', 9, 10), block('4', 'done', 9, 10)];
    expect([...dayQuestIds(quests, schedule, NOW)].sort()).toEqual(['dueTonight', 'late', 'planned']);
  });

  it('counts a quest whose open step has a block today, given the plan’s quests', () => {
    const main = quest('main');
    const step = quest('step', { parentQuestId: 'main' });
    expect(dayQuestIds([main], [block('1', 'step', 16, 20)], NOW).has('main')).toBe(false);
    expect(dayQuestIds([main], [block('1', 'step', 16, 20)], NOW, { step }).has('main')).toBe(true);
    // a step already done does not put its quest on today's list
    expect(dayQuestIds([main], [block('1', 'step', 9, 20)], NOW, { step: { ...step, status: 'COMPLETE' } }).has('main')).toBe(false);
  });
});

describe('the quests ring counts the day honestly (W4.12, N4.6, N4.2)', () => {
  it('counts late quests and quests due today that have no time', () => {
    const sealed = ['a', 'b', 'c'].map((id) => quest(id, { status: 'COMPLETE', completedAt: at(10) }));
    const late = [quest('l1', { deadline: at(9, 0, -1) }), quest('l2', { deadline: at(9) })];
    const day = tockDay(input({ quests: late, completed: sealed, schedule: [], blockQuests: {}, loggedMin: 60 }));
    expect(day.quests).toMatchObject({ done: 3, total: 5, closed: false });
    expect(day.late).toBe(2);
    expect(day.allClosed).toBe(false);
    // never "delivered" while late work is open; no time ahead for it
    expect(panelState(day, { now: NOW })).toBe('noTimeLeft');
  });

  it('is not "nothing planned" while a quest is due today', () => {
    const due = quest('emails', { deadline: at(23, 0), estimatedMinutes: 20 });
    const day = tockDay(input({ quests: [due] }));
    expect(day.quests.total).toBe(1);
    expect(panelState(day, { now: NOW })).not.toBe('nothingPlanned');
    expect(panelState(day, { now: NOW })).toBe('noTimeLeft');
    // with nothing due or planned it still is
    expect(panelState(tockDay(input({ quests: [quest('someday')] })), { now: NOW })).toBe('nothingPlanned');
  });
});

describe('a seal counts at the tap (R4.6)', () => {
  it('counts a pending seal at once, and only for a known, non-routine quest', () => {
    const a = quest('a');
    const b = quest('b');
    const base = { quests: [a, b], schedule: [block('1', 'a', 15, 30), block('2', 'b', 16, 30)], blockQuests: { a, b } };
    expect(tockDay(input(base)).quests).toMatchObject({ done: 0, total: 2 });
    const tapped = tockDay(input({ ...base, pendingSealed: ['a'] }));
    expect(tapped.quests).toMatchObject({ done: 1, total: 2 });
    expect(tapped.nextTitle).toBe('b');
    // the server's answer moves it to the completed list: still counted once
    const answered = tockDay(input({ ...base, quests: [b], completed: [quest('a', { status: 'COMPLETE', completedAt: at(14) })], pendingSealed: ['a'] }));
    expect(answered.quests).toMatchObject({ done: 1, total: 2 });
    // ids that are not quests on the list, or are routines, are ignored
    const r = quest('r', { isRecurring: true });
    expect(tockDay(input({ ...base, recurring: [r], pendingSealed: ['nope', 'r'] })).quests).toMatchObject({ done: 0, total: 2 });
  });
});

describe('the second ring uses the server’s doneMin of goalMin (R4.2, R4.8)', () => {
  const a = quest('a');
  const b = quest('b');
  const base = { quests: [a, b], schedule: [block('1', 'a', 15, 30), block('2', 'b', 16, 50)], blockQuests: { a, b } };

  it('reads the pair, and says "planned work done" for it (S5.5)', () => {
    const day = tockDay(input({ ...base, plan: { doneMin: 30, goalMin: 110 } }));
    expect(day.focusFrom).toBe('plan');
    expect(day.focus).toMatchObject({ done: 30, total: 110 });
    expect(ringWords(day)[1]).toBe('30m of 1h 50m planned work done');
    expect(ringWords(day, { compact: true })[1]).toBe('30m done of 1h 50m planned');
    for (const w of [ringWords(day)[1], ringWords(day, { compact: true })[1]]) expect(w).not.toMatch(/ work$/);
    // without the pair: the older count, in focus minutes
    const old = tockDay(input({ ...base, loggedMin: 10 }));
    expect(old.focusFrom).toBe('logged');
    expect(ringWords(old)[1]).toBe('10m of 1h 30m focus');
  });

  it('moves a quest sealed since the read from ahead to done, and adds minutes focused since', () => {
    const day = tockDay(input({ ...base, plan: { doneMin: 0, goalMin: 80 }, pendingSealed: ['a'], sealedSinceRead: ['a'], freshMin: 5 }));
    expect(day.focus).toMatchObject({ done: 35, total: 80 });
    // the goal never shrinks below what is done
    expect(tockDay(input({ ...base, plan: { doneMin: 90, goalMin: 80 } })).focus).toMatchObject({ done: 90, total: 90, closed: true });
  });

  it('cheers when every quest is ticked without the timer', () => {
    const sealedA = quest('a', { status: 'COMPLETE', completedAt: at(10) });
    const sealedB = quest('b', { status: 'COMPLETE', completedAt: at(11) });
    const day = tockDay(input({ completed: [sealedA, sealedB], schedule: [], blockQuests: {}, plan: { doneMin: 80, goalMin: 80 }, loggedMin: 0 }));
    expect([day.quests.closed, day.focus.closed]).toEqual([true, true]);
    expect(day.allClosed).toBe(true);
    expect(panelState(day, { now: NOW })).toBe('closed');
  });
});

describe('routines with no time today ask nothing of today (N4.14)', () => {
  it('counts only routines with a block today when the plan places routines', () => {
    const stretch = quest('stretch', { title: 'Stretch', isRecurring: true });
    const water = quest('water', { title: 'Water plants', isRecurring: true });
    const fixed = (id: string, note: string, h: number, day = 0) =>
      block(id, null, h + day * 24, 10, { type: 'fixed', note });
    const day = tockDay(input({
      recurring: [stretch, water],
      schedule: [fixed('1', 'Daily: Water plants', 13), fixed('2', 'Daily: Stretch', 9, 1)],
    }));
    expect(day.routines).toMatchObject({ done: 0, total: 1 });
    // a routine done anyway still counts
    const done = tockDay(input({ recurring: [{ ...stretch, doneToday: true }, water], schedule: [fixed('1', 'Daily: Water plants', 13), fixed('2', 'Daily: Stretch', 9, 1)] }));
    expect(done.routines).toMatchObject({ done: 1, total: 2 });
  });
});

describe('lines that match the moment (W4.4, R4.9)', () => {
  const x = quest('x', { title: 'Prep slides' });
  const y = quest('y', { title: 'Email Sam' });
  const at00 = (h: number, m = 0) => new Date(2026, 11, 3, h, m).getTime();
  const sched = [block('1', 'x', 14, 30), block('2', 'y', 16, 30)];

  it('knows the quest on now and the next one', () => {
    const day = tockDay(input({ quests: [x, y], schedule: sched, blockQuests: { x, y }, now: at00(14, 10) }));
    expect(day.nowTitle).toBe('Prep slides');
    expect(day.nextTitle).toBe('Email Sam');
  });

  it('only claims to keep the time while a timer runs', () => {
    const day = tockDay(input({ quests: [x, y], schedule: sched, blockQuests: { x, y }, now: at00(14, 10) }));
    expect(panelState(day, { now: at00(14, 10) })).toBe('blockOn');
    expect(panelState(day, { now: at00(14, 10), timing: true })).toBe('timing');
    const before = tockDay(input({ quests: [x, y], schedule: sched, blockQuests: { x, y }, now: at00(13) }));
    expect(panelState(before, { now: at00(13) })).toBe('start');
  });
});

describe('quests sealed at the tap (nextPending)', () => {
  it('adds a seal once, and takes it out when the server says no or it is undone (R4.6, R4.5)', () => {
    let p = nextPending([], { kind: 'sealed', id: 'a' });
    p = nextPending(p, { kind: 'sealed', id: 'a' });
    expect(p).toEqual(['a']);
    p = nextPending(p, { kind: 'sealed', id: 'b' });
    expect(nextPending(p, { kind: 'failed', id: 'a' })).toEqual(['b']);
    expect(nextPending(p, { kind: 'undone', id: 'b' })).toEqual(['a']);
    expect(nextPending(p, { kind: 'sealed', id: null })).toEqual(['a', 'b']);
  });
});

describe('shortTitle', () => {
  it('keeps a title short enough for a line', () => {
    expect(shortTitle('Draft lab notes')).toBe('Draft lab notes');
    expect(shortTitle('  Send   the CFO the quarterly numbers and the deck ')).toBe('Send the CFO the quarterly…');
  });
});

describe('an Undo takes the seal back from the work ring at once (R5.7)', () => {
  const a = quest('a');
  const b = quest('b', { estimatedMinutes: 20 });
  // After the completion's re-read: b's block is gone, and the plan's doneMin counts it (30 + 20).
  const afterRead = { quests: [a, b], schedule: [block('1', 'a', 15, 70)], blockQuests: { a }, plan: { doneMin: 50, goalMin: 120 } };

  it('gives "30m of 2h" as soon as the quest is taken back', () => {
    expect(ringWords(tockDay(input(afterRead)))[1]).toBe('50m of 2h planned work done');
    const undone = tockDay(input({ ...afterRead, unsealedSinceRead: ['b'], plannedEarlier: { b: 20 } }));
    expect(undone.focus).toMatchObject({ done: 30, total: 120 });
    expect(ringWords(undone)[1]).toBe('30m of 2h planned work done');
    // nothing remembered: its estimate
    expect(tockDay(input({ ...afterRead, unsealedSinceRead: ['b'] })).focus).toMatchObject({ done: 30, total: 120 });
    // never below nothing
    expect(tockDay(input({ ...afterRead, plan: { doneMin: 10, goalMin: 120 }, unsealedSinceRead: ['b'] })).focus.done).toBe(0);
    // sealed again before the next read: counted again
    expect(tockDay(input({ ...afterRead, unsealedSinceRead: ['b'], pendingSealed: ['b'] })).focus.done).toBe(50);
  });
});

describe('a block that starts within the minute is on now (contract 2)', () => {
  const x = quest('x', { title: 'Prep slides' });
  const y = quest('y', { title: 'Email Sam' });
  const sched = [block('1', 'x', 14, 30), block('2', 'y', 16, 30)];

  it('counts a block starting less than 60 s ahead as on now, not next', () => {
    const soon = tockDay(input({ quests: [x, y], schedule: sched, blockQuests: { x, y }, now: NOW - 30_000 }));
    expect(soon.nowTitle).toBe('Prep slides');
    expect(soon.nextTitle).toBe('Email Sam');
    expect(panelState(soon, { now: NOW - 30_000 })).toBe('blockOn');
    const early = tockDay(input({ quests: [x, y], schedule: sched, blockQuests: { x, y }, now: NOW - 90_000 }));
    expect(early.nowTitle).toBeNull();
    expect(early.nextTitle).toBe('Prep slides');
  });

  it('counts the quest this device’s timer runs on as on now', () => {
    const day = tockDay(input({ quests: [x, y], schedule: sched, blockQuests: { x, y }, now: NOW - 30 * 60_000, timerQuestId: 'y' }));
    expect(day.nowTitle).toBe('Email Sam');
    expect(day.nextTitle).toBe('Prep slides');
  });
});

describe('the empty routine ring says why (X5.3, S5.10)', () => {
  it('says "No routine time today" when routines repeat today but none has a time today', () => {
    const stretch = quest('stretch', { title: 'Stretch', isRecurring: true });
    const tomorrow = block('1', null, 9 + 24, 10, { type: 'fixed', note: 'Daily: Stretch' });
    const day = tockDay(input({ recurring: [stretch], schedule: [tomorrow] }));
    expect(day.routines.total).toBe(0);
    expect(day.routinesUntimed).toBe(true);
    expect(ringWords(day)[2]).toBe('No routine time today');
    // no routines at all: as before
    expect(ringWords(tockDay(input()))[2]).toBe('No routines today');
  });
});

describe('a quest due tonight that is short of time (S5.11)', () => {
  const lab = quest('lab', { deadline: at(23, 59) });
  const step = quest('step', { parentQuestId: 'lab' } as Partial<Quest>);
  it('is seen through the plan’s shortfalls, steps rolled up to their quest', () => {
    expect(dueTonightShort([lab], { step }, [{ taskId: 'step', shortfallMin: 60, suggestions: [] }], NOW, true)).toBe(true);
    expect(dueTonightShort([lab], {}, [{ taskId: 'lab', shortfallMin: 0, suggestions: [] }], NOW, true)).toBe(false);
    expect(dueTonightShort([lab], {}, [], NOW, true)).toBe(false);
    const tomorrow = quest('t', { deadline: at(12, 0, 1) });
    expect(dueTonightShort([tomorrow], {}, [{ taskId: 't', shortfallMin: 60, suggestions: [] }], NOW, true)).toBe(false);
  });
  it('counts any open quest due tonight before the plan has loaded', () => {
    expect(dueTonightShort([lab], {}, [], NOW, false)).toBe(true);
    expect(dueTonightShort([quest('free')], {}, [], NOW, false)).toBe(false);
  });
});
