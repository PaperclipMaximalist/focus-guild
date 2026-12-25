/**
 * The weekly letter, on paper like the postcards: what the week held, the
 * quest that had been waiting longest, and what the guild has noticed. Its
 * row waits on Today until it is opened, and lives on the Progress page.
 */

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ChevronRight, ImageDown, MailOpen, TriangleAlert, X } from 'lucide-react';
import { errorText, type LetterDTO } from '../lib/api';
import { PAGES } from '../lib/names';
import { useDialog } from '../lib/useDialog';
import { PlacePicture } from '../journey/PlacePicture';
import { COURIER, placeAt } from '../journey/stations';
import { useToastStore } from '../components/toastStore';
import { useCoachStore } from '../store/useCoachStore';
import { longWaitText, noticedTexts, weekRange, weekText } from './coachWords';
import { drawShareCard, sharePicture } from './shareCard';
import { useCoachLoaded } from './useCoachLoaded';

const PAPER = '#f7eedb';
const INK = '#2a2233';
const FADED = '#6b5f6e';

export function LetterRow({ unreadOnly = false }: { unreadOnly?: boolean }) {
  const letter = useCoachStore((s) => s.letter);
  const read = useCoachStore((s) => s.letterRead);
  const open = useCoachStore((s) => s.openLetter);
  if (!letter || (unreadOnly && read === letter.week)) return null;
  return (
    <button type="button" onClick={open} aria-haspopup="dialog" className="focus-inset flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-white/[0.025]">
      <MailOpen size={18} className="shrink-0" style={{ color: 'var(--color-primary)' }} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-snug">Your week, in a letter</span>
        <span className="mt-0.5 block text-[13px] text-(--color-muted)">{weekRange(letter.week)}</span>
      </span>
      <ChevronRight size={16} className="shrink-0 text-(--color-muted)" aria-hidden />
    </button>
  );
}

/** The Progress page's own place for it. */
export function LetterPanel() {
  useCoachLoaded();
  const letter = useCoachStore((s) => s.letter);
  return letter ? <div className="panel overflow-hidden"><LetterRow /></div> : null;
}

export function LetterHost() {
  const letter = useCoachStore((s) => s.letter);
  const open = useCoachStore((s) => s.letterOpen) && !!letter;
  const close = useCoachStore((s) => s.closeLetter);
  const ref = useDialog(open, close);
  return (
    <AnimatePresence>
      {open && letter && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={close}
          className="fixed inset-0 z-[550] overflow-y-auto bg-black/80 edge:pt-(--safe-top) edge:pb-(--safe-bottom)"
        >
          <div className="grid min-h-full place-items-center p-4">
            <div ref={ref} role="dialog" aria-modal="true" aria-label="Your week, in a letter" tabIndex={-1} onClick={(e) => e.stopPropagation()} className="w-full max-w-[30rem] outline-none">
              <Letter letter={letter} onClose={close} />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Letter({ letter, onClose }: { letter: LetterDTO; onClose: () => void }) {
  const pushToast = useToastStore((s) => s.push);
  const [drawing, setDrawing] = useState(false);
  // The furthest station of the week, or the first one in a week that reached none.
  const station = letter.stations[letter.stations.length - 1] ?? 0;
  const noticed = noticedTexts(letter.noticed);
  const share = async () => {
    if (drawing) return;
    setDrawing(true);
    try {
      const done = await sharePicture(await drawShareCard(letter, station), letter.week);
      if (done === 'saved') pushToast({ icon: ImageDown, title: 'Picture saved', sub: 'In your downloads', variant: 'xp' });
    } catch (e) {
      pushToast({ icon: TriangleAlert, title: 'Couldn’t make the picture', sub: errorText(e), variant: 'error' });
    } finally {
      setDrawing(false);
    }
  };
  return (
    <motion.article
      initial={{ y: 26, scale: 0.97 }}
      animate={{ y: 0, scale: 1 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="relative rounded-[4px] p-2.5 shadow-2xl shadow-black/60 sm:p-3"
      style={{ background: PAPER, color: INK }}
    >
      <div className="relative aspect-[5/2] overflow-hidden rounded-[2px]">
        <PlacePicture index={station} />
        <button type="button" onClick={onClose} aria-label="Close the letter" className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-black/45 text-white transition-colors hover:bg-black/65">
          <X size={18} aria-hidden />
        </button>
      </div>
      <div className="px-2 pb-2 pt-4 text-[15px] leading-relaxed sm:px-3">
        <p className="text-[13px] font-semibold" style={{ color: FADED }}>{weekRange(letter.week)}</p>
        <h2 className="text-[1.75rem]">Your week</h2>
        <p className="mt-2">{weekText(letter)}</p>
        {letter.longWait && <p className="mt-2.5">{longWaitText(letter.longWait)}</p>}
        {letter.stations.length > 0 && <p className="mt-2.5">The train covered {letter.km.toLocaleString()} km and got as far as {placeAt(station).name}.</p>}
        {noticed.length > 0 && (
          <div className="mt-4 border-t pt-3" style={{ borderColor: '#dccfb4' }}>
            <p className="text-[13px] font-semibold" style={{ color: FADED }}>What I have noticed about you</p>
            {noticed.map((t) => (
              <p key={t} className="mt-1.5">{t}</p>
            ))}
            {letter.noticed.hours && (
              <Link to={PAGES.settings.path} onClick={onClose} className="mt-1 inline-flex min-h-11 items-center text-[14px] font-bold underline underline-offset-2">
                Set your sharpest time of day
              </Link>
            )}
          </div>
        )}
        <p className="mt-3 font-semibold">{COURIER}</p>
        <button type="button" onClick={() => void share()} disabled={drawing} className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[3px] border text-sm font-bold disabled:opacity-60" style={{ borderColor: INK }}>
          <ImageDown size={16} aria-hidden /> {drawing ? 'Drawing…' : 'Make a picture to share'}
        </button>
        <p className="mt-1.5 text-center text-[13px]" style={{ color: FADED }}>Only the numbers go on it, never a quest’s name.</p>
      </div>
    </motion.article>
  );
}
