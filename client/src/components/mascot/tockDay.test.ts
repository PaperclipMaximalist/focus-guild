import { describe, expect, it } from 'vitest';
import type { Quest, ScheduleBlock } from '../../lib/api';
import { faceForMood, panelLook, ringWords, routinesTicked, spellFocus, tockDay, type TockDayInput } from './tockDay';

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
    expect(day.focus).toMatchObject({ done: 25, total: 25 });
  });

  it('counts focus as the minutes of today’s planned work that is done', () => {
    const a = quest('a', { status: 'COMPLETE', completedAt: at(10) });
    const b = quest('b');
    const day = tockDay(input({
      quests: [b],
      completed: [a],
      schedule: [block('1', 'a', 9, 60), block('2', 'a', 10, 40), block('3', 'b', 15, 80), block('4', null, 12, 30, { type: 'fixed' })],
      blockQuests: { a, b },
    }));
    expect(day.focus).toMatchObject({ done: 100, total: 180 });
    expect(ringWords(day)[1]).toBe('1h 40 of 3h focus');
  });

  it('counts work sealed today that the plan no longer holds by its estimate', () => {
    const main = quest('main', { status: 'COMPLETE', completedAt: at(11), estimatedMinutes: 90 });
    const step = quest('step', { status: 'COMPLETE', completedAt: at(10), parentQuestId: 'main', estimatedMinutes: 25 });
    const quick = quest('quick', { status: 'COMPLETE', completedAt: at(9), estimatedMinutes: 15 });
    const day = tockDay(input({ quests: [quest('b')], completed: [main, step, quick], schedule: [block('1', 'b', 15, 60)], blockQuests: { b: quest('b') } }));
    // the step and the quick one count (40); main is counted by its step, not again
    expect(day.focus).toMatchObject({ done: 40, total: 100 });
    expect(day.quests).toMatchObject({ done: 3, total: 4 });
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
    // walk (20) and thu (30) are planned; monDone was done without a block, so its 30 counts on both sides
    expect(day.focus).toMatchObject({ done: 50, total: 80 });
    expect(ringWords(day)[2]).toBe('2 of 3 routines');
  });

  it('closes the day when every ring that asks something is closed', () => {
    const a = quest('a', { status: 'COMPLETE', completedAt: at(10) });
    const day = tockDay(input({
      completed: [a],
      recurring: [quest('r', { isRecurring: true, doneToday: true })],
      schedule: [block('1', 'a', 9, 30)],
      blockQuests: { a },
    }));
    expect([day.quests.closed, day.focus.closed, day.routines.closed]).toEqual([true, true, true]);
    expect(day.allClosed).toBe(true);
    // with nothing done, nothing is closed
    expect(tockDay(input({ quests: [quest('x')] })).allClosed).toBe(false);
  });

  it('says the rings in plain words', () => {
    const empty = tockDay(input({ quests: [quest('x')] }));
    expect(ringWords(empty)).toEqual(['No quests planned', 'No focus time planned', 'No routines today']);
    const one = tockDay(input({ quests: [quest('x')], schedule: [block('1', 'x', 15, 40)], blockQuests: { x: quest('x') } }));
    expect(ringWords(one)[0]).toBe('0 of 1 quest');
    expect(ringWords(one)[1]).toBe('0 min of 40 min focus');
  });
});

describe('spellFocus', () => {
  it.each([[0, '0 min'], [40, '40 min'], [60, '1h'], [100, '1h 40'], [185, '3h 05']])('%i minutes is "%s"', (m, s) => {
    expect(spellFocus(m)).toBe(s);
  });
});

describe('how Tock looks', () => {
  const base = tockDay(input({ quests: [quest('x')] }));
  const done = tockDay(input({
    completed: [quest('a', { status: 'COMPLETE', completedAt: at(10) })],
    schedule: [block('1', 'a', 9, 30)],
    blockQuests: { a: quest('a', { status: 'COMPLETE' }) },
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
