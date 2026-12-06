/**
 * Where Tock (the guild's courier) lives: its head mark in the left slot of
 * the phone's top bar, and at the foot of the sidebar on a wide screen.
 * Either way it sits on the app's chrome, never on top of the page.
 *
 * Its face: the reaction's face while one plays (the mascot store's mood,
 * faceForMood in tockDay.ts), otherwise the Today panel's resting face (the
 * store's restingFace), so two Tocks on one page agree (R3.10). Tap it for a
 * word of encouragement (and a blip). Tap its speech line to dismiss it
 * early. Lines also clear themselves after a few seconds.
 *
 * Where the line shows (R3.6, R3.12): on a phone inside the top bar's row,
 * beside the head, over the rank while it is up (two short lines at most),
 * so it never covers a page's title. On a wide screen above the head,
 * inside the 240 px sidebar, wrapping to two or three lines. And a phone
 * shows one notice at a time: while a toast is up, Tock's face still
 * changes but it keeps its line to itself, unless the member tapped it,
 * because then they asked. On Today, Tock's panel speaks for a seal, an
 * undo and the hello, so the head nods and changes its face there but keeps
 * the bubble closed; and it never opens with the panel's own words (R5.5,
 * N5.8, dockSpeaks in the mascot store).
 *
 * The first hello of a visit fits the day where the stores know it (X4.5,
 * N4.12, S5.11): no "nothing late yet" with a late quest, evening words only
 * after the working day ends (available.until, else 18:00) and never while
 * a quest due tonight is short of time, "past midnight" only after midnight. It waits a
 * moment for the lists and the plan to load.
 *
 * A seal on any page ("fg:departed", sent at the tap): the head gives a
 * short stamp nod with the proud face, and the seal's "tock" plays (if sound
 * is on). Reduced motion: the face only.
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
import { dayQuestIds, dueTonightShort, faceForMood } from './tockDay';
import type { TockFace } from './tockShapes';
import { dockSpeaks, useMascotStore } from '../../store/useMascotStore';
import { useToastStore } from '../toastStore';
import { useUserStore } from '../../store/useUserStore';
import { useQuestStore } from '../../store/useQuestStore';
import { useScheduleStore } from '../../store/useScheduleStore';
import { isLate } from '../../lib/questState';
import { greetingFor, type MascotEvent } from '../../lib/mascotLines';
import { PAGES } from '../../lib/names';
import { trophyCount } from '../../lib/completionNotice';
import { sfxClick, sfxTock } from '../../lib/sfx';

// The key keeps its old name, so a member already greeted this session isn't greeted again.
const GREETED_KEY = 'fg:duck-greeted';
const GREET_DELAY_MS = 1400;
/** How much longer the hello may wait for the lists and the plan to load. */
const GREET_WAIT_MS = 3000;
/** How long the head keeps the proud face after a seal. */
const SEAL_FACE_MS = 1600;
// Focused, full-screen flows Tock shouldn't sit on top of.
const HIDDEN_ROUTES = new Set(['/checkin']);
/** Below this Tock sits in the phone's top bar (Tailwind's lg). */
const PHONE_QUERY = '(max-width: 1023.98px)';
/** Where the phone's line starts: right of the head (the dock sits 8 px in; the head is 48 px). */
const PHONE_LINE_LEFT = 52;

const onPhone = () => typeof window !== 'undefined' && !!window.matchMedia?.(PHONE_QUERY).matches;

/**
 * On a phone the line covers the rank, and stops where the rank stops (the
 * streak and the bar's buttons stay in view). Measured when the line shows.
 */
function fitPhoneLine(el: HTMLElement | null) {
  if (!el || !onPhone()) return;
  const rank = document.querySelector(`.app-topbar a[href="${PAGES.progress.path}"]`);
  const dock = el.closest('[data-mascot-dock]');
  const width = rank && dock
    ? `${Math.max(120, Math.round(rank.getBoundingClientRect().right - dock.getBoundingClientRect().left - PHONE_LINE_LEFT))}px`
    : 'calc(100vw - 13rem)';
  el.style.width = width;
  el.style.maxWidth = width;
}

