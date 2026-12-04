import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useQuestStore } from '../store/useQuestStore';
import { useUserStore } from '../store/useUserStore';
import { useCheckInStore } from '../store/useCheckInStore';
import { useScheduleStore } from '../store/useScheduleStore';
import { useTimerStore } from '../store/useTimerStore';
import { StatsRow } from '../components/StatsRow';
import { QuestCard } from '../components/QuestCard';
import { CompletedSection } from '../components/CompletedSection';
import { DailySection } from '../components/DailySection';
import { BadgesPanel } from '../components/BadgesPanel';
import { WeekChart } from '../components/WeekChart';
import { DeepStatsPanel } from '../components/DeepStatsPanel';
import { FAB } from '../components/FAB';
import { QuestModal } from '../components/QuestModal';
import { QuestDetail } from '../components/QuestDetail';
import { useCompleteQuest } from '../lib/useCompleteQuest';
import { SceneWindow } from '../lines/SceneWindow';
import { reportOverdue } from '../lines/live';
import { isSceneEnabled, subscribeScene } from '../lib/scene';
import { SpinWheel } from '../components/SpinWheel';
import { EndOfDayReflection } from '../components/EndOfDayReflection';
import { UpNextCard } from '../components/UpNextCard';
import { AvailableTime } from '../components/AvailableTime';
import { QuickAddBar } from '../components/QuickAddBar';
import { WelcomeGuide } from '../components/WelcomeGuide';
import { OldFeedLinkNotice } from '../components/OldFeedLinkNotice';
import { welcomeHidden } from '../lib/welcome';
import { PAGES, WORDS } from '../lib/names';
import TockPanel from '../components/mascot/TockPanel';
import { api, type Quest } from '../lib/api';
import type { LucideIcon } from 'lucide-react';
import { BatteryMedium, CalendarClock, ChevronDown, ChevronRight, Dices, LifeBuoy, Plus, RotateCcw, TriangleAlert } from 'lucide-react';
import { QUEST_MODAL_OPEN, takePendingNewQuest } from '../lib/questEditor';
import { missedStops, spellMinutes, todayCountLine, todayLists } from './todayPlan';
import { backDay } from '../components/questWords';

/** How many quests Today lists before "show more": the Bible's hard rule is five. */
const TOP_N = 5;

/** The clock Today's late and missed marks are read against; ticks each minute. */
const CLOCK_MS = 60_000;

/** A slim, tappable line for something that wants attention but isn't an alarm. */
function NoticeRow({ to, icon: Icon, title, sub, tone }: { to: string; icon: LucideIcon; title: string; sub: string; tone?: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-white/[0.025]">
      <Icon size={18} className="shrink-0" style={{ color: tone ?? 'var(--color-primary)' }} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block truncate text-xs text-(--color-muted)">{sub}</span>
      </span>
      <ChevronRight size={16} className="shrink-0 text-(--color-muted)" aria-hidden />
    </Link>
  );
}

/** The same line as NoticeRow, for an action on this page rather than a link. */
function NoticeButton({ onClick, icon: Icon, title, sub, tone, busy }: { onClick: () => void; icon: LucideIcon; title: string; sub: string; tone?: string; busy?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-busy={busy || undefined}
      className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-white/[0.025] disabled:opacity-70"
    >
      <Icon size={18} className="shrink-0" style={{ color: tone ?? 'var(--color-primary)' }} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block truncate text-xs text-(--color-muted)">{sub}</span>
      </span>
      <ChevronRight size={16} className="shrink-0 text-(--color-muted)" aria-hidden />
    </button>
  );
}

