/**
 * Header — the phone's top bar, rendered once in App.tsx.
 *
 * One slim row: Tock (see MascotDock, which sits in the left slot), the
 * rank ("Level 1 · Foggy Brain", see rankWords.ts) with a thin XP line, the streak, and two quiet icon buttons. It used
 * to be a tall status block that only three pages rendered, so the app had a
 * header on some screens and none on others.
 *
 * Wide screens don't get it: the sidebar carries the same things.
 *
 * The rank colour (--color-rank) only tints the XP line, so levelling up is
 * visible without recolouring the rest of the app.
 */

import { Link } from 'react-router-dom';
import { SignedIn, UserButton } from '@clerk/clerk-react';
import { Flame, NotebookPen, SettingsIcon } from 'lucide-react';
import { useUserStore } from '../store/useUserStore';
import { useMascotStore } from '../store/useMascotStore';
import { useTimerStore } from '../store/useTimerStore';
import { TimerChip } from './TimerChip';
import { levelFromXP, progressToNextLevel } from '../lib/levels';
import { isNativeApp } from '../native/platform';
import { PAGES } from '../lib/names';
import { rankWords } from './rankWords';

// Not in the iOS app: Clerk is not mounted there, and its components throw without it.
const CLERK_ENABLED = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY) && !isNativeApp;

// The two icon buttons' own box is 44 by 44 (X4.7: they measured 36). Inline,
// because .icon-btn is unlayered CSS and would win over a utility class.
const TAP_44 = { width: 44, height: 44 } as const;

export function Header() {
  const user = useUserStore((s) => s.user);
  const duck = useMascotStore((s) => s.enabled);
  const chipShown = useTimerStore((s) => !!s.active && !s.open);
  if (!user) return null;

  const level = levelFromXP(user.totalXP);
  const progress = progressToNextLevel(user.totalXP);
  const rank = rankWords(user.totalXP);

  return (
    // In the app its background runs up under the status bar; the row sits below it.
    <header className="app-topbar sticky top-0 z-30 border-b border-(--color-border) bg-(--color-bg) lg:hidden edge:pt-(--safe-top)">
      <div className="flex h-13 items-center gap-2.5 pl-4 pr-2">
        {/* Left slot: the duck floats here; without it, the rank's own icon. */}
        {duck ? (
          <span className="w-9 shrink-0" aria-hidden />
        ) : (
          <span className="grid h-9 w-9 shrink-0 place-items-center" style={{ color: 'var(--color-rank)' }} aria-hidden>
            <level.icon size={20} strokeWidth={1.75} />
          </span>
        )}

        {/* The rank, labelled and quieter than a name would be (N3.8): "Level 1 · Foggy Brain". */}
        <Link to={PAGES.progress.path} className="min-w-0 flex-1" title={rank.hint} aria-label={rank.hint}>
          <div className="truncate text-[12px] font-semibold leading-tight text-(--color-muted)">
            <span className="tnum">{rank.line}</span>
          </div>
          <div
            className="mt-1.5 h-[3px] max-w-40 overflow-hidden rounded-full bg-(--color-surface2)"
            role="progressbar"
            aria-label="Progress to next rank"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress.pct)}
          >
            <div
              className="h-full rounded-full transition-[width] duration-700"
              style={{ width: `${progress.pct}%`, background: 'var(--color-rank)' }}
            />
          </div>
        </Link>

        <span
          className="tnum flex shrink-0 items-center gap-1 px-1 text-[13px] font-semibold"
          title={`${user.currentStreak}-day streak`}
          style={{ color: user.currentStreak > 0 ? 'var(--color-gold)' : 'var(--color-muted)' }}
        >
          <Flame size={15} aria-hidden /> {user.currentStreak}
        </span>
        <Link to={PAGES.journal.path} className="icon-btn" style={TAP_44} title={PAGES.journal.label} aria-label={PAGES.journal.label}>
          <NotebookPen size={18} aria-hidden />
        </Link>
        <Link to={PAGES.settings.path} className="icon-btn" style={TAP_44} title={PAGES.settings.label} aria-label={PAGES.settings.label}>
          <SettingsIcon size={18} aria-hidden />
        </Link>
        {CLERK_ENABLED && (
          <SignedIn>
            <div className="flex h-9 w-9 items-center justify-center">
              <UserButton afterSignOutUrl="/" appearance={{ elements: { userButtonAvatarBox: 'h-7 w-7' } }} />
            </div>
          </SignedIn>
        )}
      </div>
      {/* A running focus session, under the top row so it sticks with the bar. */}
      {chipShown && (
        <div className="px-3 pb-2">
          <TimerChip />
        </div>
      )}
    </header>
  );
}
