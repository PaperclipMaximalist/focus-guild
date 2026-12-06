import { cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react';
import { useDialog } from '../lib/useDialog';
import { AnimatePresence, motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { useQuestStore } from '../store/useQuestStore';
import { useToastStore } from './toastStore';
import { api, isHourLog, type ParentChoice, type Quest, type PriorityTier } from '../lib/api';
import { MiniCalendar } from './MiniCalendar';
import { formatHour } from '../lib/formatters';
import { rangeFill } from '../lib/rangeFill';
import { InfoTip } from './InfoTip';
import { WEEK } from '../lib/repeat';
import { CATEGORY_LABEL, PAGES, WORDS } from '../lib/names';
import { isLate } from '../lib/questState';
import { landing, placedNotice } from '../lib/addedWhere';
import { sheetHistory } from './sheetHistory';
import { useNavigate } from 'react-router-dom';
import {
  DRAFT_KEY,
  FIELD_ORDER,
  addedNotice,
  blankForm,
  changedFields,
  checkForm,
  createFields,
  draftText,
  formFromQuest,
  isBlankForm,
  MAX_CHUNK_EMPTY_HINT,
  MAX_CHUNK_HINT,
  MAX_CHUNK_PLACEHOLDER,
  kindOf,
  questBody,
  readDraft,
  saveProblem,
  savedNotice,
  timeOfDeadline,
  withTime,
  type FormField,
  type FormProblems,
  type QuestForm,
  type QuestKind,
  type RepeatKind,
} from '../lib/questForm';
import { BookOpen, Brush, CalendarDays, ChevronDown, ChevronRight, Dumbbell, Hourglass, Inbox, ListChecks, Phone, Repeat, Swords, Target, X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  /** If provided, modal opens in edit mode. */
  editing?: Quest | null;
}

const LOAD_LABELS = ['', 'Easy', 'Mild', 'Medium', 'Hard', 'Brutal'];
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The three kinds of quest, chosen first: what is shown below depends on it. */
const KINDS: Array<{ id: QuestKind; label: string; sub: string; icon: LucideIcon }> = [
  { id: 'todo', label: 'To-do', sub: 'Once, maybe by a date', icon: ListChecks },
  { id: 'routine', label: 'Routine', sub: 'Every day or week', icon: Repeat },
  // One name for it everywhere: Quests lists these under Hour logs (N4.11).
  { id: 'log', label: 'Hour log', sub: 'No end, write time down', icon: Hourglass },
];

/** A one-tap choice, lit when it is the one in force. */
const chip = (active: boolean) => ({
  background: active ? 'var(--color-primary)' : 'var(--color-surface2)',
  color: active ? 'var(--color-on-primary)' : 'var(--color-text)',
});
/** A mouse or trackpad: safe to focus a field without summoning an on-screen keyboard. */
const FINE_POINTER = typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches;

/** Quick lengths for "How long", in hours. */
const HOUR_CHIPS = [
  { label: '15m', value: 0.25 },
  { label: '30m', value: 0.5 },
  { label: '1h', value: 1 },
  { label: '2h', value: 2 },
];

const CATEGORIES = [
  { value: 'deep_work', label: CATEGORY_LABEL.deep_work, desc: 'High focus, code/writing/design' },
  { value: 'comms', label: CATEGORY_LABEL.comms, desc: 'Email, chats, meetings' },
  { value: 'admin', label: CATEGORY_LABEL.admin, desc: 'Forms, errands, planning' },
  { value: 'creative', label: CATEGORY_LABEL.creative, desc: 'Brainstorm, sketch, ideate' },
];

interface Template {
  icon: LucideIcon;
  label: string;
  apply: () => Partial<{
    title: string;
    hours: string;
    load5: number;
    impact: number;
    category: string;
    tediousness: number;
    setupCost: number;
    isRecurring: boolean;
    tags: string[];
    preferredHour: string;
  }>;
}

const TEMPLATES: Template[] = [
  {
    icon: Inbox,
    label: 'Inbox zero',
    apply: () => ({
      title: 'Inbox zero',
      hours: '0.5',
      load5: 2,
      impact: 4,
      category: 'comms',
      tediousness: 0.7,
      setupCost: 0.1,
      tags: ['inbox'],
    }),
  },
  {
    icon: BookOpen,
    label: 'Read 30 min',
    apply: () => ({
      title: 'Read for 30 minutes',
      hours: '0.5',
      load5: 2,
      impact: 5,
      category: 'creative',
      tediousness: 0.1,
      setupCost: 0.2,
      isRecurring: true,
      tags: ['reading'],
    }),
  },
  {
    icon: Dumbbell,
    label: 'Workout',
    apply: () => ({
      title: 'Workout',
      hours: '0.75',
      load5: 3,
      impact: 7,
      category: 'admin',
      tediousness: 0.4,
      setupCost: 0.3,
      isRecurring: true,
      tags: ['health'],
      preferredHour: '7',
    }),
  },
  {
    icon: Target,
    label: 'Deep focus block',
    apply: () => ({
      title: 'Deep focus session',
      hours: '2',
      load5: 5,
      impact: 8,
      category: 'deep_work',
      tediousness: 0.2,
      setupCost: 0.8,
      preferredHour: '10',
    }),
  },
  {
    icon: Phone,
    label: 'Phone call',
    apply: () => ({
      title: '',
      hours: '0.25',
      load5: 3,
      impact: 6,
      category: 'comms',
      tediousness: 0.3,
      setupCost: 0.0,
    }),
  },
  {
    icon: Brush,
    label: 'Tidy / chores',
    apply: () => ({
      title: 'Tidy up',
      hours: '0.5',
      load5: 1,
      impact: 3,
      category: 'admin',
      tediousness: 0.8,
      setupCost: 0.1,
      tags: ['home'],
    }),
  },
];

/** The stored new-quest draft (N3.13); storage that is full or blocked is no draft, never an error. */
function loadDraft(): QuestForm | null {
  try {
    return readDraft(window.sessionStorage.getItem(DRAFT_KEY));
  } catch {
    return null;
  }
}
function saveDraft(text: string) {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, text);
  } catch {
    /* no room: the form still works */
  }
}
function clearDraft() {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* nothing to clear */
  }
}

