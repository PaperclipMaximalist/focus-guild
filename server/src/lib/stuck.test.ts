import { describe, expect, it } from 'vitest';
import { BLOCKERS, GOING_MS, bestWay, fits, isBlocker, smallestQuest, wayRecords, type Effort, type StuckTry } from './stuck.js';

const NOW = Date.UTC(2026, 11, 24, 20);
const DAY = 86_400_000;
const tryAt = (daysAgo: number, over: Partial<StuckTry> = {}): StuckTry => ({ at: NOW - daysAgo * DAY, questId: 'q', blocker: 'boring', way: 'pair', ...over });
const focus = (at: number, minutes: number, questId = 'q'): Effort => ({ at, questId, minutes, done: false });

describe('wayRecords', () => {
  it('starts with two ways for every blocker, in their written order', () => {
    const r = wayRecords([], [], NOW);
    for (const b of BLOCKERS) expect(r[b]).toHaveLength(2);
    expect(r.boring.map((w) => w.way)).toEqual(['pair', 'race']);
  });

  it('counts five focused minutes, or finishing it, within a day', () => {
    const tries = [tryAt(9), tryAt(7), tryAt(5), tryAt(3)];
    const efforts = [
      focus(tries[0]!.at + 60_000, 3), focus(tries[0]!.at + 120_000, 2),
      { at: tries[1]!.at + 60_000, questId: 'q', minutes: 0, done: true },
      focus(tries[2]!.at + 60_000, 4),
      focus(tries[3]!.at + GOING_MS + 1, 50),
    ];
    expect(wayRecords(tries, efforts, NOW).boring[0]).toEqual({ way: 'pair', tried: 4, worked: 2 });
  });

  it('does not count work on another quest, or from before asking', () => {
    const t = tryAt(2);
    expect(wayRecords([t], [focus(t.at + 1, 30, 'other'), focus(t.at - 1, 30)], NOW).boring.find((w) => w.way === 'pair')).toMatchObject({ tried: 1, worked: 0 });
  });

  it('does not call one from a moment ago a miss', () => {
    expect(wayRecords([tryAt(0.1)], [], NOW).boring[0]).toMatchObject({ tried: 0 });
  });

  it('puts what has worked first, and one lucky try does not beat a longer record', () => {
    const race = tryAt(1.5, { way: 'race', questId: 'r' });
    expect(wayRecords([race], [focus(race.at + 1, 10, 'r')], NOW).boring[0]!.way).toBe('race');
    const pairs = [3, 4, 5, 6, 7, 8].map((d) => tryAt(d));
    const efforts = [focus(race.at + 1, 10, 'r'), ...pairs.slice(0, 5).map((t) => focus(t.at + 1, 10))];
    expect(wayRecords([race, ...pairs], efforts, NOW).boring[0]!.way).toBe('pair');
  });
});

describe('bestWay', () => {
  it('needs three tries and two in three', () => {
    const tries = [2, 3, 4].map((d) => tryAt(d));
    const two = tries.slice(0, 2).map((t) => focus(t.at + 1, 10));
    expect(bestWay(wayRecords(tries.slice(0, 2), two, NOW))).toBeNull();
    expect(bestWay(wayRecords(tries, two, NOW))).toEqual({ blocker: 'boring', way: 'pair', tried: 3, worked: 2 });
    expect(bestWay(wayRecords(tries, two.slice(0, 1), NOW))).toBeNull();
  });
});

describe('names from outside', () => {
  it('only takes a known blocker with one of its own ways', () => {
    expect(isBlocker('boring')).toBe(true);
    expect(isBlocker('toString')).toBe(false);
    expect(fits('boring', 'pair')).toBe(true);
    expect(fits('boring', 'easier')).toBe(false);
  });
});

describe('smallestQuest', () => {
  const q = (id: string, estimatedMinutes: number, over = {}) => ({ id, title: id, estimatedMinutes, parentQuestId: null as string | null, isRecurring: false, ...over });
  it('skips routines, hour logs and quests with open steps, and takes a step', () => {
    const open = [q('round', 5, { isRecurring: true }), q('log', 0), q('parent', 8), q('step', 12, { parentQuestId: 'parent' }), q('big', 60)];
    expect(smallestQuest(open)?.id).toBe('step');
  });
  it('never offers the quest itself or one of its steps as the easier one', () => {
    const open = [q('a', 40), q('b', 20), q('a1', 5, { parentQuestId: 'a' })];
    expect(smallestQuest(open, 31, 'a')?.id).toBe('b');
    expect(smallestQuest([q('a', 40)], 31, 'a')).toBeNull();
  });
});
