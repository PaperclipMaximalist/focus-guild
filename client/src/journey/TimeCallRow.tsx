/**
 * "How long will this really take?", on the focus timer's screen for the
 * first few minutes of a session. Optional, and gone once it would no longer
 * be a guess. The result comes with the completion (server lib/timeCall.ts).
 */

import { Hourglass } from 'lucide-react';
import { sfxClick } from '../lib/sfx';
import { focusedMs, useTimerStore, type ActiveSession } from '../store/useTimerStore';
import { CALL_WINDOW_MS, callChoices } from './journeyWords';

export function TimeCallRow({ session, now }: { session: ActiveSession; now: number }) {
  const callTime = useTimerStore((s) => s.callTime);
  const stillAGuess = focusedMs(session, now) < CALL_WINDOW_MS && !session.loggedMinutes;

  if (session.called) {
    return (
      <p className="mt-6 flex flex-wrap items-center justify-center gap-x-2 px-4 text-sm text-(--color-muted)" role="status">
        <Hourglass size={14} aria-hidden />
        <span>
          You called <span className="tnum font-semibold text-(--color-text)">{session.called} min</span>
        </span>
        {stillAGuess && (
          <button type="button" onClick={() => callTime(null)} className="min-h-11 px-1.5 font-semibold underline-offset-2 hover:underline">
            Change
          </button>
        )}
      </p>
    );
  }
  if (!stillAGuess) return null;

  return (
    <div className="mt-6 px-4 text-center" role="group" aria-labelledby="call-title">
      <p id="call-title" className="text-sm font-semibold">How long will this really take?</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {callChoices(session.durationMin).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => {
              sfxClick();
              callTime(n);
            }}
            aria-label={`Call ${n} minutes`}
            className="tnum min-h-11 min-w-12 rounded-md border border-(--color-border-strong) px-3 font-semibold transition-colors hover:bg-(--color-surface2)"
          >
            {n}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-(--color-muted)">Minutes. Land close for extra XP; a miss costs nothing.</p>
    </div>
  );
}
