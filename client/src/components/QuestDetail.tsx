/**
 * QuestDetail — tap a quest card → opens this overlay.
 *
 * Shows: full metadata, the quest's steps, XP history, and shortcut buttons
 * (Edit → QuestModal, Complete, Delete).
 *
 * The steps are the same dropdown list a quest's row opens (SubQuestList):
 * three tiers, ticked, timed and added in place. Tapping a step's name shows
 * that step in this same sheet (with Back to its quest), where it can be
 * started, completed, edited (an editor opens over the sheet) or deleted.
 *
 * "Add a first step" (in the steps list) is the main way to add steps. With an
 * AI connected, a small "Break down with AI" link asks it for steps and files
 * the ones you keep; with none, nothing about AI shows here.
 *
 * The facts line says what the member chose in words ("High priority · Load:
 * medium", questWords.ts), never the planner's score.
 *
 * "Not today" puts the quest off until tomorrow; its toast has Undo, and a
 * quest already put off shows "Bring back" instead. The store re-plans after
 * either (planInputsChanged).
 *
 * Round 4:
 *   - Under the title, its time: "14m focused · 3h 46m left" once time is
 *     logged on it or its steps (S4.7), and when the plan holds it ("Planned
 *     Sun 11:00 AM", "No time planned"; W4.6). Not planned today, it offers
 *     "Do it today" in place of "Not today" (useScheduleStore doToday,
 *     round 4 contract 6), with the store's message in a toast.
 *   - A finished quest says so ("Finished today 12:06 PM · 2h 30m focused")
 *     and offers "Not done" (reopenQuest) instead of Start, Complete and the
 *     new-step field (S4.4).
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ApiRequestError, aiApi, aiFeatures, api, errorText, type Quest, type QuestNode, type QuestRollup, type XPEventDTO } from '../lib/api';
import { isPutOff } from '../lib/questState';
import { planInputsChanged } from '../lib/planEvents';
import { isConsentDeclined } from '../lib/aiConsent';
import { useQuestStore } from '../store/useQuestStore';
import { useTimerStore } from '../store/useTimerStore';
import { useScheduleStore } from '../store/useScheduleStore';
import { backDay, questFacts } from './questWords';
import { sfxStart } from '../lib/sfx';
import { useCompleteQuest } from '../lib/useCompleteQuest';
import { useToastStore } from './toastStore';
import { formatDeadline, formatDeadlineExact } from '../lib/formatters';
import { CATEGORY_LABEL } from '../lib/names';
import { finishedLine, minutesLine, plannedWhen, treeIds, treeLogged, withStepMinutes, workLeft } from './questTime';
import { reopenQuest } from './reopenQuest';
import { SubQuestList } from './SubQuestList';
import { findStep, stepAsQuest } from './stepTree';
import { QuestModal } from './QuestModal';
import { sheetHistory } from './sheetHistory';
import { useDialog } from '../lib/useDialog';
import { LeftOff } from '../coach/PickUpNote';
import { useCoachStore } from '../store/useCoachStore';
import { ArrowLeft, CalendarCheck, Bookmark, CalendarClock, Check, DoorOpen, Pencil, Play, RotateCcw, Timer, Trash2, TriangleAlert, Undo2, WandSparkles, X } from 'lucide-react';

interface Props {
  open: boolean;
  quest: Quest | null;
  onClose: () => void;
  onEdit: () => void;
  /**
   * The page's own completion, so the sound, streak, trophies and level-up
   * play exactly as they do from the row. Without it the sheet completes
   * quietly with an XP toast.
   */
  onComplete?: (id: string) => Promise<unknown> | void;
  /** Open on one of the quest's steps (from a step's row in a list); Back leads to the quest. */
  step?: Quest | null;
}


