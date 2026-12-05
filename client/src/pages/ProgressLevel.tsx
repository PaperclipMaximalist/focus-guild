/**
 * The level card at the top of Progress: level, title, XP, streak and the XP
 * multiplier, and the bar to the next level.
 *
 * It was components/LevelBadge.tsx, which showed the multiplier as a bare
 * "1.00×" a newcomer could not read (N4.11). The multiplier now carries its
 * name. Progress is its only user.
 */

import { Flame } from 'lucide-react';
import { levelFromXP, nextLevel, progressToNextLevel } from '../lib/levels';
import { multiplierText } from './progressWords';

export function ProgressLevel({ totalXP, currentStreak, multiplier }: { totalXP: number; currentStreak: number; multiplier: number }) {
  const level = levelFromXP(totalXP);
  const next = nextLevel(totalXP);
  const progress = progressToNextLevel(totalXP);

  return (
    <div className="rounded-xl border border-(--color-border) bg-(--color-surface) p-4">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wide text-(--color-muted)">Level {level.level}</div>
          <div className="text-xl font-semibold" style={{ color: level.accent }}>
            {level.title}
          </div>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold text-(--color-text)">{totalXP.toLocaleString()} XP</div>
          <div className="text-xs text-(--color-muted)">
            <span className="inline-flex flex-wrap items-center justify-end gap-x-1">
              <span className="inline-flex items-center gap-1"><Flame size={12} aria-hidden /> {currentStreak}-day streak</span>
              <span aria-hidden>·</span>
              <span title="A longer streak raises the XP each quest earns">{multiplierText(multiplier)}</span>
            </span>
          </div>
        </div>
      </div>

      {next && (
        <div className="mt-3">
          <div className="h-2 w-full overflow-hidden rounded-full bg-(--color-surface2)">
            <div
              className="h-full rounded-full transition-[width]"
              style={{
                width: `${progress.pct}%`,
                background: level.accent,
              }}
            />
          </div>
          <div className="mt-1 flex justify-between text-xs text-(--color-muted)">
            <span>{progress.earned} / {progress.needed} to {next.title}</span>
            <span>{Math.round(progress.pct)}%</span>
          </div>
        </div>
      )}
    </div>
  );
}
