/**
 * The Quests page's other rows, beside QuestCard (the open quests' row) and
 * pages/QuestsDoneRow (a finished quest's row):
 *
 *   RoutineRow  a routine: tick for today, its repeat rule in words, when it next comes round
 *               ("No time today" when today's plan has no block for it: routineStatus.ts)
 *   LaterRow    a quest put off with "Not today": back tomorrow, or now with Bring back
 *
 * Same shape as QuestCard (circle, title, one quiet line of facts, the status
 * column), so the page reads as one list in groups. Put them inside
 * `<div className="panel rows">`. The routine's 22px circle is drawn inside a
 * 44px button (hitArea.ts, X4.7).
 */

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { Quest } from '../lib/api';
import { formatDeadline, formatHour, formatMinutes } from '../lib/formatters';
import { describeRepeat } from '../lib/repeat';
import { useScheduleStore } from '../store/useScheduleStore';
import { routineStatus } from './routineStatus';
import { CalendarClock, Check, Undo2 } from 'lucide-react';
import { HIT } from './hitArea';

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
  // "No time today" when today's plan has no block for it, as Today says (X5.3).
  const schedule = useScheduleStore((s) => s.schedule);
  const status = routineStatus(quest, schedule);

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
          className={HIT}
        >
          <span
            className={`quest-check grid h-[22px] w-[22px] place-items-center rounded-full border-2 transition-colors ${done ? 'is-done' : ''}`}
            style={
              done
                ? { borderColor: 'var(--color-green)', background: 'var(--color-green)', color: 'var(--color-on-primary)' }
                : { borderColor: 'var(--color-border-strong)', color: 'var(--color-green)' }
            }
          >
            <Check size={13} strokeWidth={3} className={done ? '' : 'opacity-0 transition-opacity'} aria-hidden />
          </span>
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
