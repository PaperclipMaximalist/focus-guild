/**
 * One quest, as a row in a list.
 *
 * A circle to tick, the title, and one quiet line of facts. It used to be a
 * bordered card with a coloured side bar, three coloured chips, a score ring
 * and two round buttons, so a list of ten quests was forty things shouting.
 * Now colour appears only where it says something: the ring of the circle
 * for quests that rank high, and the deadline when it is close.
 *
 * Put rows inside `<div className="panel rows">` so they share one surface
 * and are parted by hairlines.
 *
 * Tapping the row opens the detail sheet, which has Edit and Delete; the two
 * buttons here appear on hover, for a mouse.
 *
 * "Steps 1/3" in the line of facts is a dropdown, shown only when the quest
 * has steps: it opens them under the row, where they can be ticked, timed,
 * opened and added to (SubQuestList). The count is every step at every tier,
 * and the time is what those steps add up to. A quest with no steps gets its
 * first ones from its sheet.
 *
 * Priority shows as a word when it is high or low (normal says nothing), and
 * the mental load is labelled "Load", so neither is taken for the other.
 *
 * Round 4: the length reads "14m focused · 46m left" once time is logged on
 * the quest (S4.7). A "No time planned" chip shows when the plan says the
 * quest (or a step of it) does not fit and holds no time for it; it opens the
 * Plan (S4.6). The 22px circle is drawn inside a 44px button, so a thumb
 * finds it (X4.7).
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useScheduleStore } from '../store/useScheduleStore';
import { noTimePlanned, rowMinutesLine } from './questTime';
import { HIT } from './hitArea';
import { motion } from 'framer-motion';
import { type Quest } from '../lib/api';
import { formatDeadline } from '../lib/formatters';
import { questStatus, TONE_COLOR } from '../lib/departure';
import { SubQuestList } from './SubQuestList';
import { CalendarDays, CalendarX2, Check, ChevronDown, ChevronRight, Flame, Leaf, ListChecks, Pencil, Trash2 } from 'lucide-react';

interface Props {
  quest: Quest;
  /** May return a promise; if it rejects, the tick is taken back. */
  onComplete: () => void | Promise<unknown>;
  onEdit: () => void;
  onDelete: () => void;
  /** Optional: tap on the row opens the detail view. */
  onOpen?: () => void;
  /** Selection mode: the circle becomes a checkbox that picks the row instead of completing it. */
  selecting?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  /** Called when a step is added, ticked or deleted, so the list can refresh its counts. */
  onStepsChanged?: () => void;
  /** Opens one of the quest's steps in the quest sheet. Without it a step's name is not a button. */
  onOpenStep?: (step: Quest) => void;
}

// Map 0–10 priority score → visual tier
function priorityTier(score: number): 'critical' | 'high' | 'medium' | 'low' {
  if (score >= 6.5) return 'critical';
  if (score >= 4.5) return 'high';
  if (score >= 2.5) return 'medium';
  return 'low';
}

/** Only the top two tiers get a colour; the rest stay neutral so those two stand out. */
const RING: Record<ReturnType<typeof priorityTier>, string> = {
  critical: 'var(--color-fire)',
  high: 'var(--color-gold)',
  medium: 'var(--color-border-strong)',
  low: 'var(--color-border-strong)',
};

const LOAD_LABEL = ['', 'Easy', 'Easy', 'Mild', 'Mild', 'Medium', 'Medium', 'Hard', 'Hard', 'Brutal', 'Brutal'];

/**
 * Due within a day. Reads the clock when the row draws, the same moment
 * formatDeadline and questStatus read it, so the red and the words agree.
 */
function dueWithinADay(deadline: string | null | undefined): boolean {
  const msLeft = deadline ? new Date(deadline).getTime() - Date.now() : Infinity;
  return msLeft < 24 * 3600 * 1000;
}

