import { describe, expect, it } from 'vitest';
import { bestHours, letterWeek, longWait } from './weekLetter.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const PST = 480;
/** An instant from a Pacific wall-clock time in December 2026 (the 21st is a Monday). */
const pst = (d: number, h: number) => Date.UTC(2026, 11, d, h) + PST * 60_000;

describe('letterWeek', () => {
  it('is last week until Sunday at five, then this one', () => {
    expect(letterWeek(pst(24, 14), PST).key).toBe('2026-12-14');
    expect(letterWeek(pst(27, 16), PST).key).toBe('2026-12-14');
    expect(letterWeek(pst(27, 17), PST).key).toBe('2026-12-21');
    expect(letterWeek(pst(28, 0), PST).key).toBe('2026-12-21');
  });
  it('runs Monday to Monday on the member’s clock', () => {
    const w = letterWeek(pst(24, 14), PST);
    expect(w.start).toBe(pst(14, 0));
    expect(w.end).toBe(pst(21, 0));
  });
});

describe('bestHours', () => {
  const at = (h: number, n: number) => Array.from({ length: n }, (_, i) => pst(1 + i, h));
  it('needs twelve quests and a real lean', () => {
    expect(bestHours(at(16, 11), PST)).toBeNull();
    expect(bestHours([...at(16, 4), ...at(17, 4), ...at(9, 4)], PST)).toEqual({ from: 16, to: 18, count: 8, of: 12 });
    expect(bestHours([7, 9, 11, 13, 15, 17, 19, 21, 8, 12, 16, 20].map((h) => pst(3, h)), PST)).toBeNull();
  });
  it('can run past midnight', () => {
    const p = bestHours([...at(23, 7), ...at(0, 7)], PST)!;
    expect(p.count).toBe(14);
    expect(p.to).toBeLessThan(p.from);
  });
});

describe('longWait', () => {
  const f = (title: string, days: number, putOff: number) => ({ title, createdAt: pst(20, 9) - days * DAY, finishedAt: pst(20, 9), putOff });
  it('names the one that waited, and nothing when none did', () => {
    expect(longWait([f('new', 1, 0), f('once', 3, 1)])).toBeNull();
    expect(longWait([f('old', 9, 0), f('avoided', 5, 4)])).toMatchObject({ title: 'avoided', days: 5, putOff: 4 });
  });
});
