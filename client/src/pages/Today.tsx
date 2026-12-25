import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useShallow } from 'zustand/react/shallow';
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
import { TodayJourney } from '../journey/TodayJourney';
import { ComebackCard } from '../coach/ComebackCard';
import { OldFeedLinkNotice } from '../components/OldFeedLinkNotice';
import { markPlanSeen, markWelcomeStarted, planSeen as readPlanSeen, showWelcome, subscribePlanSeen, welcomeHidden, welcomeStarted } from '../lib/welcome';
import { dayQuestIds } from '../components/mascot/tockDay';
import { useToastStore } from '../components/toastStore';
import { PAGES, WORDS } from '../lib/names';
import TockPanel from '../components/mascot/TockPanel';
import { api, type Quest } from '../lib/api';
import type { LucideIcon } from 'lucide-react';
import { BatteryMedium, CalendarClock, ChevronDown, ChevronRight, Dices, Hourglass, LifeBuoy, Plus, RotateCcw, TriangleAlert } from 'lucide-react';
import { QUEST_MODAL_OPEN } from '../lib/questEditor';
import {
  deadlineTomorrow,
  dueNoTimeTitle,
  dueTodayNoTime,
  missedDueToday,
  missedQuests,
  missedStops,
  missedTitle,
  routinesLeftToday,
  noTimeLeftToday,
  spellMinutes,
  todayCountLine,
  todayLists,
  topQuestId,
  workUntilDeadline,
  workUntilFor,
  workUntilSuggested,
} from './todayPlan';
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