export function QuestDetail({ open, quest: parentQuest, onClose, onEdit, onComplete, step: initialStep = null }: Props) {
  const { removeWithUndo, notToday, bringBack, load: loadQuests } = useQuestStore();
  const complete = useCompleteQuest();
  const titleId = useId();
  const boxRef = useDialog(open && !!parentQuest, onClose);
  // Back closes the sheet, and the page behind stays put; closing it any other way
  // takes its history entry back off (decision 6, as the editor does: sheetHistory.ts).
  const sheetId = useId();
  const closeOnBack = useRef(onClose);
  useEffect(() => {
    closeOnBack.current = onClose;
  });
  const shown = open && !!parentQuest;
  useEffect(() => {
    if (!shown) return;
    return sheetHistory()?.open(sheetId, () => closeOnBack.current());
  }, [shown, sheetId]);
  const pushToast = useToastStore((s) => s.push);
  const startTimer = useTimerStore((s) => s.start);
  const showTimer = useTimerStore((s) => s.show);
  const openStuck = useCoachStore((s) => s.openStuck);
  const openNote = useCoachStore((s) => s.openNote);
  const timerRunning = useTimerStore((s) => !!s.active);
  // The plan's days and which are off (round3 contract 2), for "back Monday".
  const planDays = useScheduleStore((s) => s.days);
  // When the plan holds this quest (W4.6). Nothing is said until the plan has loaded.
  const schedule = useScheduleStore((s) => s.schedule);
  const planLoaded = useScheduleStore((s) => s.loaded);

  const [xpEvents, setXpEvents] = useState<XPEventDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingSub, setSavingSub] = useState(false);
  /** Bumped when steps are added from here, so the list reads them. */
  const [stepsKey, setStepsKey] = useState(0);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuggestions, setAiSuggestions] = useState<
    Array<{ title: string; estimatedMinutes: number; rationale: string; keep: boolean }>
  >([]);
  /** Null until known; true when an AI is connected, the only time the AI break-down shows. */
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  /** Steps opened from this sheet, deepest last; the sheet shows the last one. */
  const [trail, setTrail] = useState<Quest[]>([]);
  /** The step being edited in the editor over this sheet. */
  const [editingStep, setEditingStep] = useState<Quest | null>(null);
  /** What the steps list last read: its ids and minutes, for the time and planned lines. */
  const [stepInfo, setStepInfo] = useState<{ questId: string; ids: string[]; loggedAll: number; loggedOpen: number; doneMin: number } | null>(null);
  const [reopening, setReopening] = useState(false);
  const [movingToday, setMovingToday] = useState(false);
  const onTree = useCallback((questId: string, tree: QuestNode[], rollup: QuestRollup | undefined) => {
    const logged = treeLogged(tree);
    setStepInfo({ questId, ids: treeIds(tree), loggedAll: logged.all, loggedOpen: logged.open, doneMin: rollup?.doneMinutes ?? 0 });
  }, []);

  // A new quest (or a step picked from a list) starts the sheet afresh.
  const sheetKey = open && parentQuest ? `${parentQuest.id}:${initialStep?.id ?? ''}` : null;
  const [prevSheetKey, setPrevSheetKey] = useState<string | null>(null);
  if (prevSheetKey !== sheetKey) {
    setPrevSheetKey(sheetKey);
    setTrail(sheetKey && initialStep ? [initialStep] : []);
    setAiSuggestions([]);
    setAiError(null);
  }
  const quest: Quest | null = trail.length > 0 ? trail[trail.length - 1]! : parentQuest;
  const isStep = trail.length > 0;
  const backTo = trail.length > 1 ? trail[trail.length - 2]! : parentQuest;
  const steps = stepInfo && quest && stepInfo.questId === quest.id ? stepInfo : null;
  // The quest's own blocks and its steps' blocks.
  const planned = useMemo(
    () => (quest ? plannedWhen(schedule, new Set([quest.id, ...(steps?.ids ?? [])])) : null),
    [schedule, quest, steps],
  );

  // Load the XP history on open; the steps load themselves. "Loading…" is set
  // while rendering, keyed on which quest is open, so a reopen shows it again.
  const openId = open && quest ? quest.id : null;
  const [prevOpenId, setPrevOpenId] = useState<string | null>(null);
  if (prevOpenId !== openId) {
    setPrevOpenId(openId);
    if (openId) setLoading(true);
  }

  // Whether an AI is connected, read each time the sheet opens (it may have changed since).
  useEffect(() => {
    if (!open) return;
    let live = true;
    aiApi
      .get()
      .then((s) => live && setAiReady(s.inUse != null))
      .catch(() => live && setAiReady(null));
    return () => {
      live = false;
    };
  }, [open]);
  // The planned line needs the plan: read it (a read, never a new plan) when no page has yet.
  useEffect(() => {
    if (!open) return;
    const s = useScheduleStore.getState();
    if (!s.loaded && !s.loading) void s.fetch();
  }, [open]);
  useEffect(() => {
    if (!openId) return;
    api.quests
      .xpEvents(openId)
      .then(setXpEvents)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [openId]);

  if (!quest || !parentQuest) return null;

  /** Reads a step shown here again from its quest's tree, after it was edited or its steps changed. */
  const refreshTrail = async () => {
    if (trail.length === 0) return;
    try {
      const { subQuests } = await api.quests.subquests(parentQuest.id);
      setTrail((prev) => prev.flatMap((t) => {
        const node = findStep(subQuests, t.id);
        return node ? [stepAsQuest(node)] : [];
      }));
    } catch {
      // Keep what is showing; the next open reads it again.
    }
  };

  const stepsChanged = () => {
    // Counts on the quest lists, and what the steps have earned.
    void loadQuests();
    void refreshTrail();
    api.quests.xpEvents(quest.id).then(setXpEvents).catch(() => {});
  };

  const openStep = (s: Quest) => setTrail((prev) => [...prev, s]);
  const goBack = () => setTrail((prev) => prev.slice(0, -1));

  const askAi = async () => {
    if (!quest || aiBusy) return;
    setAiBusy(true);
    setAiError(null);
    setAiSuggestions([]);
    try {
      // Asks first, the first time for this AI (lib/aiConsent.ts).
      const { suggestions } = await aiFeatures.breakDown(quest.id);
      setAiSuggestions(suggestions.map((s) => ({ ...s, keep: true })));
    } catch (e) {
      // Not now: nothing was sent, and nothing needs saying.
      if (isConsentDeclined(e)) return;
      if (e instanceof ApiRequestError && e.code === 'AI_NOT_CONFIGURED') {
        // The button turns into the link that connects one.
        setAiReady(false);
      } else {
        setAiError(`${errorText(e)} No steps were added.`);
      }
    } finally {
      setAiBusy(false);
    }
  };

  const acceptAiSuggestions = async () => {
    if (!quest) return;
    const accepted = aiSuggestions.filter((s) => s.keep);
    if (accepted.length === 0) {
      setAiSuggestions([]);
      return;
    }
    setSavingSub(true);
    try {
      const created = await Promise.all(
        accepted.map((s) =>
          api.quests.create({
            title: s.title,
            estimatedMinutes: s.estimatedMinutes,
            mentalLoad: quest.mentalLoad,
            impact: quest.impact,
            parentQuestId: quest.id,
            category: quest.category ?? undefined,
            tags: quest.tags ?? [],
          }),
        ),
      );
      setAiSuggestions([]);
      setStepsKey((k) => k + 1);
      void loadQuests();
      planInputsChanged('steps');
      pushToast({
        icon: WandSparkles,
        title: `${created.length} ${created.length === 1 ? 'step' : 'steps'} added`,
        sub: `Under ${quest.title}`,
        variant: 'xp',
      });
    } catch (e) {
      // Some may have been made before one failed: show what is there now.
      setStepsKey((k) => k + 1);
      pushToast({ icon: TriangleAlert, title: "Couldn't add all the steps", sub: errorText(e), variant: 'error' });
    } finally {
      setSavingSub(false);
    }
  };

  const handleDeleteParent = () => {
    if (isStep) {
      // A step: off its quest's list, back to the quest it belongs to.
      removeWithUndo(quest.id, { onUndo: () => setStepsKey((k) => k + 1) });
      goBack();
      setStepsKey((k) => k + 1);
      return;
    }
    removeWithUndo(quest.id);
    onClose();
  };

  const handleBringBack = async (id: string, title: string) => {
    try {
      await bringBack(id);
      pushToast({ icon: Undo2, title: 'Back for today', sub: `${title} is on today's list again`, variant: 'xp' });
    } catch (e) {
      pushToast({ icon: TriangleAlert, title: "Couldn't bring it back", sub: errorText(e), variant: 'error' });
    }
  };

  // Held until the member's tomorrow; the store re-plans without it.
  const handleNotToday = async () => {
    const { id, title } = quest;
    try {
      await notToday(id);
      pushToast({
        icon: CalendarClock,
        title: 'Not today',
        sub: `${title} is back ${backDay(planDays)}`,
        variant: 'xp',
        action: { label: 'Undo', run: () => void handleBringBack(id, title) },
      });
      onClose();
    } catch (e) {
      pushToast({ icon: TriangleAlert, title: "Couldn't put it off", sub: errorText(e), variant: 'error' });
    }
  };

  // A finished quest (or step) back on the list; the sheet stays open on it, now open (S4.4).
  const handleNotDone = async () => {
    if (reopening) return;
    setReopening(true);
    try {
      const ok = await reopenQuest(quest.id, quest.title);
      if (ok && isStep) {
        setStepsKey((k) => k + 1);
        await refreshTrail();
      }
    } finally {
      setReopening(false);
    }
  };

  // First in what is left of today (W4.6): the plan store moves its first block ahead.
  const handleDoToday = async () => {
    if (movingToday) return;
    setMovingToday(true);
    try {
      // The store finds the quest's first block ahead, its steps' included (contract 6).
      const r = await useScheduleStore.getState().doToday(quest.id);
      pushToast({
        icon: r.ok ? CalendarCheck : TriangleAlert,
        title: r.ok ? 'On today’s plan' : "Couldn't fit it today",
        sub: r.message,
        variant: r.ok ? 'xp' : 'error',
      });
    } catch (e) {
      pushToast({ icon: TriangleAlert, title: "Couldn't move it to today", sub: errorText(e), variant: 'error' });
    } finally {
      setMovingToday(false);
    }
  };

  const handleComplete = async () => {
    try {
      if (isStep) {
        // The same completion path as a quest (XP, Undo); then back to the quest.
        await complete(quest.id, { sub: 'Step complete' });
        goBack();
        setStepsKey((k) => k + 1);
        void loadQuests();
        return;
      }
      if (onComplete) {
        onClose();
        await onComplete(quest.id);
        return;
      }
      await complete(quest.id);
      onClose();
    } catch {
      // useCompleteQuest (here, or behind the page's onComplete) has already said why.
    }
  };

  // What is left of the quest, in one sitting: at least 5, at most its chunk size. An hour log has no estimate: 25.
  const startDurationMin = () => {
    if (quest.estimatedMinutes === 0) return 25;
    const left = (quest.rolledUpMinutes ?? quest.estimatedMinutes) - (quest.actualMinutes ?? 0);
    return Math.min(quest.maxChunkMin ?? 50, Math.max(5, left));
  };

  const handleStart = () => {
    if (timerRunning) {
      showTimer();
    } else {
      sfxStart();
      startTimer({ questId: quest.id, questTitle: quest.title, durationMin: startDurationMin(), daily: quest.isRecurring });
    }
    onClose();
  };

  const totalXP = xpEvents.reduce((s, e) => s + e.amount, 0);

  const now = new Date();
  const finished = quest.status === 'COMPLETE';
  const hourLog = quest.estimatedMinutes === 0;
  // Its length, less what is finished and logged (S4.7).
  const plannedMin = quest.rolledUpMinutes ?? quest.estimatedMinutes;
  const ownLogged = quest.actualMinutes ?? 0;
  const timeLine = finished
    ? null
    : minutesLine({
        planned: plannedMin,
        focused: ownLogged + (steps?.loggedAll ?? 0),
        left: workLeft({ planned: plannedMin, doneMin: steps?.doneMin ?? 0, loggedOpen: ownLogged + (steps?.loggedOpen ?? 0) }),
      });
  // "Planned …" once the plan has loaded; hour logs have nothing to plan.
  const plannedLine = !finished && !hourLog && planLoaded && planned ? planned.text : null;
  // Open, a main quest, and nothing of it ahead today: Do it today in place of Not today (W4.6).
  const offerToday =
    !finished && !hourLog && !isStep && !quest.isRecurring && !isPutOff(quest) && planLoaded && !!planned && (planned.kind === 'later' || planned.kind === 'none');
  const deadlineLine = !quest.deadline
    ? 'No deadline'
    : new Date(quest.deadline) < now
      ? `Was due ${formatDeadlineExact(quest.deadline, now)} (${formatDeadline(quest.deadline, now)})`
      : `Due ${formatDeadlineExact(quest.deadline, now)}`;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-5"
        >
          <motion.div
            ref={boxRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border p-5 max-h-[90vh] overflow-y-auto outline-none edge:max-h-[min(90vh,calc(100dvh-var(--safe-top)-0.75rem))] edge:pb-[calc(1.25rem+var(--safe-bottom))]"
            style={{
              background: 'var(--color-surface2)',
              borderColor: 'var(--color-border)',
            }}
          >
            {/* A step shows where it belongs, and the way back to it. */}
            {isStep && backTo && (
              <button type="button" onClick={goBack} className="btn-quiet mb-3 h-8 min-h-0 max-w-full px-2.5 text-xs">
                <ArrowLeft size={14} aria-hidden />
                <span className="truncate normal-case tracking-normal">Back to {backTo.title}</span>
              </button>
            )}

            {/* Header */}
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex-1 min-w-0">
                <h2
                  id={titleId}
                  className="text-lg leading-snug"
                  // A quest's title is the member's own words, never signage. The
                  // heading rule in index.css is unlayered, so utilities cannot
                  // undo its capitals and display face; inline styles can.
                  style={{
                    color: 'var(--color-text)',
                    fontFamily: 'var(--font-sans)',
                    fontWeight: 600,
                    textTransform: 'none',
                    letterSpacing: 'normal',
                    lineHeight: 1.3,
                  }}
                >
                  {quest.title}
                </h2>
                {finished ? (
                  <p className="tnum text-xs mt-1 font-semibold" style={{ color: 'var(--color-green)' }}>
                    {isStep && 'Step · '}
                    {/* Its own minutes and its steps', as the steps list under it says (decision 4). */}
                    {finishedLine(withStepMinutes(quest, steps?.loggedAll), now)}
                  </p>
                ) : (
                  <p className="tnum text-xs mt-1" style={{ color: 'var(--color-muted)' }}>
                    {isStep && 'Step · '}
                    {isPutOff(quest) && `Back ${backDay(planDays)} · `}
                    {timeLine}
                    {` · ${deadlineLine}`}
                    {quest.category && ` · ${(CATEGORY_LABEL as Record<string, string>)[quest.category] ?? quest.category}`}
                  </p>
                )}
                {plannedLine && (
                  <p
                    className="tnum mt-1 inline-flex items-center gap-1 text-xs font-medium"
                    style={{ color: planned?.kind === 'none' ? 'var(--color-gold)' : 'var(--color-muted)' }}
                  >
                    <CalendarClock size={12} aria-hidden /> {plannedLine}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="icon-btn -mr-2 -mt-1"
                aria-label="Close"
              >
                <X size={18} aria-hidden />
              </button>
            </div>

            {/* What the member chose, in words; the planner's own numbers stay out of the way. */}
            <p className="mb-4 text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
              {questFacts(quest)}
              {totalXP > 0 && <span className="font-normal" style={{ color: 'var(--color-muted)' }}>{` · ${totalXP} XP earned`}</span>}
            </p>

            {!finished && !!quest.actualMinutes && <LeftOff questId={quest.id} className="-mt-2 mb-4" />}

            {/* Tags */}
            {quest.tags && quest.tags.length > 0 && (
              <div className="mb-4 flex flex-wrap gap-1.5">
                {quest.tags.map((t) => (
                  <span
                    key={t}
                    className="text-xs rounded-md px-2 py-0.5 font-semibold"
                    style={{ background: 'color-mix(in srgb, var(--color-primary) 15%, transparent)', color: 'var(--color-primary)' }}
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}

            {/* Sub-quests; a finished quest that never had steps leaves the section out. */}
            <section className="mb-5" hidden={finished && !!steps && steps.ids.length === 0}>
              <div className="flex items-center justify-between mb-2">
                <h3
                  className="text-xs uppercase font-bold tracking-wide"
                  style={{ color: 'var(--color-muted)' }}
                >
                  Steps
                </h3>
                {/* "Add a first step" below is the main control; the AI is a small extra, only when one is connected. */}
                {aiReady === true && (
                  <button
                    type="button"
                    onClick={askAi}
                    disabled={aiBusy}
                    className="inline-flex min-h-9 items-center gap-1.5 px-1 text-xs font-semibold underline-offset-2 hover:underline disabled:opacity-40"
                    style={{ color: 'var(--color-muted)' }}
                  >
                    <WandSparkles size={12} aria-hidden /> {aiBusy ? 'Asking…' : 'Break down with AI'}
                  </button>
                )}
              </div>

              {/* AI suggestions preview */}
              {aiSuggestions.length > 0 && (
                <div
                  className="mb-3 rounded-lg p-3"
                  style={{
                    background: 'color-mix(in srgb, var(--color-gold) 6%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--color-gold) 35%, transparent)',
                  }}
                >
                  <p
                    className="text-xs font-semibold mb-2"
                    style={{ color: 'var(--color-gold)' }}
                  >
                    <span className="inline-flex items-center gap-1.5"><WandSparkles size={12} aria-hidden /> AI suggestions — uncheck any you don't want, then accept:</span>
                  </p>
                  <div className="space-y-1.5">
                    {aiSuggestions.map((s, i) => (
                      <label
                        key={i}
                        className="flex items-start gap-2 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={s.keep}
                          onChange={(e) =>
                            setAiSuggestions((prev) =>
                              prev.map((p, j) =>
                                j === i ? { ...p, keep: e.target.checked } : p,
                              ),
                            )
                          }
                          className="mt-1 h-3.5 w-3.5"
                        />
                        <div className="flex-1 min-w-0">
                          <p
                            className="text-sm font-medium"
                            style={{
                              color: 'var(--color-text)',
                              opacity: s.keep ? 1 : 0.4,
                            }}
                          >
                            {s.title}{' '}
                            <span className="text-xs font-normal" style={{ color: 'var(--color-muted)' }}>
                              · {s.estimatedMinutes}m
                            </span>
                          </p>
                          {s.rationale && (
                            <p className="text-xs" style={{ color: 'var(--color-muted)' }}>
                              {s.rationale}
                            </p>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      onClick={() => setAiSuggestions([])}
                      className="text-xs px-3 py-1 rounded-md"
                      style={{ color: 'var(--color-muted)' }}
                    >
                      Discard
                    </button>
                    <button
                      onClick={acceptAiSuggestions}
                      disabled={savingSub || aiSuggestions.every((s) => !s.keep)}
                      className="text-xs rounded-md px-3 py-1 font-semibold text-(--color-on-primary) disabled:opacity-40"
                      style={{ background: 'var(--color-primary)' }}
                    >
                      Accept ({aiSuggestions.filter((s) => s.keep).length})
                    </button>
                  </div>
                </div>
              )}

              {aiError && (
                <div
                  className="mb-3 rounded-lg p-2 text-xs"
                  style={{
                    background: 'color-mix(in srgb, var(--color-fire) 8%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--color-fire) 35%, transparent)',
                    color: 'var(--color-fire)',
                  }}
                >
                  {aiError}
                </div>
              )}

              <SubQuestList
                quest={quest}
                reloadKey={stepsKey}
                onChanged={stepsChanged}
                onOpenStep={openStep}
                finished={finished}
                onTree={(tree, rollup) => onTree(quest.id, tree, rollup)}
              />
            </section>

            {/* XP history */}
            {xpEvents.length > 0 && (
              <section className="mb-5">
                <h3
                  className="text-xs uppercase font-bold tracking-wide mb-2"
                  style={{ color: 'var(--color-muted)' }}
                >
                  XP history
                </h3>
                <div className="space-y-1">
                  {xpEvents.slice(0, 5).map((e) => (
                    <div key={e.id} className="flex items-center justify-between text-xs">
                      <span style={{ color: 'var(--color-muted)' }}>
                        {new Date(e.createdAt).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {e.reason.replace('_', ' ')}
                      </span>
                      <span style={{ color: 'var(--color-gold)', fontWeight: 600 }}>
                        +{e.amount}
                      </span>
                    </div>
                  ))}
                  {xpEvents.length > 5 && (
                    <p className="text-[12px] pt-1" style={{ color: 'var(--color-muted)' }}>
                      …and {xpEvents.length - 5} more
                    </p>
                  )}
                </div>
              </section>
            )}

            {loading && (
              <p className="text-xs text-center mb-2" style={{ color: 'var(--color-muted)' }}>
                Loading…
              </p>
            )}

            {/*
              Footer: two rows on purpose. What to do with the quest now (Start,
              then Complete) comes first in the code and on screen, so Tab and a
              thumb both meet it first; what to do about it (Not today, Edit,
              Delete) sits under it, quieter. One accent-filled button: Start.
            */}
            <div className="flex flex-col gap-2 pt-3 border-t" style={{ borderColor: 'var(--color-border)' }}>
              <div className="flex flex-col gap-2 sm:flex-row">
                {finished ? (
                  // Finished: the one thing to do is take it back (S4.4).
                  <button type="button" onClick={() => void handleNotDone()} disabled={reopening} className="btn-quiet w-full sm:flex-1 disabled:opacity-50">
                    <RotateCcw size={15} aria-hidden /> Not done
                  </button>
                ) : (
                  <>
                    <button type="button" onClick={handleStart} className="btn-primary w-full sm:flex-1">
                      {timerRunning ? (
                        <><Timer size={15} aria-hidden /> Open timer</>
                      ) : (
                        <><Play size={15} aria-hidden /> Start</>
                      )}
                    </button>
                    <button type="button" onClick={handleComplete} className="btn-quiet w-full sm:flex-1">
                      <Check size={15} strokeWidth={2.5} aria-hidden style={{ color: 'var(--color-green)' }} /> Complete
                    </button>
                  </>
                )}
              </div>
              {!finished && !timerRunning && (
                <div className="flex flex-wrap items-center gap-x-4">
                  <button type="button" onClick={() => { onClose(); openStuck(quest); }} aria-haspopup="dialog" className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-(--color-muted) underline-offset-2 hover:underline">
                    <DoorOpen size={14} aria-hidden /> Can’t get started?
                  </button>
                  {!!quest.actualMinutes && (
                    <button type="button" onClick={() => { onClose(); openNote(quest); }} aria-haspopup="dialog" className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-(--color-muted) underline-offset-2 hover:underline">
                      <Bookmark size={14} aria-hidden /> Note for next time
                    </button>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {offerToday ? (
                  <button type="button" onClick={() => void handleDoToday()} disabled={movingToday} className="btn-quiet disabled:opacity-50">
                    <CalendarCheck size={15} aria-hidden /> Do it today
                  </button>
                ) : !quest.isRecurring && !isStep && !finished && (
                  isPutOff(quest) ? (
                    <button type="button" onClick={() => void handleBringBack(quest.id, quest.title)} className="btn-quiet">
                      <Undo2 size={15} aria-hidden /> Bring back
                    </button>
                  ) : (
                    <button type="button" onClick={handleNotToday} className="btn-quiet">
                      <CalendarClock size={15} aria-hidden /> Not today
                    </button>
                  )
                )}
                <button type="button" onClick={isStep ? () => setEditingStep(quest) : onEdit} className="btn-quiet">
                  <Pencil size={15} aria-hidden /> Edit
                </button>
                <button
                  type="button"
                  onClick={handleDeleteParent}
                  className="btn-quiet ml-auto bg-transparent px-2"
                  style={{ color: 'var(--color-fire)' }}
                >
                  <Trash2 size={15} aria-hidden /> Delete
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      {/* A step's editor opens over the sheet, so closing it comes back here. */}
      {editingStep && (
        <QuestModal
          key="step-editor"
          open
          editing={editingStep}
          onClose={() => {
            setEditingStep(null);
            setStepsKey((k) => k + 1);
            void refreshTrail();
          }}
        />
      )}
    </AnimatePresence>
  );
}
