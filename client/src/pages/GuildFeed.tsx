import { Fragment, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence, useIsPresent } from 'framer-motion';
import { useScheduleStore } from '../store/useScheduleStore';
import { useQuestStore } from '../store/useQuestStore';
import { focusedMs, useTimerStore, type ActiveSession } from '../store/useTimerStore';
import { useUserStore } from '../store/useUserStore';
import { markPlanSeen } from '../lib/welcome';
import { HIT } from '../components/hitArea';
import { PlanInsights } from '../components/PlanInsights';
import { MiniCalendar } from '../components/MiniCalendar';
import { api, errorText, type ScheduleBlock, type Quest, type EnergyTracePoint, type PlanRests } from '../lib/api';
import { AvailableTime } from '../components/AvailableTime';
import { AddTimeNow } from '../components/AddTimeNow';
import { formatDayAndTime, formatMinutes } from '../lib/formatters';
import { TONE_COLOR, type Status } from '../lib/departure';
import { BoardSign } from '../components/BoardSign';
import { useDialog } from '../lib/useDialog';
import { cantFitText, dueTodayShortMin, groupShortfalls, type ShortfallChoice } from '../lib/shortfall';
import { blockDetail } from '../lib/blockDetail';
import { sameDay as sameDayD, dayKey } from '../lib/date';
import { sfxStart } from '../lib/sfx';
import { QuickAddBar } from '../components/QuickAddBar';
import { useToastStore } from '../components/toastStore';
import { useCompleteQuest } from '../lib/useCompleteQuest';
import { isCurrent } from '../lib/questState';
import { boardOutcome, firstMovableAhead, mergePastRuns, missedStops, planUnchanged, refusedMoveText, replanReasonOnOpen, rowIds, type BoardBlock } from '../store/routePlan';
import { useCheckInStore } from '../store/useCheckInStore';
import type { WorkHours } from '../components/busyDefaults';
import { useBusyStore, repeatsText } from '../store/useBusyStore';
import { BusySheet } from '../components/BusySheet';
import { DragCard, DropSlot, HEAD_NO_TOOLS_CLASS, ROW_NO_TOOLS_CLASS, RowTools } from '../components/plan/DragParts';
import { SwapSheet } from '../components/plan/SwapSheet';
import { rowSlide } from '../components/plan/usePlanDrag';
import { usePlanMoves } from '../components/plan/usePlanMoves';
import { canDrag } from '../lib/planMoves';
import { QuestDetail } from '../components/QuestDetail';
import { QuestModal } from '../components/QuestModal';
import { PAGES, WORDS, energyWord } from '../lib/names';
import { onPlanInputsChanged } from '../lib/planEvents';
import {
  backOnText,
  blockLeftText,
  blockTitle,
  dayChipHours,
  busyRowsForDay,
  dayProgress,
  deadlineMarks,
  fillChangedNothing,
  fillNotice,
  fixedTimeTitle,
  isBusyBlock,
  isDayOff,
  isFixedTime,
  isMealRow,
  isRestOf,
  mealRowsForDay,
  missedCardText,
  tickLabel,
  nextBlockId,
  onNowIds,
  offerFill,
  planDayTabs,
  firstOnText,
  rowMeta,
  rowStatus,
  waitingFallback,
  workDaysOf,
  workdayEndText,
  workLeftToday,
  workUntilChoice,
  workUntilFor,
} from './planView';
import { ArrowDown, ArrowLeftRight, ArrowUp, BatteryMedium, ChevronsUp, CalendarClock, CalendarDays, CalendarOff, Check, ChevronDown, ChevronUp, Clock, Clock9, CloudSun, Coffee, Diamond, Ellipsis, Hourglass, Lightbulb, ListTree, Minus, MoonStar, Pin, Play, Plus, RefreshCw, Repeat, RotateCw, Scissors, Timer, TriangleAlert, X } from 'lucide-react';

// ─── Layout constants ─────────────────────────────────────────────────────────

/** Pixels per minute for FOCUS blocks. A longer block is a slightly taller row, so time stays visible. */
const PX_PER_MIN = 0.9;
/** Minimum row height: a title and the "why now" line always fit. */
const MIN_BLOCK_PX = 56;
/** A long block stops growing here: board rows stay rows. */
const MAX_BLOCK_PX = 92;
const ROUTINE_MAX_PX = 50;
/** Width of the time rail to the left of every block. */
const RAIL_PX = 58;
/** How long the quiet "Plan updated" line stays. */
const NOTICE_MS = 8000;


// One hue per category, validated as a set against the dark surface: the
// best four-colour combination of the reference hues (colourblind separation
// in the 6–8 band, which is allowed because every block also prints its
// category as text). The hue is a stripe on the block, never the text colour.
const CATEGORY_COLOR: Record<string, string> = {
  deep_work: '#3987E5',
  comms:     '#008300',
  admin:     '#C98500',
  creative:  '#D55181',
};
const FIXED_COLOR = '#8E99B8';

