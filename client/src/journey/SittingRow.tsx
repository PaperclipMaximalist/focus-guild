/**
 * On the timer's screen during a sitting that is today's bounty: what claims
 * it, then that it is enough. The XP comes when the time is saved.
 */

import { Target } from 'lucide-react';
import { unloggedMinutes, type ActiveSession } from '../store/useTimerStore';

export function SittingRow({ session, now, needs }: { session: ActiveSession; now: number; needs: number }) {
  const enough = (session.loggedMinutes ?? 0) + unloggedMinutes(session, now) >= needs;
  return (
    <p className="mt-6 flex items-center justify-center gap-2 px-4 text-center text-sm text-(--color-muted)" role="status">
      <Target size={15} className="shrink-0" style={enough ? { color: 'var(--color-green)' } : undefined} aria-hidden />
      {enough ? 'Enough for the bounty. Stop, or keep going.' : `${needs} min on this claims the bounty, finished or not.`}
    </p>
  );
}