/** A quest small enough for "one tiny thing" in the evening. */
const TINY_MIN = 20;

/**
 * The first hello: who Tock is for a brand-new member, otherwise the hour's
 * greeting, told what the day holds where the stores know it (X4.5, N4.12):
 * how many quests are late, when the working day ends, and whether something
 * tiny is left for today.
 */
function greeting(now = Date.now()): MascotEvent {
  const user = useUserStore.getState().user;
  const q = useQuestStore.getState();
  // Only when the lists say so: a member whose lists are not loaded yet gets the hour's greeting.
  const nothingYet = q.loaded && q.quests.length === 0 && q.completed.length === 0 && q.recurring.length === 0;
  if (user && user.totalXP === 0 && nothingYet) return 'welcome';
  const plan = useScheduleStore.getState();
  const until = plan.available?.until ? Date.parse(plan.available.until) : NaN;
  const forToday = q.loaded ? dayQuestIds(q.quests, plan.schedule, now, plan.blockQuests) : new Set<string>();
  return greetingFor(new Date(now).getHours(), {
    now,
    workEnd: Number.isFinite(until) ? until : null,
    late: q.loaded ? q.quests.filter((x) => isLate(x, now)).length : undefined,
    smallLeft: q.quests.some((x) => forToday.has(x.id) && x.estimatedMinutes > 0 && x.estimatedMinutes <= TINY_MIN),
    dueTonightShort: q.loaded && dueTonightShort(q.quests, plan.blockQuests, plan.feasibilityReport?.issues ?? [], now, plan.loaded),
  });
}

