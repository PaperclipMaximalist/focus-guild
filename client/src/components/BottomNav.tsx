/**
 * Navigation, rendered once in App.tsx.
 *
 * Phones get a bottom bar with five tabs: Today, Plan, Quests, Progress and
 * More, a page listing the rest (pages/More.tsx). Wide screens get a sidebar
 * instead, which lists every page, the rank, and a New quest button, so the
 * page itself stops being a phone layout stretched across a monitor.
 *
 * Names, addresses and order come from lib/names.ts and navModel.ts. Both
 * hide on /checkin, a focused full-screen flow.
 */

import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useUserStore } from '../store/useUserStore';
import { useQuestStore } from '../store/useQuestStore';
import { Wall } from '../lines/Dressing';
import { levelFromXP, nextLevel, progressToNextLevel } from '../lib/levels';
import { openNewQuest } from '../lib/questEditor';
import { PAGES } from '../lib/names';
import { TimerChip } from './TimerChip';
import { refreshLateCount, useLateCount } from './lateCount';
import { PHONE_TABS, SIDEBAR_MAIN, SIDEBAR_MORE, isHere, lateWords, type PageKey } from './navModel';
import { PAGE_ICONS } from './pageIcons';
import { Flame, ListChecks, Plus } from 'lucide-react';
import { rankWords } from './rankWords';

// Routes that should hide the bar (focused full-screen flows).
const HIDDEN_ROUTES = new Set<string>([PAGES.energy.path]);