function blockColor(b: ScheduleBlock, quest: Quest | null): string {
  if (b.type === 'fixed') return FIXED_COLOR;
  if (b.type !== 'work') return FIXED_COLOR;
  return CATEGORY_COLOR[quest?.category ?? 'deep_work'] ?? CATEGORY_COLOR.deep_work!;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(d: Date): string {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return '0:00';
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function blockStatus(b: ScheduleBlock, now: number): 'past' | 'active' | 'upcoming' {
  const start = new Date(b.start).getTime();
  const end = new Date(b.end).getTime();
  if (end <= now) return 'past';
  if (start <= now) return 'active';
  return 'upcoming';
}

function typeLabel(b: ScheduleBlock): string {
  if (isFixedTime(b)) return WORDS.busy;
  if (b.type === 'break') return 'Break';
  if (b.type === 'buffer') return 'Free';
  if (b.type === 'fixed') return WORDS.routine;
  return 'Focus';
}

/** A quest block's quest, with the plan's own flag for open steps (GET /schedule sends it). */
type PlanQuest = Quest & { hasOpenSteps?: boolean };

/** Local startOfDay that works on a ms timestamp. Wraps the shared Date helper. */
function startOfDayMs(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// Alias for back-compat with the rest of this file's Date-Date comparisons.
const sameDay = sameDayD;

function loadDots(load: number | undefined): number {
  const l = load ?? 5;
  if (l >= 9) return 5;
  if (l >= 7) return 4;
  if (l >= 5) return 3;
  if (l >= 3) return 2;
  return 1;
}

function blockHeight(b: ScheduleBlock): number {
  if (b.type === 'break' || b.type === 'buffer') {
    // Tiny separator line for short breaks; longer for big ones.
    return Math.max(10, Math.min(26, b.durationMin * 0.9));
  }
  // A routine or a busy time has one line to show, however long it runs.
  if (b.type === 'fixed' || isFixedTime(b)) return Math.min(ROUTINE_MAX_PX, Math.max(MIN_BLOCK_PX - 10, b.durationMin * 0.6));
  return Math.min(MAX_BLOCK_PX, Math.max(MIN_BLOCK_PX, b.durationMin * PX_PER_MIN));
}

// ─── Break / buffer separator (thin blue line) ────────────────────────────────

function BreakLine({ block }: { block: ScheduleBlock }) {
  const isBuffer = block.type === 'buffer';
  const label = isBuffer ? `${block.durationMin} min free` : `${block.durationMin} min break`;

  return (
    <div
      className="tnum flex h-7 w-full items-center gap-2 bg-(--color-bg) text-[11px] text-(--color-muted)"
      style={{ paddingLeft: RAIL_PX + 24 }}
      title={`${block.durationMin}-minute ${isBuffer ? 'free slot' : 'break'}`}
    >
      {isBuffer ? <Diamond size={10} aria-hidden /> : <Coffee size={11} aria-hidden />}
      {label}
    </div>
  );
}

/** A break shorter than this is a line between rows; from here up it is a slot of its own. */
const BREAK_SLOT_MIN = 15;

/**
 * The long break the planner puts in about every two hours: a row the size
 * of a quest's, in the rest colour instead of a surface, so the day shows at
 * a glance where the pauses are.
 */
function BreakTile({ block, status }: { block: ScheduleBlock; status: 'past' | 'active' | 'upcoming' }) {
  return (
    <div
      className="grid w-full items-center gap-3 px-3"
      style={{
        height: MIN_BLOCK_PX,
        gridTemplateColumns: `${RAIL_PX}px minmax(0, 1fr) auto`,
        // A tint of the rest colour in soft diagonal bands: it reads as "not a
        // quest" on every line, whatever colour that line's surfaces are.
        background:
          'repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-teal) 26%, var(--color-bg)) 0 12px, color-mix(in srgb, var(--color-teal) 15%, var(--color-bg)) 12px 24px)',
        boxShadow: 'inset 3px 0 0 var(--color-teal)',
        opacity: status === 'past' ? 0.55 : 1,
      }}
      title={`${block.durationMin}-minute break`}
    >
      <div className="tnum">
        <div className="whitespace-nowrap text-[14px] font-semibold leading-none text-(--color-text)">{formatTime(new Date(block.start))}</div>
        <div className="mt-1 text-[11px] leading-none text-(--color-muted)">{formatMinutes(block.durationMin)}</div>
      </div>
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <Coffee size={13} className="shrink-0" style={{ color: 'var(--color-teal)' }} aria-hidden />
          <span className="min-w-0 truncate text-[15px] font-semibold leading-snug">Break</span>
        </div>
        <div className="mt-0.5 truncate text-[12px] text-(--color-muted)">Step away from the quests</div>
      </div>
      <span className="status" style={{ color: 'var(--color-teal)' }}>
        {status === 'active' ? 'Resting' : status === 'past' ? 'Rested' : 'Rest'}
      </span>
    </div>
  );
}

// ─── Busy time (a meeting, a class: fixed, greyed, no tick) ──────────────────

/**
 * A busy time or a calendar event: a quiet row with its times and name and
 * nothing to tick. Tapping it opens it, which offers Remove for a busy time.
 */
function BusyTile({ block, status, onSelect, isSelected }: { block: ScheduleBlock; status: 'past' | 'active' | 'upcoming'; onSelect: () => void; isSelected: boolean }) {
  const title = fixedTimeTitle(block);
  const startD = new Date(block.start);
  const endD = new Date(block.end);
  const summary = `${WORDS.busy}, ${formatTime(startD)} to ${formatTime(endD)}: ${title}.`;
  return (
    <div
      className="relative grid w-full items-center gap-3 px-3"
      style={{
        height: blockHeight(block),
        gridTemplateColumns: `${RAIL_PX}px minmax(0, 1fr) auto`,
        background: 'var(--color-bg)',
        boxShadow: isSelected ? 'inset 0 0 0 1.5px var(--color-text)' : `inset 3px 0 0 ${FIXED_COLOR}`,
        opacity: status === 'past' ? 0.5 : 0.85,
      }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={summary}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect();
          }
        }}
        className="focus-inset absolute inset-0 cursor-pointer"
      />
      <div className="tnum" aria-hidden>
        <div className="whitespace-nowrap text-[14px] font-semibold leading-none text-(--color-muted)">{formatTime(startD)}</div>
        <div className="mt-1 whitespace-nowrap text-[11px] leading-none text-(--color-muted)">to {formatTime(endD)}</div>
      </div>
      <div className="flex min-w-0 items-center gap-2" aria-hidden>
        <CalendarOff size={12} className="shrink-0 text-(--color-muted)" />
        <span className="min-w-0 truncate text-[14px] font-semibold text-(--color-muted)">{title}</span>
      </div>
      <span className="status" style={{ color: TONE_COLOR.dim }} aria-hidden>{WORDS.busy}</span>
    </div>
  );
}

// ─── The meal the planner keeps free (dim, nothing to tap) ────────────────────

/**
 * Lunch: the half hour the planner keeps free around midday (W4.8). Drawn
 * like a busy time but dimmer, and not a control: there is nothing to do
 * with it, so it is just read out as text.
 */
function MealTile({ block, status }: { block: ScheduleBlock; status: 'past' | 'active' | 'upcoming' }) {
  const startD = new Date(block.start);
  const endD = new Date(block.end);
  return (
    <div
      className="grid w-full items-center gap-3 px-3"
      style={{
        height: blockHeight({ ...block, type: 'calendar' }),
        gridTemplateColumns: `${RAIL_PX}px minmax(0, 1fr) auto`,
        background: 'var(--color-bg)',
        boxShadow: `inset 3px 0 0 ${FIXED_COLOR}`,
        opacity: status === 'past' ? 0.45 : 0.7,
      }}
      aria-label={`Lunch, ${formatTime(startD)} to ${formatTime(endD)}. Kept free.`}
      role="note"
    >
      <div className="tnum" aria-hidden>
        <div className="whitespace-nowrap text-[14px] font-semibold leading-none text-(--color-muted)">{formatTime(startD)}</div>
        <div className="mt-1 whitespace-nowrap text-[11px] leading-none text-(--color-muted)">to {formatTime(endD)}</div>
      </div>
      <div className="flex min-w-0 items-center gap-2" aria-hidden>
        <Coffee size={12} className="shrink-0 text-(--color-muted)" />
        <span className="min-w-0 truncate text-[14px] font-semibold text-(--color-muted)">Lunch</span>
      </div>
      <span className="status" style={{ color: TONE_COLOR.dim }} aria-hidden>Free</span>
    </div>
  );
}

// ─── Now marker (red rule inserted at the current-time slot) ─────────────────

function NowMarker({ time }: { time: number }) {
  return (
    <div className="flex h-6 w-full items-center gap-2 bg-(--color-bg) px-3" role="separator" aria-label="Now">
      <span className="status" style={{ color: 'var(--color-primary)' }}>
        Now {new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
      </span>
      <span className="h-px flex-1 bg-(--color-primary)" aria-hidden />
    </div>
  );
}

// ─── Block tile ───────────────────────────────────────────────────────────────

interface BlockTileProps {
  block: ScheduleBlock;
  quest: Quest | null;
  status: 'past' | 'active' | 'upcoming';
  now: number;
  isSelected: boolean;
  onSelect: () => void;
  onQuickDelete: () => void;
  /** The row's one status word (Now, Next, Done, Missed, Routine, a deadline word). */
  board: Status;
  /** Tick the block's quest done; absent when the row has nothing to tick. Rejects to put the tick back. */
  onTick?: () => Promise<unknown>;
  /** This device's timer, when it runs on this block's quest (W5.7): only then does the row show a stopwatch. */
  timer: ActiveSession | null;
  /** A past row the member worked in: the minutes worked, its one length (X5.4). Null otherwise. */
  workedMin: number | null;
  /** The open place it would land in, while its card is in hand. */
  dropSlot?: React.ReactNode;
  /** Just dropped or swapped in here. */
  isLanded: boolean;
  /** Pick the row up: a mouse anywhere on it, a finger by the handle. Absent when it can't be moved. */
  onGrab?: (e: React.PointerEvent, handle: boolean) => void;
  /** One place up or down, from the keyboard. */
  onStep: (dir: -1 | 1) => void;
  /** Swap the block for another quest. Absent when it can't be swapped. */
  onSwap?: () => void;
}

function BlockTile({
  block,
  quest,
  status,
  now,
  isSelected,
  onSelect,
  onQuickDelete,
  board,
  onTick,
  timer,
  workedMin,
  dropSlot,
  isLanded,
  onGrab,
  onStep,
  onSwap,
}: BlockTileProps) {
  const hue = blockColor(block, quest);
  const height = blockHeight(block);
  const isActive = status === 'active' && (block.type === 'work' || block.type === 'fixed');
  const isPast = status === 'past';
  const startD = new Date(block.start);
  const endD = new Date(block.end);
  // The stopwatch is the timer's own (W5.7, N5.6): shown only while this device times this quest.
  const timerRuns = !!timer && !!block.taskId && timer.questId === block.taskId;
  const msRemaining = timer && timerRuns ? timer.durationMin * 60_000 - focusedMs(timer, now) : endD.getTime() - now;
  // A past worked row has one length, the minutes worked ("Worked 5m"), never a second figure.
  const lengthMin = workedMin ?? block.durationMin;
  const pctDone = isActive
    ? Math.max(0, Math.min(100, ((now - startD.getTime()) / (endD.getTime() - startD.getTime())) * 100))
    : isPast ? 100 : 0;
  const dots = quest ? loadDots(quest.mentalLoad) : 0;
  const isRoutine = block.type === 'fixed';
  // Routine notes arrive as "Daily: Stretch"; the icon already says routine.
  // A quest whose steps are still open is "Rest of" it: the block is its own time, not the whole quest.
  const title = blockTitle(quest as PlanQuest | null, isRoutine ? (block.note ?? WORDS.routine).replace(/^Daily:\s*/, '') : '—');
  const restOf = isRestOf(quest as PlanQuest | null);
  const showRemove = !!onGrab && !block.locked;
  // A routine is always fixed in place; the pin is for work the user pinned.
  const showPin = !!block.locked && !isRoutine && !showRemove;
  const questDone = quest?.status === 'COMPLETE';
  // Ticked the moment it is tapped; the server catches up behind it (as on a quest row).
  const [ticked, setTicked] = useState(false);
  // The quest changed under the row (finished, or taken back with Undo): the quest's own state rules again.
  const [prevQuestStatus, setPrevQuestStatus] = useState(quest?.status);
  if (prevQuestStatus !== quest?.status) {
    setPrevQuestStatus(quest?.status);
    setTicked(false);
  }
  // "Rest of" a quest has no tick: ticking it would finish the whole quest, steps and all. Its sheet offers Open steps.
  const showTick = block.type === 'work' && !!quest && !restOf && (questDone || !!onTick);
  const isTicked = questDone || ticked;
  const tick = () => {
    if (isTicked || !onTick) return;
    setTicked(true);
    onTick().catch(() => setTicked(false));
  };
  // The quiet line: the deadline first, then the quest a step belongs to, the kind of
  // work (only when the quest has one; a phone drops it), then the rest of the reason (S4.11).
  const meta = rowMeta({ parentTitle: quest?.parentTitle, category: quest?.category, reason: block.reason, isPast });
  // The block on now with no timer on it says Today's words, "25m left in this block".
  const detail = isRoutine
    ? ''
    : isActive
      ? timerRuns ? `${formatCountdown(msRemaining)} left` : blockLeftText(block, now)
      : [...meta.lead, meta.category, ...meta.rest].filter(Boolean).join(', ');
  // What the row says, as one sentence for a screen reader: the visible columns are hidden from it.
  const summary = `${formatTime(startD)}, ${formatMinutes(lengthMin)}: ${title}${detail ? ` (${detail})` : ''}. ${board.label}.`;

  return (
    <div
      onPointerDown={onGrab && ((e) => onGrab(e, false))}
      className="relative w-full"
      // A floor, not a fixed height: on a phone a title may take two lines.
      style={{ minHeight: height, cursor: onGrab ? 'grab' : 'pointer' }}
    >
      {dropSlot}
      <motion.div
        layout
        // Only a new time moves a row, never the sliding aside during a drag.
        layoutDependency={block.start}
        initial={{ opacity: 0 }}
        // A past row is dimmed by its background, not its text, so its small lines stay readable (X5.4).
        animate={{ opacity: 1 }}
        transition={{ duration: 0.15 }}
        className="group relative grid w-full items-center gap-3 px-3 text-left max-sm:gap-2 max-sm:py-1.5"
        style={{
          minHeight: height,
          gridTemplateColumns: `${RAIL_PX}px minmax(0, 1fr) auto`,
          background: isActive ? 'var(--color-surface2)' : isPast ? 'var(--color-bg)' : 'var(--color-surface)',
          // The block on now is marked in signal yellow; a selected row is outlined, and so is one just moved here.
          boxShadow: isLanded
            ? 'inset 0 0 0 2px var(--color-primary)'
            : isSelected
              ? 'inset 0 0 0 1.5px var(--color-text)'
              : isActive
                ? 'inset 3px 0 0 var(--color-primary)'
                : 'none',
        }}
      >
        {/* The whole row opens the block. A layer over it rather than the row itself, so the
            Remove button beside it is not a control inside a control (a screen reader cannot
            reach that). A div, not a <button>, so a mouse can drag the row by it.
            The board clips its rows, so the focus ring is drawn inside. */}
        <div
          role="button"
          tabIndex={0}
          aria-label={summary}
          onClick={onSelect}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect();
            }
          }}
          className="focus-inset absolute inset-0"
        />

        {/* Time column */}
        <div className="tnum" aria-hidden>
          <div
            className="whitespace-nowrap text-[14px] font-semibold leading-none"
            style={{ color: isActive ? 'var(--color-primary)' : isPast ? 'var(--color-muted)' : 'var(--color-text)' }}
          >
            {formatTime(startD)}
          </div>
          <div className="mt-1 text-[11px] leading-none text-(--color-muted)">{formatMinutes(lengthMin)}</div>
        </div>

        {/* Quest column. Only the tick is read out: the row's own name says the rest. */}
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            {showTick && (
              // The same tick as a quest row on Today and Quests, through the same completion.
              // 44px to tap (X4.7, X5.4); the 22px circle is drawn where it always was.
              // A past worked or missed row says so, so its tick is not a second "Complete <title>" beside the live block's.
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); tick(); }}
                onKeyDown={(e) => e.stopPropagation()}
                disabled={questDone}
                title={questDone ? 'Done' : 'Complete'}
                aria-label={tickLabel(title, { done: questDone, workedMin, past: isPast, status: board.label })}
                aria-pressed={isTicked}
                className={`${HIT} relative z-10 cursor-pointer disabled:cursor-default`}
              >
                <span
                  className={`quest-check grid h-[22px] w-[22px] place-items-center rounded-full border-2 transition-colors ${isTicked ? 'is-done' : ''}`}
                  style={
                    isTicked
                      ? { borderColor: 'var(--color-green)', background: 'var(--color-green)', color: 'var(--color-on-primary)' }
                      : { borderColor: 'var(--color-border-strong)', color: 'var(--color-green)' }
                  }
                >
                  <Check size={13} strokeWidth={3} className={isTicked ? '' : 'opacity-0 transition-opacity'} aria-hidden />
                </span>
              </button>
            )}
            {isRoutine ? (
              <Repeat size={12} className="shrink-0 text-(--color-muted)" aria-hidden />
            ) : (
              // The line this quest runs on: one colour per kind of work, named in the row below.
              <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: hue }} aria-hidden />
            )}
            <span
              aria-hidden
              // On a phone the title wraps to two lines, so two similar quests can be told apart.
              className={`min-w-0 font-semibold leading-snug max-sm:line-clamp-2 max-sm:break-words sm:truncate ${isRoutine || isPast ? 'text-(--color-muted)' : ''} ${isRoutine ? 'text-[14px]' : 'text-[15px]'}`}
              style={isTicked ? { color: 'var(--color-muted)', textDecoration: 'line-through' } : undefined}
            >
              {title}
            </span>
          </div>
          {!isRoutine && (
            <div className="mt-0.5 flex min-w-0 items-center gap-2 text-[12px] text-(--color-muted)" aria-hidden>
              {isActive && timerRuns ? (
                <span className="tnum inline-flex items-center gap-1 font-bold" style={{ color: 'var(--color-primary)' }}>
                  <Timer size={12} aria-hidden /> {formatCountdown(msRemaining)} left
                </span>
              ) : isActive ? (
                // No timer on it: Today's words and a clock, in the row's own quiet colour.
                <span className="tnum inline-flex items-center gap-1">
                  <Clock size={12} aria-hidden /> {blockLeftText(block, now)}
                </span>
              ) : (
                // Two lines on a phone, so the deadline is never cut off; one on a wider screen.
                <span className="min-w-0 max-sm:line-clamp-2 max-sm:break-words sm:truncate">
                  {meta.lead.join(' · ')}
                  {meta.category && (
                    <span className="max-sm:hidden">{meta.lead.length ? ' · ' : ''}{meta.category}</span>
                  )}
                  {/* Most blocks are 25–50 min: the "why now" lives here or nobody ever sees it. */}
                  {meta.rest.length > 0 && (
                    <>
                      {meta.lead.length > 0 ? ' · ' : meta.category ? <span className="max-sm:hidden"> · </span> : ''}
                      {meta.rest.join(' · ')}
                    </>
                  )}
                </span>
              )}
              {quest && (
                <span className="ml-auto hidden shrink-0 gap-[3px] sm:flex" title="Mental load" aria-hidden>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <span key={i} className="h-1 w-1 rounded-full" style={{ background: i <= dots ? 'var(--color-muted)' : 'var(--color-border-strong)' }} />
                  ))}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Status column */}
        <div className="flex items-center gap-1">
          {/* On a phone the word is short and plain beside a coloured dot, so the title keeps the room. */}
          <span className="h-2 w-2 shrink-0 rounded-full sm:hidden" style={{ background: TONE_COLOR[board.tone] }} aria-hidden />
          <span
            key={board.label}
            className="status flap max-sm:font-sans max-sm:text-[11px] max-sm:font-semibold max-sm:normal-case max-sm:tracking-normal"
            style={{ color: TONE_COLOR[board.tone] }}
            aria-hidden
          >
            {board.label}
          </span>
          {/* As wide with a pin, a Remove or neither, so the status words line up. */}
          {!showRemove && <span className="grid shrink-0 place-items-center lg:w-7">{showPin && <Pin size={13} className="text-(--color-muted)" aria-hidden />}</span>}
          {/* A mouse gets a one-click remove; a finger opens the row, which has Remove. */}
          {showRemove && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onQuickDelete(); }}
              className="icon-btn relative z-10 h-7 w-7 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-lg:hidden"
              title="Remove this block"
              aria-label={`Remove ${title} from the ${WORDS.plan}`}
            >
              <X size={14} aria-hidden />
            </button>
          )}
          <RowTools title={title} onSwap={onSwap} onGrab={onGrab && ((e) => onGrab(e, true))} onStep={onStep} />
        </div>

        {/* Progress along the block that is on now */}
        {isActive && (
          <div
            className="absolute bottom-0 left-0 h-[2px] transition-[width] duration-1000"
            style={{ width: `${pctDone}%`, background: 'var(--color-primary)' }}
          />
        )}
      </motion.div>
    </div>
  );
}

// ─── Energy meter strip ───────────────────────────────────────────────────────

/**
 * How focus holds up through today's working hours, as the planner models it
 * (a sparkline, advisory only). It is not the member's energy: that is what
 * they chose in the energy check, shown beside it ("Energy today: Low"), or
 * a link to the check when there is none yet (W3.8, N3.6).
 */
