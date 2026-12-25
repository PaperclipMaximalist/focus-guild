import { describe, expect, it } from 'vitest';
import {
  QUESTS_PER_CARD,
  WRITTEN_STATIONS,
  arrivedBetween,
  journeyStops,
  journeyTotals,
  kmOf,
  stationKm,
  stationsReached,
  typicalQuestXP,
  type JourneyEvent,
} from './journey.js';

const T0 = Date.UTC(2026, 11, 24, 9);
let n = 0;
const ev = (amount: number, minute: number, over: Partial<JourneyEvent> = {}): JourneyEvent => {
  n += 1;
  return { amount, createdAt: new Date(T0 + minute * 60_000), reason: 'quest_complete', questId: `q${n}`, title: `Quest ${n}`, ...over };
};

describe('the line', () => {
  it('has the first station one small quest away, and never gets shorter between stations past the start', () => {
    expect(stationKm(0)).toBe(5);
    for (let i = 1; i < WRITTEN_STATIONS + 5; i += 1) expect(stationKm(i)).toBeGreaterThan(stationKm(i - 1));
  });

  it('goes on past the written stations', () => {
    const last = stationKm(WRITTEN_STATIONS - 1);
    expect(stationKm(WRITTEN_STATIONS)).toBe(last + 200);
    expect(stationKm(WRITTEN_STATIONS + 9)).toBe(last + 2000);
  });

  it('counts a station as reached exactly at its distance', () => {
    expect(stationsReached(4)).toBe(0);
    expect(stationsReached(5)).toBe(1);
    expect(stationsReached(29)).toBe(1);
    expect(stationsReached(30)).toBe(2);
  });

  it('says which stations a gain reached, and none for a loss', () => {
    expect(arrivedBetween(0, 4)).toEqual([]);
    expect(arrivedBetween(4, 12)).toEqual([0]);
    expect(arrivedBetween(4, 75)).toEqual([0, 1, 2]);
    expect(arrivedBetween(75, 4)).toEqual([]);
  });
});

describe('journeyStops', () => {
  it('names on each card the quests that covered that stretch', () => {
    const a = ev(2, 1, { title: 'Email Ms. Chan' });
    const b = ev(4, 2, { title: 'Math set' });
    const c = ev(30, 3, { title: 'History essay' });
    const stops = journeyStops([c, a, b]);
    expect(stops.map((s) => s.index)).toEqual([0, 1]);
    expect(stops[0]!.quests.map((q) => q.title)).toEqual(['Math set', 'Email Ms. Chan']);
    expect(stops[0]!.arrivedAt).toEqual(b.createdAt);
    expect(stops[1]!.quests).toEqual([{ title: 'History essay', xp: 30 }]);
  });

  it('does not move for a trophy', () => {
    const events = [ev(4, 1), ev(750, 2, { questId: null, title: null, reason: 'achievement:unbreakable' })];
    expect(kmOf(events)).toBe(4);
    expect(journeyStops(events)).toEqual([]);
  });

  it('adds up a quest that earned more than once', () => {
    const piano = { questId: 'log', title: 'Practice piano', reason: 'hours_logged' };
    expect(journeyStops([ev(2, 1, piano), ev(4, 2, piano)])[0]!.quests).toEqual([{ title: 'Practice piano', xp: 6 }]);
  });

  it('names a quest that passes two stations on both cards', () => {
    const stops = journeyStops([ev(48, 1, { title: 'Dentist' })]);
    expect(stops.map((s) => s.quests.map((q) => q.title))).toEqual([['Dentist'], ['Dentist']]);
  });

  it('lists the longest stretches and counts the rest', () => {
    const start = ev(5, 0);
    const many = Array.from({ length: QUESTS_PER_CARD + 3 }, (_, i) => ev(3, i + 1));
    const [, second] = journeyStops([start, ...many, ev(4, 99)]);
    expect(second!.quests).toHaveLength(QUESTS_PER_CARD);
    expect(second!.quests[0]!.xp).toBe(4);
    expect(second!.more).toBe(4);
  });

  it('agrees with stationsReached for any history', () => {
    const events = Array.from({ length: 120 }, (_, i) => ev(1 + ((i * 37) % 41), i));
    for (const k of [0, 1, 7, 50, 120]) {
      const some = events.slice(0, k);
      expect(journeyStops(some)).toHaveLength(stationsReached(kmOf(some)));
    }
  });
});

describe('what the page says about it', () => {
  it('takes the middle quest of the last ones, not trophies', () => {
    expect(typicalQuestXP([])).toBeNull();
    expect(typicalQuestXP([ev(5, 1), ev(9, 2), ev(40, 3), ev(500, 4, { reason: 'achievement:centurion' })])).toBe(9);
  });

  it('counts what was finished, and remembers the first one still known', () => {
    const t = journeyTotals([ev(5, 3), ev(5, 2, { title: 'Call the dentist' }), ev(5, 1, { title: null }), ev(9, 1, { reason: 'hours_logged' })]);
    expect(t.finished).toBe(3);
    expect(t.first?.title).toBe('Call the dentist');
  });
});
