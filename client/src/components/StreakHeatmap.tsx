/**
 * StreakHeatmap — a GitHub-style contribution graph of daily quest
 * completions over the last ~12 weeks. Columns are weeks (Sun-anchored),
 * rows are weekdays; cell intensity scales with that day's completion count.
 *
 * Pure presentational: give it a list of ISO completion timestamps.
 */

import { useMemo, useState } from 'react';
import { heatGrid } from './heatmapGrid';

interface Props {
  /** ISO date strings of completions (e.g. quest.completedAt). */
  completions: string[];
  /** How many weeks back to show. Default 12. */
  weeks?: number;
}

// 5-stop intensity ramp from "nothing" to "max".
const RAMP = [
  'rgba(255,255,255,0.05)',
  'color-mix(in srgb, var(--color-primary) 30%, transparent)',
  'color-mix(in srgb, var(--color-primary) 52%, transparent)',
  'color-mix(in srgb, var(--color-primary) 76%, transparent)',
  'var(--color-primary)',
];

/** The weekday rail's width, and the largest a day's square grows to on a wide card. */
const RAIL_PX = 18;
const MAX_CELL_PX = 48;
const MIN_CELL_PX = 10;
const GAP_PX = 3;

export function StreakHeatmap({ completions, weeks = 12 }: Props) {
  // The grid and the month names (each month named at the column with its 1st, S4.12).
  // The clock is read once, when the card is shown.
  const [openedAt] = useState(() => Date.now());
  const { columns, maxCount, total, bestDay, monthLabels } = useMemo(
    () => heatGrid(completions, weeks, openedAt),
    [completions, weeks, openedAt],
  );

  const level = (count: number): string => {
    if (count <= 0) return RAMP[0]!;
    if (maxCount <= 1) return RAMP[4]!;
    const t = count / maxCount;
    if (t <= 0.25) return RAMP[1]!;
    if (t <= 0.5) return RAMP[2]!;
    if (t <= 0.75) return RAMP[3]!;
    return RAMP[4]!;
  };

  // The squares share the card's width (S4.12: they were a fixed 10 px, a
  // quarter of a laptop's card), up to MAX_CELL_PX each.
  const template = `${RAIL_PX}px repeat(${weeks}, minmax(${MIN_CELL_PX}px, 1fr))`;
  const maxWidth = RAIL_PX + weeks * (MAX_CELL_PX + GAP_PX);
  const minWidth = RAIL_PX + weeks * (MIN_CELL_PX + GAP_PX);

  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <span className="text-xs" style={{ color: 'var(--color-muted)' }}>
          {total} completed in {weeks} weeks · best day {bestDay}
        </span>
      </div>

      <div className="overflow-x-auto pb-1">
        <div style={{ minWidth, maxWidth }}>
          {/* Month labels, on the same columns as the squares. */}
          <div className="grid h-4" style={{ gridTemplateColumns: template, columnGap: GAP_PX }}>
            {monthLabels.map((m) => (
              <span
                key={`${m.col}-${m.label}`}
                className="whitespace-nowrap text-[11px] leading-none"
                style={{ gridColumn: m.col + 2, gridRow: 1, color: 'var(--color-muted)' }}
              >
                {m.label}
              </span>
            ))}
          </div>

          <div className="grid" style={{ gridTemplateColumns: template, gap: GAP_PX }}>
            {/* Weekday rail */}
            <div className="grid text-[11px]" style={{ gridTemplateRows: 'repeat(7, 1fr)', gap: GAP_PX, color: 'var(--color-muted)' }}>
              {['', 'M', '', 'W', '', 'F', ''].map((l, i) => (
                <span key={i} className="flex items-center leading-none">{l}</span>
              ))}
            </div>

            {/* Week columns */}
            {columns.map((col, ci) => (
              <div key={ci} className="grid" style={{ gridTemplateRows: 'repeat(7, auto)', gap: GAP_PX }}>
                {col.map((cell, ri) => (
                  <div
                    key={ri}
                    title={cell.inFuture ? '' : `${cell.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${cell.count} done`}
                    className="aspect-square w-full rounded-[2px]"
                    style={{
                      background: cell.inFuture ? 'transparent' : level(cell.count),
                      outline: cell.count > 0 && !cell.inFuture ? '1px solid rgba(255,255,255,0.06)' : 'none',
                    }}
                  />
                ))}
              </div>
            ))}
          </div>

          {/* Legend */}
          <div className="flex items-center gap-1 mt-2 text-[11px]" style={{ marginLeft: RAIL_PX + GAP_PX, color: 'var(--color-muted)' }}>
            <span>Less</span>
            {RAMP.map((c, i) => (
              <span key={i} className="rounded-[2px]" style={{ width: 10, height: 10, background: c }} />
            ))}
            <span>More</span>
          </div>
        </div>
      </div>
    </div>
  );
}
