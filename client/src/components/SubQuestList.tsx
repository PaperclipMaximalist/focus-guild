/**
 * The steps of a quest, as a dropdown.
 *
 * A quest opens to show its steps; a step that has steps of its own opens the
 * same way. Three tiers in all (main quest, step, sub-step: MAX_QUEST_DEPTH),
 * and every one of them counts towards the main quest's total.
 *
 * Used in two places with the same behaviour: under a quest's row in a list
 * (the chevron on the row opens it) and inside the quest's detail sheet.
 *
 * How it is meant to feel:
 *   - Closed by default, at every tier. A list of quests stays a list of
 *     quests; you open the one you are working on.
 *   - A step is a tick, its name, and under it its length (a picker), its
 *     deadline and a count if it has steps of its own. Its name opens it in
 *     the quest sheet (where it can be edited and started) when the list is
 *     given onOpenStep.
 *   - Adding a step is typing a line and pressing Enter, and the field stays
 *     put so three steps are three lines. The line is read like the main box
 *     (parseQuickAdd): "Essay plan 2h by fri" is a 2-hour step due Friday.
 *     With no length typed, the first steps share out what is left of the
 *     quest (stepLength.ts) instead of being 30 minutes each.
 *   - Ticking a step goes through the same path as a quest
 *     (useCompleteQuest), so it gets XP, sounds and Undo.
 *   - The bottom tier does not offer "add a step": the limit is never
 *     something you find by hitting an error.
 *   - Ticking a step that still has open steps under it closes those too, so
 *     it asks once, in place, by changing what the row says.
 *   - Minutes logged on open steps show ("14m focused · 46m left") and come
 *     off what is left, on each step and in the count line (S4.7).
 *   - A finished quest's list has no field for a new step (S4.4).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiRequestError, MAX_QUEST_DEPTH, api, errorText, type Quest, type QuestNode, type QuestRollup } from '../lib/api';
import { useQuestStore } from '../store/useQuestStore';
import { useToastStore } from './toastStore';
import { useArmed } from '../lib/useArmed';
import { useCompleteQuest } from '../lib/useCompleteQuest';
import { parseQuickAdd, questFields } from '../lib/quickAdd';
import { planInputsChanged } from '../lib/planEvents';
import { formatDeadline, formatMinutes } from '../lib/formatters';
import { lengthChoices, splitForNewStep } from './stepLength';
import { minutesLine, treeLogged, workLeft } from './questTime';
import { findStep, stepAsQuest } from './stepTree';
import { CalendarDays, Check, ChevronDown, ChevronRight, CornerDownRight, Plus, TriangleAlert, X } from 'lucide-react';

interface Props {
  /** The quest whose steps these are. */
  quest: Pick<Quest, 'id' | 'mentalLoad' | 'impact' | 'category' | 'tags' | 'estimatedMinutes'> &
    Partial<Pick<Quest, 'actualMinutes'>>;
  /** Called after anything changes, so a list showing counts can refresh. */
  onChanged?: () => void;
  /** Change it to make the list read the tree again (steps added from outside). */
  reloadKey?: number;
  /** Opens a step in the quest sheet. Without it a step's name only opens its own steps. */
  onOpenStep?: (step: Quest) => void;
  /** The quest is finished: no field for a new step (S4.4). */
  finished?: boolean;
  /** Told the tree each time it loads, so the sheet can count its steps' minutes and plan. */
  onTree?: (tree: QuestNode[], rollup: QuestRollup | undefined) => void;
}

/** How long a deleted step can still be brought back; matches the quest store's Undo. */
// Outlasts the Undo toast (TOAST_ACTION_MS), so an Undo tapped while it shows always works.
const UNDO_MS = 8500;

