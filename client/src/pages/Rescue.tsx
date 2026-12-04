/**
 * Late quests: triage for quests past their deadline.
 *
 * Per-quest actions:
 *   - Open it (the quest sheet: steps, Start, Edit, Not today)
 *   - Push the deadline to a date the button names (pushDate.ts: always a
 *     date in the future, so a pushed quest is no longer late)
 *   - Mark complete (uses standard XP pipeline)
 *   - Delete
 *
 * Bulk action:
 *   - Move all of them a week from today (one quest: "Move to <date>"; rescueWords.ts)
 */

import { useEffect, useRef, useState } from 'react';
import { duckReact } from '../store/useMascotStore';
import { motion, AnimatePresence } from 'framer-motion';
import { api, errorText, type Quest } from '../lib/api';
import { useQuestStore } from '../store/useQuestStore';
import { useUserStore } from '../store/useUserStore';
import { useToastStore } from '../components/toastStore';
import { useCompleteQuest } from '../lib/useCompleteQuest';
import { formatDeadline, formatMinutes } from '../lib/formatters';
import { useArmed } from '../lib/useArmed';
import { planInputsChanged } from '../lib/planEvents';
import { QuestDetail } from '../components/QuestDetail';
import { QuestModal } from '../components/QuestModal';
import { pushedDeadline, pushLabel } from './pushDate';
import { bulkMoveArmed, bulkMoveLabel, bulkMovedNotice } from './rescueWords';
import { PageHeading } from '../components/PageHeading';
import { PAGES } from '../lib/names';
import { Check, ChevronsUp, Hourglass, Sparkles, Trash2, TriangleAlert } from 'lucide-react';

const PUSH_DAYS = [1, 3, 7];

