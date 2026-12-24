/**
 * Command palette: Ctrl+K (Cmd+K on a Mac).
 *
 * Finds a quest by its title (open, routines and finished, from the quest
 * store) and Enter opens its sheet; finds open steps ("Step of <parent>",
 * Enter opens the parent's sheet, where the step is) and hour logs ("Hour
 * log", Enter opens its sheet on the Quests page), read when it opens
 * (paletteIndex.ts); lists every page by its one name
 * (lib/names.ts); and runs a few actions. Matching is strict
 * (paletteSearch.ts), so what was typed has to be in the result.
 *
 * Navigation uses react-router; the rest dispatch the same custom events the
 * keyboard-shortcut layer listens for, or flip client settings directly.
 * Mounted once inside the router in App.
 */

import { useDialog } from '../lib/useDialog';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { isSfxEnabled, setSfxEnabled, sfxClick } from '../lib/sfx';
import { isRankThemeEnabled, setRankThemeEnabled } from '../lib/theme';
import { useMascotStore } from '../store/useMascotStore';
import { useQuestStore } from '../store/useQuestStore';
import { openNewQuest } from '../lib/questEditor';
import { PAGES, WORDS } from '../lib/names';
import { isLate } from '../lib/questState';
import { api, type HourLog, type Quest } from '../lib/api';
import { search } from './paletteSearch';
import { openQuestSheet } from './questSheet';
import { HOUR_LOG_DETAIL, hourLogEntries, openSteps, parentsWithOpenSteps, stepDetail, type StepEntry } from './paletteIndex';
import { requestHourLog } from './hourLogOpen';
import { PAGE_ICONS } from './pageIcons';
import { useUserStore } from '../store/useUserStore';
import { useTourStore } from '../tour/useTourStore';
import type { PageKey } from './navModel';
import { ArrowDownUp, Bot, CircleCheck, Compass, ListTree, NotebookPen, Dices, Palette, Plus, Repeat, Search, SlidersHorizontal, Sparkles, Swords, Volume2 } from 'lucide-react';

interface Command {
  id: string;
  label: string;
  /** A few muted words after the label: what kind of thing this is. */
  detail?: string;
  /** A key that does the same, shown on the right. */
  hint?: string;
  icon: LucideIcon;
  keywords?: string;
  run: () => void;
}

/** Pages the palette lists, in this order when nothing is typed. */
const PALETTE_PAGES: readonly PageKey[] = [
  'today', 'plan', 'quests', 'progress', 'late', 'journey', 'expeditions', 'journal', 'trophies', 'energy',
  'settings', 'advanced', 'connections', 'ai', 'quickstart', 'records', 'importQuests', 'more',
];

/** Other words a page answers to (matched at the start of a word only). */
const PAGE_KEYWORDS: Partial<Record<PageKey, string>> = {
  today: 'home',
  plan: 'schedule timeline day feed route',
  quests: 'list all tasks todo',
  progress: 'stats xp rank streak charts mileage',
  late: 'overdue deadline stragglers rescue',
  expeditions: 'projects tracker stash decisions',
  journal: 'notes diary chronicle logbook',
  journey: 'postcards stations map bounty train letter',
  trophies: 'achievements badges',
  energy: 'check-in fuel mood time available',
  settings: 'preferences working hours account',
  advanced: 'export import',
  connections: 'calendar google outlook ics inbox webhook',
  ai: 'claude chatgpt gemini openai anthropic key',
  quickstart: 'setup google calendar bulk',
  records: 'activity log permafile history',
  importQuests: 'paste bulk many text',
};

// The Today button's name (contract 10).
const PICK_ONE = WORDS.pickOne;

/** How many quests to list at most, so pages and actions stay in reach. */
const MAX_QUESTS = 8;

function questDetail(q: Quest): string {
  if (q.status === 'COMPLETE') return WORDS.done;
  if (q.isRecurring) return WORDS.routine;
  if (isLate(q)) return WORDS.late;
  return 'Quest';
}