function EnergyMeterStrip({ trace, level, checked }: { trace: EnergyTracePoint[]; level: string | null; checked: boolean }) {
  const energyLink = checked ? (
    <Link
      to={PAGES.energy.path}
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-xs font-semibold text-(--color-text) underline-offset-2 hover:underline"
      aria-label={level ? `Energy today: ${level}, from your ${PAGES.energy.label.toLowerCase()}. Change it` : `Do the ${PAGES.energy.label.toLowerCase()}`}
    >
      <BatteryMedium size={14} aria-hidden className="text-(--color-muted)" />
      {level ? <>Energy today: {level}</> : <span style={{ color: 'var(--color-primary)' }}>Do the {PAGES.energy.label.toLowerCase()}</span>}
    </Link>
  ) : null;
  if (trace.length < 2) return energyLink ? <div className="-mt-2 mb-2 flex items-center">{energyLink}</div> : null;
  const W = 320;
  const H = 36;
  const padY = 4;
  const minM = 0;
  const maxM = 100;
  const xs = trace.map((_, i) => (i / (trace.length - 1)) * W);
  const ys = trace.map((p) => padY + (H - padY * 2) * (1 - (p.meter - minM) / (maxM - minM)));
  const points = xs.map((x, i) => `${x.toFixed(1)},${ys[i]!.toFixed(1)}`).join(' ');
  const areaPoints = `0,${H} ${points} ${W},${H}`;

  // Color the line by current meter health.
  const lastMeter = trace[trace.length - 1]!.meter;
  const tint = lastMeter > 60 ? '#3FB950' : lastMeter > 30 ? '#EC835A' : '#EB6A61';

  return (
    <div className="-mt-2 mb-2 flex flex-wrap items-center gap-x-3">
      <div className="flex min-w-0 flex-1 basis-56 items-center gap-3" title="How focus holds up through your working hours, as the planner expects">
      <span className="shrink-0 text-xs font-medium text-(--color-muted)">
        Focus through the day
      </span>
      <svg viewBox={`0 0 ${W} ${H}`} className="min-w-0 flex-1" preserveAspectRatio="none" style={{ height: 22 }} aria-hidden>
        <polyline points={areaPoints} fill={tint} fillOpacity="0.14" stroke="none" />
        <polyline points={points} fill="none" stroke={tint} strokeWidth="1.5" strokeLinejoin="round" />
        {/* 25% threshold line */}
        <line
          x1="0" x2={W}
          y1={padY + (H - padY * 2) * (1 - 25 / maxM)}
          y2={padY + (H - padY * 2) * (1 - 25 / maxM)}
          stroke="color-mix(in srgb, var(--color-fire) 40%, transparent)" strokeWidth="0.5" strokeDasharray="2 3"
        />
      </svg>
      </div>
      {energyLink}
    </div>
  );
}

// ─── Feed action menu ─────────────────────────────────────────────────────────

/** One adjustable amount in the menu: a label, the value, and a button either side. */
function RestStepper({
  label, value, step, min, max, show, disabled, onChange,
}: {
  label: string;
  value: number;
  step: number;
  min: number;
  max: number;
  show: (v: number) => string;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  const to = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <div className="flex items-center gap-2 py-1" style={{ opacity: disabled ? 0.45 : 1 }}>
      <span className="min-w-0 flex-1 text-sm text-(--color-text)">{label}</span>
      <button
        type="button"
        className="icon-btn"
        disabled={disabled || value <= min}
        onClick={() => onChange(to(value - step))}
        aria-label={`${label}: less`}
      >
        <Minus size={14} aria-hidden />
      </button>
      <span className="tnum w-14 text-center text-sm font-semibold text-(--color-text)" aria-live="polite">{show(value)}</span>
      <button
        type="button"
        className="icon-btn"
        disabled={disabled || value >= max}
        onClick={() => onChange(to(value + step))}
        aria-label={`${label}: more`}
      >
        <Plus size={14} aria-hidden />
      </button>
    </div>
  );
}

