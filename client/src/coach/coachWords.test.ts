import { describe, expect, it } from 'vitest';
import type { LetterDTO } from '../lib/api';
import { leftWhen, longWaitText, noticedTexts, recordText, repairText, shareNumbers, spelled, weekRange, weekText } from './coachWords';
import { spreadDates } from './spread';

const letter = (over: Partial<LetterDTO> = {}): LetterDTO => ({
  week: '2026-12-14', finished: 14, moreThanLastWeek: 0, minutes: 380, days: 5, km: 212, stations: [3], longWait: null,
  noticed: { hours: null, way: null, calls: null }, ...over,
});

describe('a way in’s record', () => {
  it('is said only when it has worked', () => {
    expect(recordText({ way: 'pair', tried: 0, worked: 0 })).toBeNull();
    expect(recordText({ way: 'pair', tried: 3, worked: 0 })).toBeNull();
    expect(recordText({ way: 'pair', tried: 1, worked: 1 })).toBe('Got you going last time');
    expect(recordText({ way: 'pair', tried: 4, worked: 3 })).toBe('Got you going 3 of 4 times');
  });
});

describe('the paused streak', () => {
  it('says what is left to do, today or tomorrow', () => {
    expect(repairText({ was: 9, toGo: 2, today: false }).sub).toContain('today and tomorrow');
    expect(repairText({ was: 9, toGo: 1, today: true }).sub).toContain('tomorrow too');
    expect(repairText({ was: 9, toGo: 1, today: false }).sub).toBe('Finish something today and it comes back.');
    expect(repairText({ was: 9, toGo: 0, today: true }).title).toBe('Your 9-day streak can come back');
  });
});

describe('the letter', () => {
  it('says what the week held, and compares only when it is more', () => {
    expect(weekText(letter())).toBe('You finished 14 quests, with 6 h 20 min of focus, on 5 days.');
    expect(weekText(letter({ finished: 1, minutes: 0, days: 1, moreThanLastWeek: 0 }))).toBe('You finished 1 quest on 1 day.');
    expect(weekText(letter({ finished: 0, minutes: 45, days: 2 }))).toBe('You put in 45 min of focus on 2 days.');
    expect(weekText(letter({ moreThanLastWeek: 4 }))).toContain('4 more than the week before');
  });
  it('names the quest that had waited', () => {
    const finishedAt = new Date(2026, 11, 17, 15).getTime();
    expect(longWaitText({ title: 'Dentist', days: 23, putOff: 0, finishedAt })).toMatch(/“Dentist” had been on your list for 23 days\. On .+ you did it\./);
    expect(longWaitText({ title: 'Dentist', days: 23, putOff: 4, finishedAt })).toContain('put off 4 times');
  });
  it('states a pattern with its count', () => {
    expect(noticedTexts(letter().noticed)).toEqual([]);
    const all = noticedTexts({ hours: { from: 15, to: 18, count: 8, of: 12 }, way: { blocker: 'boring', way: 'pair', tried: 4, worked: 3 }, calls: { calls: 6, landed: 2, ratio: 1.4 } });
    expect(all).toHaveLength(3);
    expect(all[0]).toContain('8 of your last 12');
    expect(all[1]).toBe('When a quest is boring, pairing it with something you like got you going 3 of 4 times.');
  });
  it('puts only numbers on the picture, and no empty ones', () => {
    const l = letter({ longWait: { title: 'Therapy homework', days: 9, putOff: 0, finishedAt: 0 } });
    expect(JSON.stringify(shareNumbers(l))).not.toContain('Therapy');
    expect(shareNumbers(letter({ minutes: 0 })).map((n) => n.value)).toEqual(['14', '212 km']);
  });
});

describe('small words', () => {
  it('spells lengths and weeks', () => {
    expect([spelled(0), spelled(45), spelled(60), spelled(95)]).toEqual(['0 min', '45 min', '1 h', '1 h 35 min']);
    expect(weekRange('2026-12-14')).toMatch(/14.* to 20$/);
    expect(weekRange('2026-12-28')).toMatch(/28.* to .*3/);
  });
  it('says when a note was left', () => {
    const now = new Date(2026, 11, 24, 9);
    const at = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();
    expect(leftWhen(at(24, 8), now)).toBe('today');
    expect(leftWhen(at(23, 23), now)).toBe('yesterday');
    expect(leftWhen(at(3, 12), now)).toMatch(/^on .*3/);
  });
});

describe('spreadDates', () => {
  const now = new Date(2026, 11, 24, 14);
  const late = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `q${i}`, deadline: new Date(2026, 11, 10, 17).toISOString(), estimatedMinutes: 100 - i }));
  it('gives every quest a date in the next seven days, short ones first, none piled up', () => {
    const out = spreadDates(late(16), now);
    expect(out).toHaveLength(16);
    expect(out[0]!.id).toBe('q15');
    const perDay = new Map<string, number>();
    for (const { deadline } of out) {
      expect(deadline.getTime()).toBeGreaterThan(now.getTime());
      expect(deadline.getTime()).toBeLessThan(new Date(2027, 0, 1).getTime());
      perDay.set(deadline.toDateString(), (perDay.get(deadline.toDateString()) ?? 0) + 1);
    }
    expect(Math.max(...perDay.values())).toBe(3);
  });
  it('starts tomorrow, at the time the deadline had', () => {
    expect(spreadDates(late(1), now)[0]!.deadline).toEqual(new Date(2026, 11, 25, 17));
  });
});
