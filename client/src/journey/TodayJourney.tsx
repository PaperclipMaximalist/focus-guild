/**
 * The journey and the bounty board on Today, in one quiet panel under the
 * quests: how far the next station is, a postcard if one is waiting, and
 * today's bounty.
 */

import { Link } from 'react-router-dom';
import { ChevronRight, Mail } from 'lucide-react';
import { PAGES } from '../lib/names';
import { unreadStops, useJourneyStore } from '../store/useJourneyStore';
import { LetterRow } from '../coach/WeekLetter';
import { BountyBoard } from './BountyBoard';
import { PlacePicture } from './PlacePicture';
import { TrackLine } from './TrackLine';
import { legPct } from './journeyWords';
import { placeAt } from './stations';
import { useJourneyLoaded } from './useJourneyLoaded';

export function TodayJourney() {
  useJourneyLoaded();
  const journey = useJourneyStore((s) => s.journey);
  const bounty = useJourneyStore((s) => s.bounty);
  const read = useJourneyStore((s) => s.read);
  const openCard = useJourneyStore((s) => s.openCard);
  // Never a hole or an error on Today: it is an extra, and the Journey page says when it cannot load.
  if (!journey || !bounty) return null;

  const pct = legPct(journey);
  const unread = unreadStops(journey, read);
  const newest = unread[unread.length - 1];
  return (
    <section className="mt-7" aria-labelledby="journey-title">
      <div className="mb-2.5 flex items-center gap-2">
        <h2 id="journey-title" className="section-label flex-1">{PAGES.journey.label}</h2>
        <Link to={PAGES.journey.path} className="btn-quiet h-8 min-h-0 px-2.5 text-xs">
          Map and postcards <ChevronRight size={14} aria-hidden />
        </Link>
      </div>
      <div className="panel rows overflow-hidden">
        <LetterRow unreadOnly />
        {newest !== undefined && (
          <button
            type="button"
            onClick={() => openCard(newest)}
            aria-haspopup="dialog"
            className="focus-inset flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-white/[0.025]"
          >
            <span className="h-11 w-[66px] shrink-0 overflow-hidden rounded-[3px] border-2" style={{ borderColor: '#f7eedb' }}>
              <PlacePicture index={newest} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold leading-snug">A postcard from {placeAt(newest).name}</span>
              <span className="mt-0.5 block text-[13px] text-(--color-muted)">
                {unread.length > 1 ? `${unread.length} are waiting to be read` : 'Waiting to be read'}
              </span>
            </span>
            <Mail size={18} className="shrink-0" style={{ color: 'var(--color-primary)' }} aria-hidden />
          </button>
        )}
        <div className="flex items-center gap-3 px-3.5 py-3">
          <span className="h-11 w-[66px] shrink-0 overflow-hidden rounded-[3px]">
            <PlacePicture index={journey.next.index} clear={(pct / 100) * 0.9} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-(--color-muted)">
              <span className="tnum font-semibold text-(--color-text)">{journey.next.toGo} km</span> to the next station
            </p>
            <TrackLine pct={pct} label={`${Math.round(pct)}% of the way to the next station`} />
          </div>
        </div>
        <BountyBoard bounty={bounty} compact />
      </div>
    </section>
  );
}