function FeedActionsMenu({
  loading,
  rests,
  onRests,
  onReflow,
  onReplan,
}: {
  loading: boolean;
  /** The gap between quests and the long break; null until the plan has loaded. */
  rests: PlanRests | null;
  onRests: (rests: Partial<PlanRests>) => void;
  onReflow: () => void;
  onReplan: () => void;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Esc closes the menu and puts focus back on its button; opening it moves focus to the first choice.
  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('button,a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);
  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={loading}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`${PAGES.plan.label} options`}
        className="inline-flex min-h-9 items-center gap-1.5 text-xs px-3 py-1.5 rounded-md font-semibold transition-opacity"
        style={{
          background: 'var(--color-surface2)',
          color: 'var(--color-text)',
          border: '1px solid var(--color-border)',
          opacity: loading ? 0.5 : 1,
        }}
      >
        <Ellipsis size={14} aria-hidden /> Menu
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div
            ref={menuRef}
            className="absolute right-0 top-full mt-1 z-20 rounded-xl shadow-xl overflow-hidden min-w-[260px]"
            style={{ background: 'var(--color-surface2)', border: '1px solid var(--color-border)' }}
          >
            <button
              type="button"
              onClick={() => { onReflow(); setOpen(false); }}
              className="w-full text-left px-3 py-2 text-sm hover:bg-white/5"
              style={{ color: 'var(--color-text)' }}
            >
              <span className="inline-flex items-center gap-1.5"><RotateCw size={14} aria-hidden /> Start the {WORDS.plan} over</span>
              <div className="text-[11px]" style={{ color: 'var(--color-muted)' }}>
                Start over from your quests, in priority order
              </div>
            </button>
            <button
              type="button"
              onClick={() => { onReplan(); setOpen(false); }}
              className="w-full text-left px-3 py-2 text-sm hover:bg-white/5 border-t"
              style={{ color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
            >
              <span className="inline-flex items-center gap-1.5"><RefreshCw size={14} aria-hidden /> {WORDS.replan}</span>
              <div className="text-[11px]" style={{ color: 'var(--color-muted)' }}>
                Keep what’s pinned or done; refit the rest
              </div>
            </button>
            <Link
              to={PAGES.settings.path}
              onClick={() => setOpen(false)}
              className="block w-full text-left px-3 py-2 text-sm hover:bg-white/5 border-t"
              style={{ color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
            >
              <span className="inline-flex items-center gap-1.5"><Clock9 size={14} aria-hidden /> Working hours…</span>
              <div className="text-[11px]" style={{ color: 'var(--color-muted)' }}>
                Your hours and the days you plan work
              </div>
            </Link>
            {rests && (
              <div className="border-t px-3 py-2" style={{ borderColor: 'var(--color-border)' }}>
                <div className="mb-1 text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--color-muted)' }}>Rests</div>
                <RestStepper
                  label="Between quests"
                  value={rests.gapMin}
                  step={5}
                  min={0}
                  max={30}
                  show={(v) => (v ? `${v} min` : 'None')}
                  onChange={(v) => onRests({ gapMin: v })}
                />
                <RestStepper
                  label="Long break"
                  value={rests.breakMin}
                  step={5}
                  min={0}
                  max={90}
                  show={(v) => (v ? `${v} min` : 'Off')}
                  onChange={(v) => onRests({ breakMin: v })}
                />
                <RestStepper
                  label="A break every"
                  value={rests.breakEveryMin}
                  step={30}
                  min={60}
                  max={240}
                  disabled={rests.breakMin === 0}
                  show={(v) => (v % 60 ? `${Math.floor(v / 60)}h ${v % 60}m` : `${v / 60}h`)}
                  onChange={(v) => onRests({ breakEveryMin: v })}
                />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Day chip ─────────────────────────────────────────────────────────────────

function DayChip({
  date, active, workMin, leftMin, dayOff, onClick,
}: {
  date: Date;
  active: boolean;
  workMin: number;
  /** Today only: the work minutes still ahead (decision 9). Null on other days. */
  leftMin: number | null;
  dayOff: boolean;
  onClick: () => void;
}) {
  const today = new Date();
  const isToday = sameDay(date, today);
  const wkday = date.toLocaleDateString([], { weekday: 'short' });
  const day = date.getDate();
  // Said in full: the chip itself reads "MON 9 1.3h", today's "TODAY 5 2.6h left".
  const full = date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  const left = leftMin !== null ? Math.round(leftMin) : null;
  const hours = dayChipHours(workMin, left);
  const planned = left !== null && workMin > 0
    ? left >= 1 ? `${formatMinutes(left)} of work left` : 'no work left'
    : workMin > 0 ? `${formatMinutes(workMin)} planned` : dayOff ? 'a day off' : 'nothing planned';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={`${isToday ? `Today, ${full}` : full}: ${planned}`}
      className="flex shrink-0 flex-col items-center gap-0.5 rounded-lg px-3 py-2 transition-colors"
      style={{
        background: active ? 'var(--color-primary)' : 'var(--color-surface)',
        minWidth: 60,
      }}
    >
      <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: active ? 'var(--color-on-primary)' : 'var(--color-muted)' }}>
        {isToday ? 'Today' : wkday}{dayOff ? ' · off' : ''}
      </span>
      <span className="text-lg font-bold leading-none" style={{ color: active ? 'var(--color-on-primary)' : 'var(--color-text)' }}>
        {day}
      </span>
      {hours && (
        <span className="tnum whitespace-nowrap text-[11px]" style={{ color: active ? 'var(--color-on-primary)' : 'var(--color-muted)' }}>
          {hours}
        </span>
      )}
    </button>
  );
}

// ─── Feasibility banner ───────────────────────────────────────────────────────

/**
 * Quests the plan can't finish in time. Each one gets a plain sentence of
 * what does fit and one or two choices; a tap sends that quest edit and
 * replans. Nothing changes until tapped.
 */
function FeasibilityBanner({
  issues, questById, schedule, now, onChanged, onWorkUntil,
}: {
  issues: Array<{ taskId: string; shortfallMin: number; suggestions: string[] }>;
  questById: Record<string, Quest | undefined>;
  schedule: ScheduleBlock[];
  now: number;
  onChanged: () => Promise<void> | void;
  /** Set the time available to this many minutes from now (the planner's "work until" suggestion). Resolves false when it failed. */
  onWorkUntil: (minutes: number) => Promise<boolean>;
}) {
  // `now` ticks every second; the lines only need the minute.
  const minute = Math.floor(now / 60_000) * 60_000;
  // One line per quest: a quest's short steps fold into it (S4.9), so the headline counts quests.
  const lines = useMemo(
    () => groupShortfalls(issues, questById, schedule, minute),
    [issues, questById, schedule, minute],
  );
  // The lines of quests due today (S5.7): the only way to work on tonight must never be folded away.
  const dueTodayKey = lines
    .filter((line) => dueTodayShortMin(issues.filter((i) => line.memberIds.includes(i.taskId)), questById, minute) > 0)
    .map((line) => line.taskId)
    .join(',');
  // One or two quests, or any due today: show the choices straight away. A long list of later ones stays folded.
  const [open, setOpen] = useState(lines.length <= 2 || dueTodayKey !== '');
  // The lines changed (a quest split into steps, a re-plan) and one is due today: open again.
  const [openedFor, setOpenedFor] = useState(dueTodayKey);
  if (openedFor !== dueTodayKey) {
    setOpenedFor(dueTodayKey);
    if (dueTodayKey) setOpen(true);
  }
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const totalShortfall = issues.reduce((s, i) => s + i.shortfallMin, 0);
  const headline = `${lines.length} quest${lines.length > 1 ? 's' : ''} won't finish before deadline — short ${formatMinutes(totalShortfall)}`;
  const workUntil = async (taskId: string, minutes: number) => {
    setBusy(`${taskId}:work_until`);
    setFailed(null);
    try {
      if (!(await onWorkUntil(minutes))) setFailed(taskId);
    } finally {
      setBusy(null);
    }
  };
  const apply = async (taskId: string, choice: ShortfallChoice) => {
    const key = `${taskId}:${choice.kind}`;
    setBusy(key);
    setFailed(null);
    try {
      await api.quests.update(taskId, choice.fields);
      await onChanged();
    } catch {
      setFailed(taskId);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div
      className="rounded-lg p-3 mb-3"
      style={{
        background: 'color-mix(in srgb, var(--color-gold) 10%, transparent)',
        border: '1px solid color-mix(in srgb, var(--color-gold) 35%, transparent)',
      }}
    >
      <button onClick={() => setOpen((v) => !v)} className="flex items-center gap-2 w-full text-left">
        <span className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--color-gold)' }}>
          <TriangleAlert size={16} className="shrink-0" aria-hidden />
          {headline}
        </span>
        <span className="ml-auto" style={{ color: 'var(--color-muted)' }}>{open ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-3 space-y-3">
              {lines.map((line) => {
                // The planner's first offer for a quest due tonight: work on until its deadline.
                const until = workUntilChoice(line.suggestions, minute);
                return (
                <div key={line.taskId}>
                  <p className="text-sm leading-snug" style={{ color: 'var(--color-muted)' }}>
                    <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{line.title}:</span>
                    {' '}{line.sentence}
                  </p>
                  {(until || line.choices.length > 0) && (
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {until && (
                        <button
                          type="button"
                          onClick={() => void workUntil(line.taskId, until.minutes)}
                          disabled={busy !== null}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-md border text-xs font-semibold transition-transform active:scale-95 disabled:opacity-50"
                          style={{ borderColor: 'var(--color-primary)', color: 'var(--color-text)', background: 'var(--color-surface)' }}
                        >
                          <Hourglass size={14} aria-hidden />
                          {busy === `${line.taskId}:work_until` ? 'Re-planning…' : until.label}
                        </button>
                      )}
                      {line.choices.map((choice) => (
                        <button
                          key={choice.kind}
                          onClick={() => apply(line.taskId, choice)}
                          disabled={busy !== null}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-md border text-xs font-semibold transition-transform active:scale-95 disabled:opacity-50"
                          style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)', background: 'var(--color-surface)' }}
                        >
                          {choice.kind === 'deadline' ? <CalendarClock size={14} aria-hidden /> : <Scissors size={14} aria-hidden />}
                          {busy === `${line.taskId}:${choice.kind}` ? 'Re-planning…' : choice.label}
                        </button>
                      ))}
                    </div>
                  )}
                  {failed === line.taskId && (
                    <p className="mt-1 text-xs" style={{ color: 'var(--color-fire)' }}>Couldn't change that. Nothing was moved.</p>
                  )}
                </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Selected-block drawer ────────────────────────────────────────────────────

function SelectedDrawer({
  block, quest, status, explanation, loadingExplanation,
  onClose, onStart, onDone, onNotToday, onPin, onSwap, onMove, canMoveEarlier, canMoveLater, onDoNext, doNextLabel = 'Do this next', onDoToday, onDelete, onExplain, onOpenSteps, busyEntry,
}: {
  block: ScheduleBlock;
  quest: Quest | null;
  status: 'past' | 'active' | 'upcoming';
  explanation: string | null;
  loadingExplanation: boolean;
  onClose: () => void;
  onStart: () => void;
  /** Tick the block's quest done; absent when there is nothing to finish. */
  onDone?: () => void;
  /** Put the quest off until tomorrow; absent for steps, rounds and finished quests. */
  onNotToday?: () => void;
  onPin: () => void;
  /** Swap the block for another quest. */
  onSwap?: () => void;
  /** Move the block one place in the day's order; absent when it can't be moved at all. */
  onMove?: (dir: -1 | 1) => void;
  canMoveEarlier?: boolean;
  canMoveLater?: boolean;
  /** Put this block first among the day's blocks that can move; absent when it already is. */
  onDoNext?: () => void;
  /** "Do this next" on today; "First thing Sunday" on a later day (W4.6). */
  doNextLabel?: string;
  /** A block on a later day: bring its quest into what is left of today (contract 6). */
  onDoToday?: () => void;
  onDelete: () => void;
  onExplain: () => void;
  /** "Rest of" a quest with open steps: open the quest's steps instead of a Done. */
  onOpenSteps?: () => void;
  /** A busy time the member made: when it comes round, and its Remove. */
  busyEntry?: { repeats: string; onRemove: () => void; removing: boolean } | null;
}) {
  const hue = blockColor(block, quest);
  const fixedTime = isFixedTime(block);
  const startD = new Date(block.start);
  const endD = new Date(block.end);
  // Opened from a row with Enter, so the keyboard lands in it; Esc closes it and goes back to the row.
  // "Present" turns false as the exit animation starts, so focus goes back then, not after it.
  const present = useIsPresent();
  const boxRef = useDialog(present, onClose);
  return (
    <motion.div
      ref={boxRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="selected-block-title"
      tabIndex={-1}
      initial={{ y: 320, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 320, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 36 }}
      // On a phone: a sheet above the tab bar. On a wide screen: a card centred in
      // the page, clear of the sidebar, no wider than it needs to be.
      className="fixed inset-x-3 bottom-20 z-[170] rounded-lg shadow-xl shadow-black/50 outline-none lg:bottom-6 lg:left-60 lg:right-0 lg:mx-auto lg:max-w-xl edge:max-lg:bottom-[calc(5rem+var(--safe-bottom))]"
      style={{
        background: 'var(--color-surface2)',
        border: '1px solid var(--color-border)',
      }}
    >
      <div className="h-1 rounded-t-lg" style={{ background: hue }} />

      <div className="p-4">
        <div className="flex items-start gap-2 mb-2">
          <span className="text-[11px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0" style={{ background: 'var(--color-bg)', color: 'var(--color-text)', boxShadow: `inset 3px 0 0 ${hue}` }}>
            {typeLabel(block)}
          </span>
          <div className="flex-1 min-w-0">
            <h3 id="selected-block-title" className="font-bold text-base leading-tight" style={{ color: 'var(--color-text)' }}>
              {fixedTime
                ? fixedTimeTitle(block)
                : blockTitle(quest as PlanQuest | null, block.type === 'break' ? 'Break' : block.type === 'fixed' ? (block.note ?? WORDS.routine).replace(/^Daily:\s*/, '') : 'Free slot')}
            </h3>
            <p className="text-xs mt-0.5 font-mono" style={{ color: 'var(--color-muted)' }}>
              {formatTime(startD)} – {formatTime(endD)} · {block.durationMin}m
              {quest?.category && ` · ${quest.category.replace('_', ' ')}`}
            </p>
            {quest?.parentTitle && (
              <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--color-muted)' }}>Part of {quest.parentTitle}</p>
            )}
            {busyEntry && (
              <p className="mt-0.5 text-xs" style={{ color: 'var(--color-muted)' }}>{WORDS.busy} {busyEntry.repeats}. Nothing is planned over it.</p>
            )}
            {fixedTime && !busyEntry && (
              <p className="mt-0.5 text-xs" style={{ color: 'var(--color-muted)' }}>From your calendar. Nothing is planned over it.</p>
            )}
            {onOpenSteps && (
              <p className="mt-0.5 text-xs" style={{ color: 'var(--color-muted)' }}>Time for the quest itself. Its steps are still open, so this does not finish it.</p>
            )}
          </div>
          <button type="button" onClick={onClose} className="icon-btn -mr-2 -mt-1" aria-label="Close"><X size={18} aria-hidden /></button>
        </div>

        {/* "Why this?" leads with the same reason, so it is said once. */}
        {block.reason && block.type === 'work' && !explanation && (
          <p className="text-xs italic mt-2 mb-3" style={{ color: 'var(--color-muted)' }}>{block.reason}</p>
        )}

        {explanation && (
          <div className="rounded-lg p-2.5 mb-3 text-xs" style={{ background: 'rgba(255,255,255,0.04)', color: 'var(--color-text)' }}>
            <span className="flex gap-2"><Lightbulb size={14} className="mt-px shrink-0" aria-hidden /> <span>{explanation}</span></span>
          </div>
        )}

        {/* A missed block can still be ticked: it may have been done after all. */}
        {status === 'past' && block.type === 'work' && onOpenSteps && !onDone && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenSteps}
              className="min-h-11 text-sm px-3 py-1.5 rounded-md border transition-colors"
              style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
            >
              <span className="inline-flex items-center gap-1.5"><ListTree size={14} aria-hidden /> Open steps</span>
            </button>
          </div>
        )}

        {status === 'past' && block.type === 'work' && onDone && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onDone}
              className="min-h-11 text-sm px-4 py-1.5 rounded-md font-bold transition-transform active:scale-95"
              style={{ background: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
            >
              <span className="inline-flex items-center gap-1.5"><Check size={14} aria-hidden /> Done</span>
            </button>
          </div>
        )}

        {status !== 'past' && block.type === 'work' && (
          <div className="flex flex-wrap items-center gap-2">
            {/* The block that is on now: Done first, then Start. One still ahead: Start first. */}
            {status === 'active' && onDone && (
              <button
                type="button"
                onClick={onDone}
                className="min-h-11 text-sm px-4 py-1.5 rounded-md font-bold transition-transform active:scale-95"
                style={{ background: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
              >
                <span className="inline-flex items-center gap-1.5"><Check size={14} aria-hidden /> Done</span>
              </button>
            )}
            {quest && quest.status !== 'COMPLETE' && (
              <button
                type="button"
                onClick={onStart}
                className="min-h-11 text-sm px-4 py-1.5 rounded-md font-bold transition-transform active:scale-95"
                style={
                  status === 'upcoming'
                    ? { background: 'var(--color-primary)', color: 'var(--color-on-primary)' }
                    : { border: '1px solid var(--color-border)', color: 'var(--color-text)' }
                }
              >
                <span className="inline-flex items-center gap-1.5"><Play size={14} aria-hidden /> Start</span>
              </button>
            )}
            {status === 'upcoming' && onDone && (
              <button
                type="button"
                onClick={onDone}
                className="min-h-11 text-sm px-4 py-1.5 rounded-md font-bold border transition-transform active:scale-95"
                style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
              >
                <span className="inline-flex items-center gap-1.5"><Check size={14} aria-hidden /> Done</span>
              </button>
            )}
            {onOpenSteps && (
              <button
                type="button"
                onClick={onOpenSteps}
                className="min-h-11 text-sm px-3 py-1.5 rounded-md border transition-colors"
                style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
              >
                <span className="inline-flex items-center gap-1.5"><ListTree size={14} aria-hidden /> Open steps</span>
              </button>
            )}
            {status === 'upcoming' && onDoNext && (
              <button
                type="button"
                onClick={onDoNext}
                className="min-h-11 text-sm px-3 py-1.5 rounded-md border transition-colors"
                style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
              >
                <span className="inline-flex items-center gap-1.5"><ChevronsUp size={14} aria-hidden /> {doNextLabel}</span>
              </button>
            )}
            {onSwap && (
              <button
                type="button"
                onClick={onSwap}
                className="min-h-11 text-sm px-3 py-1.5 rounded-md border transition-colors"
                style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
              >
                <span className="inline-flex items-center gap-1.5"><ArrowLeftRight size={14} aria-hidden /> Swap</span>
              </button>
            )}
            {status === 'upcoming' && onDoToday && (
              <button
                type="button"
                onClick={onDoToday}
                className="min-h-11 text-sm px-3 py-1.5 rounded-md border transition-colors"
                style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
              >
                <span className="inline-flex items-center gap-1.5"><CalendarClock size={14} aria-hidden /> Do it today</span>
              </button>
            )}
            {onNotToday && (
              <button
                type="button"
                onClick={onNotToday}
                className="min-h-11 text-sm px-3 py-1.5 rounded-md border transition-colors"
                style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
              >
                <span className="inline-flex items-center gap-1.5"><MoonStar size={14} aria-hidden /> Not today</span>
              </button>
            )}
          </div>
        )}

        {busyEntry && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={busyEntry.onRemove}
              disabled={busyEntry.removing}
              className="min-h-11 text-sm px-4 py-1.5 rounded-md border font-semibold disabled:opacity-50"
              style={{ borderColor: 'color-mix(in srgb, var(--color-fire) 40%, transparent)', color: 'var(--color-fire)' }}
            >
              {busyEntry.removing ? 'Removing…' : 'Remove'}
            </button>
          </div>
        )}

        {status !== 'past' && block.type === 'work' && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              onClick={onPin}
              className="text-xs px-3 py-1.5 rounded-md border transition-colors"
              style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
            >
              {block.locked ? 'Unpin' : <span className="inline-flex items-center gap-1.5"><Pin size={12} aria-hidden /> Pin</span>}
            </button>
            {onMove && (
              <>
                <button
                  type="button"
                  onClick={() => onMove(-1)}
                  disabled={!canMoveEarlier}
                  className="text-xs px-3 py-1.5 rounded-md border disabled:opacity-40"
                  style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
                >
                  <span className="inline-flex items-center gap-1.5"><ArrowUp size={12} aria-hidden /> Earlier</span>
                </button>
                <button
                  type="button"
                  onClick={() => onMove(1)}
                  disabled={!canMoveLater}
                  className="text-xs px-3 py-1.5 rounded-md border disabled:opacity-40"
                  style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
                >
                  <span className="inline-flex items-center gap-1.5"><ArrowDown size={12} aria-hidden /> Later</span>
                </button>
              </>
            )}
            <button
              onClick={onExplain}
              disabled={loadingExplanation || !!explanation}
              className="text-xs px-3 py-1.5 rounded-md border disabled:opacity-50"
              style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
            >
              {loadingExplanation ? '…' : <span className="inline-flex items-center gap-1.5"><Lightbulb size={12} aria-hidden /> Why this?</span>}
            </button>
            <button
              onClick={onDelete}
              className="text-xs px-3 py-1.5 rounded-md border ml-auto"
              style={{ borderColor: 'color-mix(in srgb, var(--color-fire) 40%, transparent)', color: 'var(--color-fire)' }}
            >
              Remove
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function GuildFeed() {
  const { schedule, blockQuests, rests, setRests, feasibilityReport, insights, generatedAt, loaded, loading, error, notice, clearNotice, generate, replan, applyEdit, setActiveBlock, activeBlockId, markQuestStatus, available, setAvailable } =
    useScheduleStore();
  // The server's count of today and the plan's days (contract 2). With no
  // summary (an older answer) the Plan falls back to its own count.
  const summaryToday = useScheduleStore((s) => s.summary?.today ?? null);
  const planDays = useScheduleStore((s) => s.days);
  const availableFrom = available?.from ?? null;
  // Today's energy check: the level the member chose, shown beside the focus strip.
  const checkIn = useCheckInStore((s) => s.today);
  const checkInLoading = useCheckInStore((s) => s.loading);
  const loadCheckIn = useCheckInStore((s) => s.load);
  const [checkInRead, setCheckInRead] = useState(false);
  useEffect(() => {
    let live = true;
    void loadCheckIn().finally(() => live && setCheckInRead(true));
    return () => {
      live = false;
    };
  }, [loadCheckIn]);
  const busyEntries = useBusyStore((s) => s.entries);
  const loadBusy = useBusyStore((s) => s.load);
  const removeBusy = useBusyStore((s) => s.remove);
  const [busyOpen, setBusyOpen] = useState(false);
  const [removingBusy, setRemovingBusy] = useState(false);
  /** The quest whose steps are open in the quest sheet ("Open steps" on a "Rest of" block). */
  const [stepsQuest, setStepsQuest] = useState<Quest | null>(null);
  /** The quest open in the editor, from that sheet's Edit. */
  const [editingQuest, setEditingQuest] = useState<Quest | null>(null);
  /** The weekdays the member plans work on (Settings); every day until known. */
  const [workDays, setWorkDays] = useState<number[]>(() => workDaysOf(undefined));
  /** The member's working hours (Settings), for the Busy sheet's first times. */
  const [workHours, setWorkHours] = useState<WorkHours | null>(null);

  // Busy times and the days off: read on open, and again when Settings change.
  useEffect(() => {
    void loadBusy();
    let live = true;
    const readDays = () => {
      api.settings
        .get()
        .then(({ overrides, defaults }) => {
          if (!live) return;
          setWorkDays(workDaysOf((overrides as { workDays?: unknown }).workDays));
          setWorkHours(overrides.workingHours ?? defaults?.workingHours ?? null);
        })
        .catch(() => {
          // Unknown: every day stays a work day, as before.
        });
    };
    readDays();
    const stop = onPlanInputsChanged((reason) => {
      if (reason === 'settings') readDays();
    });
    return () => {
      live = false;
      stop();
    };
  }, [loadBusy]);
  const [energyTrace, setEnergyTrace] = useState<EnergyTracePoint[]>([]);
  const { quests, load: loadQuests, loaded: questsLoaded, notToday, bringBack } = useQuestStore();
  const startTimer = useTimerStore((s) => s.start);
  const timerActive = useTimerStore((s) => s.active);
  const timingQuestId = timerActive?.questId ?? null;
  // Opening the Plan, by a link or directly, ticks the welcome guide's step 3 (decision 5).
  const userId = useUserStore((s) => s.user?.id ?? null);
  useEffect(() => {
    markPlanSeen(userId);
  }, [userId]);
  const completeQuest = useCompleteQuest();
  const pushToast = useToastStore((s) => s.push);

  // The app-wide timer screen completes the quest, and an Undo takes a
  // completion back: either way the plan re-plans around what is now true.
  useEffect(() => {
    const onChange = () => { void replan(); };
    window.addEventListener('fg:timer-completed', onChange);
    window.addEventListener('fg:quest-uncompleted', onChange);
    return () => {
      window.removeEventListener('fg:timer-completed', onChange);
      window.removeEventListener('fg:quest-uncompleted', onChange);
    };
  }, [replan]);

  const [now, setNow] = useState(() => Date.now());
  const [selectedDay, setSelectedDay] = useState<number>(() => startOfDayMs(Date.now()));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);
  // Opened near the bottom of a phone, the month would sit under the floating +: bring it up clear of it.
  useEffect(() => {
    if (!calendarOpen) return;
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    calendarRef.current?.scrollIntoView?.({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }, [calendarOpen]);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [loadingExplanation, setLoadingExplanation] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Load today's plan. Also the error box's Try again.
  //  - A failed read shows the error with Try again, and changes nothing: building
  //    a new plan then would save over the stored one and lose its pins.
  //  - A plan is built only when the read succeeded and there is none.
  //  - An existing plan is re-made only when it is out of date (from another
  //    day, or a block ahead belongs to a quest finished, deleted or put off),
  //    not on every visit; when that moves the next block, the notice says so.
  const [opening, setOpening] = useState(true);
  const loadPlan = useCallback(async () => {
    try {
      const [read] = await Promise.all([useScheduleStore.getState().fetch(), loadQuests()]);
      if (!read) return;
      const s = useScheduleStore.getState();
      if (s.schedule.length === 0) {
        await s.generate();
        return;
      }
      const list = useQuestStore.getState();
      // The quest list's rows are fresher than the plan's own copies, once it has loaded.
      const lookup: Record<string, Quest | undefined> = { ...s.blockQuests };
      if (list.loaded) for (const q of list.quests) lookup[q.id] = { ...lookup[q.id], ...q };
      if (replanReasonOnOpen({ schedule: s.schedule, quests: lookup, generatedAt: s.generatedAt, now: Date.now() })) {
        await s.replan({ say: true });
      }
    } finally {
      setOpening(false);
    }
  }, [loadQuests]);
  useEffect(() => {
    void loadPlan();
  }, [loadPlan]);

  // The quiet line about the last re-plan: shown for a few seconds, and only while fresh.
  useEffect(() => {
    if (!notice) return;
    const left = Math.max(0, notice.at + NOTICE_MS - Date.now());
    const t = window.setTimeout(clearNotice, left);
    return () => window.clearTimeout(t);
  }, [notice, clearNotice]);

  // The plan's own quests first (steps and late quests are only there), then the
  // quest list over them, since its rows are fresher and carry more.
  const questById = useMemo(
    () => ({ ...blockQuests, ...Object.fromEntries(quests.map((q) => [q.id, { ...blockQuests[q.id], ...q }])) }) as Record<string, Quest | undefined>,
    [quests, blockQuests],
  );

  // Every quest the page knows, for the shortfall lines. The plan's own quests carry
  // each quest behind a "won't finish" issue and all its ancestors (decision 3,
  // contract 4), so a short step with no block folds into its quest (S4.9) by
  // its parentQuestId, with no step-tree fetch.
  const planQuests = questById;

  // Work minutes per day across the full scheduled horizon — single pass
  // over the schedule. Both the day-chip strip and the calendar heatmap
  // read from this map.
  const workMinByDay = useMemo(() => {
    const out: Record<string, number> = {};
    for (const b of schedule) {
      if (b.type !== 'work') continue;
      const key = dayKey(new Date(b.start));
      out[key] = (out[key] ?? 0) + b.durationMin;
    }
    return out;
  }, [schedule]);

  // Day-chip strip: one tab for each day of the plan's horizon (S3.6), a day
  // off marked, work minutes looked up from the shared workMinByDay map.
  /** The sign over the board names the day it shows. */
  const boardTitle = sameDay(new Date(selectedDay), new Date())
    ? 'Today'
    : new Date(selectedDay).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });

  const today0 = startOfDayMs(now);
  const dayList = useMemo(
    () =>
      planDayTabs({ days: planDays, schedule, workDays, now: today0 }).map(({ ts, dayOff }) => {
        const date = new Date(ts);
        return { ts, date, dayOff, workMin: workMinByDay[dayKey(date)] ?? 0 };
      }),
    [planDays, schedule, workDays, today0, workMinByDay],
  );
  // Deadlines on the month calendar: a dot and "Problem set 3 due 5 PM".
  const dueByDay = useMemo(() => deadlineMarks(Object.values(questById).filter((q): q is Quest => !!q)), [questById]);

  // The day's blocks, with any busy time the stored plan does not show yet (no plan, or past its horizon).
  const dayBlocks = useMemo(
    () => [...schedule.filter((b) => sameDay(new Date(b.start), new Date(selectedDay))), ...busyRowsForDay(schedule, busyEntries, selectedDay)]
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()),
    [schedule, selectedDay, busyEntries],
  );
  const dayHasWork = dayBlocks.some((b) => b.type === 'work');
  const dayOff = isDayOff(selectedDay, workDays);

  // The rows drawn: past pieces of one quest as one row (X4.3), and the meal the
  // planner keeps free as a dim Lunch row (W4.8).
  const minute = Math.floor(now / 60_000) * 60_000;
  const boardRows = useMemo<BoardBlock[]>(
    () => [...mergePastRuns(dayBlocks, minute), ...mealRowsForDay(planDays, selectedDay, dayBlocks)]
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()),
    [dayBlocks, minute, planDays, selectedDay],
  );

  // Index where the "Now" marker should be inserted in the stacked list.
  const nowMarkerIdx = useMemo(() => {
    if (selectedDay !== startOfDayMs(now)) return -1;
    // Insert before the first block that starts >= now AND after the last that ended <= now.
    for (let i = 0; i < boardRows.length; i += 1) {
      const b = boardRows[i]!;
      if (new Date(b.start).getTime() >= now) return i;
    }
    return boardRows.length; // all blocks are in the past — append at end
  }, [boardRows, now, selectedDay]);

  // The first work after the day on screen: where to send someone looking at an empty day.
  const isTodaySelected = selectedDay === startOfDayMs(now);
  const nextPlanned = useMemo(() => {
    const after = selectedDay + 24 * 60 * 60_000;
    return schedule
      .filter((b) => b.type === 'work' && new Date(b.start).getTime() >= after)
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())[0] ?? null;
  }, [schedule, selectedDay]);

  const todayBlocks = schedule.filter((b) => sameDay(new Date(b.start), new Date(now)) && b.type === 'work');
  const totalWorkMin = todayBlocks.reduce((a, b) => a + b.durationMin, 0);
  // Minutes short on quests due today (S5.4): while any, the header says "short 4h", not "97% done".
  const shortTodayMin = useMemo(
    () => dueTodayShortMin(feasibilityReport.issues, planQuests, minute),
    [feasibilityReport.issues, planQuests, minute],
  );
  // "N% done" is the server's work done over work done plus planned ahead (W4.3, N4.3):
  // passed time never counts, and with no such numbers no share is shown.
  const progress = dayProgress(summaryToday, totalWorkMin, shortTodayMin);
  // Today's chip says what is still ahead (decision 9).
  const todayLeftMin = workLeftToday(schedule, minute);
  // Today has no time left (contract 10): the missed banner and the empty plan offer tomorrow or more time.
  const noTimeToday = summaryToday?.availableMin === 0 || available?.minutes === 0;

  // Past blocks: Done, Worked or Missed. A block started with the timer is not called missed.
  const outcomeOpts = useMemo(() => ({ startedBlockId: activeBlockId, timingQuestId }), [activeBlockId, timingQuestId]);
  const missed = useMemo(() => missedStops(schedule, questById, minute, outcomeOpts), [schedule, questById, minute, outcomeOpts]);
  // The rows say Missed for exactly these blocks, so the banner's count matches them (W3.7).
  const missedIds = useMemo(() => new Set(missed.blocks.map((b) => b.id)), [missed]);
  const [fitting, setFitting] = useState(false);
  const fitMissed = useCallback(async () => {
    const missedTaskIds = [...new Set(missed.blocks.map((b) => b.taskId).filter((id): id is string => !!id))];
    setFitting(true);
    const ok = await replan({ say: true });
    setFitting(false);
    if (!ok) return;
    const s = useScheduleStore.getState();
    const lookup: Record<string, Quest | undefined> = { ...s.blockQuests };
    for (const q of useQuestStore.getState().quests) lookup[q.id] = { ...lookup[q.id], ...q };
    // A missed quest that still can't be done by its deadline: say so, and point at the banner's choices (W4.11).
    const cantFit = cantFitText(missedTaskIds, s.feasibilityReport.issues, lookup, Date.now());
    if (cantFit) pushToast({ icon: TriangleAlert, title: cantFit, variant: 'error' });
    if (missedStops(s.schedule, lookup, Date.now(), outcomeOpts).count > 0) {
      useScheduleStore.setState({
        notice: { text: 'Not all of them fit. Add time available above, or put a quest off until tomorrow.', at: Date.now() },
      });
    }
  }, [replan, outcomeOpts, missed, pushToast]);

  // After hours (N4.7, contract 10): "Work until <X>" for the missed work, the
  // shortfall banner's own suggestion when it has one.
  const missedUntil = useMemo(
    () => (noTimeToday && missed.count > 0
      ? workUntilFor({ issues: feasibilityReport.issues, taskIds: missed.blocks.map((b) => b.taskId ?? ''), needMin: missed.minutes, now: minute })
      : null),
    [noTimeToday, missed, feasibilityReport.issues, minute],
  );
  const missedQuestIds = useMemo(() => {
    const ids = new Set<string>();
    for (const b of missed.blocks) {
      if (!b.taskId) continue;
      // A step goes with its quest: "Not today" is for whole quests.
      let id = b.taskId;
      for (let i = 0; i < 8 && questById[id]?.parentQuestId; i += 1) id = questById[id]!.parentQuestId!;
      ids.add(id);
    }
    return [...ids];
  }, [missed, questById]);
  // The missed card names the quests, with Today's words (W5.6): "You missed Send Lee the form (due 4:00 PM, now late)."
  const missedText = missedCardText(
    missedQuestIds.map((id) => ({ title: questById[id]?.title ?? 'a quest', deadline: questById[id]?.deadline ?? null })),
    minute,
  );
  const [movingOn, setMovingOn] = useState(false);
  /** "Work until <X>": the same as the shortfall banner's action, the time available set to X. */
  const workUntilNow = useCallback(async (minutes: number) => {
    setMovingOn(true);
    try {
      if (!(await setAvailable(minutes))) pushToast({ icon: TriangleAlert, title: 'Could not add the time', sub: 'Nothing changed. Try again.', variant: 'error' });
    } finally {
      setMovingOn(false);
    }
  }, [setAvailable, pushToast]);
  /** "Do it tomorrow" on the missed banner after hours: each missed quest is put off until tomorrow. */
  const putMissedOff = useCallback(async () => {
    if (missedQuestIds.length === 0) return;
    setMovingOn(true);
    const moved: string[] = [];
    try {
      for (const id of missedQuestIds) {
        await notToday(id);
        markQuestStatus(id, 'NOT_TODAY');
        moved.push(id);
      }
      const names = moved.map((id) => questById[id]?.title ?? 'A quest');
      pushToast({
        icon: MoonStar,
        title: names.length === 1 ? `${names[0]} is off today’s ${WORDS.plan}` : `${names.length} quests are off today’s ${WORDS.plan}`,
        sub: `Back ${backOnText(planDays, workDays, Date.now())}.`,
        variant: 'xp',
        action: {
          label: 'Undo',
          run: () => {
            for (const id of moved) {
              bringBack(id)
                .then(() => markQuestStatus(id, 'ACTIVE'))
                .catch((e: unknown) => pushToast({ icon: TriangleAlert, title: 'Could not bring it back', sub: errorText(e), variant: 'error' }));
            }
          },
        },
      });
    } catch (e) {
      pushToast({ icon: TriangleAlert, title: 'Could not put it off', sub: errorText(e), variant: 'error' });
    } finally {
      setMovingOn(false);
    }
  }, [missedQuestIds, notToday, bringBack, markQuestStatus, questById, pushToast, planDays, workDays]);

  // A plan was made but nothing went in (N4.2): say the working day is over and offer more time or tomorrow.
  const planMade = !!generatedAt;
  const workdayEnd = workdayEndText(workHours, available?.until, minute);
  const endedGroups = useMemo(
    () => (schedule.length === 0 ? groupShortfalls(feasibilityReport.issues, planQuests, schedule, minute) : []),
    [schedule, feasibilityReport.issues, planQuests, minute],
  );
  const endedUntil = schedule.length === 0 && (noTimeToday || !feasibilityReport.ok)
    ? workUntilFor({
        issues: feasibilityReport.issues,
        taskIds: feasibilityReport.issues.map((i) => i.taskId),
        needMin: endedGroups.reduce((m, g) => m + g.shortfallMin, 0) || 60,
        now: minute,
      })
    : null;
  const endedTomorrow = endedGroups.filter((g) => g.choices.some((c) => c.kind === 'deadline'));
  const moveEndedToTomorrow = useCallback(async () => {
    setMovingOn(true);
    try {
      for (const g of endedTomorrow) {
        const choice = g.choices.find((c) => c.kind === 'deadline');
        if (choice) await api.quests.update(g.taskId, choice.fields);
      }
      await loadQuests();
      await replan({ say: true });
      pushToast({
        icon: CalendarClock,
        title: endedTomorrow.length === 1 ? `${endedTomorrow[0]!.title} moves to tomorrow` : `${endedTomorrow.length} quests move to tomorrow`,
        sub: 'Each deadline is a day later.',
        variant: 'xp',
      });
    } catch (e) {
      pushToast({ icon: TriangleAlert, title: "Couldn't move it", sub: errorText(e), variant: 'error' });
    } finally {
      setMovingOn(false);
    }
  }, [endedTomorrow, loadQuests, replan, pushToast]);

  // With no open quests there is nothing to plan: say so, not "no schedule".
  const hasOpenQuests = quests.some(isCurrent);
  const nothingToPlan = questsLoaded && !hasOpenQuests && !schedule.some((b) => b.type === 'work');
  // Until a read has answered, or while the first plan is being made, nothing may say "empty".
  const planning = !error && schedule.length === 0 && (opening || !loaded || loading);

  const selectedBlock = useMemo(
    () => (selectedBlockId
      ? boardRows.find((b) => b.id === selectedBlockId) ?? dayBlocks.find((b) => b.id === selectedBlockId) ?? schedule.find((b) => b.id === selectedBlockId) ?? null
      : null),
    [selectedBlockId, boardRows, dayBlocks, schedule],
  );
  const selectedQuest = selectedBlock?.taskId ? questById[selectedBlock.taskId] ?? null : null;
  const selectedRestOf = isRestOf(selectedQuest as PlanQuest | null);
  const selectedBusy = selectedBlock && isBusyBlock(selectedBlock) ? busyEntries.find((e) => e.id === selectedBlock.busyId) ?? null : null;

  // "Next" on the board: the first quest block ahead that is not done already.
  const doneTaskIds = useMemo(
    () => new Set(Object.values(questById).filter((q) => q?.status === 'COMPLETE').map((q) => q!.id)),
    [questById],
  );
  // The blocks on now (contract 2): one starting within the minute, or the one this device's timer runs on.
  const onNow = useMemo(() => onNowIds(schedule, now, timingQuestId), [schedule, now, timingQuestId]);
  const statusOf = useCallback(
    (b: ScheduleBlock): 'past' | 'active' | 'upcoming' => (onNow.has(b.id) ? 'active' : blockStatus(b, now)),
    [onNow, now],
  );
  const nextId = useMemo(() => nextBlockId(dayBlocks, minute, doneTaskIds, onNow), [dayBlocks, minute, doneTaskIds, onNow]);

  // Today has time the plan leaves empty and open quests wait: offer to fill it (NV5).
  // The figure is the server's own (summary.today.openMin), never the night before the working day (S3.2, X3.2).
  // A Fill that brought nothing in hides the card until the plan's inputs change (X4.4).
  const [fillSpent, setFillSpent] = useState(false);
  useEffect(() => onPlanInputsChanged(() => setFillSpent(false)), []);
  const fill = isTodaySelected && loaded && !error && !fillSpent
    ? offerFill({ schedule, available: available ? { ...available, from: availableFrom } : null, quests, now: minute, summary: summaryToday, feasible: feasibilityReport.ok })
    : null;
  const [filling, setFilling] = useState(false);
  const fillToday = useCallback(async () => {
    setFilling(true);
    const before = workLeftToday(useScheduleStore.getState().schedule, Date.now());
    // fillToday: the re-plan brings later work into today's open time (the store passes it on to POST /replan).
    const ok = await replan({ fillToday: true });
    setFilling(false);
    if (!ok) return;
    const s = useScheduleStore.getState();
    const now2 = Date.now();
    const after = s.summary?.today ?? null;
    const waiting = after ? after.waitingMin : waitingFallback(useQuestStore.getState().quests, s.schedule, now2);
    const afterMin = workLeftToday(s.schedule, now2);
    if (fillChangedNothing(before, afterMin)) setFillSpent(true);
    useScheduleStore.setState({
      notice: { text: fillNotice(before, afterMin, waiting), at: now2 },
    });
  }, [replan]);

  const removeSelectedBusy = useCallback(async () => {
    if (!selectedBusy) return;
    setRemovingBusy(true);
    try {
      await removeBusy(selectedBusy.id);
      setSelectedBlockId(null);
      pushToast({ icon: CalendarOff, title: `${selectedBusy.title} removed`, sub: 'The plan can use that time again.', variant: 'xp' });
    } catch (e) {
      pushToast({ icon: TriangleAlert, title: 'Not removed', sub: errorText(e), variant: 'error' });
    } finally {
      setRemovingBusy(false);
    }
  }, [selectedBusy, removeBusy, pushToast]);
  const selectedStatus = selectedBlock ? statusOf(selectedBlock) : 'upcoming';

  // One place earlier or later in the day's order: what a drag does, for
  // anyone who would rather not drag.
  const movable = useMemo(
    () => dayBlocks.filter((b) => b.type === 'work' && !b.locked && statusOf(b) === 'upcoming'),
    [dayBlocks, statusOf],
  );
  const selectedAt = selectedBlock ? movable.findIndex((b) => b.id === selectedBlock.id) : -1;

  /**
   * Send a move and say so when it did not move (W3.4): the server's reason
   * when it refused (contract 11), or the busy time in the way when the plan
   * came back unchanged. A refused move is not a broken plan, so the page's
   * error box is not shown for it.
   */
  const sendMove = useCallback(
    async (block: ScheduleBlock, edit: Parameters<typeof applyEdit>[0], dir: -1 | 0 | 1) => {
      const before = useScheduleStore.getState().schedule;
      const day = dayBlocks;
      const ok = await applyEdit(edit);
      const s = useScheduleStore.getState();
      let serverMessage: string | null = null;
      if (!ok) {
        serverMessage = s.error;
        useScheduleStore.setState({ error: null });
      } else if (!planUnchanged(before, s.schedule)) {
        return true;
      }
      pushToast({
        icon: TriangleAlert,
        title: refusedMoveText({ serverMessage, dayBlocks: day, blockId: block.id, dir, isFixed: isFixedTime, fixedTitle: fixedTimeTitle }),
        variant: 'error',
      });
      return false;
    },
    [applyEdit, dayBlocks, pushToast],
  );
  const moveSelected = useCallback(
    (dir: -1 | 1) => {
      const other = movable[selectedAt + dir];
      if (selectedAt < 0 || !selectedBlock || !other) return;
      void sendMove(
        selectedBlock,
        dir < 0 ? { kind: 'reorder_block', blockId: selectedBlock.id, beforeId: other.id } : { kind: 'reorder_block', blockId: selectedBlock.id, afterId: other.id },
        dir,
      );
    },
    [movable, selectedAt, selectedBlock, sendMove],
  );
  // "Do this next": one move, before the first block of the day that can still move.
  // On a later day it is "First thing Sunday", and a toast says where it landed (W4.6).
  const firstMovable = useMemo(() => firstMovableAhead(dayBlocks, now), [dayBlocks, now]);
  const doNext = selectedBlock && selectedAt >= 0 && firstMovable && firstMovable.id !== selectedBlock.id
    ? () => {
        const block = selectedBlock;
        const later = !isTodaySelected;
        const day = selectedDay;
        setSelectedBlockId(null);
        void sendMove(block, { kind: 'reorder_block', blockId: block.id, beforeId: firstMovable.id }, 0).then((moved) => {
          if (!moved || !later) return;
          const st = useScheduleStore.getState();
          const text = firstOnText(st.schedule, block, day, (id) => st.blockQuests[id]?.title ?? useQuestStore.getState().quests.find((q) => q.id === id)?.title);
          if (text) pushToast({ icon: ChevronsUp, title: text, variant: 'xp' });
        });
      }
    : undefined;
  const doNextLabel = isTodaySelected ? 'Do this next' : `First thing ${new Date(selectedDay).toLocaleDateString(undefined, { weekday: 'long' })}`;
  // A block on a later day: bring its quest into what is left of today (contract 6).
  const doToday = !isTodaySelected && selectedBlock?.type === 'work' && selectedQuest && isCurrent(selectedQuest)
    ? () => {
        const id = selectedQuest.id;
        setSelectedBlockId(null);
        void useScheduleStore.getState().doToday(id).then(
          (r) => pushToast(r.ok
            ? { icon: ChevronsUp, title: r.message, variant: 'xp' }
            : { icon: TriangleAlert, title: r.message, variant: 'error' }),
          (e: unknown) => pushToast({ icon: TriangleAlert, title: "Couldn't move it", sub: errorText(e), variant: 'error' }),
        );
      }
    : undefined;

  // Pin says where it holds the block, with Undo (W3.12).
  const handlePin = useCallback(
    async (block: ScheduleBlock) => {
      if (block.locked) {
        await applyEdit({ kind: 'unpin_block', blockId: block.id });
        return;
      }
      const ok = await applyEdit({ kind: 'pin_block', blockId: block.id });
      if (!ok) {
        const msg = useScheduleStore.getState().error;
        useScheduleStore.setState({ error: null });
        pushToast({ icon: TriangleAlert, title: 'Not pinned', sub: msg ?? undefined, variant: 'error' });
        return;
      }
      const after = useScheduleStore.getState().schedule;
      const held = after.find((b) => b.id === block.id) ?? after.find((b) => b.locked && b.taskId === block.taskId && b.type === 'work') ?? block;
      pushToast({
        icon: Pin,
        title: `Pinned at ${formatTime(new Date(held.start))}`,
        sub: 'A re-plan leaves it there.',
        variant: 'xp',
        action: { label: 'Undo', run: () => void applyEdit({ kind: 'unpin_block', blockId: held.id }) },
      });
    },
    [applyEdit, pushToast],
  );

  const handleDelete = useCallback(
    (blockId: string) => {
      applyEdit({ kind: 'delete_block', blockId });
      setSelectedBlockId(null);
    },
    [applyEdit],
  );

  // Done, from a row's tick or the block's sheet: the same completion as a quest
  // row (XP, sounds, Undo). The block reads Done at once; the quest store then
  // says the plan's inputs changed, and the plan re-plans around it.
  const handleDone = useCallback(
    async (q: Quest) => {
      await completeQuest(q.id, q.isRecurring ? { daily: true } : undefined);
      markQuestStatus(q.id, 'COMPLETE');
    },
    [completeQuest, markQuestStatus],
  );

  const handleNotToday = useCallback(
    async (q: Quest) => {
      setSelectedBlockId(null);
      try {
        await notToday(q.id);
      } catch (e) {
        pushToast({ icon: TriangleAlert, title: 'Could not put it off', sub: errorText(e), variant: 'error' });
        return;
      }
      markQuestStatus(q.id, 'NOT_TODAY');
      pushToast({
        icon: MoonStar,
        title: `${q.title} is off today’s ${WORDS.plan}`,
        // The next work day, from the plan's days: "It is back Monday." when the weekend is off.
        sub: `It is back ${backOnText(planDays, workDays, Date.now())}.`,
        variant: 'xp',
        action: {
          label: 'Undo',
          run: () => {
            bringBack(q.id)
              .then(() => markQuestStatus(q.id, 'ACTIVE'))
              .catch((e: unknown) => pushToast({ icon: TriangleAlert, title: 'Could not bring it back', sub: errorText(e), variant: 'error' }));
          },
        },
      });
    },
    [notToday, bringBack, markQuestStatus, pushToast, planDays, workDays],
  );

  // Rearranged by hand: a drag, the handle's arrow keys, or a swap.
  const titleOf = useCallback(
    (b: ScheduleBlock) => blockTitle((b.taskId ? questById[b.taskId] ?? null : null) as PlanQuest | null, 'This block'),
    [questById],
  );
  const { listRef, cardRef, drag, where, begin, isDragClick, step, landedId, swapping, openSwap, closeSwap, swap } = usePlanMoves({ blocks: dayBlocks, statusOf, titleOf });
  const dragged = drag ? dayBlocks.find((b) => b.id === drag.id) : undefined;

  // No plan, no trace (set while rendering, so it clears in the same paint).
  if (schedule.length === 0 && energyTrace.length > 0) setEnergyTrace([]);

  // Refresh the energy trace whenever the schedule changes.
  useEffect(() => {
    if (schedule.length === 0) return;
    api.schedule.energy().then((r) => setEnergyTrace(r.trace)).catch(() => setEnergyTrace([]));
  }, [schedule.length, generatedAt]);

  const handleExplain = useCallback(async () => {
    if (!selectedBlock) return;
    // A quest block already shows its reason; the sheet adds the deadline
    // and what comes after, from the plan on screen (the server would only
    // send the same sentence back).
    if (selectedBlock.type === 'work' && selectedBlock.taskId) {
      setExplanation(blockDetail(selectedBlock, selectedQuest, schedule));
      return;
    }
    setLoadingExplanation(true);
    try {
      const r = await api.schedule.explain(selectedBlock.id);
      setExplanation(r.explanation);
    } catch {
      setExplanation('Could not load explanation.');
    } finally {
      setLoadingExplanation(false);
    }
  }, [selectedBlock, selectedQuest, schedule]);

  // Another block picked (or none): its explanation goes with it.
  const [prevSelectedBlockId, setPrevSelectedBlockId] = useState(selectedBlockId);
  if (prevSelectedBlockId !== selectedBlockId) {
    setPrevSelectedBlockId(selectedBlockId);
    setExplanation(null);
  }

  return (
    <div>
      {/* max-lg:pb-[9.5rem]: the last row and the month calendar clear the floating + on a phone. */}
      <div className="page max-lg:pb-[9.5rem]">
        {/* Header row */}
        <div className="mb-1 flex items-center gap-3">
          <h1 className="page-title flex-1">{PAGES.plan.label}</h1>
          <FeedActionsMenu
            loading={loading}
            rests={rests}
            onRests={setRests}
            onReflow={() => generate()}
            onReplan={() => replan()}
          />
        </div>
        <p className="mb-2 text-[13px] text-(--color-muted)">{PAGES.plan.sub}</p>
        {/* The day's progress, as one line under the title. */}
        <div className="mb-5 flex items-center gap-3">
          <span className="tnum shrink-0 text-[13px] text-(--color-muted)">
            {progress.hoursText
              ? `${progress.hoursText}${progress.pct !== null ? ` · ${progress.pct}% done` : ''}`
              : planning
                ? 'Making your plan…'
                : error && schedule.length === 0
                  ? 'Plan not loaded yet'
                  : 'No work planned today'}
          </span>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-(--color-surface2)">
            <motion.div
              className="h-full rounded-full"
              style={{ background: 'var(--color-primary)' }}
              initial={{ width: 0 }}
              animate={{ width: `${progress.pct ?? 0}%` }}
              transition={{ duration: 0.6 }}
            />
          </div>
        </div>

        {/* What the last re-plan changed, said once and quietly. Always in the page, so a screen reader hears it change. */}
        <p role="status" aria-live="polite" className="-mt-3 mb-3 min-h-0 text-[13px] text-(--color-muted) empty:hidden">
          {notice ? notice.text : ''}
        </p>

        <EnergyMeterStrip trace={energyTrace} level={energyWord(checkIn?.energyLevel)} checked={checkInRead && !checkInLoading} />
        <AvailableTime className="mb-4" />

        {missed.count > 0 && noTimeToday && (
          // After hours (N4.7, contract 10): no "Fit them back in" with no time to fit it in.
          <div
            className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg p-3"
            style={{
              background: 'color-mix(in srgb, var(--color-gold) 10%, transparent)',
              border: '1px solid color-mix(in srgb, var(--color-gold) 35%, transparent)',
            }}
          >
            <span className="flex min-w-0 flex-1 basis-48 items-center gap-2 text-sm font-semibold" style={{ color: 'var(--color-gold)' }}>
              <TriangleAlert size={16} className="shrink-0" aria-hidden />
              {missedText}
            </span>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void putMissedOff()} disabled={movingOn || loading} className="btn-quiet min-h-11">
                {movingOn ? 'Moving…' : 'Do it tomorrow'}
              </button>
              {missedUntil && (
                <button type="button" onClick={() => void workUntilNow(missedUntil.minutes)} disabled={movingOn || loading} className="btn-primary min-h-11">
                  {missedUntil.label}
                </button>
              )}
            </div>
          </div>
        )}

        {missed.count > 0 && !noTimeToday && (
          <div
            className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg p-3"
            style={{
              background: 'color-mix(in srgb, var(--color-gold) 10%, transparent)',
              border: '1px solid color-mix(in srgb, var(--color-gold) 35%, transparent)',
            }}
          >
            <span className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold" style={{ color: 'var(--color-gold)' }}>
              <TriangleAlert size={16} className="shrink-0" aria-hidden />
              {missedText}
            </span>
            <button type="button" onClick={() => void fitMissed()} disabled={fitting || loading} className="btn-primary">
              {fitting ? 'Fitting…' : 'Fit them back in'}
            </button>
          </div>
        )}

        {!feasibilityReport.ok && (
          <FeasibilityBanner
            issues={feasibilityReport.issues}
            questById={planQuests}
            schedule={schedule}
            now={now}
            onChanged={async () => { await loadQuests(); await replan(); }}
            onWorkUntil={(minutes) => setAvailable(minutes)}
          />
        )}

        {/* New working hours re-plan around what is pinned and done; they never start the plan over. */}
        <PlanInsights insights={insights} onChanged={() => void replan({ say: true })} />

        {error && (
          <div
            role="alert"
            className="rounded-lg p-4 mb-3 text-sm"
            style={{ background: 'color-mix(in srgb, var(--color-fire) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--color-fire) 30%, transparent)' }}
          >
            {/* Any plan request lands here (load, re-plan, an edit), so it says what is true for all of them. */}
            <p className="font-semibold">Today’s {WORDS.plan} isn’t up to date.</p>
            <p className="mt-1 text-(--color-muted)">{error}</p>
            <button type="button" onClick={() => { setOpening(true); void loadPlan(); }} disabled={loading} className="btn-primary mt-3">
              {loading ? 'Trying…' : 'Try again'}
            </button>
          </div>
        )}

        {/* Day strip: today + next 2, plus a calendar icon for the full month */}
        <div className="flex items-center gap-2 mb-3">
          <div className="flex gap-1.5 flex-1 overflow-x-auto scrollbar-hide">
            {dayList.map((d) => (
              <DayChip
                key={d.ts}
                date={d.date}
                active={d.ts === selectedDay}
                workMin={d.workMin}
                leftMin={d.ts === today0 ? todayLeftMin : null}
                dayOff={d.dayOff}
                onClick={() => { setSelectedDay(d.ts); setSelectedBlockId(null); }}
              />
            ))}
          </div>
          <div className="relative shrink-0">
            <button
              onClick={() => setCalendarOpen((v) => !v)}
              className="grid h-12 w-12 place-items-center rounded-lg transition-colors"
              style={{
                background: calendarOpen ? 'var(--color-primary)' : 'var(--color-surface)',
                color: calendarOpen ? 'var(--color-on-primary)' : 'var(--color-text)',
              }}
              aria-label="Open month calendar"
            >
              <CalendarDays size={18} aria-hidden />
            </button>
            {calendarOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setCalendarOpen(false)} />
                {/* On a phone the floating + sits at the bottom right: the calendar scrolls up
                    clear of it (scroll margin below), as Today's last row does. */}
                <div ref={calendarRef} className="absolute right-0 top-full mt-2 z-30 w-[280px] shadow-2xl rounded-xl max-lg:scroll-mb-[9.5rem]">
                  <MiniCalendar
                    value={new Date(selectedDay)}
                    onChange={(d) => {
                      if (!d) return;
                      const t = new Date(d);
                      t.setHours(0, 0, 0, 0);
                      setSelectedDay(t.getTime());
                      setSelectedBlockId(null);
                      setCalendarOpen(false);
                    }}
                    pastWarning={false}
                    marks={(d) => dueByDay.get(dayKey(d))?.join(' · ') ?? null}
                    intensity={(d) => {
                      const mins = workMinByDay[dayKey(d)] ?? 0;
                      if (mins < 1) return null;
                      if (mins < 60) return 'rgba(58,180,138,0.28)';
                      if (mins < 180) return 'color-mix(in srgb, var(--color-primary) 42%, transparent)';
                      return 'color-mix(in srgb, var(--color-primary) 55%, transparent)';
                    }}
                    footer={(
                      <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--color-muted)' }}>
                        <span>Load:</span>
                        <span className="flex items-center gap-1">
                          <span className="w-2 h-2 rounded-sm" style={{ background: 'rgba(58,180,138,0.6)' }} />
                          <span>&lt;1h</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2 h-2 rounded-sm" style={{ background: 'color-mix(in srgb, var(--color-primary) 60%, transparent)' }} />
                          <span>1-3h</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2 h-2 rounded-sm" style={{ background: 'color-mix(in srgb, var(--color-primary) 60%, transparent)' }} />
                          <span>3h+</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--color-gold)' }} />
                          <span>Due</span>
                        </span>
                      </div>
                    )}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* One line to add a quest from here; it gets a time in the plan a moment later. */}
        <div className="-mt-1 mb-4">
          <QuickAddBar />
        </div>

        {/* The plan is being read or made: say so, never "empty" */}
        {planning && (
          <div aria-busy="true" aria-label="Making your plan">
            <div className="flex flex-col gap-px overflow-hidden rounded-(--radius-card)">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-14 animate-pulse" style={{ background: 'var(--color-surface)' }} />
              ))}
            </div>
          </div>
        )}

        {/* Nothing to plan: no open quests */}
        {!planning && !error && schedule.length === 0 && nothingToPlan && (
          <div className="mb-6 flex flex-col items-center gap-2 pt-10 text-center">
            <CalendarDays size={48} strokeWidth={1.5} className="opacity-60" aria-hidden />
            <p className="font-semibold" style={{ color: 'var(--color-text)' }}>Nothing to plan yet</p>
            <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
              Add a quest in the box above and the {PAGES.plan.label} gives it a time.
            </p>
          </div>
        )}

        {/* A plan was made, but nothing could go in it: the working day is over (N4.2). Never the "No plan yet" loop. */}
        {!planning && !error && schedule.length === 0 && !nothingToPlan && planMade && (
          <div className="mb-6 flex flex-col items-center gap-3 pt-8 text-center">
            {/* The day is over only when no time is left in it. A quest that fits nowhere at 10:37 AM is not "the day ended" (round 5B). */}
            {noTimeToday
              ? <MoonStar size={40} strokeWidth={1.5} className="opacity-60" aria-hidden />
              : <CalendarDays size={40} strokeWidth={1.5} className="opacity-60" aria-hidden />}
            <p className="font-semibold" style={{ color: 'var(--color-text)' }}>
              {noTimeToday
                ? workdayEnd ? `Your working day ended at ${workdayEnd}` : 'Your working day has ended'
                : !feasibilityReport.ok
                  ? 'Your quests do not fit in the time you have'
                  : `Nothing is in the ${WORDS.plan} yet`}
            </p>
            <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
              {noTimeToday
                ? 'Work on tonight, or move it to tomorrow.'
                : !feasibilityReport.ok
                  ? 'Work later today, or give the quest a later date.'
                  : `${WORDS.replan} to give your quests a time.`}
            </p>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              {endedUntil && (
                <button type="button" onClick={() => void workUntilNow(endedUntil.minutes)} disabled={movingOn || loading} className="btn-primary min-h-11">
                  {endedUntil.label}
                </button>
              )}
              {endedTomorrow.length > 0 && (
                <button type="button" onClick={() => void moveEndedToTomorrow()} disabled={movingOn || loading} className="btn-quiet min-h-11">
                  {movingOn ? 'Moving…' : 'Move to tomorrow'}
                </button>
              )}
              {!endedUntil && endedTomorrow.length === 0 && (
                <button type="button" onClick={() => void replan({ say: true })} disabled={loading} className="btn-quiet min-h-11">
                  {WORDS.replan}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Quests, but no plan was ever made for them */}
        {!planning && !error && schedule.length === 0 && !nothingToPlan && !planMade && (
          <div className="mb-6 flex flex-col items-center gap-4 pt-10 text-center">
            <CalendarDays size={48} strokeWidth={1.5} className="opacity-60" aria-hidden />
            <p className="font-semibold" style={{ color: 'var(--color-text)' }}>No {WORDS.plan} yet</p>
            <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
              Make your {WORDS.plan} and your quests get a time each.
            </p>
            <button
              onClick={() => generate()}
              disabled={loading}
              className="mt-2 px-6 py-2.5 rounded-md font-bold text-sm"
              style={{
                background: 'var(--color-primary)',
                color: 'var(--color-on-primary)',
              }}
            >
              <span className="inline-flex items-center gap-1.5"><RotateCw size={14} aria-hidden /> {WORDS.makePlan}</span>
            </button>
          </div>
        )}

        {/* Today has time the plan leaves empty, and open quests wait for it (NV5). */}
        {fill && !planning && (
          <div className="panel mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-3">
            <span className="min-w-0 flex-1 text-sm">
              <span className="block font-semibold">{formatMinutes(fill.spare)} of today is free</span>
              <span className="block text-xs text-(--color-muted)">Your time available has room the {WORDS.plan} does not use yet.</span>
            </span>
            <button type="button" onClick={() => void fillToday()} disabled={filling || loading} className="btn-primary">
              {filling ? 'Filling…' : 'Fill the rest of today'}
            </button>
          </div>
        )}

        {/* The day's board: its name, "+ Busy", then its rows. Shown with no plan too, so busy times can go in first. */}
        {!planning && !(error && schedule.length === 0) && (
          <div>
            {(() => {
              const addBusy = (
                <button
                  type="button"
                  onClick={() => setBusyOpen(true)}
                  className="btn-quiet min-h-9 shrink-0 px-2.5 text-xs"
                  aria-label={`Add a busy time on ${boardTitle === PAGES.today.label ? 'today' : boardTitle}`}
                  aria-haspopup="dialog"
                >
                  <Plus size={14} strokeWidth={2.5} aria-hidden /> {WORDS.busy}
                </button>
              );
              // The live clock belongs to today's board only (W5.12): another day's sign has its name and + Busy.
              return isTodaySelected ? (
                <BoardSign title={boardTitle}>{addBusy}</BoardSign>
              ) : (
                <div className="board-sign">
                  <h2 className="min-w-0 flex-1 truncate">{boardTitle}</h2>
                  {addBusy}
                </div>
              );
            })()}

            {boardRows.length > 0 && (
              <>
                <div
                  className="section-label grid items-center gap-3 border-b border-(--color-border) bg-(--color-surface) px-3 py-1.5 text-[12px]"
                  style={{ gridTemplateColumns: `${RAIL_PX}px minmax(0, 1fr) auto` }}
                  aria-hidden
                >
                  <span>Time</span>
                  <span>Quest</span>
                  <span className={HEAD_NO_TOOLS_CLASS}>Status</span>
                </div>
                <div
                  ref={listRef}
                  className="relative flex flex-col overflow-hidden rounded-b-(--radius-card) bg-(--color-border)"
                  style={{ gap: 1 }}
                >
                  <AnimatePresence initial={false}>
                    {boardRows.map((block, i) => {
                      const status = statusOf(block);
                      const quest = block.taskId ? questById[block.taskId] ?? null : null;
                      const isBreak = block.type === 'break' || block.type === 'buffer';
                      const renderNow = i === nowMarkerIdx;
                      const restOf = isRestOf(quest as PlanQuest | null);
                      // A merged row is Missed (loud) when any of its pieces is one "Fit them back in" counts.
                      const outcome = boardOutcome(block, restOf ? null : quest, now, outcomeOpts, rowIds(block).some((id) => missedIds.has(id)) ? new Set([block.id]) : missedIds);
                      const hasTools = block.type === 'work' || block.type === 'fixed';
                      return (
                        <Fragment key={block.id}>
                          {renderNow && <NowMarker time={now} />}
                          <div
                            data-plan-row={block.id}
                            data-plan-kind={block.type}
                            data-plan-begun={status !== 'upcoming'}
                            className={hasTools ? undefined : ROW_NO_TOOLS_CLASS}
                            style={rowSlide(drag, block.id)}
                          >
                            {isMealRow(block) ? (
                              <MealTile block={block} status={status} />
                            ) : isFixedTime(block) ? (
                              <BusyTile
                                block={block}
                                status={status}
                                isSelected={selectedBlockId === block.id}
                                onSelect={() => setSelectedBlockId(selectedBlockId === block.id ? null : block.id)}
                              />
                            ) : isBreak && block.type === 'break' && block.durationMin >= BREAK_SLOT_MIN ? (
                              <BreakTile block={block} status={status} />
                            ) : isBreak ? (
                              <BreakLine block={block} />
                            ) : (
                              <BlockTile
                                block={block}
                                quest={quest}
                                status={status}
                                now={now}
                                isSelected={selectedBlockId === block.id}
                                onSelect={() => { if (!isDragClick()) setSelectedBlockId(selectedBlockId === block.id ? null : block.id); }}
                                onQuickDelete={() => handleDelete(block.id)}
                                board={rowStatus(block, quest?.deadline, now, outcome, nextId, onNow.has(block.id))}
                                onTick={quest && block.type === 'work' && !restOf && quest.status !== 'COMPLETE' ? () => handleDone(quest) : undefined}
                                timer={timerActive}
                                workedMin={outcome === 'worked' && Math.round(block.workedMin ?? 0) > 0 ? Math.round(block.workedMin ?? 0) : null}
                                dropSlot={drag?.id === block.id ? <DropSlot where={where} settling={drag.settling} /> : undefined}
                                isLanded={landedId === block.id}
                                onGrab={canDrag(block, status) ? (e, handle) => begin(e, block.id, handle) : undefined}
                                onStep={(dir) => void step(block.id, dir)}
                                onSwap={block.type === 'work' && status !== 'past' && quest?.status !== 'COMPLETE' ? () => openSwap(block) : undefined}
                              />
                            )}
                          </div>
                        </Fragment>
                      );
                    })}
                    {nowMarkerIdx === boardRows.length && <NowMarker time={now} />}
                  </AnimatePresence>
                </div>
              </>
            )}

            {/* A day the member does not plan work on (Settings, Days I plan work). */}
            {!dayHasWork && dayOff && (
              <div className="panel mt-px rounded-t-none px-6 py-8 text-center">
                <CalendarOff size={28} strokeWidth={1.5} className="mx-auto mb-2 text-(--color-muted)" aria-hidden />
                <p className="font-semibold">A day off: nothing is planned</p>
                <p className="mt-1 text-sm text-(--color-muted)">
                  Change the days you plan work in <Link to={PAGES.settings.path} className="underline underline-offset-2">{PAGES.settings.label}</Link>.
                </p>
              </div>
            )}

            {schedule.length > 0 && !dayHasWork && !dayOff && !dayBlocks.some((b) => !isFixedTime(b)) && (
              <div className="panel mt-px rounded-t-none px-6 py-10 text-center">
                <div className="line-spot mb-3" aria-hidden />
                <CloudSun size={28} strokeWidth={1.5} className="spot-fallback mx-auto mb-2 text-(--color-muted)" aria-hidden />
                {nextPlanned ? (
                  // Someone who makes a plan in the evening finds today empty: say where the quests went.
                  <>
                    <p className="font-semibold">
                      {isTodaySelected ? 'Nothing more planned today' : 'Nothing planned for this day'}
                    </p>
                    <p className="mt-1 text-sm text-(--color-muted)">
                      Your next quest is {formatDayAndTime(nextPlanned.start)}.
                    </p>
                    {isTodaySelected ? (
                      <AddTimeNow
                        className="mt-3 flex flex-col items-center"
                        fallback={(
                          <p className="mt-1 text-sm text-(--color-muted)">
                            The planner only fills your working hours, which you can change in <Link to={PAGES.settings.path} className="underline underline-offset-2">{PAGES.settings.label}</Link>.
                          </p>
                        )}
                      />
                    ) : (
                      <p className="mt-1 text-sm text-(--color-muted)">
                        The planner only fills your working hours, which you can change in <Link to={PAGES.settings.path} className="underline underline-offset-2">{PAGES.settings.label}</Link>.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => { setSelectedDay(startOfDayMs(new Date(nextPlanned.start).getTime())); setSelectedBlockId(null); }}
                      className="btn-primary mt-4"
                    >
                      Show {new Date(nextPlanned.start).toLocaleDateString(undefined, { weekday: 'long' })}
                    </button>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">Nothing planned for this day</p>
                    {isTodaySelected ? (
                      <AddTimeNow
                        className="mt-3 flex flex-col items-center"
                        fallback={<p className="mt-1 text-sm text-(--color-muted)">Pick another day, or {WORDS.replan.toLowerCase()} from the menu.</p>}
                      />
                    ) : (
                      <p className="mt-1 text-sm text-(--color-muted)">Pick another day, or {WORDS.replan.toLowerCase()} from the menu.</p>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {generatedAt && schedule.length > 0 && (
          <p className="mt-4 text-center text-xs" style={{ color: 'var(--color-muted)' }}>
            {WORDS.plannedAt} {new Date(generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
          </p>
        )}
      </div>

      {/* Selected-block drawer */}
      <AnimatePresence>
        {selectedBlock && (
          <SelectedDrawer
            block={selectedBlock}
            quest={selectedQuest}
            status={selectedStatus}
            explanation={explanation}
            loadingExplanation={loadingExplanation}
            onClose={() => setSelectedBlockId(null)}
            onStart={() => {
              setActiveBlock(selectedBlock.id);
              if (selectedQuest) {
                sfxStart();
                startTimer({
                  questId: selectedQuest.id,
                  questTitle: selectedQuest.title,
                  durationMin: selectedBlock.durationMin,
                  daily: selectedQuest.isRecurring,
                });
                setSelectedBlockId(null);
              }
            }}
            onDone={
              selectedQuest && selectedBlock.type === 'work' && !selectedRestOf && selectedQuest.status !== 'COMPLETE'
                ? () => {
                    setSelectedBlockId(null);
                    // A failure is told by the completion itself, and nothing changed.
                    handleDone(selectedQuest).catch(() => undefined);
                  }
                : undefined
            }
            onNotToday={
              // On a later day "Not today" means nothing: that day offers "Do it today" instead.
              isTodaySelected && selectedQuest && selectedBlock.type === 'work' && selectedStatus !== 'past' && isCurrent(selectedQuest) &&
              !selectedQuest.parentTitle && !selectedQuest.isRecurring
                ? () => void handleNotToday(selectedQuest)
                : undefined
            }
            onPin={() => void handlePin(selectedBlock)}
            onSwap={
              selectedBlock.type === 'work' && selectedStatus !== 'past' && selectedQuest?.status !== 'COMPLETE'
                ? () => { setSelectedBlockId(null); openSwap(selectedBlock); }
                : undefined
            }
            onMove={selectedAt >= 0 ? moveSelected : undefined}
            onDoNext={doNext}
            doNextLabel={doNextLabel}
            onDoToday={doToday}
            canMoveEarlier={selectedAt > 0}
            canMoveLater={selectedAt >= 0 && selectedAt < movable.length - 1}
            onDelete={() => handleDelete(selectedBlock.id)}
            onExplain={handleExplain}
            onOpenSteps={
              selectedRestOf && selectedQuest
                ? () => {
                    setSelectedBlockId(null);
                    setStepsQuest(selectedQuest);
                  }
                : undefined
            }
            busyEntry={
              selectedBusy
                ? { repeats: repeatsText(selectedBusy), onRemove: () => void removeSelectedBusy(), removing: removingBusy }
                : null
            }
          />
        )}
      </AnimatePresence>

      {/* A block in hand, and the sheet that swaps one for another quest. */}
      <DragCard
        drag={drag}
        cardRef={cardRef}
        title={dragged ? titleOf(dragged) : ''}
        where={where}
        minutes={dragged?.durationMin ?? 0}
        hue={dragged ? blockColor(dragged, (dragged.taskId ? questById[dragged.taskId] : null) ?? null) : FIXED_COLOR}
      />
      <AnimatePresence>
        {swapping && (
          <SwapSheet
            key={swapping.id}
            block={swapping}
            title={titleOf(swapping)}
            category={swapping.taskId ? questById[swapping.taskId]?.category : null}
            hueOf={(c) => CATEGORY_COLOR[c ?? 'deep_work'] ?? CATEGORY_COLOR.deep_work!}
            onSwap={(option) => swap(swapping, option)}
            onClose={closeSwap}
          />
        )}
      </AnimatePresence>

      {/* "+ Busy": a meeting, a class, a shift. */}
      <AnimatePresence>
        {busyOpen && (
          <BusySheet
            day={selectedDay}
            workHours={workHours}
            availableFrom={availableFrom}
            onClose={() => setBusyOpen(false)}
            onSaved={(text) => {
              useScheduleStore.setState({ notice: { text, at: Date.now() } });
              // No plan yet: the server has made one around the busy time; read it.
              if (useScheduleStore.getState().schedule.length === 0) void useScheduleStore.getState().fetch();
            }}
          />
        )}
      </AnimatePresence>

      {/* "Open steps" on a "Rest of" block: the quest's own sheet, with its steps. */}
      <QuestDetail
        open={!!stepsQuest}
        quest={stepsQuest}
        onClose={() => setStepsQuest(null)}
        onEdit={() => {
          setEditingQuest(stepsQuest);
          setStepsQuest(null);
        }}
        onComplete={(id) => {
          const q = questById[id];
          return q ? handleDone(q) : undefined;
        }}
      />
      <QuestModal open={!!editingQuest} onClose={() => setEditingQuest(null)} editing={editingQuest} />

      <style>{`.scrollbar-hide::-webkit-scrollbar { display: none; } .scrollbar-hide { scrollbar-width: none; }`}</style>
    </div>
  );
}