export default function Rescue() {
  const [rescue, setRescue] = useState<Quest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Quest | null>(null);
  const [editing, setEditing] = useState<Quest | null>(null);

  const { removeWithUndo, load: loadQuests } = useQuestStore();
  const complete = useCompleteQuest();
  const { armed, fire } = useArmed();
  const { user } = useUserStore();
  const pushToast = useToastStore((s) => s.push);

  // `loading` starts true; a reload sets it again itself, before calling this.
  // A failed read keeps what is showing and says so; it never claims "all clear".
  const load = () =>
    api.quests
      .rescue()
      .then((list) => {
        setRescue(list);
        setLoadError(null);
      })
      .catch((err) => setLoadError(errorText(err)))
      .finally(() => {
        setLoading(false);
      });

  useEffect(() => {
    load();
    // A completion taken back (Undo) puts a late quest on this list again.
    const onUndo = () => { setLoading(true); void load(); };
    window.addEventListener('fg:quest-uncompleted', onUndo);
    return () => window.removeEventListener('fg:quest-uncompleted', onUndo);
  }, []);

  // The duck notices the pile once it loads, and cheers when it's gone —
  // but only if there was a pile this visit, not on an already-empty page.
  // A ref, not state: nothing on screen shows it.
  const hadOverdue = useRef(false);
  useEffect(() => {
    if (loading) return;
    if (rescue.length > 0 && !hadOverdue.current) {
      hadOverdue.current = true;
      duckReact('overdue', rescue.length);
    } else if (rescue.length === 0 && hadOverdue.current) {
      duckReact('rescueClear');
    }
  }, [loading, rescue.length]);

  /** Moves the deadline to the date the button named, through the same save as the editor. */
  const handleExtend = async (q: Quest, days: number) => {
    const to = pushedDeadline(q.deadline, days);
    setBusyId(q.id);
    try {
      await api.quests.update(q.id, { deadline: to.toISOString() });
      setRescue((r) => r.filter((x) => x.id !== q.id));
      void loadQuests();
      planInputsChanged('quest-edited');
      pushToast({ icon: Hourglass, title: `Moved to ${pushLabel(to)}`, sub: `${q.title} is back on time`, variant: 'xp' });
    } catch (err) {
      pushToast({ icon: TriangleAlert, title: "Couldn't move the date", sub: errorText(err), variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleComplete = async (id: string) => {
    if (!user) return;
    setBusyId(id);
    try {
      await complete(id, { sub: 'One less late quest' });
      setRescue((r) => r.filter((q) => q.id !== id));
    } catch {
      // useCompleteQuest has already said why; the row stays.
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = (id: string) => {
    const was = rescue;
    setRescue((r) => r.filter((q) => q.id !== id));
    removeWithUndo(id, { onUndo: () => setRescue(was) });
  };

  const handleBulkExtend = async () => {
    setBusyId('bulk');
    const all = rescue;
    try {
      const results = await Promise.allSettled(
        all.map((q) => api.quests.update(q.id, { deadline: pushedDeadline(q.deadline, 7).toISOString() })),
      );
      const moved = new Set(all.filter((_, i) => results[i]!.status === 'fulfilled').map((q) => q.id));
      setRescue((r) => r.filter((q) => !moved.has(q.id)));
      void loadQuests();
      if (moved.size > 0) planInputsChanged('quest-edited');
      if (moved.size === all.length) {
        pushToast({ icon: Sparkles, ...bulkMovedNotice(all.length, pushLabel(pushedDeadline(null, 7))), variant: 'xp' });
      } else {
        pushToast({
          icon: TriangleAlert,
          title: `Moved ${moved.size} of ${all.length}`,
          sub: 'The rest are still here. Try again.',
          variant: 'error',
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  // Read again quietly: the rows stay while it reads; the skeleton only shows on an empty page.
  const reload = () => {
    if (rescue.length === 0) setLoading(true);
    void load();
  };

  return (
    <div>
      <div className="page">
        <PageHeading page={PAGES.late} className="mb-5" />

        {rescue.length > 0 && (
          <div className="mb-4">
            <button
              onClick={() => fire('bulk', handleBulkExtend)}
              disabled={busyId === 'bulk'}
              className="btn-quiet disabled:opacity-50"
            >
              {busyId === 'bulk' ? '…' : <span className="inline-flex items-center gap-1.5"><ChevronsUp size={14} aria-hidden /> {armed === 'bulk' ? bulkMoveArmed(rescue.length) : bulkMoveLabel(rescue.length, pushLabel(pushedDeadline(null, 7)))}</span>}
            </button>
          </div>
        )}

        {loading && (
          <div className="panel rows overflow-hidden" aria-busy="true" aria-label="Loading late quests">
            {[0, 1, 2].map((i) => (
              <div key={i} className="px-3.5 py-3">
                <div className="skeleton h-4 w-3/5" />
                <div className="skeleton mt-2 h-3 w-1/3" />
                <div className="skeleton mt-3 h-8 w-4/5" />
              </div>
            ))}
          </div>
        )}

        {!loading && loadError && (
          <div className="panel mb-4 px-4 py-3 text-sm" role="alert">
            <p className="font-semibold">{rescue.length ? "Couldn't refresh the list." : "Couldn't load your late quests."}</p>
            <p className="mt-1 text-(--color-muted)">
              {loadError}{' '}
              <button type="button" onClick={reload} className="font-semibold text-(--color-text) underline underline-offset-2">
                Try again
              </button>
            </p>
          </div>
        )}

        {!loading && !loadError && rescue.length === 0 && (
          <div className="flex flex-col items-center gap-4 pt-16 text-center">
            <Sparkles size={40} strokeWidth={1.5} className="opacity-70" aria-hidden />
            <p className="font-semibold" style={{ color: 'var(--color-text)' }}>
              All clear
            </p>
            <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
              No late quests. You're on top of it.
            </p>
          </div>
        )}

        {rescue.length > 0 && (
          <div className="panel rows overflow-hidden">
            <AnimatePresence initial={false}>
              {rescue.map((q) => (
                <motion.div
                  key={q.id}
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: busyId === q.id ? 0.5 : 1 }}
                  exit={{ opacity: 0 }}
                  className="px-3.5 py-3"
                >
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      {/* The title opens the quest: steps, Start, Edit, a date of your own. */}
                      <button
                        type="button"
                        onClick={() => setDetail(q)}
                        aria-haspopup="dialog"
                        className="block w-full text-left text-[15px] font-semibold leading-snug"
                      >
                        {q.title}
                      </button>
                      <p className="tnum mt-0.5 text-[13px] text-(--color-muted)">
                        <span className="font-medium" style={{ color: 'var(--color-fire)' }}>{formatDeadline(q.deadline)}</span>
                        {' · '}{formatMinutes(q.estimatedMinutes)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <button onClick={() => handleComplete(q.id)} disabled={busyId === q.id} aria-label={`Complete ${q.title}`} className="btn-quiet h-8 min-h-0 px-2.5 text-xs disabled:opacity-50">
                      <Check size={13} strokeWidth={2.5} aria-hidden style={{ color: 'var(--color-green)' }} /> Complete
                    </button>
                    <span className="mx-1 text-xs text-(--color-muted)">or move to</span>
                    {PUSH_DAYS.map((d) => {
                      const label = pushLabel(pushedDeadline(q.deadline, d));
                      return (
                        <button
                          key={d}
                          onClick={() => handleExtend(q, d)}
                          disabled={busyId === q.id}
                          className="btn-quiet tnum h-8 min-h-0 px-2.5 text-xs disabled:opacity-50"
                          aria-label={`Move ${q.title} to ${label}`}
                        >
                          {label}
                        </button>
                      );
                    })}
                    {/* Named, not a bare bin: "Delete" is one of the three choices this page offers (N3.5). */}
                    <button
                      onClick={() => handleDelete(q.id)}
                      className="btn-quiet ml-auto h-8 min-h-0 px-2.5 text-xs"
                      aria-label={`Delete ${q.title}`}
                    >
                      <Trash2 size={13} aria-hidden /> Delete
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <QuestDetail
        open={!!detail}
        quest={detail}
        onClose={() => {
          setDetail(null);
          // It may have been finished, put off, re-dated or deleted from the sheet.
          reload();
        }}
        onComplete={async (id) => {
          await complete(id, { sub: 'One less late quest' });
          setRescue((r) => r.filter((x) => x.id !== id));
        }}
        onEdit={() => {
          if (detail) setEditing(detail);
          setDetail(null);
        }}
      />
      <QuestModal
        open={!!editing}
        editing={editing}
        onClose={() => {
          setEditing(null);
          reload();
        }}
      />
    </div>
  );
}
