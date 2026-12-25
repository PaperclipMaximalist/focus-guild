import { describe, expect, it } from 'vitest';
import type { ScheduleBlock } from '../lib/api';
import { FRESH_TOUR, isNewcomer, opensByItself, readTour, writeTour } from './tourState';
import { loseTime, minutesToLose, planPreview } from './tourPlan';
import { runsTo, spanText, TIME_FACTS, wakingDays } from './pitch';
import { worldsOf } from './worlds';
import type { Line } from '../lines/types';

const memory = () => {
  const kept: Record<string, string> = {};
  return { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v) };
};
const blocked = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('who gets the tour', () => {
  const empty = { totalXP: 0, quests: 0, routines: 0, finished: 0 };
  it('an account with nothing on it', () => {
    expect(isNewcomer(empty)).toBe(true);
    for (const key of ['totalXP', 'quests', 'routines', 'finished'] as const) {
      expect(isNewcomer({ ...empty, [key]: 1 })).toBe(false);
    }
  });
  it('opens once for a newcomer, never for a member from before it', () => {
    expect(opensByItself(null, true)).toBe(true);
    expect(opensByItself(null, false)).toBe(false);
    expect(opensByItself({ ...FRESH_TOUR, done: true }, true)).toBe(false);
  });
  it('carries on after a reload, when the account is no longer empty', () => {
    expect(opensByItself({ ...FRESH_TOUR, step: 'energy' }, false)).toBe(true);
  });
});

describe('what the device remembers', () => {
  it('gives back the step and what was jotted, per member', () => {
    const store = memory();
    const record = { ...FRESH_TOUR, step: 'plan' as const, jots: [{ id: 'q1', kind: 'quest' as const, title: 'Laundry', facts: '30m' }] };
    writeTour('ana', record, store);
    expect(readTour('ana', store)).toEqual(record);
    expect(readTour('ben', store)).toBeNull();
  });
  it('starts over on a step it does not know, and survives junk and blocked storage', () => {
    const store = memory();
    store.setItem('fg:tour:ana', '{"step":"gone"}');
    expect(readTour('ana', store)).toEqual(FRESH_TOUR);
    store.setItem('fg:tour:ana', '{oops');
    expect(readTour('ana', store)).toBeNull();
    expect(readTour('ana', blocked)).toBeNull();
    expect(() => writeTour('ana', FRESH_TOUR, blocked)).not.toThrow();
  });
});

const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime();
const block = (id: string, taskId: string | null, start: number, min: number, type: ScheduleBlock['type'] = 'work'): ScheduleBlock => ({
  id, taskId, type, start: new Date(start).toISOString(), end: new Date(start + min * 60_000).toISOString(), durationMin: min, locked: false, note: null,
});
const quest = (title: string) => ({ title, status: 'ACTIVE' as const });

describe('planPreview', () => {
  const quests = { a: quest('Math'), b: quest('Email'), c: quest('Laundry') };
  it('shows today in order and counts what comes later', () => {
    const p = planPreview([block('2', 'b', at(24, 16, 50), 10), block('1', 'a', at(24, 16), 45), block('3', 'c', at(25, 9), 30)], quests, at(24, 16));
    expect(p?.rows.map((r) => r.title)).toEqual(['Math', 'Email']);
    expect(p).toMatchObject({ day: 'today', isToday: true, more: 1 });
  });
  it('shows the next day that has work when today has none', () => {
    const p = planPreview([block('1', 'a', at(24, 9), 45), block('3', 'c', at(25, 9), 30)], quests, at(24, 20));
    expect(p).toMatchObject({ day: 'tomorrow', isToday: false, more: 0 });
  });
  it('counts past midnight as today while today’s time lasts', () => {
    const plan = [block('1', 'a', at(24, 23, 20), 60), block('2', 'b', at(25, 0, 25), 10), block('3', 'c', at(25, 9), 30)];
    expect(planPreview(plan, quests, at(24, 23), at(25, 1))).toMatchObject({ isToday: true, more: 1, rows: [{ title: 'Math' }, { title: 'Email' }] });
    expect(planPreview(plan, quests, at(24, 23))?.rows).toHaveLength(1);
  });
  it('shows five at most, and nothing for a plan with no work', () => {
    const many = Array.from({ length: 8 }, (_, i) => block(String(i), 'a', at(24, 9 + i), 30));
    expect(planPreview(many, quests, at(24, 8))?.rows).toHaveLength(5);
    expect(planPreview([block('x', null, at(24, 9), 30, 'break')], quests, at(24, 8))).toBeNull();
  });
});

describe('loseTime (the pretend slip)', () => {
  const row = (id: string, start: number, min: number) => ({ id, title: id, startMs: start, endMs: start + min * 60_000, reason: null });
  const rows = [row('math', at(24, 16), 45), row('email', at(24, 16, 50), 10)];
  it('moves what fits up in line, and the rest to another day', () => {
    const [math, email] = loseTime(rows, [], 30, at(24, 17));
    expect(math?.startMs).toBeNull();
    expect(email?.startMs).toBe(at(24, 16, 30));
  });
  it('keeps the order and the five minutes between when all of it fits', () => {
    expect(loseTime(rows, [], 30, at(24, 18)).map((r) => r.startMs)).toEqual([at(24, 16, 30), at(24, 17, 20)]);
  });
  it('steps around a time the member is not free', () => {
    const taken = [{ startMs: at(24, 17), endMs: at(24, 18) }];
    expect(loseTime(rows, taken, 30, at(24, 20)).map((r) => r.startMs)).toEqual([at(24, 18), at(24, 18, 50)]);
  });
  it('loses less of a short day', () => {
    expect(minutesToLose(rows, at(24, 17))).toBe(30);
    expect(minutesToLose(rows, at(24, 16, 30))).toBe(15);
  });
});

describe('what the opening says about time', () => {
  it('counts up to the number its source gives', () => {
    expect(TIME_FACTS.map((f) => f.at(1))).toEqual(['8h 15m', '47 sec', '25 min', '33%+']);
    expect(TIME_FACTS.map((f) => f.at(0))).toEqual(['0h 00m', '0 sec', '0 min', '0%+']);
    for (const f of TIME_FACTS) expect(f.source.url).toMatch(/^https:/);
  });
  it('turns minutes a day into waking days a year', () => {
    expect(wakingDays(0)).toBe(0);
    expect(wakingDays(30)).toBe(11);
    expect(wakingDays(120)).toBe(46);
    // Every waking minute is every day.
    expect(wakingDays(16 * 60)).toBe(365);
  });
  it('says the date those days run to', () => {
    expect(runsTo(31)).toBe('January 31');
    expect(runsTo(46)).toBe('February 15');
    expect(runsTo(365)).toBe('December 31');
  });
  it('writes a length the way the app does', () => {
    expect([0, 45, 60, 90].map(spanText)).toEqual(['0m', '45m', '1h', '1h 30m']);
  });
});

describe('the worlds on offer', () => {
  const line = (id: string, order: number) => ({ id, order, name: `${id} line`, journey: `${id} journey` }) as Line;
  it('has a mood for each, and still offers one it has no words for', () => {
    const worlds = worldsOf([line('night', 0), line('brandnew', 9), line('spire', 5)]);
    expect(worlds.map((w) => w.id)).toEqual(['spire', 'night', 'brandnew']);
    expect(worlds[1]).toMatchObject({ mood: 'Quiet', name: 'night line' });
    expect(worlds[2]).toMatchObject({ mood: 'brandnew line', feel: 'brandnew journey' });
  });
});
