/**
 * Quests: one place that lists everything a member owns.
 *
 * The one-line box at the top (the same as Today's), then one search, the
 * order and the tags, then the groups (questGroups.ts):
 *
 *   Late      open quests past their deadline, marked with how late
 *   Active    the rest of the open quests
 *   Routines  the quests that come round, with their repeat rule in words
 *   Later     put off with "Not today", with Bring back
 *   Done      finished quests by day, with Not done
 *
 * Every open quest is in exactly one group, so the counts add up. Nothing
 * says "no quests" until the list has loaded (the store's `loaded`); a load
 * that fails says so and offers Try again, and a failed refresh keeps the
 * list that is showing.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useQuestStore } from '../store/useQuestStore';
import { useUserStore } from '../store/useUserStore';
import { useAchievementsStore } from '../store/useAchievementsStore';
import { useScheduleStore } from '../store/useScheduleStore';
import { backDay } from '../components/questWords';
import { useCompleteQuest } from '../lib/useCompleteQuest';
import { useToastStore } from '../components/toastStore';
import { QuestCard } from '../components/QuestCard';
import { QuestModal } from '../components/QuestModal';
import { QuestDetail } from '../components/QuestDetail';
import { HourLogs } from '../components/HourLogs';
import { QuickAddBar } from '../components/QuickAddBar';
import { LaterRow, RoutineRow } from '../components/QuestListRows';
import { QuestsDoneRow } from './QuestsDoneRow';
import { api, errorText, type Quest } from '../lib/api';
import { planInputsChanged } from '../lib/planEvents';
import { QUEST_MODAL_OPEN } from '../lib/questEditor';
import { groupQuests, questsCountLine, tagCounts as countTags, type Sort } from './questGroups';
import { pushedDeadline, pushLabel } from './pushDate';
import { Link } from 'react-router-dom';
import { Check, Hourglass, ListPlus, MapIcon, Plus, Search, SquareCheck, Trash2, TriangleAlert, Undo2, X } from 'lucide-react';

/** A group's heading, with how many are in it. */
function Group({ id, title, count, children, note }: { id: string; title: string; count: number; children: ReactNode; note?: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-2 flex items-baseline gap-2">
        <h2 id={id} className="section-label flex-1">
          {title} <span className="tnum opacity-80">{count}</span>
        </h2>
        {note}
      </div>
      <div className="panel rows overflow-hidden">
        <AnimatePresence initial={false}>{children}</AnimatePresence>
      </div>
    </section>
  );
}

