/**
 * FocusTimer — full-bleed modal showing a live countdown for a focus block.
 *
 * Buttons:
 *   - Pause / Resume — toggles the paused state in useTimerStore (pauses are counted)
 *   - Complete (or "Complete step") — logs the session's time once, then completes.
 *     For "Rest of <title>" (a quest whose steps are still open) it only saves
 *     the time and says so: completing would close every open step (timerFinish.ts)
 *     For a sitting (today's bounty on a long quest) or an agreed piece ("I'm stuck") it saves the time and stops,
 *     and finishing the whole quest is the small button under it.
 *   - Discard N min — ends the session without logging; Undo in the toast
 *   - Stop for now, save N min — logs the time and ends the session; on a failed
 *     log the session keeps running and the screen says so
 *   - Minimise — leaves the timer running in the background
 */

import { useDialog } from '../lib/useDialog';
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { api, errorText, type TimeCall } from '../lib/api';
import { focusedMs, unloggedMinutes, useTimerStore } from '../store/useTimerStore';
import { useScheduleStore } from '../store/useScheduleStore';
import { useQuestStore } from '../store/useQuestStore';
import { useToastStore } from './toastStore';
import { duckReact } from '../store/useMascotStore';
import { Check, Clock, Minus, Pause, Play, Trash2 } from 'lucide-react';
import { useArmed } from '../lib/useArmed';
import { useNotificationsOff } from '../native/notify';
import { clock, clockText, completeText, discardLabel, pausesText, sittingButton, stopLabel } from './focusTimerText';
import { finishMode, restText } from './timerFinish';
import { announceSitting } from '../journey/arrival';
import { SittingRow } from '../journey/SittingRow';
import { TimeCallRow } from '../journey/TimeCallRow';
import { DealRow } from '../coach/DealRow';
import { LeftOff } from '../coach/PickUpNote';
import { useCoachStore } from '../store/useCoachStore';
import { useJourneyStore } from '../store/useJourneyStore';

interface Props {
  open: boolean;
  onClose: () => void;
  onComplete: (questId: string, call?: TimeCall) => Promise<void> | void;
}

/** Real time is what teaches the planner, so it is sent to the server once (useTimerStore.logFocus), with the session's key. */
const sendFocus = async (questId: string, minutes: number, idempotencyKey: string) => {
  const title = useTimerStore.getState().active?.questTitle ?? 'it';
  const { bountyClaim } = await api.quests.focus(questId, minutes, idempotencyKey);
  if (bountyClaim) announceSitting(bountyClaim, title);
};

