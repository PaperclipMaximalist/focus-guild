import { useState } from 'react';
import { useQuestStore } from '../store/useQuestStore';
import { Check, ChevronDown, ChevronRight, Trash2, Undo2 } from 'lucide-react';
import { reopenQuest } from './reopenQuest';
import { finishedToday } from '../pages/todayPlan';
import { useMascotStore } from '../store/useMascotStore';
import { Latch } from './mascot/Latch';

export function CompletedSection() {
  const completed = useQuestStore((s) => s.completed);
  // Delete with Undo, the app's rule: never an instant, permanent delete from a list.
  const removeWithUndo = useQuestStore((s) => s.removeWithUndo);
  const mascotOn = useMascotStore((s) => s.enabled);
  const [open, setOpen] = useState(false);
  // The rows being reopened, so a second tap does not send a second request.
  const [reopening, setReopening] = useState<ReadonlySet<string>>(new Set());

  // The clock "today" is read against: set when the list is opened. A row finished today can be
  // taken back; older ones cannot (the server refuses them).
  const [now, setNow] = useState(() => Date.now());

  if (completed.length === 0) return null;

  const notDone = async (id: string, title: string) => {
    if (reopening.has(id)) return;
    setReopening((s) => new Set(s).add(id));
    await reopenQuest(id, title);
    setReopening((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });
  };

  return (
    <div className="mt-5">
      <div className="flex items-end gap-2.5">
        {/* Latch keeps what is completed: he opens up when a quest is, wherever on the page it was ticked. */}
        {mascotOn && <Latch size={72} mood="calm" eats />}
        <button
          type="button"
          onClick={() => {
            setNow(Date.now());
            setOpen((o) => !o);
          }}
          aria-expanded={open}
          className="flex cursor-pointer items-center gap-1.5 border-0 bg-transparent py-1.5 text-sm text-(--color-muted) transition hover:text-(--color-text)"
        >
          {open ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
          <span>{open ? 'Hide' : 'Show'} completed ({completed.length})</span>
        </button>
      </div>

      {open && (
        <div className="panel rows mt-2 overflow-hidden">
          {completed.map((q) => {
            const when = q.completedAt
              ? new Date(q.completedAt).toLocaleDateString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';
            const busy = reopening.has(q.id);
            return (
              <div
                key={q.id}
                className="flex items-center gap-3 px-3.5 py-2.5"
                style={busy ? { opacity: 0.6 } : undefined}
              >
                <div className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-(--color-green) text-(--color-on-primary) opacity-70">
                  <Check size={13} strokeWidth={3} aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-(--color-muted) line-through">{q.title}</div>
                  <div className="tnum text-xs text-(--color-muted) opacity-80">{when}</div>
                </div>
                {/* Ticked by mistake today, long after the toast's Undo went: put it back on the list. */}
                {finishedToday(q.completedAt, now) && (
                  <button
                    type="button"
                    onClick={() => void notDone(q.id, q.title)}
                    disabled={busy}
                    aria-label={`Not done: put ${q.title} back on the list`}
                    className="btn-quiet h-8 min-h-0 px-2.5 text-xs"
                  >
                    <Undo2 size={14} aria-hidden /> Not done
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeWithUndo(q.id)}
                  disabled={busy}
                  title="Delete"
                  aria-label={`Delete ${q.title}`}
                  className="icon-btn h-8 w-8"
                >
                  <Trash2 size={14} aria-hidden />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