export default function Quests() {
  const {
    quests,
    recurring,
    completed,
    loaded,
    loading,
    error,
    load,
    loadRecurring,
    loadCompleted,
    removeWithUndo,
    bringBack,
    uncomplete,
  } = useQuestStore();
  const complete = useCompleteQuest();
  const pushToast = useToastStore((s) => s.push);
  // The plan's days and which are off (round3 contract 2): "Back Monday" when the weekend is off.
  const planDays = useScheduleStore((s) => s.days);

  const [editing, setEditing] = useState<Quest | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  /** The quest whose sheet is open, and the step it opened on (from a step's row). */
  const [detail, setDetail] = useState<{ quest: Quest; step: Quest | null } | null>(null);

  // Filtering / sorting / selection state
  const [search, setSearch] = useState('');
  const [activeTags, setActiveTags] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<Sort>('priority');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  // Picking rows for a bulk action is a mode you enter, not a checkbox on every row.
  const [selecting, setSelecting] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);

  // Every list the page shows: open quests, routines and finished ones.
  useEffect(() => {
    void load();
    void loadRecurring();
    void loadCompleted();
  }, [load, loadRecurring, loadCompleted]);

  const openNew = () => {
    setEditing(null);
    setModalOpen(true);
  };

  // The sidebar button, N and the command palette open the editor here
  // rather than sending you back to Today.
  useEffect(() => {
    const onNew = (e: Event) => {
      e.preventDefault();
      setEditing(null);
      setModalOpen(true);
    };
    window.addEventListener(QUEST_MODAL_OPEN, onNew);
    return () => window.removeEventListener(QUEST_MODAL_OPEN, onNew);
  }, []);

  // Listen for global `/` shortcut to focus search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const tagCounts = useMemo(() => countTags([quests, recurring, completed]), [quests, recurring, completed]);

  const groups = useMemo(
    () => groupQuests({ quests, recurring, completed }, { search, tags: activeTags, sort }),
    [quests, recurring, completed, search, activeTags, sort],
  );
  /** The rows a bulk action can pick: open quests that are on today's list. */
  const pickable = useMemo(() => [...groups.late, ...groups.active], [groups]);

  // Keep `selected` pruned to currently-pickable ids
  // (set while rendering, whenever the list changes)
  const [prevPickable, setPrevPickable] = useState(pickable);
  if (prevPickable !== pickable) {
    setPrevPickable(pickable);
    const ids = new Set(pickable.map((q) => q.id));
    setSelected((prev) => {
      const next = new Set<string>();
      prev.forEach((id) => ids.has(id) && next.add(id));
      return next.size === prev.size ? prev : next;
    });
  }

  const toggleTag = (t: string) => {
    setActiveTags((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelected(new Set(pickable.map((q) => q.id)));
  };

  const clearSelection = () => setSelected(new Set());

  const handleComplete = async (id: string) => {
    await complete(id);
  };

  const handleBringBack = async (q: Quest) => {
    try {
      await bringBack(q.id);
      pushToast({ icon: Undo2, title: 'Back for today', sub: `${q.title} is on today's list again`, variant: 'xp' });
    } catch (err) {
      pushToast({ icon: TriangleAlert, title: "Couldn't bring it back", sub: errorText(err), variant: 'error' });
      throw err;
    }
  };

  /** Reopen a finished quest: the store reloads the lists; the XP it gave is taken back. */
  const handleNotDone = async (q: Quest) => {
    try {
      const back = await uncomplete(q.id);
      useUserStore.getState().applyXPGain(back.totalXP, back.currentStreak, back.multiplier);
      useAchievementsStore.getState().removeUnlocked(back.relockedAchievements);
      window.dispatchEvent(new CustomEvent('fg:quest-uncompleted', { detail: { questId: q.id } }));
      pushToast({ icon: Undo2, title: 'Not done after all', sub: `${q.title} is on your list again`, variant: 'xp' });
    } catch (err) {
      pushToast({ icon: TriangleAlert, title: "Couldn't reopen it", sub: errorText(err), variant: 'error' });
      throw err;
    }
  };

  const bulkComplete = async () => {
    if (selected.size === 0) return;
    setBulkBusy(true);
    try {
      for (const id of selected) {
        try {
          await handleComplete(id);
        } catch {
          /* swallow per-item */
        }
      }
      clearSelection();
    } finally {
      setBulkBusy(false);
    }
  };

  const bulkDelete = async () => {
    if (selected.size === 0) return;
    removeWithUndo([...selected]);
    clearSelection();
  };

  // A week from now for a late quest (never another date in the past); a week on for one still ahead.
  const bulkExtend = async (days: number) => {
    if (selected.size === 0) return;
    const ids = [...selected];
    const byId = new Map(quests.map((q) => [q.id, q]));
    setBulkBusy(true);
    try {
      const results = await Promise.allSettled(
        ids.map((id) => api.quests.update(id, { deadline: pushedDeadline(byId.get(id)?.deadline ?? null, days).toISOString() })),
      );
      const moved = results.filter((r) => r.status === 'fulfilled').length;
      await load();
      if (moved > 0) planInputsChanged('quest-edited');
      if (moved === ids.length) {
        pushToast({ icon: Hourglass, title: `Moved ${moved}`, sub: `Each deadline is ${days} days later`, variant: 'xp' });
        clearSelection();
      } else {
        pushToast({ icon: TriangleAlert, title: `Moved ${moved} of ${ids.length}`, sub: 'The rest kept their dates. Try again.', variant: 'error' });
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const openEdit = (q: Quest) => {
    setEditing(q);
    setModalOpen(true);
  };

  /** The sheet shows the latest copy of its quest, so counts and status move with the lists. */
  const sheetQuest = detail
    ? (quests.find((q) => q.id === detail.quest.id) ?? recurring.find((q) => q.id === detail.quest.id) ?? detail.quest)
    : null;

  const filtering = search.trim() !== '' || activeTags.size > 0;
  const { shown, total } = groups;
  const countLine = !loaded
    ? loading
      ? 'Loading your quests…'
      : ''
    : filtering
      ? `${shown.all} of ${total.all} shown`
      : questsCountLine(total);

  const questRow = (quest: Quest) => (
    <div key={quest.id} data-quest-id={quest.id}>
      <QuestCard
        quest={quest}
        selecting={selecting}
        selected={selected.has(quest.id)}
        onToggleSelect={() => toggleSelect(quest.id)}
        onComplete={() => handleComplete(quest.id)}
        onEdit={() => openEdit(quest)}
        onOpen={() => setDetail({ quest, step: null })}
        onOpenStep={(step) => setDetail({ quest, step })}
        onDelete={() => removeWithUndo(quest.id)}
        onStepsChanged={load}
      />
    </div>
  );

  return (
    // max-lg:pb-[9.5rem]: the last row clears the floating + on a phone.
    <div className="page flex flex-col gap-4 max-lg:pb-[9.5rem]">
      {/* On a phone the buttons take their own row under the title. */}
      <header className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <h1 className="page-title">Quests</h1>
          <p className="tnum mt-1 text-[13px] text-(--color-muted)" aria-live="polite">
            {countLine}
          </p>
        </div>
        <button
          type="button"
          onClick={() => { if (selecting) clearSelection(); setSelecting((v) => !v); }}
          className="btn-quiet"
          aria-pressed={selecting}
          style={selecting ? { background: 'var(--color-primary)', color: 'var(--color-on-primary)' } : undefined}
        >
          <SquareCheck size={15} aria-hidden /> {selecting ? 'Done' : 'Select'}
        </button>
        <Link to="/quests/import" className="btn-quiet">
          <ListPlus size={15} aria-hidden /> Import
        </Link>
        <button type="button" onClick={openNew} className="btn-strong whitespace-nowrap max-sm:ml-auto">
          <Plus size={16} strokeWidth={2.5} aria-hidden /> New quest
        </button>
      </header>

      {/* The same one-line box as Today: "Write report 2h by fri #work !high". */}
      <div className="-mt-3">
        <QuickAddBar />
      </div>

      {/* Search + sort */}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-(--color-muted)" aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search all quests"
            aria-label="Search all quests, routines and finished ones"
            className="form-input pl-9"
          />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          aria-label="Order of active quests"
          className="form-input w-auto shrink-0"
        >
          <option value="priority">By priority</option>
          <option value="deadline">By deadline</option>
          <option value="created">Newest first</option>
          <option value="title">By title</option>
        </select>
      </div>

      {/* Tags: one row you can swipe, so eight tags don't push the list off the screen */}
      {tagCounts.length > 0 && (
        <div className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0">
          {tagCounts.map(([t, count]) => {
            const active = activeTags.has(t);
            return (
              <button
                key={t}
                onClick={() => toggleTag(t)}
                aria-pressed={active}
                className="shrink-0 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors"
                style={{
                  background: active ? 'var(--color-primary)' : 'var(--color-surface)',
                  color: active ? 'var(--color-on-primary)' : 'var(--color-muted)',
                }}
              >
                #{t} <span className="tnum opacity-70">{count}</span>
              </button>
            );
          })}
          {activeTags.size > 0 && (
            <button onClick={() => setActiveTags(new Set())} className="icon-btn h-8 w-8 shrink-0" aria-label="Clear tag filters" title="Clear tag filters">
              <X size={14} aria-hidden />
            </button>
          )}
        </div>
      )}

      {/* A load that failed: before the first one succeeds there is nothing to show but this. */}
      {error && (
        <div className="panel px-4 py-3 text-sm" role="alert">
          <p className="font-semibold">{loaded ? "Couldn't refresh your quests." : "Couldn't load your quests."}</p>
          <p className="mt-1 text-(--color-muted)">
            {error}{' '}
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="font-semibold text-(--color-text) underline underline-offset-2 disabled:opacity-50"
            >
              {loading ? 'Trying…' : 'Try again'}
            </button>
          </p>
        </div>
      )}

      {!loaded && !error && (
        <div className="panel rows overflow-hidden" aria-busy="true" aria-label="Loading your quests">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="px-3.5 py-3">
              <div className="skeleton h-4 w-3/5" />
              <div className="skeleton mt-2 h-3 w-2/5" />
            </div>
          ))}
        </div>
      )}

      {loaded && (
        <>
          {selecting && pickable.length > 0 && (
            <p className="text-[13px] text-(--color-muted)">
              Tap quests to pick them.{' '}
              <button onClick={selectAll} className="font-semibold text-(--color-text) underline underline-offset-2">
                Select all {pickable.length}
              </button>
            </p>
          )}

          {groups.late.length > 0 && (
            <Group id="quests-late" title="Late" count={shown.late} note={<span className="text-[12px] text-(--color-muted)">Past their deadline</span>}>
              {groups.late.map(questRow)}
            </Group>
          )}

          {groups.active.length > 0 && (
            <Group id="quests-active" title="Active" count={shown.active}>
              {groups.active.map(questRow)}
            </Group>
          )}

          {groups.routines.length > 0 && (
            <Group id="quests-routines" title="Routines" count={shown.routines}>
              {groups.routines.map((q) => (
                <RoutineRow
                  key={q.id}
                  quest={q}
                  onComplete={() => complete(q.id, { daily: true, sub: 'Routine done' })}
                  onOpen={() => setDetail({ quest: q, step: null })}
                />
              ))}
            </Group>
          )}

          {groups.later.length > 0 && (
            <Group id="quests-later" title="Later" count={shown.later} note={<span className="text-[12px] text-(--color-muted)">Back {backDay(planDays)}</span>}>
              {groups.later.map((q) => (
                <LaterRow key={q.id} quest={q} back={backDay(planDays)} onBringBack={() => handleBringBack(q)} onOpen={() => setDetail({ quest: q, step: null })} />
              ))}
            </Group>
          )}

          {groups.done.length > 0 && (
            <section aria-labelledby="quests-done" className="flex flex-col gap-2">
              <h2 id="quests-done" className="section-label">
                Done <span className="tnum opacity-80">{shown.done}</span>
              </h2>
              {groups.done.map((day) => (
                <div key={day.key}>
                  <h3 className="mb-1.5 text-[13px] font-semibold text-(--color-muted)">
                    {day.label} <span className="tnum font-normal">· {day.quests.length}</span>
                  </h3>
                  <div className="panel rows overflow-hidden">
                    <AnimatePresence initial={false}>
                      {day.quests.map((q) => (
                        <QuestsDoneRow key={q.id} quest={q} onNotDone={() => handleNotDone(q)} />
                      ))}
                    </AnimatePresence>
                  </div>
                </div>
              ))}
            </section>
          )}

          {shown.all === 0 && (
            <div className="panel px-6 py-12 text-center">
              {total.all === 0
                ? <><div className="line-spot mb-3" aria-hidden /><MapIcon size={40} strokeWidth={1.5} className="spot-fallback mx-auto mb-3 opacity-60" aria-hidden /></>
                : <Search size={40} strokeWidth={1.5} className="mx-auto mb-3 opacity-60" aria-hidden />}
              <p className="font-semibold" style={{ color: 'var(--color-text)' }}>
                {total.all === 0 ? 'No quests yet' : 'Nothing matches'}
              </p>
              <p className="text-sm mt-1" style={{ color: 'var(--color-muted)' }}>
                {total.all === 0
                  ? 'Type one in the box above, or add one with every detail.'
                  : 'Nothing open, routine or finished matches. Clear the search or the tags.'}
              </p>
              {total.all === 0 ? (
                <button type="button" onClick={openNew} className="btn-strong mt-4">
                  <Plus size={16} strokeWidth={2.5} aria-hidden /> New quest
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setActiveTags(new Set());
                  }}
                  className="btn-quiet mt-4"
                >
                  <X size={15} aria-hidden /> Clear filters
                </button>
              )}
            </div>
          )}
        </>
      )}

      {/* Under the quests: things you log time on rather than finish. */}
      <HourLogs onEdit={openEdit} />

      {/* Bulk action bar — floats above bottom nav */}
      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
            className="fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border px-3 py-2 shadow-xl shadow-black/50 lg:bottom-6 lg:left-[calc(50%+7.5rem)] edge:max-lg:bottom-[calc(5rem+var(--safe-bottom))]"
            style={{
              background: 'var(--color-surface2)',
              borderColor: 'var(--color-border-strong)',
              maxWidth: 'calc(100vw - 2rem)',
            }}
          >
            <span className="text-xs font-semibold pl-1" style={{ color: 'var(--color-text)' }}>
              {selected.size} selected
            </span>
            <button
              onClick={bulkComplete}
              disabled={bulkBusy}
              className="text-xs rounded-md px-3 py-1.5 font-semibold text-(--color-on-primary) disabled:opacity-40"
              style={{ background: 'var(--color-green)' }}
            >
              <span className="inline-flex items-center gap-1.5"><Check size={12} aria-hidden /> Complete</span>
            </button>
            <button
              onClick={() => bulkExtend(7)}
              disabled={bulkBusy}
              title={`Late ones move to ${pushLabel(pushedDeadline(null, 7))}; the rest a week later`}
              className="text-xs rounded-md px-3 py-1.5 font-semibold disabled:opacity-40"
              style={{ background: 'var(--color-gold)', color: 'var(--color-on-primary)' }}
            >
              +7 days
            </button>
            <button
              onClick={bulkDelete}
              disabled={bulkBusy}
              className="text-xs rounded-md border px-3 py-1.5 font-semibold disabled:opacity-40"
              style={{ borderColor: 'color-mix(in srgb, var(--color-fire) 50%, transparent)', color: 'var(--color-fire)' }}
            >
              <span className="inline-flex items-center gap-1.5"><Trash2 size={12} aria-hidden /> Delete</span>
            </button>
            <button
              onClick={clearSelection}
              className="text-xs px-2 opacity-60 hover:opacity-100"
              style={{ color: 'var(--color-muted)' }}
            >
              clear
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <QuestModal open={modalOpen} onClose={() => setModalOpen(false)} editing={editing} />
      <QuestDetail
        open={!!detail}
        quest={sheetQuest}
        step={detail?.step ?? null}
        onClose={() => setDetail(null)}
        onComplete={(id) => {
          const q = sheetQuest;
          return q?.isRecurring ? complete(id, { daily: true, sub: 'Routine done' }) : handleComplete(id);
        }}
        onEdit={() => {
          if (sheetQuest) openEdit(sheetQuest);
          setDetail(null);
        }}
      />
    </div>
  );
}