export function QuestModal({ open, onClose, editing }: Props) {
  const add = useQuestStore((s) => s.add);
  const update = useQuestStore((s) => s.update);
  const pushToast = useToastStore((s) => s.push);
  const navigate = useNavigate();

  /** What kind of quest: decides which fields are shown and sent. */
  const [kind, setKind] = useState<QuestKind>('todo');
  // Basic fields
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState<Date | null>(null);
  const [hours, setHours] = useState<string>('');
  const [load5, setLoad5] = useState(3);
  const [impact, setImpact] = useState(5);

  /** How often a routine comes round (lib/repeat.ts). */
  const [repeatKind, setRepeatKind] = useState<RepeatKind>('daily');
  const [repeatDays, setRepeatDays] = useState<number[]>([]);
  const [repeatWeeks, setRepeatWeeks] = useState(1);
  const [repeatEvery, setRepeatEvery] = useState('2');
  /** Done in one sitting, never split into pieces. */
  const [oneSitting, setOneSitting] = useState(false);
  /** The quest this one is a step of; '' for a main quest. */
  const [parentId, setParentId] = useState('');
  const [parents, setParents] = useState<ParentChoice[]>([]);
  const [priorityTier, setPriorityTier] = useState<PriorityTier>('MED');
  const [category, setCategory] = useState('deep_work');
  const [preferredHour, setPreferredHour] = useState<string>(''); // '' = no preference
  const [tediousness, setTediousness] = useState(0.4);
  const [minChunk, setMinChunk] = useState<string>('15');
  const [maxChunk, setMaxChunk] = useState<string>('');
  const [setupCost, setSetupCost] = useState(0.3);
  const [urgencyMult, setUrgencyMult] = useState(1.0);
  const [showAdvanced, setShowAdvanced] = useState(false);
  /** The "More options" section; its fields are drawn only while it is open. */
  const [showMore, setShowMore] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');

  const [saving, setSaving] = useState(false);
  /** The form as it opened: an edit sends only what differs from it. */
  const [initial, setInitial] = useState<QuestForm | null>(null);
  /** Set by the first save: from then on, problems are shown beside their fields as they are fixed. */
  const [tried, setTried] = useState(false);
  /** Why the last save failed, in plain words. The form keeps what was typed. */
  const [saveError, setSaveError] = useState<string | null>(null);
  /** A draft left from before (a reload, a tap outside), offered until the member chooses or starts typing. */
  const [offer, setOffer] = useState<QuestForm | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  /** Cancel, the close button and Esc: a new quest's draft goes with it. A tap outside keeps it for next time. */
  const cancel = () => {
    if (!editing) clearDraft();
    setOffer(null);
    onClose();
  };
  const boxRef = useDialog(open, cancel);

  // Back closes the sheet and keeps the draft; the page behind stays put. Cancel,
  // Add and a tap outside take the sheet's history entry back off (N4.10).
  const sheetId = useId();
  const closeOnBack = useRef(onClose);
  useEffect(() => {
    closeOnBack.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    return sheetHistory()?.open(sheetId, () => closeOnBack.current());
  }, [open, sheetId]);
  const repeatWeeksId = useId();
  const repeatEveryId = useId();
  const hoursId = useId();
  const moreId = useId();
  const maxChunkId = useId();
  const minChunkId = useId();
  const preferredId = useId();
  const errId = useId();

  const form: QuestForm = {
    kind,
    title,
    deadline,
    hours,
    load5,
    impact,
    repeatKind,
    repeatDays,
    repeatWeeks,
    repeatEvery,
    oneSitting,
    priorityTier,
    category,
    preferredHour,
    tediousness,
    minChunk,
    maxChunk,
    setupCost,
    urgencyMult,
    tags,
  };
  const problems: FormProblems = tried ? checkForm(form) : {};
  const firstProblem = FIELD_ORDER.map((f) => problems[f]).find(Boolean);
  /** id of a field's error line, for aria-describedby. */
  const errOf = (f: FormField) => (problems[f] ? `${errId}-${f}` : undefined);

  // A quest with steps stays a to-do (routines and hour logs take no steps); a step cannot log hours.
  const hasSteps = (editing?.subQuestTotal ?? 0) > 0;
  const kinds: QuestKind[] = hasSteps ? ['todo'] : editing?.parentQuestId ? ['todo', 'routine'] : ['todo', 'routine', 'log'];
  const kindNote = hasSteps
    ? 'It has steps, so it stays a to-do.'
    : editing?.parentQuestId && kind === 'routine'
      ? 'A routine stands on its own, so this stops being a step.'
      : null;

  /** What is set inside "More options" and not default, shown beside it while it is closed. */
  const moreSummary = [
    parentId && kind === 'todo' ? 'Part of a quest' : null,
    kind !== 'log' && load5 !== 3 ? `Load ${LOAD_LABELS[load5]!.toLowerCase()}` : null,
    kind !== 'log' && impact !== 5 ? `Impact ${impact}` : null,
    kind !== 'log' && category !== 'deep_work' ? (CATEGORIES.find((c) => c.value === category)?.label ?? null) : null,
    tags.length ? `${tags.length} ${tags.length === 1 ? 'tag' : 'tags'}` : null,
    kind !== 'log' && ((preferredHour !== '' && kind !== 'routine') || urgencyMult !== 1 || tediousness !== 0.4 || setupCost !== 0.3 || (kind === 'todo' && minChunk !== '15'))
      ? 'Scheduler hints'
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const applyForm = (f: QuestForm) => {
    setKind(f.kind);
    setTitle(f.title);
    setDeadline(f.deadline);
    setHours(f.hours);
    setLoad5(f.load5);
    setImpact(f.impact);
    setRepeatKind(f.repeatKind);
    setRepeatDays(f.repeatDays);
    setRepeatWeeks(f.repeatWeeks);
    setRepeatEvery(f.repeatEvery);
    setOneSitting(f.oneSitting);
    setPriorityTier(f.priorityTier);
    setCategory(f.category);
    setPreferredHour(f.preferredHour);
    setTediousness(f.tediousness);
    setMinChunk(f.minChunk);
    setMaxChunk(f.maxChunk);
    setSetupCost(f.setupCost);
    setUrgencyMult(f.urgencyMult);
    setTags(f.tags);
  };

  // Fill the form when it opens, or when the quest it edits changes. Done while
  // rendering, so the first frame of the sheet already shows the right quest.
  const resetForm = () => {
    if (!open) return;
    setTried(false);
    setSaveError(null);
    setTagDraft('');
    if (editing) {
      const f = formFromQuest(editing);
      applyForm(f);
      setInitial(f);
      setParentId(editing.parentQuestId ?? '');
      setShowAdvanced(
        editing.preferredHour != null ||
          (editing.urgencyMult != null && editing.urgencyMult !== 1) ||
          editing.tediousness != null,
      );
      // Open when the quest uses anything in there that is not the default.
      setShowMore(!!editing.parentQuestId || (editing.tags?.length ?? 0) > 0);
    } else {
      const f = blankForm();
      applyForm(f);
      setInitial(f);
      setParentId('');
      setShowAdvanced(false);
      setShowMore(false);
    }
    setOffer(editing ? null : loadDraft());
  };
  const [formFor, setFormFor] = useState<{ open: boolean; editing: typeof editing }>({ open: false, editing: null });
  if (formFor.open !== open || formFor.editing !== editing) {
    setFormFor({ open, editing });
    resetForm();
  }

  // Keep a new quest's form as it is typed, so a reload does not lose it (N3.13).
  const draft = !editing && !isBlankForm(form) ? draftText(form) : null;
  useEffect(() => {
    if (open && draft) saveDraft(draft);
  }, [open, draft]);
  /** Offered only while the form is still untouched: typing is starting fresh. */
  const showOffer = !editing && offer !== null && draft === null;

  // What the "Part of" menu offers. For a quest being edited, the server
  // leaves out the quest itself and anywhere its own steps would not fit.
  useEffect(() => {
    if (!open) return;
    let live = true;
    api.quests
      .parents(editing?.id)
      .then((list) => live && setParents(list))
      .catch(() => live && setParents([]));
    return () => {
      live = false;
    };
  }, [open, editing?.id]);

  /** Bring the first field with a problem into view and focus it, opening its section if it is closed. */
  const revealProblem = (found: FormProblems) => {
    const field = FIELD_ORDER.find((f) => found[f]);
    if (!field) return;
    if (field === 'title') {
      titleRef.current?.focus();
      return;
    }
    if (field === 'minChunk') {
      setShowMore(true);
      setShowAdvanced(true);
    }
    const id = { hours: hoursId, repeatEvery: repeatEveryId, maxChunk: maxChunkId, minChunk: minChunkId }[field];
    // After the section has drawn (and the advanced panel has started to open).
    window.setTimeout(() => document.getElementById(id)?.focus(), 60);
  };

  const save = async () => {
    if (saving) return;
    // If the user has typed a tag but not pressed Enter, commit it on save.
    const trailing = tagDraft.trim();
    const allTags = trailing && !tags.includes(trailing) ? [...tags, trailing] : tags;
    const f: QuestForm = { ...form, tags: allTags };
    const found = checkForm(f);
    setTried(true);
    setSaveError(null);
    if (Object.keys(found).length > 0) {
      revealProblem(found);
      return;
    }
    // Only a to-do is a step of something.
    const under = f.kind === 'todo' ? parentId : '';
    setSaving(true);
    try {
      if (editing) {
        const prev = editing.repeat ?? null;
        const fields: Parameters<typeof update>[1] = changedFields(questBody(initial ?? formFromQuest(editing), prev), questBody(f, prev));
        if (under !== (editing.parentQuestId ?? '')) fields.parentQuestId = under || null;
        if (Object.keys(fields).length > 0) {
          await update(editing.id, fields);
          pushToast({ icon: Swords, title: savedNotice(kindOf(editing), f.kind), sub: f.title.trim(), variant: 'xp' });
        }
      } else {
        const created = await add({ ...createFields(f), parentQuestId: under || undefined });
        clearDraft();
        const name = f.title.trim();
        if (f.kind === 'todo' && !under && !isLate(created)) {
          // Where it went, once the plan has it (W3.3), and only what is true (S4.6, W4.1); the sheet closes now.
          void landing(created.id).then(({ planned, issue, today }) => {
            const { openPlan, ...notice } = placedNotice({
              planned,
              title: name,
              priorityTier: f.priorityTier,
              minutes: created.estimatedMinutes ?? null,
              deadline: created.deadline ?? null,
              doesNotFit: !!issue,
              today,
            });
            pushToast({
              icon: Swords,
              ...notice,
              variant: 'xp',
              ...(openPlan ? { action: { label: 'Open', run: () => navigate(PAGES.plan.path) } } : {}),
            });
          });
        } else {
          pushToast({
            icon: Swords,
            title: f.kind === 'todo' && !under ? `Already past its deadline: it is under ${WORDS.late}` : addedNotice({ kind: f.kind, parentTitle: under ? parents.find((p) => p.id === under)?.title : null }),
            sub: name,
            variant: 'xp',
          });
        }
      }
      // The hour-log list is not part of the quest store; tell it to read again.
      if (f.kind === 'log' || (editing && isHourLog(editing))) window.dispatchEvent(new CustomEvent('fg:hour-logs-changed'));
      onClose();
    } catch (err) {
      setSaveError(saveProblem(err));
    } finally {
      setSaving(false);
    }
  };

  const errorLine = (f: FormField) =>
    problems[f] ? (
      <p id={errOf(f)} className="mt-1.5 text-[13px] font-semibold" style={{ color: 'var(--color-fire)' }}>
        {problems[f]}
      </p>
    ) : null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[200] flex items-end justify-center bg-black/70 sm:items-center sm:p-5"
        >
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            ref={boxRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={editing ? 'Edit quest' : 'New quest'}
            // In the app the WebView shrinks above the keyboard; the cap keeps the sheet's top under the status bar.
            className="outline-none max-h-[92vh] edge:max-h-[min(92vh,calc(100dvh-var(--safe-top)-0.75rem))] w-full max-w-[560px] overflow-y-auto overscroll-contain scroll-pb-20 rounded-t-2xl bg-(--color-surface) px-5 pt-4 sm:rounded-2xl sm:px-6 sm:pt-5"
          >
            <div className="mb-4 flex items-center gap-2">
              <h2 className="flex-1 text-lg font-bold">{editing ? 'Edit quest' : 'New quest'}</h2>
              <button type="button" onClick={cancel} className="icon-btn -mr-2 max-lg:min-h-11 max-lg:min-w-11" aria-label="Close">
                <X size={18} aria-hidden />
              </button>
            </div>

            {showOffer && offer && (
              <div
                role="group"
                aria-label="Unsaved draft"
                className="mb-4 rounded-lg border border-(--color-border-strong) bg-(--color-surface2) px-3 py-2.5"
              >
                <p className="text-sm font-semibold">Continue your draft?</p>
                <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--color-muted)' }}>
                  {offer.title.trim() || 'Untitled quest'}
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    className="btn-primary min-h-11 px-3 text-sm"
                    onClick={() => {
                      applyForm(offer);
                      setOffer(null);
                      titleRef.current?.focus();
                    }}
                  >
                    Continue
                  </button>
                  <button
                    type="button"
                    className="btn-quiet min-h-11 px-3 text-sm"
                    onClick={() => {
                      clearDraft();
                      setOffer(null);
                    }}
                  >
                    Start fresh
                  </button>
                </div>
              </div>
            )}

            {/* What kind of quest: first, so the fields below are only the ones that apply. */}
            <div className="mb-4">
              <div
                className="grid gap-1 rounded-lg bg-(--color-surface2) p-1"
                style={{ gridTemplateColumns: `repeat(${kinds.length}, minmax(0, 1fr))` }}
                role="radiogroup"
                aria-label="Kind of quest"
              >
                {KINDS.filter((k) => kinds.includes(k.id)).map((o) => {
                  const on = kind === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        setKind(o.id);
                        if (o.id === 'routine' && repeatDays.length === 0) setRepeatDays([new Date().getDay()]);
                      }}
                      className="flex min-h-11 flex-col items-center justify-center rounded-md px-1.5 py-1.5 text-center transition-colors"
                      style={{
                        background: on ? 'var(--color-primary)' : 'transparent',
                        color: on ? 'var(--color-on-primary)' : 'var(--color-text)',
                      }}
                    >
                      <span className="inline-flex items-center gap-1 text-sm font-bold">
                        <o.icon size={14} aria-hidden /> {o.label}
                      </span>
                      <span className="block text-[11px] leading-tight opacity-75">{o.sub}</span>
                    </button>
                  );
                })}
              </div>
              {kindNote && (
                <p className="mt-1.5 text-xs" style={{ color: 'var(--color-muted)' }}>
                  {kindNote}
                </p>
              )}
            </div>

            <Field label="What needs doing?">
              <input
                ref={titleRef}
                className="form-input"
                placeholder={kind === 'routine' ? 'e.g. Stretch, Water the plants' : kind === 'log' ? 'e.g. Piano practice, Reading' : 'What do you need to do?'}
                value={title}
                aria-invalid={problems.title ? true : undefined}
                aria-describedby={problems.title ? 'quest-title-missing' : undefined}
                onChange={(e) => setTitle(e.target.value)}
                autoFocus={FINE_POINTER}
                enterKeyHint="done"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && title.trim() && !saving) void save();
                }}
              />
              {problems.title && (
                <p id="quest-title-missing" role="alert" className="mt-1.5 text-[13px] font-semibold" style={{ color: 'var(--color-fire)' }}>
                  {problems.title}
                </p>
              )}
            </Field>

            {/* A to-do: by when */}
            {kind === 'todo' && <DeadlineField value={deadline} onChange={setDeadline} />}

            {/* A routine: how often, and around what time */}
            {kind === 'routine' && (
              <div className="mb-4">
                <Label>How often</Label>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-(--color-surface2) p-1" role="group" aria-label="How often">
                  {([
                    { id: 'daily', label: 'Every day' },
                    { id: 'weekly', label: 'Some weekdays' },
                    { id: 'interval', label: 'Every few days' },
                  ] as const).map((o) => {
                    const on = repeatKind === o.id;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setRepeatKind(o.id)}
                        className="min-h-9 rounded-md px-1.5 py-1.5 text-center text-[13px] font-bold transition-colors"
                        style={{
                          background: on ? 'var(--color-primary)' : 'transparent',
                          color: on ? 'var(--color-on-primary)' : 'var(--color-text)',
                        }}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
                {repeatKind === 'weekly' && (
                  <>
                    <div className="mt-2 grid grid-cols-7 gap-1" role="group" aria-label="On these days">
                      {WEEK.map((d) => {
                        const on = repeatDays.includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={on}
                            // At least one day stays picked: a weekly routine on no day is no routine.
                            onClick={() => setRepeatDays(on ? (repeatDays.length > 1 ? repeatDays.filter((x) => x !== d) : repeatDays) : [...repeatDays, d])}
                            className="btn-quiet h-9 min-h-0 px-0 text-xs"
                            style={chip(on)}
                          >
                            {DAY_LABELS[d]}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-2 flex items-center gap-2 text-sm" style={{ color: 'var(--color-muted)' }}>
                      <label htmlFor={repeatWeeksId}>
                        Every<span className="sr-only"> how many weeks</span>
                      </label>
                      <select
                        id={repeatWeeksId}
                        className="form-input h-9 w-auto min-w-0 py-0"
                        value={repeatWeeks}
                        onChange={(e) => setRepeatWeeks(Number(e.target.value))}
                      >
                        {[1, 2, 3, 4].map((n) => (
                          <option key={n} value={n}>
                            {n === 1 ? 'week' : `${n} weeks`}
                          </option>
                        ))}
                      </select>
                      {repeatWeeks > 1 && <span>counting this week</span>}
                    </div>
                  </>
                )}
                {repeatKind === 'interval' && (
                  <>
                    <div className="mt-2 flex items-center gap-2 text-sm" style={{ color: 'var(--color-muted)' }}>
                      <label htmlFor={repeatEveryId}>
                        Every<span className="sr-only"> how many days</span>
                      </label>
                      <input
                        id={repeatEveryId}
                        type="number"
                        inputMode="numeric"
                        min={2}
                        max={90}
                        className="form-input h-9 w-20 py-0"
                        value={repeatEvery}
                        aria-invalid={problems.repeatEvery ? true : undefined}
                        aria-describedby={errOf('repeatEvery')}
                        onChange={(e) => setRepeatEvery(e.target.value)}
                      />
                      <span>days, starting today</span>
                    </div>
                    {errorLine('repeatEvery')}
                  </>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm" style={{ color: 'var(--color-muted)' }}>
                  <label htmlFor={preferredId}>Around</label>
                  <select
                    id={preferredId}
                    className="form-input h-9 w-auto min-w-0 py-0"
                    value={preferredHour}
                    onChange={(e) => setPreferredHour(e.target.value)}
                  >
                    <option value="">any time</option>
                    {Array.from({ length: 24 }, (_, i) => (
                      <option key={i} value={i}>
                        {formatHour(i)}
                      </option>
                    ))}
                  </select>
                  <span>It shows under {WORDS.routines} on Today.</span>
                </div>
              </div>
            )}

            {/* Log hours: nothing to plan */}
            {kind === 'log' && (
              <p className="mb-4 text-sm" style={{ color: 'var(--color-muted)' }}>
                No estimate and no deadline: it is never planned or late. Write down the time as you put it in. It shows under
                Hour logs on the Quests page.
              </p>
            )}

            {/* How long: quick chips, then the exact number of hours (not for hour logs) */}
            {kind !== 'log' && (
              <div className="mb-4">
                {/* The chips are in minutes and hours, so the label names no unit (N4.11); the box says it is hours. */}
                <Label htmlFor={hoursId}>
                  {kind === 'routine' ? 'How long each time' : 'How long'}
                  <span className="sr-only">, in hours</span>
                </Label>
                <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="Quick lengths">
                  {HOUR_CHIPS.map((c) => {
                    const on = hours.trim() !== '' && Number(hours) === c.value;
                    return (
                      <button
                        key={c.label}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setHours(String(c.value))}
                        className="btn-quiet h-9 min-h-0 px-3 text-xs max-lg:min-h-11 max-lg:min-w-11"
                        style={chip(on)}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  id={hoursId}
                  type="number"
                  inputMode="decimal"
                  min={0.1}
                  max={100}
                  step={0.25}
                  className="form-input"
                  placeholder="Hours, e.g. 1.5 (30 minutes if left empty)"
                  value={hours}
                  aria-invalid={problems.hours ? true : undefined}
                  aria-describedby={errOf('hours')}
                  onChange={(e) => setHours(e.target.value)}
                />
                {errorLine('hours')}
              </div>
            )}

            {/* A to-do: whether it may be split, and how long a piece may be */}
            {kind === 'todo' && (
              <div className="mb-4 grid gap-2 sm:grid-cols-2">
                <label
                  className="flex cursor-pointer items-start gap-3 rounded-lg p-3"
                  style={{
                    background: 'var(--color-surface2)',
                    boxShadow: oneSitting ? 'inset 0 0 0 1.5px var(--color-primary)' : 'none',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={oneSitting}
                    onChange={(e) => setOneSitting(e.target.checked)}
                    className="mt-1 h-4 w-4 cursor-pointer"
                  />
                  <span className="flex-1">
                    <span className="block text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
                      Do it in one sitting
                    </span>
                    <span className="block text-xs" style={{ color: 'var(--color-muted)' }}>
                      Never split: planned as one block, on a day with room for all of it.
                    </span>
                  </span>
                </label>
                {!oneSitting && (
                  <div>
                    <Label htmlFor={maxChunkId}>Longest session (minutes)</Label>
                    <input
                      id={maxChunkId}
                      type="number"
                      inputMode="numeric"
                      min={5}
                      max={480}
                      step={5}
                      className="form-input"
                      placeholder={MAX_CHUNK_PLACEHOLDER}
                      value={maxChunk}
                      aria-invalid={problems.maxChunk ? true : undefined}
                      aria-describedby={errOf('maxChunk')}
                      onChange={(e) => setMaxChunk(e.target.value)}
                    />
                    {errorLine('maxChunk') ?? (
                      <p className="mt-1 text-xs" style={{ color: 'var(--color-muted)' }}>
                        {maxChunk.trim() === '' ? MAX_CHUNK_EMPTY_HINT : MAX_CHUNK_HINT}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Priority tier: hour logs are never prioritised */}
            {kind !== 'log' && (
            <div className="mb-4">
              <div className="mb-1.5 flex items-center gap-1.5">
                <Label>Priority</Label>
                <InfoTip>
                  <p className="font-semibold mb-1">Three tiers</p>
                  <p>
                    <b>High</b> = must-do today; boosts importance and urgency.
                  </p>
                  <p>
                    <b>Med</b> = default; algorithm decides based on deadline + impact.
                  </p>
                  <p>
                    <b>Low</b> = nice-to-have; dampened and dropped entirely in Crush mode.
                  </p>
                </InfoTip>
              </div>
              {/* Three choices are three buttons. (This was a drag slider whose labels ran off a phone screen.) */}
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-(--color-surface2) p-1" role="radiogroup" aria-label="Priority">
                {([
                  { id: 'LOW', label: 'Low', sub: 'If there is time' },
                  { id: 'MED', label: 'Normal', sub: 'Planner decides' },
                  { id: 'HIGH', label: 'High', sub: 'Must do' },
                ] as const).map((o) => {
                  const on = priorityTier === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setPriorityTier(o.id)}
                      className="rounded-md px-2 py-1.5 text-center transition-colors"
                      style={{
                        background: on ? 'var(--color-primary)' : 'transparent',
                        color: on ? 'var(--color-on-primary)' : 'var(--color-text)',
                      }}
                    >
                      <span className="block text-sm font-bold">{o.label}</span>
                      <span className="block text-[11px] opacity-75">{o.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            )}

            {/* More options: everything most quests never touch. Closed, its fields are not rendered (their state is kept). */}
            <div className="mb-4 flex flex-wrap items-center gap-x-3">
              <button
                type="button"
                onClick={() => setShowMore((v) => !v)}
                aria-expanded={showMore}
                aria-controls={moreId}
                className="min-h-9 text-xs font-semibold transition-colors"
                style={{ color: 'var(--color-muted)' }}
              >
                <span className="inline-flex items-center gap-1">{showMore ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />} More options</span>
              </button>
              {!showMore && moreSummary && (
                <span className="text-xs" style={{ color: 'var(--color-muted)' }}>{moreSummary}</span>
              )}
            </div>
            {showMore && (
              <div id={moreId}>

            {/* Quick-start templates — only on create */}
            {!editing && (
              <div className="mb-4">
                <Label>Or start from a template</Label>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Templates">
                  {TEMPLATES.map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() => {
                        const r = t.apply();
                        if (r.title !== undefined) setTitle(r.title);
                        if (r.hours !== undefined) setHours(r.hours);
                        if (r.load5 !== undefined) setLoad5(r.load5);
                        if (r.impact !== undefined) setImpact(r.impact);
                        if (r.category !== undefined) setCategory(r.category);
                        if (r.tediousness !== undefined) setTediousness(r.tediousness);
                        if (r.setupCost !== undefined) setSetupCost(r.setupCost);
                        setKind(r.isRecurring ? 'routine' : 'todo');
                        if (r.tags !== undefined) setTags(r.tags);
                        if (r.preferredHour !== undefined) setPreferredHour(r.preferredHour);
                      }}
                      className="btn-quiet h-8 min-h-0 px-2.5 text-xs"
                    >
                      <t.icon size={13} aria-hidden /> {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Part of: file this quest under another, as one of its steps. Only a to-do can be a step. */}
            {kind === 'todo' && (parents.length > 0 || parentId) && (
              <Field label="Part of">
                <select
                  className="form-input"
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  aria-label="Part of"
                >
                  <option value="">Nothing: a quest of its own</option>
                  {parents.map((p) => (
                    <option key={p.id} value={p.id}>
                      {/* A step is set in under its main quest. */}
                      {p.depth > 1 ? '    ' : ''}
                      {p.title}
                    </option>
                  ))}
                </select>
                {parentId && (
                  <p className="mt-1.5 text-xs" style={{ color: 'var(--color-muted)' }}>
                    It becomes a step of that quest and counts towards its total.
                  </p>
                )}
              </Field>
            )}

            {kind !== 'log' && (
            <div className="mt-4">
              <div className="mb-1.5 flex items-center gap-1.5">
                <Label>Mental load</Label>
                <InfoTip>
                  <p className="font-semibold mb-1">Cognitive demand</p>
                  <p>
                    How hard is it to <i>think through</i>? Hard math / writing = 5 (Brutal),
                    mindless filing = 1 (Easy).
                  </p>
                  <p className="mt-1.5 opacity-70">
                    Scheduler use: high-load quests get slotted into your peak-energy hours
                    (default 9–11am, 16–17), low-load to the post-lunch slump.
                  </p>
                </InfoTip>
              </div>
              <div className="flex gap-1.5" role="group" aria-label="Mental load">
                {[1, 2, 3, 4, 5].map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={load5 === v}
                    onClick={() => setLoad5(v)}
                    className={`flex-1 rounded-lg border px-1 py-2 text-center text-xs font-semibold transition ${
                      load5 === v
                        ? 'border-(--color-gold) bg-(--color-gold)/15 text-(--color-gold)'
                        : 'border-(--color-border) bg-white/4 text-(--color-muted) hover:border-(--color-gold)'
                    }`}
                  >
                    {v}
                    <br />
                    <span className="text-[11px]">{LOAD_LABELS[v]}</span>
                  </button>
                ))}
              </div>
            </div>
            )}

            {kind !== 'log' && (
              <div className="mb-4">
                <div className="mb-1.5 flex items-center gap-1.5">
                  <label htmlFor="quest-impact" className="text-[13px] font-semibold text-(--color-muted)">
                    Impact (1–10)
                  </label>
                  <InfoTip>
                    <p className="font-semibold mb-1">Outcome importance</p>
                    <p>
                      How much does <i>finishing this</i> matter? 10 = high-stakes (project
                      deliverable, exam). 1 = nice-to-have.
                    </p>
                    <p className="mt-1.5 opacity-70">
                      Scheduler use: amplifies urgency contribution so important quests beat
                      similar-deadline trivial ones.
                    </p>
                  </InfoTip>
                </div>
                <input
                  id="quest-impact"
                  type="number"
                  min={1}
                  max={10}
                  className="form-input"
                  value={impact}
                  onChange={(e) => setImpact(Math.max(1, Math.min(10, Math.round(Number(e.target.value)) || 5)))}
                />
              </div>
            )}

            {/* Category */}
            {kind !== 'log' && (
            <div className="mt-4">
              <div className="mb-1.5 flex items-center gap-1.5">
                <Label>Category</Label>
                <InfoTip>
                  <p className="font-semibold mb-1">Context-switch grouping</p>
                  <p>
                    The scheduler avoids jumping between categories
                    back-to-back (deep_work → comms → admin = penalty).
                  </p>
                  <p className="mt-1.5 opacity-70">
                    Tagging quests honestly here = fewer mental context switches.
                  </p>
                </InfoTip>
              </div>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Category">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    aria-pressed={category === c.value}
                    onClick={() => setCategory(c.value)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
                      category === c.value
                        ? 'border-(--color-primary) bg-(--color-primary)/15'
                        : 'border-(--color-border) bg-white/4 hover:border-(--color-primary)'
                    }`}
                  >
                    <p className="font-semibold" style={{ color: 'var(--color-text)' }}>
                      {c.label}
                    </p>
                    <p style={{ color: 'var(--color-muted)' }}>{c.desc}</p>
                  </button>
                ))}
              </div>
            </div>
            )}

            {/* Tags */}
            <div className="mt-4">
              <Label>Tags (filter on the Quests page)</Label>
              <div className="flex flex-wrap gap-1.5 items-center rounded-lg border px-2 py-1.5"
                style={{ borderColor: 'var(--color-border)', background: 'rgba(255,255,255,0.04)' }}>
                {tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold"
                    style={{
                      background: 'color-mix(in srgb, var(--color-primary) 18%, transparent)',
                      color: 'var(--color-primary)',
                    }}
                  >
                    {t}
                    <button
                      type="button"
                      onClick={() => setTags(tags.filter((x) => x !== t))}
                      className="opacity-60 hover:opacity-100"
                      aria-label={`Remove ${t}`}
                    >
                      <X size={11} aria-hidden />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ',') && tagDraft.trim()) {
                      e.preventDefault();
                      const v = tagDraft.trim();
                      if (!tags.includes(v)) setTags([...tags, v]);
                      setTagDraft('');
                    } else if (e.key === 'Backspace' && !tagDraft && tags.length > 0) {
                      setTags(tags.slice(0, -1));
                    }
                  }}
                  aria-label="Add a tag"
                  placeholder={tags.length === 0 ? 'add tag — enter or comma' : '+'}
                  className="flex-1 min-w-[80px] bg-transparent text-xs outline-none"
                  style={{ color: 'var(--color-text)' }}
                />
              </div>
            </div>

            {kind !== 'log' && (
            <>
            {/* Quick cheat-sheet so the four overlapping fields feel distinct */}
            <details
              className="mb-4 rounded-lg bg-(--color-surface2) p-3 text-xs"
            >
              <summary
                className="cursor-pointer font-semibold"
                style={{ color: 'var(--color-text)' }}
              >
                How are these fields different?
              </summary>
              <ul className="mt-2 space-y-1.5" style={{ color: 'var(--color-muted)' }}>
                <li>
                  <b style={{ color: 'var(--color-text)' }}>Mental load</b> — how hard is it
                  to <i>think through</i>? Drives <b>when</b> in the day this lands (peak energy
                  vs slump).
                </li>
                <li>
                  <b style={{ color: 'var(--color-text)' }}>Impact</b> — how much does the
                  <i> outcome</i> matter? Pushes high-impact quests up the priority list, even
                  when deadlines are far.
                </li>
                <li>
                  <b style={{ color: 'var(--color-text)' }}>Tediousness</b> — how <i>boring
                  / draining</i> is it? Prevents stacking two tedious quests back-to-back.
                </li>
                <li>
                  <b style={{ color: 'var(--color-text)' }}>Urgency multiplier</b> — manual
                  override on deadline pressure. Use only when something is{' '}
                  <i>more urgent than its deadline suggests</i>.
                </li>
              </ul>
            </details>

            {/* Advanced section */}
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
              className="mt-4 min-h-9 text-xs font-semibold transition-colors"
              style={{ color: 'var(--color-muted)' }}
            >
              <span className="inline-flex items-center gap-1">{showAdvanced ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />} Advanced scheduler hints</span>
            </button>

            <AnimatePresence>
              {showAdvanced && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="mt-3 space-y-3 rounded-lg p-3" style={{ background: 'rgba(255,255,255,0.03)' }}>
                    <div className="grid grid-cols-2 gap-3">
                      {/* A routine's hour is chosen above, beside how often it comes round. */}
                      {kind !== 'routine' && (
                      <div className="mb-4">
                        <div className="mb-1.5 flex items-center gap-1.5">
                          <Label>Preferred hour</Label>
                          <InfoTip>
                            <p className="font-semibold mb-1">Time-of-day fit</p>
                            <p>
                              Scheduler softly pulls this quest toward this hour
                              (gaussian, σ=2h). Use for "I do my best writing at 10am."
                            </p>
                          </InfoTip>
                        </div>
                        <select
                          aria-label="Preferred hour"
                          className="form-input"
                          value={preferredHour}
                          onChange={(e) => setPreferredHour(e.target.value)}
                        >
                          <option value="">No preference</option>
                          {Array.from({ length: 24 }, (_, i) => (
                            <option key={i} value={i}>
                              {formatHour(i)}
                            </option>
                          ))}
                        </select>
                      </div>
                      )}
                      <div className="mb-4">
                        <div className="mb-1.5 flex items-center gap-1.5">
                          <Label>Urgency multiplier</Label>
                          <InfoTip>
                            <p className="font-semibold mb-1">Manual urgency override</p>
                            <p>
                              Multiplies the deadline-driven urgency score. <b>1.0×</b> = let the
                              algorithm decide based on deadline + work remaining.
                            </p>
                            <p className="mt-1.5">
                              <b>≥1.5×</b> = also lifts the 1.5h block-size cap (allows marathon
                              focus). <b>&lt;1×</b> = "deadline says urgent but really it can wait."
                            </p>
                          </InfoTip>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0.5}
                            max={3}
                            step={0.1}
                            value={urgencyMult}
                            style={rangeFill(urgencyMult, 0.5, 3)}
                            aria-label="Urgency multiplier"
                            onChange={(e) => setUrgencyMult(Number(e.target.value))}
                            className="flex-1"
                          />
                          <span
                            className="text-xs font-mono font-bold w-10 text-right"
                            style={{ color: urgencyMult > 1 ? 'var(--color-fire)' : 'var(--color-text)' }}
                          >
                            {urgencyMult.toFixed(1)}×
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mb-4">
                      <div className="mb-1.5 flex items-center gap-1.5">
                        <Label>{`Tediousness — ${(tediousness * 100).toFixed(0)}%`}</Label>
                        <InfoTip>
                          <p className="font-semibold mb-1">Boringness, not difficulty</p>
                          <p>
                            <i>Different from mental load.</i> A tax form can be 0% mental load
                            but 90% tedious. Hard creative work can be 90% mental load but 10%
                            tedious.
                          </p>
                          <p className="mt-1.5 opacity-70">
                            Scheduler use: penalizes back-to-back tedious quests (adjacency
                            penalty, 3-block memory) so you don't burn out.
                          </p>
                        </InfoTip>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={tediousness}
                        style={rangeFill(tediousness, 0, 1)}
                        aria-label="Tediousness"
                        onChange={(e) => setTediousness(Number(e.target.value))}
                        className="w-full"
                      />
                      <p className="text-[12px] mt-0.5" style={{ color: 'var(--color-muted)' }}>
                        Higher = avoids stacking with other boring tasks.
                      </p>
                    </div>

                    <div className="mb-4">
                      <div className="mb-1.5 flex items-center gap-1.5">
                        <Label>{`Setup cost — ${(setupCost * 100).toFixed(0)}%`}</Label>
                        <InfoTip>
                          <p className="font-semibold mb-1">Warmup cost / hates interruption</p>
                          <p>
                            Coding a complex feature has high setup cost — losing context
                            hurts. Answering quick emails has near-zero setup cost.
                          </p>
                          <p className="mt-1.5 opacity-70">
                            <b>≥0.7</b> lifts the 1.5h block-size cap so the scheduler will
                            give this a long, uninterrupted run.
                          </p>
                        </InfoTip>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={setupCost}
                        style={rangeFill(setupCost, 0, 1)}
                        aria-label="Setup cost"
                        onChange={(e) => setSetupCost(Number(e.target.value))}
                        className="w-full"
                      />
                      <p className="text-[12px] mt-0.5" style={{ color: 'var(--color-muted)' }}>
                        Higher = task hates being interrupted; prefers long chunks (≥0.7 lifts the 1.5h soft cap).
                      </p>
                    </div>

                    {/* The longest session sits with "in one sitting" above; the shortest stays here. */}
                    {kind === 'todo' && (
                      <Field label="Shortest session (minutes)">
                        <input
                          id={minChunkId}
                          type="number"
                          inputMode="numeric"
                          min={5}
                          max={480}
                          className="form-input"
                          value={minChunk}
                          aria-invalid={problems.minChunk ? true : undefined}
                          aria-describedby={errOf('minChunk')}
                          onChange={(e) => setMinChunk(e.target.value)}
                        />
                        {errorLine('minChunk')}
                      </Field>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            </>
            )}
              </div>
            )}

            {/* Sticky, so Add is always in reach; the box's scroll-pb-20 keeps a field Tab lands on above it. */}
            <div className="sticky bottom-0 -mx-5 mt-5 flex flex-col gap-2 border-t border-(--color-border) bg-(--color-surface) px-5 py-3 sm:-mx-6 sm:px-6 edge:pb-[calc(0.75rem+var(--safe-bottom))]">
              {(saveError || firstProblem) && (
                // A failed save is announced; a field problem is already named beside its field.
                <p role={saveError ? 'alert' : undefined} aria-live="polite" className="text-[13px] font-semibold" style={{ color: 'var(--color-fire)' }}>
                  Not saved. {saveError ?? firstProblem}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={cancel} className="btn-quiet min-h-10">
                  Cancel
                </button>
                <button type="button" onClick={save} disabled={saving} className="btn-primary">
                  {saving ? 'Saving…' : editing ? 'Save changes' : 'Add quest'}
                </button>
              </div>
            </div>

          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Deadline as a few one-tap choices, and a time of day if it has one; the
 * month grid opens only when asked for. A day with no time means "by the end
 * of that day" (23:59).
 */
function DeadlineField({ value, onChange }: { value: Date | null; onChange: (d: Date | null) => void }) {
  const [calendar, setCalendar] = useState(false);
  const timeId = useId();
  const time = timeOfDeadline(value);
  /** The day, at the time already chosen (or the end of the day). */
  const onDay = (day: Date) => withTime(day, time);
  const inDays = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return onDay(d);
  };
  const same = (a: Date | null, b: Date) => !!a && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const choices = [
    { label: 'Today', date: inDays(0) },
    { label: 'Tomorrow', date: inDays(1) },
    { label: 'In 3 days', date: inDays(3) },
    { label: 'In a week', date: inDays(7) },
  ];
  const custom = value !== null && !choices.some((c) => same(value, c.date));

  return (
    <div className="mb-4">
      <Label>Deadline</Label>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => { onChange(null); setCalendar(false); }} aria-pressed={value === null} className="btn-quiet h-9 min-h-0 px-3 text-xs max-lg:min-h-11" style={chip(value === null)}>
          None
        </button>
        {choices.map((c) => (
          <button key={c.label} type="button" onClick={() => { onChange(c.date); setCalendar(false); }} aria-pressed={same(value, c.date)} className="btn-quiet h-9 min-h-0 px-3 text-xs max-lg:min-h-11" style={chip(same(value, c.date))}>
            {c.label}
          </button>
        ))}
        <button type="button" onClick={() => setCalendar((v) => !v)} aria-expanded={calendar} className="btn-quiet h-9 min-h-0 px-3 text-xs max-lg:min-h-11" style={chip(custom)}>
          <CalendarDays size={13} aria-hidden />
          {custom ? value!.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : 'Pick a date'}
        </button>
      </div>
      {calendar && (
        <div className="mt-2">
          <MiniCalendar value={value} onChange={(d) => onChange(d ? onDay(d) : null)} />
        </div>
      )}
      {value !== null && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm" style={{ color: 'var(--color-muted)' }}>
          <label htmlFor={timeId}>By</label>
          <input
            id={timeId}
            type="time"
            className="form-input h-9 w-auto min-w-0 py-0"
            value={time}
            onChange={(e) => onChange(withTime(value, e.target.value))}
          />
          {time ? (
            <button type="button" onClick={() => onChange(withTime(value, ''))} className="btn-quiet h-9 min-h-0 px-3 text-xs">
              End of day
            </button>
          ) : (
            <span>end of the day (set a time if it is earlier)</span>
          )}
        </div>
      )}
    </div>
  );
}

/** A label and its control, tied together so a screen reader names the control and a tap on the label focuses it. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const autoId = useId();
  // The first element child is the control; anything after it (an error line) rides along.
  const kids = Array.isArray(children) ? children : [children];
  const control = kids.find((k) => isValidElement(k)) as React.ReactElement<{ id?: string }> | undefined;
  const id = control ? (control.props.id ?? autoId) : undefined;
  return (
    <div className="mb-4">
      <Label htmlFor={id}>{label}</Label>
      {kids.map((k, i) => (k === control && control ? cloneElement(control, { id, key: 'control' }) : <span key={i} className="contents">{k}</span>))}
    </div>
  );
}

function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold text-(--color-muted)">
      {children}
    </label>
  );
}
