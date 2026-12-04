/**
 * Shown while a calendar somewhere still asks for the plan with an old link.
 *
 * Until November 2026 the plan feed link carried the personal access token,
 * which opens the whole account. Those links were switched off at once, with
 * no grace period, so the calendar that used one has gone quiet without
 * saying why. The server notes when one is asked for (`oldFeedLinkSeenAt`),
 * and this says what to do. The last step, a new personal token, is the one
 * that matters: it is what makes the old link worthless, and it is what clears
 * the notice.
 */

import { Link } from 'react-router-dom';
import { TriangleAlert, X } from 'lucide-react';
import { oldLinkSeenDate } from '../lib/planFeed';
import { PAGES } from '../lib/names';

interface Props {
  seenAt: string | null;
  /** On Connections itself: the token is "under Inbox, below". */
  onConnections?: boolean;
  /** Away from the plan link (Today): step 1 points at Connections instead of "here". */
  away?: boolean;
  /** Shown with a close button that calls this (Today shows it once). */
  onDismiss?: () => void;
}

export function OldFeedLinkNotice({ seenAt, onConnections = false, away = false, onDismiss }: Props) {
  const date = oldLinkSeenDate(seenAt);
  if (!date) return null;
  return (
    <div
      role="status"
      className="relative flex gap-2.5 rounded-(--radius-card) border p-3 text-[13px] leading-snug"
      style={{ borderColor: 'var(--color-gold)', background: 'var(--color-surface)' }}
    >
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="icon-btn absolute right-1.5 top-1.5" aria-label="Hide this notice">
          <X size={16} aria-hidden />
        </button>
      )}
      <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" style={{ color: 'var(--color-gold)' }} />
      <div className={`flex min-w-0 flex-col gap-1.5 ${onDismiss ? 'pr-8' : ''}`}>
        <p className="font-semibold">A calendar is still using an old plan link, and it has stopped working.</p>
        <ol className="list-decimal pl-4">
          <li>
            Make a new plan link
            {away ? (
              <>
                {' '}on <Link to={PAGES.connections.path} className="underline underline-offset-2">{PAGES.connections.label}</Link>
              </>
            ) : (
              ' here'
            )}
            .
          </li>
          <li>In your calendar, remove the old Focus Guild calendar and subscribe again with the new link.</li>
        </ol>
        {/* What clears this notice: a new personal token makes the old link worthless (server: integrations.ts). */}
        <p className="text-(--color-muted)">
          It last asked on {date}. This notice goes away once you make a new personal token
          {onConnections ? ' under Inbox, below' : <> on <Link to={PAGES.connections.path} className="underline underline-offset-2">{PAGES.connections.label}</Link></>}.
        </p>
      </div>
    </div>
  );
}
