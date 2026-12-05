/**
 * The Consistency heatmap's grid, as a plain function so it can be tested:
 * week columns (Sunday to Saturday) ending with this week, each day's count,
 * and where each month's name goes.
 *
 * A month is named at the first column that holds its 1st (S4.12: before,
 * only a column that started on a new month was named, so December, whose
 * 1st fell mid-week, had no name though today was in it). The first column
 * also names its own month when the next name is at least two columns away.
 */

export interface HeatCell {
  date: Date;
  count: number;
  inFuture: boolean;
}

export interface HeatGrid {
  columns: HeatCell[][];
  maxCount: number;
  total: number;
  bestDay: number;
  monthLabels: Array<{ col: number; label: string }>;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function heatGrid(completions: string[], weeks: number, now: number): HeatGrid {
  const counts = new Map<string, number>();
  for (const iso of completions) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) continue;
    const k = dayKey(d);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }

  // This week's Saturday, then back `weeks` weeks.
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const end = new Date(today);
  end.setDate(end.getDate() + (6 - end.getDay()));
  const start = new Date(end);
  start.setDate(start.getDate() - (weeks * 7 - 1));

  const columns: HeatCell[][] = [];
  const cursor = new Date(start);
  let maxCount = 0;
  let total = 0;
  let bestDay = 0;
  const firsts: Array<{ col: number; label: string }> = [];

  for (let w = 0; w < weeks; w += 1) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const date = new Date(cursor);
      const count = counts.get(dayKey(date)) ?? 0;
      const inFuture = date.getTime() > today.getTime();
      if (!inFuture) {
        total += count;
        if (count > bestDay) bestDay = count;
      }
      if (count > maxCount) maxCount = count;
      col.push({ date, count, inFuture });
      if (date.getDate() === 1) firsts.push({ col: w, label: MONTHS[date.getMonth()]! });
      cursor.setDate(cursor.getDate() + 1);
    }
    columns.push(col);
  }

  const monthLabels = [...firsts];
  const startsWithFirst = firsts[0]?.col === 0;
  if (!startsWithFirst && columns.length > 0 && (firsts.length === 0 || firsts[0]!.col >= 2)) {
    monthLabels.unshift({ col: 0, label: MONTHS[columns[0]![0]!.date.getMonth()]! });
  }
  return { columns, maxCount, total, bestDay, monthLabels };
}
