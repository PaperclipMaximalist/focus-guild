/**
 * UpNextCard — the scheduler's answer to "what should I do right now?",
 * surfaced on the Today page so the plan meets you where you land.
 *
 * Shows the ACTIVE work block (with time remaining) or the next upcoming
 * one today (with a countdown to its start), plus a Start button that
 * launches the FocusTimer right here. When today's plan is done and the day
 * still has time, it offers the next quest instead of "nothing more planned". Completion runs through the parent's
 * handler so XP/streak/achievement celebration stays identical to the
 * quest-card path.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useScheduleStore } from '../store/useScheduleStore';
import { useQuestStore } from '../store/useQuestStore';
import { useTimerStore } from '../store/useTimerStore';
import { useUserStore } from '../store/useUserStore';
import { markPlanSeen } from '../lib/welcome';
import { sfxStart } from '../lib/sfx';
import type { Quest, ScheduleBlock } from '../lib/api';
import { formatDayAndTime, formatDeadline } from '../lib/formatters';
import { isCurrent } from '../lib/questState';
import {
  isOnNow,
  minutesLeftToday,
  nextToOffer,
  noTimeLeftToday,
  OFFER_MIN_MINUTES,
  spellMinutes,
  startedWithoutYou,
  startMinutes,
  todayLists,
} from '../pages/todayPlan';
import { AddTimeNow } from './AddTimeNow';
import { LeftOff } from '../coach/PickUpNote';
import { PAGES, WORDS } from '../lib/names';
import { CalendarClock, CalendarDays, ChevronRight, Play, Timer } from 'lucide-react';

interface Props {
  /** No longer needed for the timer (the app-wide timer screen completes quests itself); kept so callers need no change. */
  onCompleteQuest?: (questId: string) => Promise<void> | void;
  /** Render nothing while there is no block to show (the welcome guide already points at the plan). */
  hideWhenEmpty?: boolean;
  /**
   * Today already offers what to do about a day with no time left (the missed
   * banner or the due-tonight row, each with "Work until"): show no row of
   * its own then (contract 10).
   */
  quietWhenNoTime?: boolean;
}

function fmtClock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function fmtCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 60_000));
  // A whole hour is "1h", never "1h 0m".
  if (total >= 60) return total % 60 ? `${Math.floor(total / 60)}h ${total % 60}m` : `${Math.floor(total / 60)}h`;
  return `${total}m`;
}

/** A block as the server may send it: `workedMin` is new in round 4 (contract 2), absent from older answers. */
type MaybeWorked = ScheduleBlock & { workedMin?: number };

