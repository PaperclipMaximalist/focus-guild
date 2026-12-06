/**
 * DailySection — list of recurring quests with today's check-off state.
 * Routines that are not due today (weekly, every few days) are listed
 * after them, quietly, with the day they next do. A routine put off today
 * ("Not today") is listed last, with Bring back, and left out of the count.
 * A routine due today that the plan gave no time today says so, with when
 * its first one is (N4.14; pages/todayPlan.ts routineNoTimeText).
 * The sorting and the words are in pages/questGroups.ts (tested).
 *
 * Each row:
 *  - Title + preferredHour badge
 *  - Estimated minutes
 *  - tick button when not done; subtle "Done today" state once completed
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuestStore } from '../store/useQuestStore';
import { useScheduleStore } from '../store/useScheduleStore';
import { routineNoTimeText } from '../pages/todayPlan';
import { useCompleteQuest } from '../lib/useCompleteQuest';
import { useToastStore } from './toastStore';
import { formatHour } from '../lib/formatters';
import { errorText, type Quest } from '../lib/api';
import { describeRepeat, todayKey } from '../lib/repeat';
import { routineCountLabel, routineDay, routineNextText } from '../pages/questGroups';
import { CalendarClock, Check, Pencil, Repeat, Trash2, TriangleAlert, Undo2 } from 'lucide-react';
import { WORDS } from '../lib/names';

interface Props {
  onEdit: (q: Quest) => void;
}

export function DailySection({ onEdit }: Props) {
  // Selectors, so a write elsewhere in the store (a seal) does not redraw this list (R5.1).
  const recurring = useQuestStore((s) => s.recurring);
  const removeWithUndo = useQuestStore((s) => s.removeWithUndo);
  const bringBack = useQuestStore((s) => s.bringBack);
  const complete = useCompleteQuest();
  const pushToast = useToastStore((s) => s.push);
  const [bringing, setBringing] = useState<string | null>(null);
  const schedule = useScheduleStore((s) => s.schedule);

  if (recurring.length === 0) return null;

  // Today's routines: the ones due today, and any already ticked today; then the rest.
  const today = todayKey();
  const day = routineDay(recurring, today);
  const { undone, done, later, putOff } = day;

  const handleBringBack = async (q: Quest) => {
    setBringing(q.id);
    try {
      await bringBack(q.id);
      pushToast({ icon: Undo2, title: 'Back for today', sub: `${q.title} is on today's list again`, variant: 'xp' });
    } catch (err) {
      pushToast({ icon: TriangleAlert, title: "Couldn't bring it back", sub: errorText(err), variant: 'error' });
    } finally {
      setBringing(null);
    }
  };

  const handleComplete = async (id: string) => {
    try {
      await complete(id, { daily: true, sub: `${WORDS.routine} done` });
    } catch {
      // useCompleteQuest has already said why; the row stays undone.
    }
  };

  return (
    <section className="mt-7">
      <div className="mb-2.5 flex items-center gap-2">
        <h2 className="section-label flex flex-1 items-center gap-1.5">
          <Repeat size={13} strokeWidth={2.25} aria-hidden /> {WORDS.routines}
        </h2>
        <span className="tnum text-xs text-(--color-muted)">{routineCountLabel(day)}</span>
      </div>

      <div className="panel rows overflow-hidden">
        <AnimatePresence>
          {[...undone, ...done].map((q) => (
            <motion.div
              key={q.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: q.doneToday ? 0.55 : 1 }}
              exit={{ opacity: 0 }}
              className="group flex items-center gap-3 px-3.5 py-2.5"
            >
              <button
                onClick={() => !q.doneToday && handleComplete(q.id)}
                disabled={q.doneToday}
                className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2 transition-colors ${q.doneToday ? '' : 'quest-check'}`}
                style={{
                  borderColor: q.doneToday ? 'var(--color-green)' : 'var(--color-border-strong)',
                  background: q.doneToday ? 'var(--color-green)' : 'transparent',
                  cursor: q.doneToday ? 'default' : 'pointer',
                }}
                // Named with the routine, so two ticks in a row are not both just "button".
                title={q.doneToday ? 'Completed today' : 'Complete for today'}
                aria-label={q.doneToday ? `${q.title}: complete for today` : `Complete ${q.title} for today`}
              >
                {q.doneToday
                  ? <Check size={13} strokeWidth={3} className="text-(--color-on-primary)" aria-hidden />
                  : <Check size={13} strokeWidth={3} className="text-(--color-green) opacity-0 transition-opacity" aria-hidden />}
              </button>

              <div className="flex-1 min-w-0">
                <p
                  className="text-sm font-semibold truncate"
                  style={{
                    color: 'var(--color-text)',
                    textDecoration: q.doneToday ? 'line-through' : 'none',
                  }}
                >
                  {q.title}
                </p>
                {(() => {
                  // Due today but the plan found it no time today: say when the first one is, not just "due".
                  const noTime = q.doneToday ? null : routineNoTimeText(q.id, schedule, Date.now(), q.title);
                  return noTime ? (
                    <p className="tnum text-xs" style={{ color: 'var(--color-muted)' }}>
                      {noTime}
                    </p>
                  ) : (
                    <p className="tnum text-xs" style={{ color: 'var(--color-muted)' }}>
                      {q.estimatedMinutes}m
                      {q.preferredHour != null && ` · ${formatHour(q.preferredHour)}`}
                      {q.repeat ? ` · ${describeRepeat(q.repeat)}` : q.category && ` · ${q.category.replace('_', ' ')}`}
                    </p>
                  );
                })()}
              </div>

              <div className="flex items-center transition-opacity lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                <button
                  onClick={() => onEdit(q)}
                  className="icon-btn h-8 w-8"
                  title="Edit"
                  aria-label={`Edit ${q.title}`}
                >
                  <Pencil size={14} aria-hidden />
                </button>
                <button
                  onClick={() => removeWithUndo(q.id)}
                  className="icon-btn h-8 w-8 max-lg:hidden"
                  title="Delete"
                  aria-label={`Delete ${q.title}`}
                >
                  <Trash2 size={14} aria-hidden />
                </button>
              </div>
            </motion.div>
          ))}
          {/* Not today's: when each is due next. */}
          {later.map((q) => {
            return (
            <motion.div
              key={q.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              className="group flex items-center gap-3 px-3.5 py-2.5"
            >
              <span className="grid h-[22px] w-[22px] shrink-0 place-items-center text-(--color-muted)" title="Not today">
                <CalendarClock size={15} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
                  {q.title}
                </p>
                <p className="tnum text-xs" style={{ color: 'var(--color-muted)' }}>
                  {routineNextText(q.repeat, today)}
                </p>
              </div>
              <div className="flex items-center transition-opacity lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                <button onClick={() => onEdit(q)} className="icon-btn h-8 w-8" title="Edit" aria-label={`Edit ${q.title}`}>
                  <Pencil size={14} aria-hidden />
                </button>
                <button onClick={() => removeWithUndo(q.id)} className="icon-btn h-8 w-8 max-lg:hidden" title="Delete" aria-label={`Delete ${q.title}`}>
                  <Trash2 size={14} aria-hidden />
                </button>
              </div>
            </motion.div>
            );
          })}
          {/* Put off today: back tomorrow, or now with Bring back. */}
          {putOff.map((q) => (
            <motion.div
              key={q.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="group flex items-center gap-3 px-3.5 py-2.5"
            >
              <span className="grid h-[22px] w-[22px] shrink-0 place-items-center text-(--color-muted)" title="Put off">
                <CalendarClock size={15} aria-hidden />
              </span>
              <div className="min-w-0 flex-1 opacity-60">
                <p className="truncate text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
                  {q.title}
                </p>
                <p className="tnum text-xs" style={{ color: 'var(--color-muted)' }}>
                  Put off · back tomorrow
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleBringBack(q)}
                disabled={bringing === q.id}
                aria-label={`Bring back ${q.title} for today`}
                className="btn-quiet h-8 min-h-0 shrink-0 px-2.5 text-xs disabled:opacity-50"
              >
                <Undo2 size={13} aria-hidden /> Bring back
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </section>
  );
}