export function FocusTimer({ open, onClose, onComplete }: Props) {
  const { active, pause, resume, stop, remainingMs, logFocus, discard, restore } = useTimerStore();
  const [now, setNow] = useState(() => Date.now());
  const [completing, setCompleting] = useState(false);
  /** A message about one session, kept with that session's key so it is not carried to the next. */
  const [failure, setFailure] = useState<{ key: string; text: string } | null>(null);
  const { armed, fire } = useArmed();
  const notificationsOff = useNotificationsOff();
  const pushToast = useToastStore((s) => s.push);
  // A step finishes only itself: the plan's own quests know their parent; the list knows top-level quests.
  const planQuest = useScheduleStore((s) => (active ? s.blockQuests[active.questId] : undefined));
  const listQuest = useQuestStore((s) => (active ? s.quests.find((q) => q.id === active.questId) : undefined));
  const parentId = planQuest?.parentQuestId ?? listQuest?.parentQuestId ?? null;
  // In neither loaded list (GET /quests is top level; routines are their own list): a step.
  const notListed = useQuestStore((s) =>
    !!active && s.loaded && !active.daily && !s.quests.some((q) => q.id === active.questId) && !s.recurring.some((q) => q.id === active.questId),
  );
  const mode = finishMode(planQuest, listQuest, notListed);
  // Started from the board, or from anywhere else while a sitting on this quest is today's bounty.
  const bounty = useJourneyStore((s) => s.bounty);
  const picked = active && bounty?.state === 'taken' && bounty.mark?.sitting && bounty.mark.id === active.questId ? bounty.mark : null;
  const sittingNeeds = active?.sitting ? active.durationMin : picked ? Math.max(1, picked.minutes - picked.done) : null;
  // One block of a longer quest: "how long will this take" would be asking about something else.
  const partOfMore = !!active && !!listQuest && listQuest.estimatedMinutes - (listQuest.actualMinutes ?? 0) > active.durationMin + 10;
  const parentFromList = useQuestStore((s) => (parentId ? s.quests.find((q) => q.id === parentId)?.title : undefined));

  // 1s tick to drive the countdown.
  useEffect(() => {
    if (!open) return;
    // Read the clock at once too: the screen may reopen long after it last ticked.
    const first = setTimeout(() => setNow(Date.now()), 0);
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [open]);

  const sessionKey = active ? `${active.questId}:${active.startedAt}` : '';
  const error = failure?.key === sessionKey ? failure.text : null;
  const setError = (text: string | null) => setFailure(text ? { key: sessionKey, text } : null);

  // Esc minimises (the session keeps running), the same as the button. Before the early return: hooks run every render.
  const boxRef = useDialog(open && !!active, onClose);

  if (!open || !active) return null;
  const ms = remainingMs();
  const overrun = ms < 0;
  // Only a piece of the quest was agreed (a sitting, or a way in after "I'm stuck"): stopping is the plan.
  const piece = !!active.sitting || !!active.deal?.partial;
  // Past the end of a sitting is a good place to be, not an alarm.
  const alarm = overrun && !piece;
  const totalMs = active.durationMin * 60_000;
  const pctDone = Math.min(100, Math.max(0, ((totalMs - ms) / totalMs) * 100));
  const paused = active.pausedAt !== null;
  const unlogged = unloggedMinutes(active, now);
  const done =
    mode === 'rest'
      ? restText(unlogged)
      : completeText({ isStep: mode === 'step', parentTitle: planQuest?.parentTitle ?? parentFromList });
  const pauses = pausesText(active.pauseCount);
  const shown = clock(overrun ? -ms : ms);

  /** Logs what the server does not have yet; false (with the reason on screen) when that failed. */
  const saveTime = async (whenFailed: string): Promise<number | false> => {
    const minutes = unloggedMinutes(active, Date.now());
    try {
      return await logFocus(sendFocus);
    } catch (e) {
      setError(`Your ${minutes} min ${minutes === 1 ? 'was' : 'were'} not saved. ${whenFailed} ${errorText(e)}`);
      return false;
    }
  };

  const handleKeepProgress = async () => {
    if (completing) return;
    setCompleting(true);
    setError(null);
    try {
      const title = active.questTitle;
      const logged = await saveTime('The timer is still running.');
      if (logged === false) return;
      stop();
      onClose();
      if (logged > 0) {
        if (!useCoachStore.getState().askNote({ id: active.questId, title }, logged)) pushToast({ icon: Clock, title: `${logged} min saved`, sub: `Logged on ${title}`, variant: 'xp' });
        // Time saved, nothing finished: Tock's time line, never the seal (contract 9).
        duckReact('timeLogged');
      }
    } finally {
      setCompleting(false);
    }
  };

  const handleDone = async () => {
    // "Rest of" a quest with open steps: save the time and leave the quest (and its steps) open.
    if (mode === 'rest') return handleKeepProgress();
    if (completing) return;
    setCompleting(true);
    setError(null);
    try {
      // The time first: a quest completed without it would lose it. Logged once, however often this is pressed.
      const logged = await saveTime('Nothing was completed.');
      if (logged === false) return;
      try {
        // The member's call goes with the time it is judged against.
        const actual = Math.round(focusedMs(active, Date.now()) / 60_000);
        await onComplete(active.questId, active.called ? { called: active.called, actual: Math.min(600, actual) } : undefined);
      } catch {
        // The completion's own toast says why; the screen says what happened to the time.
        const kept = (active.loggedMinutes ?? 0) + logged;
        setError(
          kept > 0
            ? `It is not marked complete yet. Your ${kept} min ${kept === 1 ? 'is' : 'are'} saved. Try Complete again.`
            : 'It is not marked complete yet. Try Complete again.',
        );
        return;
      }
      stop();
      onClose();
    } finally {
      setCompleting(false);
    }
  };

  const handleDiscard = () => {
    const minutes = unloggedMinutes(active, Date.now());
    const gone = discard();
    onClose();
    if (!gone) return;
    pushToast({
      icon: Trash2,
      title: minutes >= 1 ? `Discarded ${minutes} min` : 'Session discarded',
      sub: `Nothing more logged on ${gone.questTitle}`,
      variant: 'xp',
      action: { label: 'Undo', run: () => restore(gone) },
    });
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-label="Focus timer"
        tabIndex={-1}
        // justify-center-safe + overflow-y-auto: on a short window (200 % zoom) it scrolls instead of cutting off top and bottom.
        className="fixed inset-0 z-[200] flex flex-col items-center justify-center-safe overflow-y-auto outline-none"
        style={{
          // 4rem as before, plus the iPhone's status bar and home indicator (the variables are 0 elsewhere).
          paddingTop: 'calc(4rem + var(--safe-top, 0px))',
          paddingBottom: 'calc(4rem + var(--safe-bottom, 0px))',
          background: 'var(--color-bg)',
          // Overrun is signalled by a border and the red clock, not a glow.
          boxShadow: alarm ? 'inset 0 0 0 3px var(--color-fire)' : 'none',
        }}
      >
        {/* Minimal close (keeps session alive in background) */}
        <button
          type="button"
          onClick={onClose}
          className="icon-btn absolute right-5"
          style={{ top: 'calc(1.25rem + var(--safe-top, 0px))' }}
          title="Minimize"
          aria-label="Minimize the timer (it keeps running)"
        >
          <Minus size={18} aria-hidden />
        </button>

        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="text-center"
        >
          <p className="text-xs uppercase tracking-widest mb-2" style={{ color: 'var(--color-muted)' }}>
            {paused ? 'Paused' : overrun ? (piece ? 'Still going' : 'Overtime') : 'Focusing'}
          </p>
          <p
            className="text-sm font-semibold mb-6 max-w-md mx-auto px-4"
            style={{ color: 'var(--color-text)' }}
          >
            {active.questTitle}
          </p>
          {(done.note || pauses) && (
            <p className="-mt-4 mb-6 max-w-md mx-auto px-4 text-xs" style={{ color: 'var(--color-muted)' }}>
              {[done.note, pauses].filter(Boolean).join(' · ')}
            </p>
          )}

          <LeftOff questId={active.questId} className="-mt-3 mb-6 max-w-md justify-center px-4" />

          {/* Big countdown */}
          <motion.div
            animate={{
              color: alarm
                ? 'var(--color-fire)'
                : paused
                ? 'var(--color-muted)'
                : 'var(--color-text)',
            }}
            className="font-mono font-bold tracking-tight"
            style={{
              fontSize: 'clamp(72px, 18vw, 144px)',
              lineHeight: 1,
            }}
          >
            {/* The colon sits in a narrow box: in a monospace face its full-width cell read as "04: 52". */}
            <span className="sr-only">{overrun ? `${clockText(-ms)} over` : `${clockText(ms)} left`}</span>
            <span aria-hidden className="inline-flex items-baseline">
              {overrun && '+'}
              {shown.mm}
              <span className="inline-block text-center" style={{ width: '0.36em' }}>:</span>
              {shown.ss}
            </span>
          </motion.div>

          {/* Progress ring (rendered as a bar for simplicity) */}
          <div
            className="mt-6 mx-auto h-1 rounded-full overflow-hidden"
            style={{ width: 'clamp(220px, 60vw, 480px)', background: 'rgba(255,255,255,0.08)' }}
          >
            <div
              className="h-full transition-[width] duration-1000"
              style={{
                width: `${pctDone}%`,
                background: alarm ? 'var(--color-fire)' : 'var(--color-primary)',
              }}
            />
          </div>
        </motion.div>

        {sittingNeeds !== null ? <SittingRow session={active} now={now} needs={sittingNeeds} /> : active.deal ? <DealRow deal={active.deal} kept={overrun} /> : mode !== 'rest' && !partOfMore && <TimeCallRow session={active} now={now} />}

        <div className="mt-10 flex flex-wrap items-center justify-center gap-3 px-4">
          {paused ? (
            <button
              onClick={resume}
              className="min-h-11 rounded-md px-6 py-2.5 text-sm font-semibold text-(--color-on-primary)"
              style={{ background: 'var(--color-primary)' }}
            >
              <span className="inline-flex items-center gap-2"><Play size={16} aria-hidden /> Resume</span>
            </button>
          ) : (
            <button
              onClick={pause}
              className="min-h-11 rounded-md border px-6 py-2.5 text-sm font-semibold"
              style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
            >
              <span className="inline-flex items-center gap-2"><Pause size={16} aria-hidden /> Pause</span>
            </button>
          )}
          <button
            onClick={piece ? handleKeepProgress : handleDone}
            disabled={completing}
            aria-busy={completing}
            className="min-h-11 rounded-md px-6 py-2.5 text-sm font-semibold text-(--color-on-primary) disabled:opacity-50"
            style={{ background: 'var(--color-green)' }}
          >
            <span className="inline-flex items-center gap-2"><Check size={16} strokeWidth={2.5} aria-hidden /> {completing ? 'Saving…' : piece ? sittingButton(unlogged) : done.button}</span>
          </button>
          <button
            onClick={() => fire('drop', handleDiscard)}
            disabled={completing}
            className="min-h-11 rounded-md border px-6 py-2.5 text-sm font-semibold disabled:opacity-50"
            style={{
              borderColor: 'color-mix(in srgb, var(--color-fire) 40%, transparent)',
              color: 'var(--color-fire)',
            }}
          >
            {discardLabel(unlogged, armed === 'drop')}
          </button>
        </div>
        {/* For "Rest of" the main button already saves and stops: a second one saying the same is left out. */}
        {mode !== 'rest' && (
          <button
            onClick={piece ? handleDone : handleKeepProgress}
            disabled={completing}
            className="mt-1 min-h-11 px-3 text-xs font-semibold underline-offset-2 hover:underline disabled:opacity-50"
            style={{ color: 'var(--color-muted)' }}
          >
            {piece ? 'The whole quest is finished' : stopLabel(unlogged)}
          </button>
        )}
        {error && (
          <p role="alert" className="mt-3 max-w-sm px-4 text-center text-sm" style={{ color: 'var(--color-fire)' }}>
            {error}
          </p>
        )}
        {notificationsOff && (
          <p className="mt-6 max-w-xs px-4 text-center text-xs" style={{ color: 'var(--color-muted)' }}>
            Notifications are off, so the Guild can only tell you while the app is open.
          </p>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