export function BottomNav() {
  const { pathname } = useLocation();
  const late = useLateCount();
  const quests = useQuestStore((s) => s.quests);

  // The late count: read again on every move, and when the quest list changes (a date pushed, a quest finished).
  useEffect(() => {
    void refreshLateCount();
  }, [pathname, quests]);

  if (HIDDEN_ROUTES.has(pathname)) return null;

  return (
    <>
      <nav
        aria-label="Main"
        // In the app the bar grows by the home indicator, so its tabs keep their full height above it.
        className="app-tabbar fixed inset-x-0 bottom-0 z-40 flex h-16 items-stretch border-t border-(--color-border) bg-(--color-surface) px-1 pb-(--safe-bottom) lg:hidden edge:h-[calc(4rem+var(--safe-bottom))]"
      >
        {PHONE_TABS.map((key) => {
          const active = isHere(key, pathname, 'tabs');
          const Icon = PAGE_ICONS[key];
          const badge = key === 'more' && late > 0 ? late : 0;
          return (
            <Link
              key={key}
              to={PAGES[key].path}
              aria-current={active ? 'page' : undefined}
              // The count is in the name too, so a screen reader hears it with the tab.
              aria-label={badge ? `${PAGES[key].label}, ${lateWords(badge)}` : undefined}
              className="flex h-full flex-1 flex-col items-center justify-center gap-1 text-[11px] transition-colors"
              style={{
                color: active ? 'var(--color-primary)' : 'var(--color-muted)',
                fontWeight: active ? 700 : 500,
              }}
            >
              <span className="relative">
                <Icon size={22} strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                {badge > 0 && (
                  <span
                    aria-hidden
                    className="tnum absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold leading-none"
                    style={{ background: 'var(--color-fire)', color: 'var(--color-on-primary, #fff)' }}
                  >
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </span>
              {PAGES[key].label}
            </Link>
          );
        })}
      </nav>

      <Sidebar pathname={pathname} late={late} />
    </>
  );
}

function Sidebar({ pathname, late }: { pathname: string; late: number }) {
  const navigate = useNavigate();
  const user = useUserStore((s) => s.user);

  // Opens in place on Today and Quests; from anywhere else, on Today.
  const newQuest = () => openNewQuest(navigate);

  const row = (key: PageKey, badge?: number) => {
    const active = isHere(key, pathname);
    const Icon = PAGE_ICONS[key];
    return (
      <Link
        key={key}
        to={PAGES[key].path}
        aria-current={active ? 'page' : undefined}
        aria-label={badge ? `${PAGES[key].label}, ${lateWords(badge)}` : undefined}
        className="flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[14px] transition-colors hover:bg-(--color-surface2)"
        style={{
          background: active ? 'var(--color-surface2)' : undefined,
          color: active ? 'var(--color-text)' : 'var(--color-muted)',
          fontWeight: active ? 700 : 500,
        }}
      >
        <Icon
          size={17}
          strokeWidth={active ? 2.25 : 1.75}
          aria-hidden
          style={{ color: active ? 'var(--color-primary)' : undefined }}
        />
        <span className="flex-1">{PAGES[key].label}</span>
        {badge ? (
          <span aria-hidden className="tnum text-[12px] font-semibold" style={{ color: 'var(--color-fire)' }}>
            {badge}
          </span>
        ) : null}
      </Link>
    );
  };

  const level = user ? levelFromXP(user.totalXP) : null;
  const next = user ? nextLevel(user.totalXP) : null;
  const progress = user ? progressToNextLevel(user.totalXP) : null;

  return (
    <aside
      aria-label="Sidebar"
      className="app-sidebar fixed inset-y-0 left-0 z-40 hidden w-60 flex-col overflow-y-auto border-r border-(--color-border) bg-(--color-surface) px-3 py-4 lg:flex"
    >
      <Wall />
      <Link to={PAGES.today.path} className="mb-4 flex items-center gap-2 px-2.5 text-[15px] font-bold tracking-tight">
        <span
          className="brand-mark grid h-6 w-6 place-items-center rounded-md"
          style={{ background: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          aria-hidden
        >
          <ListChecks size={15} strokeWidth={2.5} />
        </span>
        <span className="line-emblem" aria-hidden />
        Focus Guild
      </Link>

      <button type="button" onClick={newQuest} aria-keyshortcuts="n" className="btn-strong mb-4 w-full">
        <Plus size={16} strokeWidth={2.5} aria-hidden /> New quest
        <span className="ml-auto rounded-[4px] px-1.5 py-px text-[11px] font-semibold opacity-60" aria-hidden>N</span>
      </button>

      {/* A running focus session, directly under New quest. */}
      <TimerChip className="mb-4 -mt-1" />

      <nav aria-label="Main" className="flex flex-col gap-0.5">{SIDEBAR_MAIN.map((k) => row(k))}</nav>

      <div className="section-label mb-1.5 mt-5 px-2.5" aria-hidden>{PAGES.more.label}</div>
      <nav aria-label={PAGES.more.label} className="flex flex-col gap-0.5">
        {SIDEBAR_MORE.map((k) => row(k, k === 'late' ? late : undefined))}
      </nav>

      <div className="min-h-0 flex-1" />

      {/* Rank, and room underneath for the duck (see MascotDock). */}
      {level && progress && (
        <Link
          to={PAGES.progress.path}
          className="mb-[76px] mt-2 block rounded-md px-2.5 py-2 transition-colors hover:bg-(--color-surface2)"
          title={rankWords(user!.totalXP).hint}
        >
          <div className="flex items-center gap-2 text-[13px] font-semibold">
            <level.icon size={15} aria-hidden style={{ color: 'var(--color-rank)' }} />
            <span className="min-w-0 flex-1 truncate">{rankWords(user!.totalXP).line}</span>
            <span className="flex items-center gap-1 text-[12px] font-medium text-(--color-muted)">
              <Flame size={12} aria-hidden /> <span className="tnum">{user!.currentStreak}</span>
            </span>
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-(--color-surface2)">
            <div className="h-full rounded-full" style={{ width: `${progress.pct}%`, background: 'var(--color-rank)' }} />
          </div>
          <div className="tnum mt-1.5 text-[11px] text-(--color-muted)">
            {next ? `${progress.earned} / ${progress.needed} XP` : 'top rank'}
          </div>
        </Link>
      )}
    </aside>
  );
}