export function QuestCard({
  quest,
  onComplete,
  onEdit,
  onDelete,
  onOpen,
  selecting,
  selected,
  onToggleSelect,
  onStepsChanged,
  onOpenStep,
}: Props) {
  // Ticked the moment it is tapped; the server catches up behind it.
  const [done, setDone] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const navigate = useNavigate();
  // The plan cannot fit it and holds nothing for it (S4.6).
  const unplanned = useScheduleStore(
    (s) =>
      s.feasibilityReport.issues.length > 0 &&
      noTimePlanned(quest.id, { schedule: s.schedule, issues: s.feasibilityReport.issues, quests: s.blockQuests }),
  );
  const stepTotal = quest.subQuestTotal ?? 0;
  const stepDone = quest.subQuestDone ?? 0;
  const tick = () => {
    if (done) return;
    setDone(true);
    Promise.resolve(onComplete()).catch(() => setDone(false));
  };
  const score = quest.priorityScore ?? 0;
  const status = questStatus(quest.deadline);
  const tier = priorityTier(score);

  const deadline = formatDeadline(quest.deadline);
  const hasDeadline = deadline && deadline !== 'no deadline';
  const urgent = dueWithinADay(quest.deadline);

  return (
    <motion.div
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
    >
    <div
      className="group flex items-start gap-3 px-3.5 py-3 transition-colors hover:bg-white/[0.025]"
      style={selected ? { background: 'color-mix(in srgb, var(--color-primary) 7%, transparent)' } : undefined}
    >
      {selecting ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={!!selected}
          aria-label={`Select ${quest.title}`}
          onClick={onToggleSelect}
          className={HIT}
        >
          <span
            className="grid h-[22px] w-[22px] place-items-center rounded-[5px] border-2 transition-colors"
            style={{
              borderColor: selected ? 'var(--color-primary)' : 'var(--color-border-strong)',
              background: selected ? 'var(--color-primary)' : 'transparent',
              color: 'var(--color-on-primary)',
            }}
          >
            {selected && <Check size={14} strokeWidth={3} aria-hidden />}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={tick}
          title="Complete"
          aria-label={`Complete ${quest.title}`}
          aria-pressed={done}
          className={`${HIT} cursor-pointer`}
        >
          <span
            className={`quest-check grid h-[22px] w-[22px] place-items-center rounded-full border-2 transition-colors ${done ? 'is-done' : ''}`}
            style={
              done
                ? { borderColor: 'var(--color-green)', background: 'var(--color-green)', color: 'var(--color-on-primary)' }
                : { borderColor: RING[tier], color: 'var(--color-green)' }
            }
          >
            <Check size={13} strokeWidth={3} className={done ? '' : 'opacity-0 transition-opacity'} aria-hidden />
          </span>
        </button>
      )}

      <div
        className="min-w-0 flex-1"
        onClick={selecting ? onToggleSelect : onOpen}
        style={{ cursor: selecting || onOpen ? 'pointer' : 'default' }}
      >
        {/* The title is the keyboard's way in: the whole area opens on a tap, the title on Enter. */}
        {onOpen && !selecting ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
            aria-haspopup="dialog"
            className="block w-full text-left text-[15px] font-semibold leading-snug transition-colors duration-200"
            style={done ? { color: 'var(--color-muted)', textDecoration: 'line-through' } : undefined}
          >
            {quest.title}
          </button>
        ) : (
          <div
            className="text-[15px] font-semibold leading-snug transition-colors duration-200"
            style={done ? { color: 'var(--color-muted)', textDecoration: 'line-through' } : undefined}
          >
            {quest.title}
          </div>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] text-(--color-muted)">
          {hasDeadline && (
            <span
              className="inline-flex items-center gap-1 font-medium"
              style={urgent ? { color: 'var(--color-fire)' } : undefined}
            >
              <CalendarDays size={12} aria-hidden /> {deadline}
            </span>
          )}
          <span className="tnum">
            {rowMinutesLine(quest)}
            {quest.oneSitting && ' in one go'}
          </span>
          {unplanned && !selecting && (
            <button
              type="button"
              onClick={(e) => {
                // The row behind it opens the sheet; this opens the Plan, where its banner says why.
                e.stopPropagation();
                navigate('/feed');
              }}
              aria-label={`No time planned for ${quest.title}. Open the Plan`}
              className="fact-btn inline-flex items-center gap-1 font-semibold"
              style={{ color: 'var(--color-gold)' }}
            >
              <CalendarX2 size={12} aria-hidden /> No time planned
            </button>
          )}
          {quest.priorityTier === 'HIGH' && (
            <span className="inline-flex items-center gap-1 font-medium text-(--color-text)">
              <Flame size={12} aria-hidden style={{ color: 'var(--color-fire)' }} /> High priority
            </span>
          )}
          {quest.priorityTier === 'LOW' && (
            <span className="inline-flex items-center gap-1">
              <Leaf size={12} aria-hidden /> Low priority
            </span>
          )}
          <span className="inline-flex items-center gap-1.5" title="Mental load: how hard it is to think through">
            <span className="inline-flex items-end gap-px" aria-hidden>
              {[1, 2, 3, 4, 5].map((n) => (
                <span
                  key={n}
                  className="w-[3px] rounded-[1px] bg-current"
                  style={{ height: 3 + n * 1.4, opacity: n <= Math.round(quest.mentalLoad / 2) ? 0.9 : 0.25 }}
                />
              ))}
            </span>
            <span>
              <span aria-hidden>Load: </span>
              <span className="sr-only">Mental load: </span>
              {LOAD_LABEL[quest.mentalLoad]}
            </span>
          </span>
          {!selecting && stepTotal > 0 && (
            <button
              type="button"
              onClick={(e) => {
                // The row behind it opens the detail sheet; this only opens the steps.
                e.stopPropagation();
                setStepsOpen((v) => !v);
              }}
              aria-expanded={stepsOpen}
              aria-label={`Steps, ${stepDone} of ${stepTotal} complete`}
              className="fact-btn inline-flex items-center gap-1 font-medium"
              style={stepsOpen ? { color: 'var(--color-text)' } : undefined}
            >
              <ListChecks size={12} aria-hidden />
              Steps{' '}
              <span className="tnum" style={stepDone === stepTotal ? { color: 'var(--color-green)' } : undefined}>
                {stepDone}/{stepTotal}
              </span>
              {stepsOpen ? <ChevronDown size={13} aria-hidden /> : <ChevronRight size={13} aria-hidden />}
            </button>
          )}
          {quest.tags?.map((t) => (
            <span key={t} className="opacity-80">
              #{t}
            </span>
          ))}
        </div>
      </div>

      {!selecting && (
        <div className="flex shrink-0 items-center gap-0.5">
          <span className="hidden gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 lg:flex">
            <button type="button" onClick={onEdit} title="Edit" aria-label={`Edit ${quest.title}`} className="icon-btn h-8 w-8">
              <Pencil size={14} aria-hidden />
            </button>
            <button type="button" onClick={onDelete} title="Delete" aria-label={`Delete ${quest.title}`} className="icon-btn h-8 w-8">
              <Trash2 size={14} aria-hidden />
            </button>
          </span>
          {/* The priority score lives in the detail sheet, where it has a name; a bare "3.0" here read as noise. */}
          <span className="status" style={{ color: TONE_COLOR[status.tone] }}>
            {status.label}
          </span>
        </div>
      )}
    </div>

    {stepsOpen && !selecting && stepTotal > 0 && (
      // Lined up under the title, so the steps read as belonging to it.
      <div className="animate-pop-in pb-3 pl-[3.125rem] pr-3.5">
        <SubQuestList quest={quest} onChanged={onStepsChanged} onOpenStep={onOpenStep} />
      </div>
    )}
    </motion.div>
  );
}
