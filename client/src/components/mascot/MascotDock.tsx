/**
 * Where Tock (the guild's courier) lives: its head mark in the left slot of
 * the phone's top bar, and at the foot of the sidebar on a wide screen.
 * Either way it sits on the app's chrome, never on top of the page.
 *
 * Its face follows the mascot store's mood (faceForMood in tockDay.ts). Tap
 * it for a word of encouragement (and a blip). Tap its speech line to
 * dismiss it early. Lines also clear themselves after a few seconds.
 *
 * On a phone the line shows under the top bar, never over the rank, XP and
 * streak in it (NV15). And a phone shows one notice at a time: while a toast
 * is up, Tock's face still changes but it keeps its line to itself, unless
 * the member tapped it, because then they asked.
 *
 * Level-ups, achievements and streak milestones already announce themselves
 * as toasts from several pages, so rather than threading a mascot call
 * through each of those handlers, the dock listens to the toast stream for
 * those three variants. Everything else calls the mascot where it happens.
 *
 * The head mark is the small build (tockMark.ts): no SVG filters, and it
 * ships with the first load. The full figure is only on Today (TockPanel).
 */

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { Tock } from './Tock';
import { faceForMood } from './tockDay';
import { useMascotStore } from '../../store/useMascotStore';
import { useToastStore } from '../toastStore';
import { useUserStore } from '../../store/useUserStore';
import { greetingFor } from '../../lib/mascotLines';
import { sfxClick } from '../../lib/sfx';

// The key keeps its old name, so a member already greeted this session isn't greeted again.
const GREETED_KEY = 'fg:duck-greeted';
// Focused, full-screen flows Tock shouldn't sit on top of.
const HIDDEN_ROUTES = new Set(['/checkin']);
/** Below this Tock sits in the phone's top bar (Tailwind's lg). */
const PHONE_QUERY = '(max-width: 1023.98px)';

const onPhone = () => typeof window !== 'undefined' && !!window.matchMedia?.(PHONE_QUERY).matches;

export function MascotDock() {
  const { enabled, mood, message, beat, react, dismiss } = useMascotStore();
  const face = faceForMood(mood);
  const { pathname } = useLocation();
  // The reaction (by its beat) whose line is kept quiet because a toast is up.
  const [mutedBeat, setMutedBeat] = useState<number | null>(null);
  // The reaction the member asked for by tapping Tock: always said.
  const pokedBeat = useRef<number | null>(null);

  // One notice at a time on a phone: a toast arriving quiets the line on
  // screen, and a line arriving while a toast is up stays quiet.
  useEffect(() => {
    const mute = () => {
      const { message, beat } = useMascotStore.getState();
      if (!message || beat === pokedBeat.current || !onPhone()) return;
      if (useToastStore.getState().toasts.length === 0) return;
      setMutedBeat(beat);
    };
    const offToasts = useToastStore.subscribe((s, prev) => {
      if (s.toasts.some((t) => !prev.toasts.some((p) => p.id === t.id))) mute();
    });
    const offMascot = useMascotStore.subscribe((s, prev) => {
      if (s.beat !== prev.beat) mute();
    });
    return () => {
      offToasts();
      offMascot();
    };
  }, []);

  // One hello per browser session, not per page change.
  useEffect(() => {
    if (!enabled) return;
    try {
      if (sessionStorage.getItem(GREETED_KEY)) return;
      sessionStorage.setItem(GREETED_KEY, '1');
    } catch {
      // Storage blocked: greet anyway, it's only once per mount.
    }
    const t = setTimeout(() => react(greetingFor(new Date().getHours())), 1400);
    return () => clearTimeout(t);
  }, [enabled, react]);

  // Celebrate what the app already celebrates.
  useEffect(
    () =>
      useToastStore.subscribe((state, prev) => {
        const fresh = state.toasts.filter((t) => !prev.toasts.some((p) => p.id === t.id));
        for (const t of fresh) {
          if (t.variant === 'levelup') react('levelUp');
          else if (t.variant === 'badge') react('achievement');
          else if (t.variant === 'streak') {
            const n = useUserStore.getState().user?.currentStreak ?? 0;
            if (n >= 2) react('streak', n);
          }
        }
      }),
    [react],
  );

  if (!enabled || HIDDEN_ROUTES.has(pathname)) return null;
  const line = message && beat !== mutedBeat ? message : null;

  return (
    <div className="pointer-events-none fixed left-2 top-0.5 z-50 flex items-start gap-1 lg:bottom-3 lg:left-3 lg:top-auto lg:items-end edge:max-lg:top-[calc(var(--safe-top)+0.125rem)]">
      <button
        type="button"
        onClick={() => {
          sfxClick();
          react('poke');
          pokedBeat.current = useMascotStore.getState().beat;
        }}
        aria-label="Tock, the guild courier. Tap for a word of encouragement."
        className="pointer-events-auto grid h-12 w-12 place-items-center rounded-full lg:h-14 lg:w-14"
      >
        {/* 34 px tall in the phone's bar, 40 at the sidebar foot. */}
        {/* Re-keyed on each reaction, so it gives a small nod when it speaks. */}
        <span key={beat} className="tock-nod grid place-items-center">
          <Tock headOnly size={34} face={face} className="lg:hidden" />
          <Tock headOnly size={40} face={face} className="max-lg:hidden" />
        </span>
      </button>

      {/* Polite live region: screen readers hear the line without losing focus.
          On a phone the line sits under the top bar (h-13), below Tock and
          clear of the rank, XP and streak; on a wide screen beside Tock. */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none max-lg:absolute max-lg:left-1 max-lg:top-[calc(3.25rem+0.25rem)] max-lg:w-[calc(100vw-1.5rem)] lg:mb-3"
      >
        <AnimatePresence>
          {line && (
            <motion.button
              key={line}
              type="button"
              onClick={dismiss}
              initial={{ opacity: 0, y: -4, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="mascot-bubble pointer-events-auto relative max-w-[min(300px,calc(100vw-1.5rem))] rounded-lg border px-3 py-1.5 text-left text-[13px] leading-tight shadow-lg shadow-black/40 max-lg:line-clamp-2"
              style={{
                background: 'var(--color-surface2)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-text)',
              }}
              title="Dismiss"
            >
              {line}
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