export function SubQuestList({ quest, onChanged, reloadKey = 0, onOpenStep, finished = false, onTree }: Props) {
  const { add: addQuest, update, removeWithUndo } = useQuestStore();
  const completeQuest = useCompleteQuest();
  const pushToast = useToastStore((s) => s.push);
  const { armed, fire } = useArmed();

  const [tree, setTree] = useState<QuestNode[] | null>(null);
  const [rollup, setRollup] = useState<QuestRollup | undefined>();
  const [failed, setFailed] = useState(false);
  /** Steps whose own steps are showing. */
  const [open, setOpen] = useState<Set<string>>(new Set());
  /** The step whose "add a sub-step" field is showing. */
  const [addingUnder, setAddingUnder] = useState<string | null>(null);
  /** Ticked or deleted a moment ago: shown that way before the server answers. */
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [gone, setGone] = useState<Set<string>>(new Set());
  // The latest onTree, read after a load without making the load depend on it.
  const onTreeRef = useRef(onTree);
  useEffect(() => {
    onTreeRef.current = onTree;
  }, [onTree]);

  const load = useCallback(
    () =>
      api.quests.subquests(quest.id).then(
        (fetched) => {
          setTree(fetched.subQuests);
          setRollup(fetched.rollup);
          setFailed(false);
          onTreeRef.current?.(fetched.subQuests, fetched.rollup);
        },
        () => setFailed(true),
      ),
    [quest.id],
  );

  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  // An Undo on a step's tick (or anything else taken back) reopens steps here.
  useEffect(() => {
    const again = () => void load();
    window.addEventListener('fg:quest-uncompleted', again);
    return () => window.removeEventListener('fg:quest-uncompleted', again);
  }, [load]);

  const changed = async () => {
    await load();
    onChanged?.();
  };

  const add = async (parentId: string, line: string) => {
    // The same one-line grammar as the main box: "Essay plan 2h by fri !high".
    const parsed = parseQuickAdd(line);
    if (!parsed.title) {
      pushToast({ icon: TriangleAlert, title: 'Give the step a name', sub: 'Type what the step is, then its length or deadline.', variant: 'error' });
      return;
    }
    // A step is never a routine of its own.
    const { isRecurring, ...typed } = questFields(parsed);
    void isRecurring;
    const parentNode = parentId === quest.id ? null : tree ? findStep(tree, parentId) : undefined;
    const parent = parentNode ?? quest;
    const siblings = parentNode ? parentNode.subQuests : tree ?? [];
    const split =
      parsed.estimatedMinutes !== undefined
        ? { minutes: parsed.estimatedMinutes, rebalance: [] }
        : splitForNewStep(
            { estimatedMinutes: parent.estimatedMinutes, actualMinutes: parent.actualMinutes },
            siblings.map((s) => ({ id: s.id, estimatedMinutes: s.estimatedMinutes, status: s.status })),
          );
    try {
      await addQuest({
        // A step is part of the same job: it starts with the quest's own settings.
        mentalLoad: quest.mentalLoad,
        impact: quest.impact,
        category: quest.category ?? undefined,
        ...typed,
        tags: [...new Set([...(quest.tags ?? []), ...parsed.tags])],
        estimatedMinutes: split.minutes,
        parentQuestId: parentId,
      });
      if (parentId !== quest.id) setOpen((prev) => new Set(prev).add(parentId));
      if (split.rebalance.length > 0) {
        // The steps so far shrink so that together they are still the quest's length.
        const results = await Promise.allSettled(
          split.rebalance.map((r) => api.quests.update(r.id, { estimatedMinutes: r.minutes })),
        );
        if (results.some((r) => r.status === 'rejected')) {
          pushToast({
            icon: TriangleAlert,
            title: 'Step added',
            sub: 'Some step lengths were not updated. Set them on each step.',
            variant: 'error',
          });
        }
        planInputsChanged('steps');
      }
      await changed();
    } catch (err) {
      const tooDeep = err instanceof ApiRequestError ? err.code === 'MAX_DEPTH' : String(err).includes('MAX_DEPTH');
      pushToast({
        icon: TriangleAlert,
        title: tooDeep ? `Steps stop at ${MAX_QUEST_DEPTH} tiers` : "Couldn't add the step",
        sub: tooDeep ? 'Add this one beside the last instead.' : `${errorText(err)} Nothing was added.`,
        variant: 'error',
      });
    }
  };

  const setLength = async (node: QuestNode, minutes: number) => {
    try {
      await update(node.id, { estimatedMinutes: minutes });
      planInputsChanged('steps');
      await changed();
    } catch (err) {
      pushToast({ icon: TriangleAlert, title: "Couldn't change the length", sub: errorText(err), variant: 'error' });
    }
  };

  const tick = (node: QuestNode) => {
    const openBelow = node.rollup.total - node.rollup.done;
    const run = async () => {
      setTicked((prev) => new Set(prev).add(node.id));
      try {
        // The one completion path: XP, streak, sounds and the Undo toast.
        await completeQuest(node.id, { sub: openBelow > 0 ? `Step complete, with ${openBelow} under it` : 'Step complete' });
        await changed();
      } catch {
        // useCompleteQuest has said why; the tick is taken back below.
      } finally {
        setTicked((prev) => {
          const next = new Set(prev);
          next.delete(node.id);
          return next;
        });
      }
    };
    // Open steps underneath would be closed with it: say so, and wait for a second tap.
    if (openBelow > 0) fire(`tick:${node.id}`, run);
    else void run();
  };

  const remove = (node: QuestNode) => {
    setGone((prev) => new Set(prev).add(node.id));
    removeWithUndo(node.id, {
      onUndo: () =>
        setGone((prev) => {
          const next = new Set(prev);
          next.delete(node.id);
          return next;
        }),
    });
    // The store deletes once the Undo has lapsed; read the totals again after that.
    setTimeout(() => void changed(), UNDO_MS + 800);
  };

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (failed) {
    return (
      <p className="py-2 text-[13px] text-(--color-muted)">
        The steps didn't load.{' '}
        <button type="button" onClick={() => void load()} className="font-semibold text-(--color-text) underline underline-offset-2">
          Try again
        </button>
      </p>
    );
  }

  if (!tree) {
    return (
      <div className="flex flex-col gap-2 py-1" aria-busy="true" aria-label="Loading steps">
        <div className="skeleton h-5 w-3/5" />
        <div className="skeleton h-5 w-2/5" />
      </div>
    );
  }

  const shown = tree.filter((n) => !gone.has(n.id));
  // Minutes logged on open steps (and on the quest itself) come off what is left (S4.7).
  const logged = treeLogged(shown);
  const ownLogged = quest.actualMinutes ?? 0;
  const left = workLeft({
    planned: rollup?.estimatedMinutes ?? 0,
    doneMin: rollup?.doneMinutes ?? 0,
    loggedOpen: ownLogged + logged.open,
  });
  const focused = ownLogged + logged.all;

  return (
    <div>
      {rollup && rollup.total > 0 && (
        <p className="mb-1.5 text-[12px] text-(--color-muted)">
          <span className="tnum font-semibold text-(--color-text)">
            {rollup.done}/{rollup.total}
          </span>{' '}
          steps complete
          {focused > 0 ? (
            <span className="tnum">{` · ${minutesLine({ planned: left, focused, left })}`}</span>
          ) : (
            left > 0 && (
              <>
                {' · '}
                <span className="tnum">{formatMinutes(left)}</span> left
              </>
            )
          )}
        </p>
      )}

      <ul className="flex flex-col">
        {shown.map((node) => (
          <Step
            key={node.id}
            node={node}
            open={open}
            gone={gone}
            ticked={ticked}
            armed={armed}
            addingUnder={addingUnder}
            onToggle={toggle}
            onTick={tick}
            onRemove={remove}
            onAdd={add}
            onSetAdding={setAddingUnder}
            onSetLength={setLength}
            onOpen={onOpenStep ? (n) => onOpenStep(stepAsQuest(n)) : undefined}
          />
        ))}
      </ul>

      {/* A finished quest takes no new steps: reopen it first (Not done). */}
      {finished ? (
        shown.length === 0 && <p className="py-1 text-[13px] text-(--color-muted)">No steps.</p>
      ) : (
        <AddStep
          placeholder={shown.length ? 'Add another step, e.g. Outline 1h by fri' : 'Add a first step, e.g. Outline 1h by fri'}
          onSubmit={(title) => add(quest.id, title)}
        />
      )}
    </div>
  );
}

