/**
 * The open postcard, on whatever page is showing: from the arrival notice,
 * Today, or the album on the Journey page. Mounted once in App.tsx.
 */

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MailOpen, X } from 'lucide-react';
import { useDialog } from '../lib/useDialog';
import { sfxClick } from '../lib/sfx';
import { unreadStops, useJourneyStore } from '../store/useJourneyStore';
import { PlacePicture } from './PlacePicture';
import { COURIER, STATIONS, letterText, placeAt } from './stations';

/** A postcard is paper, on every line and look: its own cream and ink, not the app's surface colours. */
const PAPER = '#f7eedb';
const INK = '#2a2233';
const FADED = '#6b5f6e';

export function PostcardHost() {
  const card = useJourneyStore((s) => s.card);
  const close = useJourneyStore((s) => s.closeCard);
  const ref = useDialog(card !== null, close);
  const place = card === null ? null : placeAt(card);
  return (
    <AnimatePresence>
      {card !== null && place && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={close}
          className="fixed inset-0 z-[550] overflow-y-auto bg-black/80 edge:pt-(--safe-top) edge:pb-(--safe-bottom)"
        >
          <div className="grid min-h-full place-items-center p-4">
            <div
              ref={ref}
              role="dialog"
              aria-modal="true"
              aria-label={`Postcard from ${place.name}`}
              tabIndex={-1}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[30rem] outline-none"
            >
              {/* Keyed by the station, so "Next postcard" deals a new card with its letter shut. */}
              <Card key={card} index={card} onClose={close} />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Card({ index, onClose }: { index: number; onClose: () => void }) {
  const journey = useJourneyStore((s) => s.journey);
  const read = useJourneyStore((s) => s.read);
  const openCard = useJourneyStore((s) => s.openCard);
  const [letterOpen, setLetterOpen] = useState(false);
  const place = placeAt(index);
  const stop = journey?.stops.find((s) => s.index === index);
  const unread = unreadStops(journey, read).filter((i) => i !== index);
  const hasLetter = index === STATIONS.length - 1 && !!journey;
  const day = stop ? new Date(stop.arrivedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null;

  return (
    <motion.article
      initial={{ y: 26, rotate: -2.2, scale: 0.96 }}
      animate={{ y: 0, rotate: 0, scale: 1 }}
      transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
      className="relative rounded-[4px] p-2.5 shadow-2xl shadow-black/60 sm:p-3"
      style={{ background: PAPER, color: INK }}
    >
      <div className="relative aspect-[3/2] overflow-hidden rounded-[2px]">
        <PlacePicture index={index} />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the postcard"
          className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-black/45 text-white transition-colors hover:bg-black/65"
        >
          <X size={18} aria-hidden />
        </button>
      </div>

      {day && (
        // The postmark, half over the picture's edge, the way a real one lands.
        <div
          className="absolute right-5 grid h-[74px] w-[74px] -translate-y-1/2 -rotate-12 place-items-center rounded-full border-2 text-center sm:h-[84px] sm:w-[84px]"
          style={{ borderColor: '#b3372e', color: '#b3372e', background: `color-mix(in srgb, ${PAPER} 86%, transparent)` }}
        >
          <span className="tnum grid h-[84%] w-[84%] place-content-center rounded-full border text-[10px] font-bold uppercase leading-[1.25]" style={{ borderColor: '#b3372e' }}>
            <span>{day}</span>
            <span>{stop!.km.toLocaleString()} km</span>
          </span>
        </div>
      )}

      <div className="px-2 pb-2 pt-4 sm:px-3">
        <h2 className="pr-24 text-[1.75rem]">{place.name}</h2>
        <p className="mt-2.5 text-[15px] leading-relaxed">{place.story}</p>

        {hasLetter &&
          (letterOpen ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="mt-4 space-y-2.5 rounded-[2px] border px-4 py-4 text-[15px] leading-relaxed"
              style={{ borderColor: '#d9c7a3', background: '#fffaf0' }}
            >
              {letterText(journey.totals, journey.startedAt).map((line) => (
                <p key={line}>{line}</p>
              ))}
              <p className="font-semibold">{COURIER}</p>
            </motion.div>
          ) : (
            <button
              type="button"
              onClick={() => {
                sfxClick();
                setLetterOpen(true);
              }}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-[3px] px-4 text-sm font-bold"
              style={{ background: '#b3372e', color: '#fff' }}
            >
              <MailOpen size={16} aria-hidden /> Open the letter
            </button>
          ))}

        {stop && stop.quests.length > 0 && (
          <div className="mt-4 border-t pt-3" style={{ borderColor: '#dccfb4' }}>
            <p className="text-[13px] font-semibold" style={{ color: FADED }}>
              What brought you here
            </p>
            <ul className="mt-1.5 space-y-1 text-[14px]">
              {stop.quests.map((q, i) => (
                <li key={i} className="flex items-baseline gap-3">
                  <span className="min-w-0 flex-1 break-words">{q.title}</span>
                  <span className="tnum shrink-0" style={{ color: FADED }}>
                    {q.xp} km
                  </span>
                </li>
              ))}
              {stop.more > 0 && (
                <li style={{ color: FADED }}>
                  and {stop.more} more
                </li>
              )}
            </ul>
          </div>
        )}

        {unread.length > 0 && (
          <button
            type="button"
            onClick={() => openCard(unread[0]!)}
            className="mt-4 min-h-11 w-full rounded-[3px] border text-sm font-bold"
            style={{ borderColor: INK }}
          >
            Next postcard
          </button>
        )}
      </div>
    </motion.article>
  );
}