/** A warning with up to two actions under it: "Reply to emails is due tonight and has no time · Work until 11:59 PM · Move to tomorrow". */
function ActionRow({
  icon: Icon,
  title,
  sub,
  actions,
  busy,
}: {
  icon: LucideIcon;
  title: string;
  sub?: string;
  actions: Array<{ key: string; label: string; onClick: () => void; icon?: LucideIcon }>;
  busy: string | null;
}) {
  return (
    <div className="px-3.5 py-3" role="status">
      <p className="flex items-start gap-3">
        <Icon size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--color-gold)' }} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{title}</span>
          {sub && <span className="block text-xs text-(--color-muted)">{sub}</span>}
        </span>
      </p>
      <div className="mt-2 flex flex-wrap gap-2 pl-[30px]">
        {actions.map((a) => (
          <button
            key={a.key}
            type="button"
            onClick={a.onClick}
            disabled={busy !== null}
            aria-busy={busy === a.key || undefined}
            className="btn-quiet min-h-10 px-3 text-xs max-lg:min-h-11 disabled:opacity-70"
          >
            {a.icon && <a.icon size={14} aria-hidden />} {busy === a.key ? 'Working…' : a.label}
          </button>
        ))}
      </div>
    </div>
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
  // Only the fields Today reads, so a store write elsewhere does not re-render the whole page (R5.1).
  const {
    quests,
    completed,
    recurring,
    loaded,
    loading,
    error,
    completedLoaded,
    completedError,
    recurringLoaded,
    recurringError,
    load,
    loadCompleted,
    loadRecurring,
    removeWithUndo,
    notToday,
    update: updateQuest,
  } = useQuestStore(
    useShallow((s) => ({
      quests: s.quests,
      completed: s.completed,
      recurring: s.recurring,
      loaded: s.loaded,
      loading: s.loading,
      error: s.error,
      completedLoaded: s.completedLoaded,
      completedError: s.completedError,
      recurringLoaded: s.recurringLoaded,
      recurringError: s.recurringError,
      load: s.load,
      loadCompleted: s.loadCompleted,
      loadRecurring: s.loadRecurring,
      removeWithUndo: s.removeWithUndo,
      notToday: s.notToday,
      update: s.update,
    })),
  );
  const schedule = useScheduleStore((s) => s.schedule);
  const blockQuests = useScheduleStore((s) => s.blockQuests);
  const activeBlockId = useScheduleStore((s) => s.activeBlockId);
  const replan = useScheduleStore((s) => s.replan);
  const setAvailable = useScheduleStore((s) => s.setAvailable);
  const available = useScheduleStore((s) => s.available);
  const summary = useScheduleStore((s) => s.summary);
  const feasibilityReport = useScheduleStore((s) => s.feasibilityReport);
  const pushToast = useToastStore((s) => s.push);
  const timingQuestId = useTimerStore((s) => s.active?.questId ?? null);
  // The plan's days and which are off (round3 contract 2): "put off until Monday".
  const planDays = useScheduleStore((s) => s.days);
  const complete = useCompleteQuest();
  // Only what Today reads from the member, so an XP write does not redraw the page (R5.1).
  const userId = useUserStore((s) => s.user?.id ?? null);
  const hasUser = useUserStore((s) => s.user !== null);
  const noXP = useUserStore((s) => (s.user?.totalXP ?? 0) === 0);
  const { today: checkIn, load: loadCheckIn } = useCheckInStore();
  const completionsToday = (() => {
    const t = new Date();
    return completed.filter((q) => {
      if (!q.completedAt) return false;
      const c = new Date(q.completedAt);
      return c.getFullYear() === t.getFullYear() && c.getMonth() === t.getMonth() && c.getDate() === t.getDate();
    }).length;
  })();
  // Quests (not routines) sealed today: the done part of Tock's quest ring, which the heading counts (decision 10).
  const questsDoneToday = (() => {
    const t = new Date();
    const routineIds = new Set(recurring.map((q) => q.id));
    return completed.filter((q) => {
      if (!q.completedAt || q.isRecurring || routineIds.has(q.id)) return false;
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
  /** The action under way in the no-time rows (missed after hours, due tonight). */
  const [acting, setActing] = useState<string | null>(null);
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
    return () => {
      window.removeEventListener(QUEST_MODAL_OPEN, onNew);
      window.removeEventListener('spin-wheel:open', onSpin);
    };
  }, []);

  // Whether today's energy check has been asked for at least once (the store keeps no flag of its own).
  const [checkInRead, setCheckInRead] = useState(false);
  useEffect(() => {
    load();
    loadCompleted();
    loadRecurring();
    let live = true;
    void loadCheckIn().finally(() => live && setCheckInRead(true));
    return () => {
      live = false;
    };
  }, [load, loadCompleted, loadRecurring, loadCheckIn]);

  // A calendar still asking with a plan link from before November: say so here, where the member looks (once).
  // Step 3 of the welcome guide: the Plan opened. Leaving Today for the Plan (by any link or tab) counts;
  // at unmount the address is already the new page's.
  useEffect(
    () => () => {
      if (window.location.pathname.startsWith(PAGES.plan.path)) markPlanSeen(userId);
    },
    [userId],
  );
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
  // The heading's count is Tock's quest set (contract 7): planned today, late, or due before today ends.
  const forToday = useMemo(() => dayQuestIds(quests, schedule, now, blockQuests).size, [quests, schedule, now, blockQuests]);
  // Routines still due today: with no quests left the heading says so, not "Nothing left" (N5.7).
  const routinesLeft = useMemo(() => routinesLeftToday(recurring, schedule, now), [recurring, schedule, now]);
  // Every quest Today knows by id: the plan's own (steps and their quests) and the open list (newer).
  const questLookup = useMemo(() => {
    const out: Record<string, Quest | undefined> = { ...blockQuests };
    for (const q of quests) out[q.id] = { ...out[q.id], ...q };
    return out;
  }, [blockQuests, quests]);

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

  // The same blocks, by quest, for the after-hours banner: "You missed Pack gym bag."
  const missedList = useMemo(() => {
    if (missed.count === 0) return [];
    const done = new Set([...completed.map((q) => q.id), ...recurring.filter((q) => q.doneToday).map((q) => q.id)]);
    const minute = Math.floor(now / 60_000) * 60_000;
    return missedQuests(schedule, blockQuests, done, minute, { startedBlockId: activeBlockId, timingQuestId, openQuests: quests });
  }, [missed.count, schedule, blockQuests, completed, recurring, quests, activeBlockId, timingQuestId, now]);

  // No time left today (the working day is over, or the time available ran out): "Fit them back in" cannot help.
  const noTime = noTimeLeftToday(summary?.today, available, now);
  // Quests due later today that do not fit whole (N4.6, S5.1, W5.11): the Plan's warning, as one row here,
  // steps rolled up to their quest.
  const dueNoTime = useMemo(
    () => (loaded ? dueTodayNoTime(feasibilityReport.issues, quests, schedule, now, blockQuests) : []),
    [loaded, feasibilityReport, quests, schedule, now, blockQuests],
  );

  // A missed quest that is also due tonight is named once, in the due row: its "Move to tomorrow" moves the
  // deadline too, where "Do it tomorrow" would leave it late.
  const missedAfterHours = useMemo(() => {
    const due = new Set(dueNoTime.map((d) => d.quest.id));
    return missedList.filter((m) => !due.has(topQuestId(m.id, questLookup)));
  }, [missedList, dueNoTime, questLookup]);
  // Of those, the quests due later today (S5.2): the row offers their deadline, never "Do it tomorrow".
  const missedDue = useMemo(() => missedDueToday(missedAfterHours, blockQuests, quests, now), [missedAfterHours, blockQuests, quests, now]);

  /** Run one of the no-time actions, with a toast if it fails. */
  const act = async (key: string, run: () => Promise<unknown>, failTitle: string) => {
    if (acting) return;
    setActing(key);
    try {
      const r = await run();
      if (r === false) throw new Error('refused');
    } catch {
      pushToast({ icon: TriangleAlert, title: failTitle, sub: 'Nothing changed. Try again.', variant: 'error' });
    } finally {
      setActing(null);
    }
  };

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
  const fresh = noXP && completed.length === 0;
  // Known to have quests (open ones or routines); until the list has loaded, nobody is known to have none.
  const hasQuests = loaded && (quests.length > 0 || recurring.length > 0);
  // The box and the guide wait until the member and every list are known, then take one place and keep it:
  // a box that moved into the guide a moment after it appeared lost what was typed in it (W4.13).
  // Only what the choice needs is waited for: with open quests the member is no newcomer, so only a started
  // guide waits for the energy check; with none, the routines and finished lists decide.
  const guideStarted = userId ? welcomeStarted(userId) : false;
  const listsKnown = (completedLoaded || !!completedError) && (recurringLoaded || !!recurringError);
  const boxReady =
    loaded &&
    hasUser &&
    (quests.length > 0 || listsKnown) &&
    (!guideStarted || checkInRead || !!checkIn);
  const newcomer = boxReady && !hasQuests && fresh;
  const seenPlan = useSyncExternalStore(
    subscribePlanSeen,
    () => (userId ? readPlanSeen(userId) : false),
    () => false,
  );
  // The guide starts for a member with nothing yet, then stays, ticking, until the energy check is done
  // and the Plan has been opened (or a block started), or until it is closed (N4.4).
  const showGuide =
    boxReady &&
    !!userId &&
    showWelcome({ hidden: guideHidden, newcomer, started: guideStarted, checkedIn: !!checkIn, planSeen: seenPlan });
  useEffect(() => {
    if (newcomer && userId && !guideHidden) markWelcomeStarted(userId);
  }, [newcomer, userId, guideHidden]);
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
          : todayCountLine({
              forToday: forToday,
              late: late.length,
              doneToday: questsDoneToday,
              open: late.length + today.length + putOff.length,
              routinesLeft,
            })}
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
            {hasQuests && !showGuide && <ComebackCard />}

            {/* What should I do right now? The plan answers first, always. */}
            <UpNextCard onCompleteQuest={handleComplete} quietWhenNoTime={(missed.count > 0 && noTime) || dueNoTime.length > 0} />

            {missed.count > 0 && noTime && missedAfterHours.length > 0 && (
              // After hours (contract 10): re-planning the rest of today cannot help, so offer what can.
              <div className="panel rows mt-3">
                <ActionRow
                  icon={CalendarClock}
                  title={missedTitle(missedAfterHours, questLookup, now)}
                  busy={acting}
                  actions={missedDue.length > 0 ? (() => {
                    // Due later today (S5.2): work until its deadline, or move the deadline; "Do it tomorrow" would make it late.
                    const lastDue = missedDue[missedDue.length - 1]!;
                    const until = workUntilDeadline(lastDue.deadline, now);
                    return [
                      ...(until
                        ? [
                            {
                              key: 'missed:due-until',
                              label: until.label,
                              icon: Hourglass,
                              onClick: () =>
                                void act(
                                  'missed:due-until',
                                  () => setAvailable(Math.ceil((until.until - Date.now()) / 60_000)),
                                  'Time available not changed',
                                ),
                            },
                          ]
                        : []),
                      {
                        key: 'missed:due-tomorrow',
                        label: 'Move to tomorrow',
                        icon: CalendarClock,
                        onClick: () =>
                          void act(
                            'missed:due-tomorrow',
                            async () => {
                              for (const q of missedDue) await updateQuest(q.id, { deadline: deadlineTomorrow(q, Date.now()) });
                            },
                            'Couldn’t move it to tomorrow',
                          ),
                      },
                    ];
                  })() : [
                    {
                      key: 'missed:tomorrow',
                      label: 'Do it tomorrow',
                      icon: CalendarClock,
                      onClick: () =>
                        void act(
                          'missed:tomorrow',
                          async () => {
                            const ids = [...new Set(missedAfterHours.map((m) => topQuestId(m.id, blockQuests)))];
                            for (const id of ids) await notToday(id);
                          },
                          'Couldn’t move it to tomorrow',
                        ),
                    },
                    (() => {
                      const w = workUntilFor(missed.minutes, now);
                      return {
                        key: 'missed:until',
                        label: w.label,
                        icon: Hourglass,
                        onClick: () => void act('missed:until', () => setAvailable(workUntilFor(missed.minutes, Date.now()).minutes), 'Time available not changed'),
                      };
                    })(),
                  ]}
                />
              </div>
            )}

            {missed.count > 0 && !noTime && (
              <div className="panel rows mt-3">
                <NoticeButton
                  onClick={() => void refit()}
                  busy={refitting}
                  icon={CalendarClock}
                  tone="var(--color-gold)"
                  title={missedList.length > 0 ? missedTitle(missedList, questLookup, now) : `You missed ${missed.count} ${missed.count === 1 ? WORDS.block : `${WORDS.block}s`} (${spellMinutes(missed.minutes)})`}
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

            {dueNoTime.length > 0 && (
              <div className="panel rows mt-3">
                {(() => {
                  const first = dueNoTime[0]!;
                  const until = workUntilSuggested(first.issue.suggestions, now);
                  const more = dueNoTime.length - 1;
                  return (
                    <ActionRow
                      icon={TriangleAlert}
                      title={dueNoTimeTitle(first.quest, first)}
                      sub={more > 0 ? `and ${more} more due today that ${more === 1 ? 'doesn’t' : 'don’t'} fit` : undefined}
                      busy={acting}
                      actions={[
                        ...(until
                          ? [
                              {
                                key: 'due:until',
                                label: until.label,
                                icon: Hourglass,
                                onClick: () =>
                                  void act(
                                    'due:until',
                                    () => setAvailable(Math.ceil((until.until - Date.now()) / 60_000)),
                                    'Time available not changed',
                                  ),
                              },
                            ]
                          : []),
                        {
                          key: 'due:tomorrow',
                          label: 'Move to tomorrow',
                          icon: CalendarClock,
                          onClick: () =>
                            void act(
                              'due:tomorrow',
                              () => updateQuest(first.quest.id, { deadline: deadlineTomorrow(first.quest, Date.now()) }),
                              'Couldn’t move it to tomorrow',
                            ),
                        },
                      ]}
                    />
                  );
                })()}
              </div>
            )}

            {(!showGuide || hasQuests) && <AvailableTime className="mt-3" />}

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
                  <Link to={PAGES.late.path} className="btn-quiet h-8 min-h-0 px-2.5 text-xs max-lg:h-11">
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
                  sub="Your time and energy for today"
                />
              </div>
            )}

            {!boxReady && !failedFirstLoad ? (
              // The box's place, held while the lists load, so nothing jumps and nothing typed is lost.
              <div className="skeleton mt-3 h-[54px] rounded-(--radius-card)" aria-hidden />
            ) : showGuide ? (
              <div key="welcome" className="mt-3 first:mt-0">
                <WelcomeGuide
                  hasQuests={hasQuests || completed.length > 0}
                  checkedIn={!!checkIn}
                  planSeen={seenPlan}
                  onPlanOpened={() => markPlanSeen(userId)}
                  onHide={() => setGuideHidden(true)}
                  jot={<QuickAddBar />}
                />
              </div>
            ) : (
              // Zero-friction capture: "Write report 2h by fri #work !high"
              <div key="jot" ref={jotRef}>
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
                  ) : showGuide ? (
                    // Not an empty gap under the heading (N4.13).
                    <p className="panel px-3.5 py-3 text-sm text-(--color-muted)">Your quests show here once you add one.</p>
                  ) : (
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

            {/* The next station and today's bounty. Not while the welcome guide is up: one thing at a time. */}
            {hasQuests && !showGuide && <TodayJourney />}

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