/** Rows in the shape of quest rows, while the first load of the list runs. */
function ListSkeleton() {
  return (
    <div className="panel rows overflow-hidden" aria-busy="true" aria-label="Loading your quests">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-start gap-3 px-3.5 py-3">
          <div className="skeleton h-[22px] w-[22px] shrink-0 rounded-full" />
          <div className="min-w-0 flex-1">
            <div className="skeleton h-4" style={{ width: `${70 - i * 15}%` }} />
            <div className="skeleton mt-2 h-3 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Wide enough for the two-column layout (Tailwind's lg). */
const WIDE = '(min-width: 1024px)';
function subscribeWide(cb: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}
const readWide = () => window.matchMedia(WIDE).matches;

/** Today shows the old-plan-link notice once: hidden for good when put away. */
const feedNoticeKey = (userId: string) => `fg:old-feed-notice-hidden:${userId}`;
function feedNoticeHidden(userId: string): boolean {
  try {
    return localStorage.getItem(feedNoticeKey(userId)) === '1';
  } catch {
    return false;
  }
}

export default function Today() {
  const { quests, completed, recurring, loaded, loading, error, load, loadCompleted, loadRecurring, removeWithUndo } =
    useQuestStore();
  const schedule = useScheduleStore((s) => s.schedule);
  const blockQuests = useScheduleStore((s) => s.blockQuests);
  const activeBlockId = useScheduleStore((s) => s.activeBlockId);
  const replan = useScheduleStore((s) => s.replan);
  const timingQuestId = useTimerStore((s) => s.active?.questId ?? null);
  // The plan's days and which are off (round3 contract 2): "put off until Monday".
  const planDays = useScheduleStore((s) => s.days);
  const complete = useCompleteQuest();
  const { user } = useUserStore();
  const { today: checkIn, load: loadCheckIn } = useCheckInStore();
  const completionsToday = (() => {
    const t = new Date();
    return completed.filter((q) => {
      if (!q.completedAt) return false;
      const c = new Date(q.completedAt);
      return c.getFullYear() === t.getFullYear() && c.getMonth() === t.getMonth() && c.getDate() === t.getDate();
    }).length;
  })();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Quest | null>(null);
  const [spinOpen, setSpinOpen] = useState(false);
  /** The quest open in its sheet, and the step it was opened on (a tap on a step's name), if any. */
  const [detail, setDetail] = useState<{ quest: Quest; step: Quest | null } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [guideHidden, setGuideHidden] = useState(welcomeHidden);
  const [scene, setScene] = useState(isSceneEnabled());
  const [now, setNow] = useState(() => Date.now());
  const [refitting, setRefitting] = useState(false);
  const [refitFailed, setRefitFailed] = useState(false);
  const [feedSeenAt, setFeedSeenAt] = useState<string | null>(null);
  const wide = useSyncExternalStore(subscribeWide, readWide, () => true);
  const jotRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => subscribeScene(() => setScene(isSceneEnabled())), []);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(id);
  }, []);

  // Global keyboard shortcuts fire custom events; wire them here.
  useEffect(() => {
    const onNew = (e: Event) => {
      e.preventDefault();
      setEditing(null);
      setModalOpen(true);
    };
    const onSpin = () => setSpinOpen(true);
    window.addEventListener(QUEST_MODAL_OPEN, onNew);
    window.addEventListener('spin-wheel:open', onSpin);
    // Sent here by New quest from a page without the editor.
    if (takePendingNewQuest()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- takePendingNewQuest() consumes a one-shot flag, a side effect that belongs at commit, not in a render React may repeat or throw away.
      setEditing(null);
      setModalOpen(true);
    }
    return () => {
      window.removeEventListener(QUEST_MODAL_OPEN, onNew);
      window.removeEventListener('spin-wheel:open', onSpin);
    };
  }, []);

  useEffect(() => {
    load();
    loadCompleted();
    loadRecurring();
    loadCheckIn();
  }, [load, loadCompleted, loadRecurring, loadCheckIn]);

  // A calendar still asking with a plan link from before November: say so here, where the member looks (once).
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId || feedNoticeHidden(userId)) return;
    let live = true;
    api.integrations
      .get()
      .then((s) => live && setFeedSeenAt(s.oldFeedLinkSeenAt))
      .catch(() => {
        // Not worth an error of its own: Connections shows the same notice.
      });
    return () => {
      live = false;
    };
  }, [userId]);
  const hideFeedNotice = () => {
    setFeedSeenAt(null);
    try {
      if (userId) localStorage.setItem(feedNoticeKey(userId), '1');
    } catch {
      // No storage: hidden for this visit.
    }
  };

  const lists = useMemo(() => todayLists(quests, schedule, blockQuests, now), [quests, schedule, blockQuests, now]);
  const { late, today, putOff } = lists;
  const current = late.length + today.length;

  // The scene's signal (calm, or amber with late quests) follows the list here.
  useEffect(() => {
    if (loaded) reportOverdue(late.length);
  }, [loaded, late.length]);

  // Blocks from earlier today that were missed and have no new time yet: the Plan page's rule (W3.7).
  const missed = useMemo(() => {
    const done = new Set([...completed.map((q) => q.id), ...recurring.filter((q) => q.doneToday).map((q) => q.id)]);
    const minute = Math.floor(now / 60_000) * 60_000;
    return missedStops(schedule, blockQuests, done, minute, { startedBlockId: activeBlockId, timingQuestId, openQuests: quests });
  }, [schedule, blockQuests, completed, recurring, quests, activeBlockId, timingQuestId, now]);

  const refit = async () => {
    setRefitting(true);
    setRefitFailed(false);
    await replan();
    setRefitting(false);
    if (useScheduleStore.getState().error) setRefitFailed(true);
  };

  const handleComplete = async (id: string) => {
    await complete(id);
  };

  const openNew = () => {
    setEditing(null);
    setModalOpen(true);
  };
  const openEdit = (q: Quest) => {
    setEditing(q);
    setModalOpen(true);
  };

  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  // The list here is the short one, in the plan's order. The whole backlog lives on the Quests page.
  const shown = showAll ? today : today.slice(0, TOP_N);
  // A member who has never finished anything: no zero-filled numbers.
  const fresh = (user?.totalXP ?? 0) === 0 && completed.length === 0;
  // Known to have quests (open ones or routines); until the list has loaded, nobody is known to have none.
  const hasQuests = loaded && (quests.length > 0 || recurring.length > 0);
  // The guide is for a member with nothing yet: once there is a quest, the page itself is the guide.
  const showGuide = loaded && !hasQuests && fresh && !guideHidden;
  // The scene stays in one place, at the top. On a phone it goes once there is work, rather than
  // moving down the page between the lists: the first screen is for what to do (N3.11 / S3.14).
  const sceneOnTop = scene && (wide || (loaded && !hasQuests));

  // The first jot hides the guide and the box inside it; keep the member typing in the box that takes its place.
  const guideWasUp = useRef(showGuide);
  useEffect(() => {
    if (guideWasUp.current && !showGuide) {
      const active = document.activeElement;
      if (!active || active === document.body) jotRef.current?.querySelector('input')?.focus();
    }
    guideWasUp.current = showGuide;
  }, [showGuide]);

  const failedFirstLoad = !loaded && !!error && !loading;

  const masthead = (
    <>
      <p className="section-label">{dateLabel}</p>
      <h1 className="page-title mt-1">{greeting}</h1>
      <p className="mt-1.5 text-[13px] text-(--color-muted)">
        {!loaded
          ? failedFirstLoad
            ? 'Couldn’t load your quests'
            : 'Loading your quests…'
          : todayCountLine({ today: today.length, late: late.length, putOff: putOff.length, doneToday: completionsToday })}
        {!loaded && completionsToday > 0 && ` · ${completionsToday} done today`}
      </p>
    </>
  );

  const loadProblem = (
    <div className="panel px-5 py-8 text-center" role="alert">
      <TriangleAlert size={22} className="mx-auto mb-2" style={{ color: 'var(--color-fire)' }} aria-hidden />
      <p className="font-semibold">Couldn’t load your quests</p>
      <p className="mt-1 text-sm text-(--color-muted)">{error ?? 'Check your connection and try again.'}</p>
      <button type="button" onClick={() => void load()} className="btn-primary mt-4">
        <RotateCcw size={15} aria-hidden /> Try again
      </button>
    </div>
  );

  return (
    <>
      {/* max-lg:pb-[9.5rem]: the last row clears the floating + on a phone. */}
      <div className="page page-wide max-lg:pb-[9.5rem]">
        {sceneOnTop ? (
          <SceneWindow>{masthead}</SceneWindow>
        ) : (
          <header>{masthead}</header>
        )}

        {/* Tock where a phone looks: a compact row right after the heading, so the seal is seen (R3.1). */}
        <div className="mt-4 lg:hidden">
          <TockPanel variant="compact" />
        </div>

        <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_288px]">
          <div className="min-w-0">
            {/* What should I do right now? The plan answers first, always. */}
            <UpNextCard onCompleteQuest={handleComplete} />

            {missed.count > 0 && (
              <div className="panel rows mt-3">
                <NoticeButton
                  onClick={() => void refit()}
                  busy={refitting}
                  icon={CalendarClock}
                  tone="var(--color-gold)"
                  title={`You missed ${missed.count} ${missed.count === 1 ? WORDS.block : `${WORDS.block}s`} (${spellMinutes(missed.minutes)})`}
                  sub={
                    refitting
                      ? 'Fitting them back in…'
                      : refitFailed
                        ? 'Couldn’t re-plan just now. Tap to try again'
                        : 'Fit them back in: re-plan the rest of today'
                  }
                />
              </div>
            )}

            {!showGuide && <AvailableTime className="mt-3" />}

            {feedSeenAt && (
              <div className="mt-3">
                <OldFeedLinkNotice seenAt={feedSeenAt} away onDismiss={hideFeedNotice} />
              </div>
            )}

            {/* What slipped: past its deadline, most overdue first. */}
            {loaded && late.length > 0 && (
              <section className="mt-5" aria-labelledby="late-title">
                <div className="mb-2.5 flex items-center gap-2">
                  <h2 id="late-title" className="section-label flex flex-1 items-center gap-1.5" style={{ color: 'var(--color-fire)' }}>
                    <LifeBuoy size={13} strokeWidth={2.25} aria-hidden /> {WORDS.late} ({late.length})
                  </h2>
                  <Link to={PAGES.late.path} className="btn-quiet h-8 min-h-0 px-2.5 text-xs">
                    {PAGES.late.label} <ChevronRight size={14} aria-hidden />
                  </Link>
                </div>
                <div className="panel rows overflow-hidden">
                  <AnimatePresence initial={false}>
                    {late.map((q) => (
                      <div key={q.id} data-quest-id={q.id}>
                        <QuestCard
                          quest={q}
                          onComplete={() => handleComplete(q.id)}
                          onEdit={() => openEdit(q)}
                          onOpen={() => setDetail({ quest: q, step: null })}
                          onOpenStep={(step) => setDetail({ quest: q, step })}
                          onDelete={() => removeWithUndo(q.id)}
                          onStepsChanged={load}
                        />
                      </div>
                    ))}
                  </AnimatePresence>
                </div>
              </section>
            )}

            {!checkIn && !showGuide && loaded && (
              <div className="panel rows mt-3">
                <NoticeRow
                  to={PAGES.energy.path}
                  icon={BatteryMedium}
                  title={PAGES.energy.label}
                  sub="Your energy and free time set how much today’s plan holds"
                />
              </div>
            )}

            {showGuide ? (
              <div className="mt-3 first:mt-0">
                <WelcomeGuide
                  hasQuests={hasQuests}
                  checkedIn={!!checkIn}
                  onHide={() => setGuideHidden(true)}
                  jot={<QuickAddBar />}
                />
              </div>
            ) : (
              // Zero-friction capture: "Write report 2h by fri #work !high"
              <div ref={jotRef}>
                <QuickAddBar />
              </div>
            )}

            <EndOfDayReflection completionsToday={completionsToday} />

            <section className="mt-7">
              <div className="mb-2.5 flex items-center gap-2">
                <h2 className="section-label flex-1">Top quests</h2>
                {current > 1 && (
                  <button type="button" onClick={() => setSpinOpen(true)} className="btn-quiet h-8 min-h-0 px-2.5 text-xs">
                    <Dices size={14} aria-hidden /> {WORDS.pickOne}
                  </button>
                )}
                <Link to={PAGES.quests.path} className="btn-quiet h-8 min-h-0 px-2.5 text-xs">
                  All {PAGES.quests.label.toLowerCase()} <ChevronRight size={14} aria-hidden />
                </Link>
              </div>

              {/* A list is never called empty until it has loaded. */}
              {!loaded ? (
                failedFirstLoad ? loadProblem : <ListSkeleton />
              ) : (
                <>
                  {error && (
                    // A refresh failed: what is shown is what was loaded before.
                    <div className="panel rows mb-3" role="status">
                      <NoticeButton
                        onClick={() => void load()}
                        icon={TriangleAlert}
                        tone="var(--color-fire)"
                        title="Couldn’t refresh your quests"
                        sub={`${error} Tap to try again`}
                      />
                    </div>
                  )}
                  {today.length > 0 ? (
                    <div className="panel rows overflow-hidden">
                      <AnimatePresence initial={false}>
                        {shown.map((q) => (
                          <div key={q.id} data-quest-id={q.id}>
                            <QuestCard
                              quest={q}
                              onComplete={() => handleComplete(q.id)}
                              onEdit={() => openEdit(q)}
                              onOpen={() => setDetail({ quest: q, step: null })}
                              onOpenStep={(step) => setDetail({ quest: q, step })}
                              onDelete={() => removeWithUndo(q.id)}
                              onStepsChanged={load}
                            />
                          </div>
                        ))}
                      </AnimatePresence>
                      {today.length > TOP_N && (
                        <button
                          type="button"
                          onClick={() => setShowAll((v) => !v)}
                          className="flex w-full items-center justify-center gap-1.5 px-3.5 py-2.5 text-[13px] font-semibold text-(--color-muted) transition-colors hover:bg-white/[0.025] hover:text-(--color-text)"
                        >
                          {showAll ? 'Show fewer' : `Show ${today.length - TOP_N} more`}
                          <ChevronDown size={14} className={showAll ? 'rotate-180' : ''} aria-hidden />
                        </button>
                      )}
                    </div>
                  ) : late.length > 0 ? (
                    <p className="panel px-3.5 py-3 text-sm text-(--color-muted)">Nothing else on the list: the late ones above come first.</p>
                  ) : showGuide ? null : (
                    <div className="panel px-5 py-10 text-center">
                      <div className="line-spot mb-3" aria-hidden />
                      <p className="font-semibold">{putOff.length > 0 ? 'Nothing left for today' : 'No active quests'}</p>
                      <p className="mt-1 text-sm text-(--color-muted)">Type one in the box above, or add one with every detail.</p>
                      <button type="button" onClick={openNew} className="btn-primary mt-4">
                        <Plus size={16} strokeWidth={2.5} aria-hidden /> New quest
                      </button>
                    </div>
                  )}
                  {putOff.length > 0 && (
                    <Link to={PAGES.quests.path} className="btn-quiet mt-2 h-9 min-h-0 px-3 text-xs">
                      {putOff.length} put off until {backDay(planDays)} <ChevronRight size={14} aria-hidden />
                    </Link>
                  )}
                </>
              )}
            </section>

            <DailySection onEdit={openEdit} />

            <CompletedSection />
          </div>

          <aside aria-label={PAGES.progress.label} className="flex min-w-0 flex-col gap-4">
            {/* Tock, the guild's courier, with the day's three rings; on a phone the compact row near the top stands in. */}
            <div className="hidden lg:block">
              <TockPanel />
            </div>
            {!fresh && <StatsRow />}
            {!fresh && <WeekChart />}
            <BadgesPanel />
            {!fresh && <DeepStatsPanel />}
          </aside>
        </div>
      </div>

      <FAB onClick={openNew} />
      <QuestModal open={modalOpen} onClose={() => setModalOpen(false)} editing={editing} />
      <QuestDetail
        open={!!detail}
        quest={detail?.quest ?? null}
        step={detail?.step ?? null}
        onClose={() => setDetail(null)}
        onComplete={handleComplete}
        onEdit={() => {
          if (detail) openEdit(detail.quest);
          setDetail(null);
        }}
      />
      <SpinWheel
        open={spinOpen}
        onClose={() => setSpinOpen(false)}
        onAccept={(id) => {
          // Scroll the picked quest into view and flash its row. It may sit
          // below the short list, so open the list first.
          setShowAll(true);
          setTimeout(() => {
            const el = document.querySelector(`[data-quest-id="${id}"]`);
            if (!(el instanceof HTMLElement)) return;
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.style.transition = 'background-color 0.4s';
            el.style.backgroundColor = 'color-mix(in srgb, var(--color-primary) 16%, transparent)';
            setTimeout(() => (el.style.backgroundColor = ''), 1600);
          }, 60);
        }}
      />
    </>
  );
}