export function CommandPalette() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const boxRef = useDialog(open, () => setOpen(false));
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const quests = useQuestStore((s) => s.quests);
  const recurring = useQuestStore((s) => s.recurring);
  const completed = useQuestStore((s) => s.completed);

  const [hourLogs, setHourLogs] = useState<HourLog[]>([]);
  const [steps, setSteps] = useState<StepEntry[]>([]);

  // The lists may not be loaded on this page yet (Progress, Journal...): load what is missing on open.
  useEffect(() => {
    if (!open) return;
    const s = useQuestStore.getState();
    if (!s.loaded && !s.loading) void s.load();
    if (!s.recurringLoaded) void s.loadRecurring();
    if (!s.completedLoaded) void s.loadCompleted();
  }, [open]);

  // Hour logs are not in the quest store: read them on each open. A failed read leaves the last list.
  useEffect(() => {
    if (!open) return;
    let live = true;
    api.quests.hourLogs().then((logs) => { if (live) setHourLogs(logs); }, () => {});
    return () => { live = false; };
  }, [open]);

  // Steps are not in GET /quests: read the trees of quests that still have open steps, on open and
  // when those quests or their step counts change while it is open (not on every new list object, which
  // a reload makes even when nothing changed). A parent whose tree fails to load is skipped.
  const stepParents = useMemo(() => parentsWithOpenSteps(quests), [quests]);
  const stepParentsKey = stepParents.map((p) => `${p.id}:${p.subQuestTotal ?? 0}:${p.subQuestDone ?? 0}`).join(',');
  const stepParentsRef = useRef(stepParents);
  useEffect(() => {
    stepParentsRef.current = stepParents;
  }, [stepParents]);
  useEffect(() => {
    if (!open) return;
    let live = true;
    const parents = stepParentsRef.current;
    void Promise.all(
      parents.map((p) => api.quests.subquests(p.id).then((t) => openSteps(p, t.subQuests), () => [] as StepEntry[])),
    ).then((lists) => { if (live) setSteps(lists.flat()); });
    return () => { live = false; };
  }, [open, stepParentsKey]);

  const commands = useMemo<Command[]>(() => {
    const go = (path: string) => () => { navigate(path); };
    const onToday = pathname === PAGES.today.path;
    const pages: Command[] = PALETTE_PAGES.map((key) => ({
      id: `page-${key}`,
      label: PAGES[key].label,
      detail: 'Page',
      icon: PAGE_ICONS[key],
      keywords: PAGE_KEYWORDS[key],
      run: go(PAGES[key].path),
    }));
    return [
      { id: 'new-quest', label: 'New quest', hint: 'N', icon: Plus, keywords: 'add create task todo', run: () => openNewQuest(navigate) },
      // The pick-for-me wheel lives on Today, so it is offered only there.
      ...(onToday
        ? [{ id: 'spin', label: PICK_ONE, detail: 'A random quest', hint: 'S', icon: Dices, keywords: 'random pick roll spin wheel', run: () => window.dispatchEvent(new CustomEvent('spin-wheel:open')) }]
        : []),
      ...pages,
      { id: 'tracker-presets', label: `${PAGES.expeditions.label}: presets`, icon: SlidersHorizontal, keywords: 'domains status labels review', run: go('/tracker/presets') },
      { id: 'tracker-markdown', label: `${PAGES.expeditions.label}: export and import`, icon: ArrowDownUp, keywords: 'markdown download backup', run: go('/tracker/markdown') },
      { id: 'ai-bundle', label: 'Copy the AI bundle', detail: PAGES.records.label, icon: Sparkles, keywords: 'claude context export permafile', run: go(`${PAGES.records.path}?tab=bundle`) },
      { id: 'tour', label: 'Take the tour again', icon: Compass, keywords: 'tutorial help guide start how',
        run: () => {
          const userId = useUserStore.getState().user?.id;
          if (!userId) return;
          navigate(PAGES.today.path);
          useTourStore.getState().restart(userId);
        } },
      { id: 'toggle-sound', label: `${isSfxEnabled() ? 'Mute' : 'Turn on'} sound effects`, icon: Volume2, keywords: 'audio mute volume',
        run: () => setSfxEnabled(!isSfxEnabled()) },
      { id: 'toggle-mascot', label: `${useMascotStore.getState().enabled ? 'Hide' : 'Show'} Tock`, icon: Bot, keywords: 'mascot tock robot courier pep talk',
        run: () => useMascotStore.getState().setEnabled(!useMascotStore.getState().enabled) },
      { id: 'toggle-theme', label: `${isRankThemeEnabled() ? 'Turn off' : 'Turn on'} rank colours`, icon: Palette, keywords: 'color theme accent skin',
        run: () => setRankThemeEnabled(!isRankThemeEnabled()) },
    ];
  }, [navigate, pathname]);

  const questCommands = useMemo<Command[]>(() => {
    const seen = new Set<string>();
    const all: Quest[] = [];
    for (const q of [...quests, ...recurring, ...completed]) {
      if (seen.has(q.id)) continue;
      seen.add(q.id);
      all.push(q);
    }
    // An hour log may also come back as a quest: list it once, as an hour log, whose Enter opens its sheet.
    const logIds = new Set(hourLogs.map((l) => l.id));
    const questRows: Command[] = all.filter((q) => !logIds.has(q.id)).map((q) => ({
      id: `quest-${q.id}`,
      label: q.title,
      detail: questDetail(q),
      icon: q.status === 'COMPLETE' ? CircleCheck : q.isRecurring ? Repeat : Swords,
      run: () => openQuestSheet(q),
    }));
    const stepRows: Command[] = steps
      .filter((e) => !seen.has(e.step.id))
      .map(({ step, parent }) => ({
        id: `step-${step.id}`,
        label: step.title,
        detail: stepDetail(parent),
        icon: ListTree,
        // The parent's sheet lists its steps; the live parent from the store if it is still there.
        run: () => openQuestSheet(useQuestStore.getState().quests.find((q) => q.id === parent.id) ?? parent),
      }));
    const logRows: Command[] = hourLogEntries(hourLogs, new Set(steps.map((e) => e.step.id))).map((log) => ({
      id: `log-${log.id}`,
      label: log.title,
      detail: HOUR_LOG_DETAIL,
      icon: NotebookPen,
      run: () => {
        navigate(PAGES.quests.path);
        requestHourLog(log.id);
      },
    }));
    return [...questRows, ...stepRows, ...logRows];
  }, [quests, recurring, completed, steps, hourLogs, navigate]);

  const results = useMemo(() => {
    // Nothing typed: the actions and pages. Typed: quests by title first, then the rest, best match first.
    if (!query.trim()) return commands;
    const foundQuests = search(query, questCommands, MAX_QUESTS);
    return search(query, [...foundQuests, ...commands]);
  }, [commands, questCommands, query]);

  // Open on Cmd+K / Ctrl+K.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Reset on open. Focus comes from the input's autoFocus, as it mounts: a
  // timer here dropped whatever was typed straight after Ctrl+K.
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setQuery('');
      setActive(0);
    }
  }

  const [prevQuery, setPrevQuery] = useState(query);
  if (prevQuery !== query) {
    setPrevQuery(query);
    setActive(0);
  }

  const listId = useId();
  const optionId = (i: number) => `${listId}-option-${i}`;
  // The arrows can move past the bottom of a short window: keep the highlight in sight.
  useEffect(() => {
    if (open) document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
    // optionId is derived from listId, which never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, open]);

  const choose = (cmd: Command | undefined) => {
    if (!cmd) return;
    setOpen(false);
    sfxClick();
    // Defer so the palette unmounts before navigation/modal dispatch.
    setTimeout(() => cmd.run(), 0);
  };

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(results[active]); }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[400] flex items-start justify-center bg-black/60 p-4 pt-[12vh]"
        >
          <motion.div
            initial={{ scale: 0.97, y: -8 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.97, y: -8 }}
            transition={{ duration: 0.14 }}
            onClick={(e) => e.stopPropagation()}
            ref={boxRef}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            tabIndex={-1}
            className="w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl outline-none"
            style={{ background: 'var(--color-surface2)', borderColor: 'var(--color-border)' }}
          >
            <div className="flex items-center gap-2 border-b px-4 py-3" style={{ borderColor: 'var(--color-border)' }}>
              <Search size={16} strokeWidth={2} className="opacity-60" aria-hidden />
              {/* A combobox: focus stays in the box while the arrows move through the list,
                  so the box names the highlighted command for a screen reader. */}
              <input
                ref={inputRef}
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onInputKey}
                role="combobox"
                aria-expanded={results.length > 0}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={results.length > 0 ? optionId(active) : undefined}
                aria-label="Find a quest, a page or an action"
                placeholder="Find a quest, a page or an action…"
                className="flex-1 bg-transparent text-sm outline-none"
                style={{ color: 'var(--color-text)' }}
              />
              <kbd className="rounded px-1.5 py-0.5 text-[11px] font-mono" style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--color-muted)' }}>
                esc
              </kbd>
            </div>
            <div className="max-h-[52vh] overflow-y-auto py-1.5">
              {results.length === 0 && (
                <div role="status" className="px-4 py-6 text-center text-sm" style={{ color: 'var(--color-muted)' }}>
                  Nothing matches that.
                </div>
              )}
              <div role="listbox" id={listId} aria-label="Results">
              {results.map((c, i) => (
                <button
                  key={c.id}
                  id={optionId(i)}
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(c)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors"
                  style={{ background: i === active ? 'color-mix(in srgb, var(--color-primary) 16%, transparent)' : 'transparent' }}
                >
                  <c.icon size={18} strokeWidth={1.75} className="shrink-0 opacity-80" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm" style={{ color: 'var(--color-text)' }}>
                    {c.label}
                    {c.detail && <span className="ml-2 text-[12px]" style={{ color: 'var(--color-muted)' }}>{c.detail}</span>}
                  </span>
                  {c.hint && (
                    <kbd aria-hidden className="rounded px-1.5 py-0.5 text-[11px] font-mono" style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--color-muted)' }}>
                      {c.hint}
                    </kbd>
                  )}
                </button>
              ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
