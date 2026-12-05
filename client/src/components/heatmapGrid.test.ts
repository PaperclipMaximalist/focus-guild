import { describe, expect, it } from 'vitest';
import { heatGrid } from './heatmapGrid';

// Saturday 5 December 2026, late morning, local time.
const DEC_5 = new Date(2026, 11, 5, 11, 30).getTime();

describe('heatGrid: month names (S4.12)', () => {
  it('names December, whose 1st falls mid-week, at the column that holds it', () => {
    const g = heatGrid([], 12, DEC_5);
    const dec = g.monthLabels.find((m) => m.label === 'Dec');
    expect(dec).toBeDefined();
    expect(g.columns[dec!.col]!.some((c) => c.date.getMonth() === 11 && c.date.getDate() === 1)).toBe(true);
    // The last column is this week (Sun 29 Nov to Sat 5 Dec), so Dec is named there.
    expect(dec!.col).toBe(11);
    expect(g.monthLabels.map((m) => m.label)).toEqual(['Sep', 'Oct', 'Nov', 'Dec']);
  });

  it('names each month once, in order, at the first column with its 1st', () => {
    const g = heatGrid([], 12, DEC_5);
    for (const m of g.monthLabels.slice(1)) {
      const firstCol = g.columns.findIndex((col) => col.some((c) => c.date.getDate() === 1 && c.date.toLocaleString('en', { month: 'short' }) === m.label));
      expect(m.col).toBe(firstCol);
    }
  });

  it('names the first column’s month only when the next name is two columns away or more', () => {
    // 12 weeks ending Sat 5 Dec start on Sun 13 Sep; Oct 1 is in column 2.
    const g = heatGrid([], 12, DEC_5);
    expect(g.monthLabels[0]).toEqual({ col: 0, label: 'Sep' });
    // 10 weeks start on Sun 27 Sep: Oct 1 is in column 0 itself.
    const g10 = heatGrid([], 10, DEC_5);
    expect(g10.monthLabels[0]).toEqual({ col: 0, label: 'Oct' });
    expect(g10.monthLabels.filter((m) => m.col === 0)).toHaveLength(1);
  });
});

describe('heatGrid: counts', () => {
  it('counts each day, today included, and leaves the days ahead out of the totals', () => {
    const g = heatGrid(
      [new Date(2026, 11, 5, 9).toISOString(), new Date(2026, 11, 5, 10).toISOString(), new Date(2026, 11, 1, 9).toISOString(), 'nonsense'],
      12,
      DEC_5,
    );
    expect(g.total).toBe(3);
    expect(g.bestDay).toBe(2);
    const last = g.columns[11]!;
    expect(last[6]!.date.getDate()).toBe(5);
    expect(last[6]!.count).toBe(2);
    expect(last[6]!.inFuture).toBe(false);
  });
});