interface StepProps {
  node: QuestNode;
  open: Set<string>;
  gone: Set<string>;
  ticked: Set<string>;
  armed: string | null;
  addingUnder: string | null;
  onToggle: (id: string) => void;
  onTick: (node: QuestNode) => void;
  onRemove: (node: QuestNode) => void;
  onAdd: (parentId: string, title: string) => Promise<void>;
  onSetAdding: (id: string | null) => void;
  onSetLength: (node: QuestNode, minutes: number) => Promise<void>;
  onOpen?: (node: QuestNode) => void;
}

function Step(props: StepProps) {
  const { node, open, gone, ticked, armed, addingUnder, onToggle, onTick, onRemove, onAdd, onSetAdding, onSetLength, onOpen } = props;
  const done = node.status === 'COMPLETE' || ticked.has(node.id);
  const kids = node.subQuests.filter((k) => !gone.has(k.id));
  const isOpen = open.has(node.id);
  const adding = addingUnder === node.id;
  const waiting = armed === `tick:${node.id}`;
  const openBelow = node.rollup.total - node.rollup.done;
  const canNest = node.rollup.canNest && !done;
  const deadline = node.deadline ? formatDeadline(node.deadline) : null;
  // formatDeadline words a passed deadline as "2d late".
  const late = !done && !!deadline && deadline.endsWith(' late');
  // An open step's logged minutes, and what is left of it (S4.7).
  const stepLogged = treeLogged([node]);
  const stepFocused = done ? 0 : stepLogged.all;
  const stepLeft = workLeft({
    planned: kids.length > 0 ? node.rollup.estimatedMinutes : node.estimatedMinutes,
    doneMin: kids.length > 0 ? node.rollup.doneMinutes : 0,
    loggedOpen: stepLogged.open,
  });

  return (
    <li>
      <div className="group/step flex min-h-9 items-start gap-2 py-1">
        <button
          type="button"
          onClick={() => !done && onTick(node)}
          disabled={done}
          aria-label={`Complete ${node.title}`}
          aria-pressed={done}
          className={`quest-check mt-[3px] grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-2 transition-colors ${done ? 'is-done' : ''}`}
          style={
            done
              ? { borderColor: 'var(--color-green)', background: 'var(--color-green)', color: 'var(--color-on-primary)' }
              : { borderColor: waiting ? 'var(--color-gold)' : 'var(--color-border-strong)', color: 'var(--color-green)' }
          }
        >
          <Check size={11} strokeWidth={3.5} className={done ? '' : 'opacity-0 transition-opacity'} aria-hidden />
        </button>

        <div className="min-w-0 flex-1">
          {/* The name opens the step in the sheet; without a sheet it opens the step's own steps. */}
          {onOpen ? (
            <button type="button" onClick={() => onOpen(node)} aria-haspopup="dialog" className="block w-full text-left">
              <StepTitle title={node.title} done={done} />
            </button>
          ) : kids.length > 0 ? (
            <button type="button" onClick={() => onToggle(node.id)} aria-expanded={isOpen} className="block w-full text-left">
              <StepTitle title={node.title} done={done} />
            </button>
          ) : (
            <StepTitle title={node.title} done={done} />
          )}

          <div className="tnum mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-(--color-muted)">
            {/* A step with steps of its own takes its length from them; a leaf's length is set here. */}
            {kids.length > 0 || done ? (
              <span>{formatMinutes(kids.length > 0 ? node.rollup.estimatedMinutes : node.estimatedMinutes)}</span>
            ) : (
              <select
                value={node.estimatedMinutes}
                onChange={(e) => void onSetLength(node, Number(e.target.value))}
                aria-label={`Length of ${node.title}`}
                title="How long this step takes"
                className="fact-btn tnum cursor-pointer appearance-none bg-transparent font-medium text-(--color-muted) outline-none focus-visible:outline-2"
              >
                {lengthChoices(node.estimatedMinutes).map((m) => (
                  <option key={m} value={m}>
                    {formatMinutes(m)}
                  </option>
                ))}
              </select>
            )}
            {stepFocused > 0 && (
              <span>{minutesLine({ planned: stepLeft, focused: stepFocused, left: stepLeft })}</span>
            )}
            {deadline && (
              <span className="inline-flex items-center gap-1" style={late ? { color: 'var(--color-fire)' } : undefined}>
                <CalendarDays size={11} aria-hidden /> {deadline}
              </span>
            )}
            {kids.length > 0 && (
              <button
                type="button"
                onClick={() => onToggle(node.id)}
                aria-expanded={isOpen}
                aria-label={`Steps of ${node.title}, ${node.rollup.done} of ${node.rollup.total} complete`}
                className="fact-btn inline-flex items-center gap-0.5 font-medium"
              >
                {node.rollup.done}/{node.rollup.total} steps
                {isOpen ? <ChevronDown size={13} aria-hidden /> : <ChevronRight size={13} aria-hidden />}
              </button>
            )}
          </div>
        </div>

        {waiting ? (
          <span className="shrink-0 text-[12px] font-semibold" style={{ color: 'var(--color-gold)' }}>
            Closes {openBelow} under it. Tap again
          </span>
        ) : (
          <span className="flex shrink-0 items-center opacity-0 transition-opacity group-hover/step:opacity-100 group-focus-within/step:opacity-100 [@media(hover:none)]:opacity-70">
            {canNest && (
              <button
                type="button"
                onClick={() => onSetAdding(adding ? null : node.id)}
                title="Add a step under this"
                aria-label={`Add a step under ${node.title}`}
                aria-expanded={adding}
                className="icon-btn h-7 w-7"
              >
                <Plus size={14} aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={() => onRemove(node)}
              title="Delete"
              aria-label={`Delete ${node.title}`}
              className="icon-btn h-7 w-7"
            >
              <X size={14} aria-hidden />
            </button>
          </span>
        )}
      </div>

      {(adding || (isOpen && kids.length > 0)) && (
        // One hairline down the side says "these belong to the step above".
        <div className="mb-1 ml-[8px] border-l border-(--color-border-strong) pl-[17px]">
          {isOpen && (
            <ul className="flex flex-col">
              {kids.map((kid) => (
                <Step {...props} key={kid.id} node={kid} />
              ))}
            </ul>
          )}
          {adding && (
            <AddStep
              autoFocus
              placeholder={`A step under "${node.title}"`}
              onSubmit={(title) => onAdd(node.id, title)}
              onCancel={() => onSetAdding(null)}
            />
          )}
        </div>
      )}
    </li>
  );
}

function StepTitle({ title, done }: { title: string; done: boolean }) {
  return (
    <span
      className="min-w-0 text-[14px] leading-snug [overflow-wrap:anywhere]"
      style={done ? { color: 'var(--color-muted)', textDecoration: 'line-through' } : undefined}
    >
      {title}
    </span>
  );
}

/** One line, Enter to add, and it stays open so the next step is the next line. */
function AddStep({
  placeholder,
  onSubmit,
  onCancel,
  autoFocus,
}: {
  placeholder: string;
  onSubmit: (title: string) => Promise<void>;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  const commit = async () => {
    const value = title.trim();
    if (!value || busy) return;
    setBusy(true);
    setTitle('');
    try {
      await onSubmit(value);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2 py-1">
      <CornerDownRight size={15} className="ml-px shrink-0 text-(--color-muted)" aria-hidden />
      <input
        type="text"
        value={title}
        // Only where a step's own "+" was just pressed: the keyboard is expected there.
        autoFocus={autoFocus}
        maxLength={280}
        enterKeyHint="done"
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void commit();
          }
          if (e.key === 'Escape' && onCancel) {
            e.stopPropagation();
            onCancel();
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-w-0 flex-1 border-b border-(--color-border-strong) bg-transparent py-1 text-[14px] outline-none placeholder:text-(--color-muted) focus:border-(--color-primary)"
      />
      {title.trim() && (
        <button type="button" onClick={() => void commit()} disabled={busy} className="btn-quiet h-7 min-h-0 px-2.5 text-xs">
          Add
        </button>
      )}
    </div>
  );
}
