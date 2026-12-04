/**
 * The Quests page's other rows, beside QuestCard (the open quests' row):
 *
 *   RoutineRow  a routine: tick for today, its repeat rule in words, when it next comes round
 *   LaterRow    a quest put off with "Not today": back tomorrow, or now with Bring back
 *   DoneRow     a finished quest: when it was finished, and Not done to reopen it
 *
 * Same shape as QuestCard (circle, title, one quiet line of facts, the status
 * column), so the page reads as one list in groups. Put them inside
 * `<div className="panel rows">`.
 */

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { Quest } from '../lib/api';
import { formatDeadline, formatHour, formatMinutes } from '../lib/formatters';
import { describeRepeat, nextLabel, repeatsOn, todayKey } from '../lib/repeat';
import { CalendarClock, Check, RotateCcw, Undo2 } from 'lucide-react';

const rowMotion = {
  layout: true,
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.15 },
} as const;

/** The row's title: a button that opens the quest's sheet when there is one to open. */
function RowTitle({ title, onOpen, muted }: { title: string; onOpen?: () => void; muted?: boolean }) {
  const style = muted ? { color: 'var(--color-muted)' } : undefined;
  return onOpen ? (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      aria-haspopup="dialog"
      className="block w-full text-left text-[15px] font-semibold leading-snug"
      style={style}
    >
      {title}
    </button>
  ) : (
    <div className="text-[15px] font-semibold leading-snug" style={style}>
      {title}
    </div>
  );
}

export function RoutineRow({
  quest,
  onComplete,
  onOpen,
}: {
  quest: Quest;
  /** Ticks today's round. May reject; the tick is then taken back. */
  onComplete: () => Promise<unknown>;
  onOpen?: () => void;
}) {
  const [ticking, setTicking] = useState(false);
  const done = !!quest.doneToday || ticking;
  const today = todayKey();
  const dueToday = repeatsOn(quest.repeat, today);
  const next = dueToday ? null : nextLabel(quest.repeat, today);
  const status = quest.doneToday ? 'Done today' : dueToday ? 'Today' : next ? `Next ${next}` : 'Routine';

  const tick = () => {
    if (done) return;
    setTicking(true);
    onComplete().catch(() => undefined).finally(() => setTicking(false));
  };

  return (
    <motion.div {...rowMotion}>
      <div className="group flex items-start gap-3 px-3.5 py-3 transition-colors hover:bg-white/[0.025]">
        <button
          type="button"
          onClick={tick}
          disabled={done}
          title={done ? 'Done for today' : 'Complete for today'}
          aria-label={done ? `${quest.title}: done for today` : `Complete ${quest.title} for today`}
          aria-pressed={done}
          className={`quest-check mt-px grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2 transition-colors ${done ? 'is-done' : ''}`}
          style={
            done
              ? { borderColor: 'var(--color-green)', background: 'var(--color-green)', color: 'var(--color-on-primary)' }
              : { borderColor: 'var(--color-border-strong)', color: 'var(--color-green)' }
          }
        >
          <Check size={13} strokeWidth={3} className={done ? '' : 'opacity-0 transition-opacity'} aria-hidden />
        </button>
        <div className="min-w-0 flex-1" onClick={onOpen} style={{ cursor: onOpen ? 'pointer' : 'default' }}>
          <RowTitle title={quest.title} onOpen={onOpen} muted={!!quest.doneToday} />
          <div className="tnum mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] text-(--color-muted)">
            <span className="font-medium">{describeRepeat(quest.repeat)}</span>
            <span>{formatMinutes(quest.estimatedMinutes)}</span>
            {quest.preferredHour != null && <span>at {formatHour(quest.preferredHour)}</span>}
            {quest.tags?.map((t) => (
              <span key={t} className="opacity-80">
                #{t}
              </span>
            ))}
          </div>
        </div>
        <span className="status shrink-0" style={{ color: quest.doneToday ? 'var(--color-green)' : 'var(--color-muted)' }}>
          {status}
        </span>
      </div>
    </motion.div>
  );
}

export function LaterRow({
  quest,
  onBringBack,
  onOpen,
  back = 'tomorrow',
}: {
  quest: Quest;
  onBringBack: () => Promise<unknown>;
  /** When it comes back: "tomorrow", or the next work day ("Monday"); questWords.backDay. */
  back?: string;
  onOpen?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const deadline = quest.deadline ? formatDeadline(quest.deadline) : null;
  const bringBack = () => {
    if (busy) return;
    setBusy(true);
    onBringBack().catch(() => undefined).finally(() => setBusy(false));
  };
  return (
    <motion.div {...rowMotion}>
      <div className="group flex items-start gap-3 px-3.5 py-3 transition-colors hover:bg-white/[0.025]">
        <span className="mt-px grid h-[22px] w-[22px] shrink-0 place-items-center text-(--color-muted)" aria-hidden>
          <CalendarClock size={16} />
        </span>
        <div className="min-w-0 flex-1" onClick={onOpen} style={{ cursor: onOpen ? 'pointer' : 'default' }}>
          <RowTitle title={quest.title} onOpen={onOpen} muted />
          <div className="tnum mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] text-(--color-muted)">
            <span className="font-medium">Back {back}</span>
            {deadline && <span>{deadline}</span>}
            <span>{formatMinutes(quest.rolledUpMinutes ?? quest.estimatedMinutes)}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={bringBack}
          disabled={busy}
          aria-label={`Bring back ${quest.title} for today`}
          className="btn-quiet h-8 min-h-0 shrink-0 px-2.5 text-xs disabled:opacity-50"
        >
          <Undo2 size={13} aria-hidden /> Bring back
        </button>
      </div>
    </motion.div>
  );
}

export function DoneRow({ quest, onNotDone }: { quest: Quest; onNotDone: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  const at = quest.completedAt ? new Date(quest.completedAt) : null;
  const reopen = () => {
    if (busy) return;
    setBusy(true);
    onNotDone().catch(() => undefined).finally(() => setBusy(false));
  };
  return (
    <motion.div {...rowMotion}>
      <div className="group flex items-start gap-3 px-3.5 py-3">
        <span
          className="mt-px grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2"
          style={{ borderColor: 'var(--color-green)', background: 'var(--color-green)', color: 'var(--color-on-primary)' }}
          aria-hidden
        >
          <Check size={13} strokeWidth={3} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold leading-snug text-(--color-muted)">
            <span className="sr-only">Done: </span>
            {quest.title}
          </div>
          <div className="tnum mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] text-(--color-muted)">
            {at && <span>Finished {at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>}
            <span>{formatMinutes(quest.estimatedMinutes)}</span>
            {quest.tags?.map((t) => (
              <span key={t} className="opacity-80">
                #{t}
              </span>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={reopen}
          disabled={busy}
          aria-label={`Mark ${quest.title} as not done`}
          className="btn-quiet h-8 min-h-0 shrink-0 px-2.5 text-xs disabled:opacity-50"
        >
          <RotateCcw size={13} aria-hidden /> Not done
        </button>
      </div>
    </motion.div>
  );
}