export function MascotDock() {
  const { enabled, mood, message, beat, react, dismiss } = useMascotStore();
  const restingFace = useMascotStore((s) => s.restingFace);
  const event = useMascotStore((s) => s.event);
  const panelSays = useMascotStore((s) => s.panelSays);
  const { pathname } = useLocation();
  // The reaction (by its beat) whose line is kept quiet because a toast is up.
  const [mutedBeat, setMutedBeat] = useState<number | null>(null);
  // The reaction the member asked for by tapping Tock: always said.
  const pokedBeat = useRef<number | null>(null);
  // A seal's nod: bumped per seal; the proud face holds while `sealing`.
  const [sealBeat, setSealBeat] = useState(0);
  const [sealing, setSealing] = useState(false);

  const face: TockFace = sealing ? 'proud' : message ? faceForMood(mood) : (restingFace ?? faceForMood(mood));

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

  // One hello per browser session, not per page change. The key is written
  // when the hello is said, so a mount that is undone before then (React's
  // StrictMode in development runs effects twice) still greets (R3.8).
  useEffect(() => {
    if (!enabled) return;
    try {
      if (sessionStorage.getItem(GREETED_KEY)) return;
    } catch {
      // Storage blocked: greet anyway, it's only once per mount.
    }
    // The hello waits a little for the lists and the plan (up to
    // GREET_WAIT_MS more), so it can know what is late and when work ends.
    const started = Date.now();
    let t: ReturnType<typeof setTimeout>;
    const hello = () => {
      const ready = useQuestStore.getState().loaded && useScheduleStore.getState().loaded;
      if (!ready && Date.now() - started < GREET_DELAY_MS + GREET_WAIT_MS) {
        t = setTimeout(hello, 400);
        return;
      }
      try {
        sessionStorage.setItem(GREETED_KEY, '1');
      } catch {
        // Not remembered: at worst a second hello in another mount.
      }
      react(greeting());
    };
    t = setTimeout(hello, GREET_DELAY_MS);
    return () => clearTimeout(t);
  }, [enabled, react]);

  // Celebrate what the app already celebrates.
  useEffect(
    () =>
      useToastStore.subscribe((state, prev) => {
        const fresh = state.toasts.filter((t) => !prev.toasts.some((p) => p.id === t.id));
        for (const t of fresh) {
          if (t.variant === 'levelup') react('levelUp');
          else if (t.variant === 'badge') react('achievement', trophyCount(t.title));
          else if (t.variant === 'streak') {
            const n = useUserStore.getState().user?.currentStreak ?? 0;
            if (n >= 2) react('streak', n);
          }
        }
      }),
    [react],
  );

  // A seal on any page: a stamp nod, the proud face, the "tock".
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onSeal = () => {
      sfxTock();
      setSealBeat((n) => n + 1);
      setSealing(true);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setSealing(false), SEAL_FACE_MS);
    };
    const onFailed = () => {
      if (timer) clearTimeout(timer);
      setSealing(false);
    };
    window.addEventListener('fg:departed', onSeal);
    window.addEventListener('fg:departed-failed', onFailed);
    return () => {
      window.removeEventListener('fg:departed', onSeal);
      window.removeEventListener('fg:departed-failed', onFailed);
      if (timer) clearTimeout(timer);
    };
  }, [enabled]);

  // On the main page Tock goes without his neon ears, as the figure in the panel there does.
  const onMainPage = pathname === PAGES.today.path;
  const line = beat !== mutedBeat && dockSpeaks({ message, event, onMainPage, panelSays }) ? message : null;

  if (!enabled || HIDDEN_ROUTES.has(pathname)) return null;

  return (
    <div
      data-mascot-dock=""
      className="pointer-events-none fixed left-2 top-0.5 z-50 flex items-start gap-1 lg:bottom-3 lg:left-3 lg:top-auto lg:items-end edge:max-lg:top-[calc(var(--safe-top)+0.125rem)]"
    >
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
        {/* Re-keyed on each reaction, so it gives a small nod when it speaks, and a stamp nod on a seal. */}
        <span key={`${beat}-${sealBeat}`} className={`${sealing ? 'tock-seal-nod' : 'tock-nod'} grid place-items-center`}>
          <Tock headOnly size={34} face={face} ears={!onMainPage} className="lg:hidden" />
          <Tock headOnly size={40} face={face} ears={!onMainPage} className="max-lg:hidden" />
        </span>
      </button>

      {/* Polite live region: screen readers hear the line without losing focus.
          Phone: in the top bar's row, right of the head, over the rank.
          Wide screen: above the head, inside the sidebar. */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none absolute max-lg:top-0 max-lg:flex max-lg:h-12 max-lg:items-center lg:bottom-full lg:left-1 lg:mb-1"
        style={onPhone() ? { left: PHONE_LINE_LEFT } : undefined}
      >
        <AnimatePresence>
          {line && (
            <motion.button
              key={line}
              ref={fitPhoneLine}
              type="button"
              onClick={dismiss}
              initial={{ opacity: 0, x: -4, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -4 }}
              transition={{ duration: 0.16 }}
              className="mascot-bubble pointer-events-auto relative min-h-9 rounded-lg border px-2.5 py-1 text-left text-[12.5px] leading-tight shadow-lg shadow-black/40 lg:w-max lg:max-w-[160px] lg:px-3 lg:py-1.5 lg:text-[13px]"
              style={{
                background: 'var(--color-surface2)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-text)',
              }}
              title="Dismiss"
            >
              <span className="block max-lg:line-clamp-2">{line}</span>
              {/* The tail, toward Tock's head: left on a phone, down on a wide screen. */}
              <span
                aria-hidden
                className="absolute h-2 w-2 rotate-45 border max-lg:-left-[5px] max-lg:top-1/2 max-lg:-mt-1 max-lg:border-r-0 max-lg:border-t-0 lg:-bottom-[5px] lg:left-5 lg:border-l-0 lg:border-t-0"
                style={{ background: 'var(--color-surface2)', borderColor: 'var(--color-border)' }}
              />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
