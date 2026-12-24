/**
 * The Journey: the next station (in fog that lifts as the train gets closer),
 * what would reach it, today's bounty, the postcards so far, and how the
 * member's time calls are going.
 */

import { RotateCcw } from 'lucide-react';
import { PageHeading } from '../components/PageHeading';
import { BountyBoard, StartButton } from '../journey/BountyBoard';
import { PlacePicture } from '../journey/PlacePicture';
import { TrackLine } from '../journey/TrackLine';
import { habitText, legPct, questsAway } from '../journey/journeyWords';
import { COURIER, STATIONS, placeAt } from '../journey/stations';
import { useJourneyLoaded } from '../journey/useJourneyLoaded';
import type { JourneyDTO } from '../lib/api';
import { PAGES } from '../lib/names';
import { useJourneyStore } from '../store/useJourneyStore';

export default function Journey() {
  useJourneyLoaded();
  const { journey, bounty, failed, load } = useJourneyStore();

  return (
    <div className="page flex flex-col gap-7">
      <PageHeading page={PAGES.journey} />
      {!journey || !bounty ? (
        failed ? (
          <div className="panel px-5 py-8 text-center" role="alert">
            <p className="font-semibold">Couldn’t load the journey</p>
            <p className="mt-1 text-sm text-(--color-muted)">The train is where you left it.</p>
            <button type="button" onClick={() => void load()} className="btn-primary mt-4">
              <RotateCcw size={15} aria-hidden /> Try again
            </button>
          </div>
        ) : (
          <div aria-busy="true" aria-label="Loading the journey" className="flex flex-col gap-4">
            <div className="skeleton h-72" />
            <div className="skeleton h-28" />
          </div>
        )
      ) : (
        <>
          <NextStation journey={journey} />
          <section aria-labelledby="bounty-title">
            <h2 id="bounty-title" className="section-label mb-2.5">Today’s bounty</h2>
            <div className="panel rows overflow-hidden">
              <BountyBoard bounty={bounty} />
            </div>
          </section>
          <Album journey={journey} />
          <section aria-labelledby="calls-title">
            <h2 id="calls-title" className="section-label mb-2.5">Calling your time</h2>
            <div className="panel px-4 py-3.5">
              {journey.calls.calls > 0 && (
                <p className="text-[15px] font-semibold">
                  <span className="tnum">{journey.calls.landed}</span> of your last <span className="tnum">{journey.calls.calls}</span> {journey.calls.calls === 1 ? 'call' : 'calls'} landed
                </p>
              )}
              <p className="text-sm text-(--color-muted)">{habitText(journey.calls)}</p>
            </div>
          </section>
          <p className="text-[13px] text-(--color-muted)">
            A quest moves the train 1 km for every XP it earns. Trophy XP counts for your rank, not for the train. The train never goes backwards for a day off.
          </p>
        </>
      )}
    </div>
  );
}

function NextStation({ journey }: { journey: JourneyDTO }) {
  const { next, reach, stops, km } = journey;
  const pct = legPct(journey);
  const place = placeAt(next.index);
  const last = stops[stops.length - 1];
  const away = questsAway(next.toGo, journey.typicalXP);
  return (
    <section aria-labelledby="next-title" className="panel overflow-hidden">
      <div className="relative aspect-[16/9] overflow-hidden sm:aspect-[21/9]">
        <PlacePicture index={next.index} clear={(pct / 100) * 0.9} />
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 px-6 text-center text-white">
          <h2 id="next-title" className="section-label" style={{ color: 'rgba(255,255,255,0.86)' }}>Next station</h2>
          <p className="mt-1.5 max-w-sm text-lg font-semibold leading-snug [text-wrap:balance]">{place.hint}</p>
        </div>
      </div>
      <div className="px-4 pb-4 pt-3.5">
        <TrackLine pct={pct} label={`${Math.round(pct)}% of the way to the next station`} />
        <div className="mt-1.5 flex items-baseline justify-between gap-4 text-[13px] text-(--color-muted)">
          <span>{last ? placeAt(last.index).name : 'Departure'} · <span className="tnum">{km.toLocaleString()} km</span></span>
          <span className="text-right">
            <span className="tnum font-semibold text-(--color-text)">{next.toGo} km to go</span>
            {away && reach.length === 0 ? ` · ${away.toLowerCase()}` : ''}
          </span>
        </div>
      </div>
      {reach.length > 0 && (
        <div className="border-t border-(--color-border)">
          <p className="px-4 pt-3 text-[13px] text-(--color-muted)">
            {reach.length === 1 ? 'Finish this one and you arrive' : 'Finish any one of these and you arrive'}
          </p>
          <div className="rows">
            {reach.map((q) => (
              <div key={q.id} className="flex items-center gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold leading-snug">{q.title}</p>
                  <p className="tnum text-[12px] text-(--color-muted)">{q.minutes} min · {q.xp} km</p>
                </div>
                <StartButton offer={q} />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function Album({ journey }: { journey: JourneyDTO }) {
  const read = useJourneyStore((s) => s.read);
  const openCard = useJourneyStore((s) => s.openCard);
  const stops = [...journey.stops].reverse();
  const written = Math.min(stops.length, STATIONS.length);
  return (
    <section aria-labelledby="album-title">
      <div className="mb-2.5 flex items-baseline gap-2">
        <h2 id="album-title" className="section-label flex-1">Postcards</h2>
        <span className="text-[13px] text-(--color-muted)">
          <span className="tnum">{written} of {STATIONS.length}</span> of the story
        </span>
      </div>
      {stops.length === 0 ? (
        <p className="panel px-4 py-3.5 text-sm text-(--color-muted)">
          {COURIER} is carrying a letter with nobody’s name on it, and writes to you from every station. The first one is a single quest away.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {stops.map((s) => {
            const place = placeAt(s.index);
            const fresh = !read.includes(s.index);
            return (
              <li key={s.index}>
                <button
                  type="button"
                  onClick={() => openCard(s.index)}
                  aria-haspopup="dialog"
                  aria-label={`${fresh ? 'New postcard' : 'Postcard'} from ${place.name}`}
                  className="block w-full rounded-[3px] p-1.5 text-left transition-[scale] duration-150 active:scale-[0.98]"
                  style={{ background: '#f7eedb', color: '#2a2233' }}
                >
                  <span className="relative block aspect-[3/2] overflow-hidden rounded-[2px]">
                    <PlacePicture index={s.index} />
                    {fresh && (
                      <span className="status absolute left-1.5 top-1.5 rounded-[2px] px-1.5 py-0.5" style={{ background: 'var(--color-primary)', color: 'var(--color-on-primary)' }}>
                        New
                      </span>
                    )}
                  </span>
                  <span className="block px-1 pb-0.5 pt-1.5">
                    <span className="block truncate text-[14px] font-bold">{place.name}</span>
                    <span className="block text-[12px]" style={{ color: '#6b5f6e' }}>
                      {new Date(s.arrivedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