export function UpNextCard({ hideWhenEmpty, quietWhenNoTime }: Props) {
  const { schedule, blockQuests, available, generatedAt, summary, activeBlockId, replan, fetch: fetchSchedule } = useScheduleStore();
  const userId = useUserStore((s) => s.user?.id ?? null);
  const quests = useQuestStore((s) => s.quests);
  const completed = useQuestStore((s) => s.completed);
  const startTimer = useTimerStore((s) => s.start);
  const timerActive = useTimerStore((s) => s.active);
  const showTimer = useTimerStore((s) => s.show);
  const [now, setNow] = useState(() => Date.now());
  // The block "re-fit?" was answered for (task and start): a block the member worked on keeps its start, so it is not asked again.
  const [refitFor, setRefitFor] = useState<string | null>(null);
  const [refitting, setRefitting] = useState(false);

  useEffect(() => {
    // Fetch (never generate) — Today should reflect the plan, not create one.
    if (schedule.length === 0) void fetchSchedule();
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { block, isActive, later, hadToday } = useMemo((): {
    block: ScheduleBlock | null;
    isActive: boolean;
    /** The first block after today, for when today has none left. */
    later: ScheduleBlock | null;
    /** The plan had work for today (now all done or past). */
    hadToday: boolean;
  } => {
    const endOfDay = new Date(now);
    endOfDay.setHours(23, 59, 59, 999);
    // The saved plan still holds a quest ticked since it was made: skip those, or
    // the card names as next something that is already done.
    const done = new Set(completed.map((q) => q.id));
    const work = schedule
      .filter((b) => b.type === 'work' && b.taskId && !done.has(b.taskId) && blockQuests[b.taskId]?.status !== 'COMPLETE')
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
    const later = work.find((b) => new Date(b.start).getTime() > endOfDay.getTime()) ?? null;
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const hadToday = schedule.some(
      (b) =>
        b.type === 'work' &&
        new Date(b.start).getTime() >= startOfDay.getTime() &&
        new Date(b.start).getTime() <= endOfDay.getTime(),
    );
    // On now (round 5 contract 2): the block this device's timer runs on, else one that has begun or starts
    // within the minute (a re-plan starts its first block at the next whole minute).
    const timingId = timerActive?.questId ?? null;
    const today = (b: ScheduleBlock) => new Date(b.start).getTime() <= endOfDay.getTime();
    const active =
      (timingId ? work.find((b) => b.taskId === timingId && today(b) && isOnNow(b, now, timingId)) : undefined) ??
      work.find((b) => today(b) && isOnNow(b, now));
    if (active) return { block: active, isActive: true, later, hadToday };
    const next = work.find(
      (b) => new Date(b.start).getTime() > now && new Date(b.start).getTime() <= endOfDay.getTime(),
    );
    return { block: next ?? null, isActive: false, later, hadToday };
  }, [schedule, now, completed, blockQuests, timerActive?.questId]);

  // A step or a straggler is not in the quest list; the plan carries its own.
  const questFor = (b: ScheduleBlock | null) =>
    b?.taskId ? quests.find((q) => q.id === b.taskId) ?? blockQuests[b.taskId] ?? null : null;
  const quest = questFor(block);

  // Today's plan is done (or has nothing for today) but the day has time left:
  // offer the next quest with a Start, rather than "nothing more planned".
  const minutesLeft = minutesLeftToday(available, now);
  const offer =
    (!block || !quest) && schedule.length > 0 && minutesLeft >= OFFER_MIN_MINUTES
      ? nextToOffer(todayLists(quests, schedule, blockQuests, now), later?.taskId ?? null, blockQuests)
      : null;

  const startQuest = (q: Quest, minutes: number) => {
    sfxStart();
    // Starting a block is following the plan: the welcome guide's step 3.
    markPlanSeen(userId);
    startTimer({ questId: q.id, questTitle: q.title, durationMin: minutes, daily: q.isRecurring });
  };

  if ((!block || !quest) && offer) {
    // The plan's own length for its next block; else the quest's; never more than the day has left.
    const planned = later && later.taskId === offer.id ? later.durationMin : offer.rolledUpMinutes ?? offer.estimatedMinutes;
    const minutes = Math.max(5, Math.min(planned || 25, minutesLeft));
    const due = offer.deadline ? formatDeadline(offer.deadline, new Date(now)) : null;
    return (
      <div className="panel next-card p-4">
        <p className="section-label" style={{ color: 'var(--color-primary)' }}>
          {hadToday ? 'Today’s plan is done' : 'Nothing else planned today'}
        </p>
        <p className="mt-1.5 text-[17px] font-bold leading-snug">{offer.title}</p>
        <p className="tnum mt-0.5 text-[13px] text-(--color-muted)">
          {/* Not rounded: Time available and the energy check show the same minutes (N4.8). */}
          You have {spellMinutes(minutesLeft)} left today{due ? ` · ${due}` : ''}
        </p>
        {!!offer.actualMinutes && <LeftOff questId={offer.id} className="mt-2" />}
        <div className="mt-3.5 flex items-center gap-2">
          {timerActive?.questId === offer.id ? (
            <button type="button" onClick={showTimer} className="btn-primary max-lg:min-h-11">
              <Timer size={15} aria-hidden /> Open timer
            </button>
          ) : (
            <button
              type="button"
              onClick={() => startQuest(offer, minutes)}
              className="btn-primary max-lg:min-h-11"
              aria-label={`Start ${offer.title}`}
            >
              <Play size={15} aria-hidden /> Start
            </button>
          )}
          <Link to={PAGES.plan.path} onClick={() => markPlanSeen(userId)} className="btn-quiet min-h-10 max-lg:min-h-11">
            See the {WORDS.plan}
          </Link>
        </div>
      </div>
    );
  }

  // Nothing planned (or nothing left today): a quiet pointer to the feed.
  if (!block || !quest) {
    if (hideWhenEmpty) return null;
    // Today is done but the plan goes on (an evening, or a day already full): say when, not "plot the day".
    const laterQuest = questFor(later);
    if (later && laterQuest) {
      return (
        // Buttons cannot sit inside a link, so the link is the top of the card and the buttons sit under it.
        <div className="panel">
          <Link to={PAGES.plan.path} className="flex items-center gap-3 px-3.5 py-3.5 transition-colors hover:bg-(--color-surface2)">
            <CalendarDays size={18} className="shrink-0 text-(--color-muted)" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Nothing more planned today</span>
              <span className="block text-xs text-(--color-muted)">
                {WORDS.next}: {laterQuest.title}, {formatDayAndTime(later.start)}
              </span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-(--color-muted)" aria-hidden />
          </Link>
          {/* Today's own no-time row already offers "Work until": one way to add time, not two. */}
          {!quietWhenNoTime && <AddTimeNow className="px-3.5 pb-3.5" />}
        </div>
      );
    }
    // Nothing on the list: the jot box below is the next step, not an empty plan.
    // Put-off quests are not today's, so they do not count here.
    const current = quests.filter(isCurrent).length;
    if (current === 0) return null;
    // With quests waiting and no plan made yet (a new member, or a new day), say what the Plan will do with them.
    // Once a plan exists, "Make my plan" would do nothing new (N4.2).
    const waiting = schedule.length === 0 && generatedAt === null;
    if (!waiting && noTimeLeftToday(summary?.today, available, now)) {
      // No time left today: "Open the Plan to plan the day" would be a loop. Today's own row says what to do (contract 10).
      if (quietWhenNoTime) return null;
      return (
        <div className="panel px-3.5 py-3.5">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <CalendarClock size={18} className="shrink-0 text-(--color-muted)" aria-hidden /> No time left today
          </p>
          <AddTimeNow className="mt-2" />
        </div>
      );
    }
    return (
      <Link to={PAGES.plan.path} className="panel flex items-center gap-3 px-3.5 py-3.5 transition-colors hover:bg-(--color-surface2)">
        <CalendarDays size={18} className="shrink-0 text-(--color-muted)" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">
            {/* Not "for today": in the evening the plan starts on the next working day. */}
            {waiting ? WORDS.makePlan : 'Nothing planned for the rest of today'}
          </span>
          <span className="block text-xs text-(--color-muted)">
            {waiting
              ? `Put your ${current} ${current === 1 ? 'quest' : 'quests'} in order, each with a time`
              : `Open the ${PAGES.plan.label} to plan the day`}
          </span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-(--color-muted)" aria-hidden />
      </Link>
    );
  }

  const startMs = new Date(block.start).getTime();
  // One number for Start and the card: to the block's end, never more than the work left (S4.2 / W4.4).
  const sessionMin = startMinutes(block, quest, now);
  const subtitle = isActive
    ? `${fmtCountdown(sessionMin * 60_000)} left in this block`
    : `${fmtClock(block.start)} · in ${fmtCountdown(startMs - now)}`;

  const handleStart = () => startQuest(quest, sessionMin);

  // Ten minutes or more into the block with no timer on it: say so, and offer to move it to now.
  const timing = timerActive?.questId === quest.id || activeBlockId === block.id;
  const refitKey = `${block.taskId}@${block.start}`;
  const missedFor = isActive && refitFor !== refitKey ? startedWithoutYou(block as MaybeWorked, now, timing) : null;
  const refit = async () => {
    setRefitting(true);
    let ok = false;
    try {
      // Re-fit moves the block whole to now (contract 1); a plain re-plan leaves a block on now in place.
      ok = await replan({ refit: true });
    } finally {
      setRefitting(false);
      // A failed re-plan keeps the line, so it can be tapped again.
      if (ok) setRefitFor(refitKey);
    }
  };

  return (
    <>
      {/* The one thing on the page that is allowed to be loud. */}
      <div
        className="panel next-card p-4"
        style={isActive ? { boxShadow: 'inset 0 0 0 1.5px var(--color-primary)' } : undefined}
      >
        <p className="section-label" style={{ color: 'var(--color-primary)' }}>
          {isActive ? WORDS.now : WORDS.next}
        </p>
        <p className="mt-1.5 text-[17px] font-bold leading-snug">{quest.title}</p>
        <p className="tnum mt-0.5 text-[13px] text-(--color-muted)">{subtitle}</p>
        {!!quest.actualMinutes && <LeftOff questId={quest.id} className="mt-2" />}
        {missedFor !== null && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5" role="status">
            <p className="min-w-0 flex-1 text-[13px] font-semibold" style={{ color: 'var(--color-gold)' }}>
              {quest.title} started {missedFor} min ago without you: re-fit?
            </p>
            <button
              type="button"
              onClick={() => void refit()}
              disabled={refitting}
              aria-busy={refitting || undefined}
              className="btn-quiet min-h-10 px-3 text-xs max-lg:min-h-11 disabled:opacity-70"
              aria-label={`Re-fit ${quest.title}: move it to now`}
            >
              <CalendarClock size={14} aria-hidden /> {refitting ? 'Re-fitting…' : 'Re-fit'}
            </button>
          </div>
        )}
        <div className="mt-3.5 flex items-center gap-2">
          {timerActive?.questId === quest.id ? (
            // The timer is running on it: open it, not "Resume" as if it were paused (N5.1).
            <button type="button" onClick={showTimer} className="btn-primary max-lg:min-h-11">
              <Timer size={15} aria-hidden /> Open timer
            </button>
          ) : (
            <button type="button" onClick={handleStart} className="btn-primary max-lg:min-h-11">
              <Play size={15} aria-hidden /> Start
            </button>
          )}
          <Link to={PAGES.plan.path} onClick={() => markPlanSeen(userId)} className="btn-quiet min-h-10 max-lg:min-h-11">
            See the {WORDS.plan}
          </Link>
        </div>
      </div>
    </>
  );
}
