/**
 * QuickAddBar — zero-friction natural-language quest capture.
 *
 *   "Write report 2h by fri #work !high" ⏎
 *
 * Lives at the top of Today. Parses as you type and shows chips for what
 * it recognized (length / deadline / priority / routine / hour log / tags),
 * so there's no mystery about what Enter will create, and names what it could
 * not read. The category guessed from the first word is a chip that can be
 * tapped to change. The created quest auto-slots into the schedule via
 * useQuestStore.add's insert hook; the notice says where it went, once the
 * re-plan has it (lib/addedWhere, W3.3).
 *
 * A meeting, call, class or shift typed with a time ("team meeting at 2pm 1h",
 * "lecture 10-11am") is a busy time, not a quest (W3.6): the preview says
 * "Busy 2:00 PM to 3:00 PM", Enter saves it through the busy store (which
 * tells the plan), and the notice offers Undo. One already over today is
 * saved as today and says so (W4.10).
 *
 * Round 4: the text lives in sessionStorage as it is typed (quickAddDraft,
 * W4.13), so a remount never loses it; the notice says only what is true
 * (lib/addedWhere: S4.6, W4.1); and on Today the floating + steps aside
 * while this box is in view, since it is the same action (X4.8, S4.11).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useQuestStore } from '../store/useQuestStore';
import { useToastStore } from './toastStore';
import { useBusyStore } from '../store/useBusyStore';
import { CATEGORY_CHIP, CATEGORY_ORDER, QUICK_EXAMPLES, clockFull, parseQuickAdd, questFields, type BusyParse, type Category } from '../lib/quickAdd';
import { busyNotice, quickAddNotice } from './quickAddNotice';
import { landing, placedNotice } from '../lib/addedWhere';
import { PAGES, WORDS } from '../lib/names';
import { clearQuickDraft, readQuickDraft, writeQuickDraft } from './quickAddDraft';
import { setFabHiddenBy } from './fabOwner';
import { isLate } from '../lib/questState';
import { sfxClick } from '../lib/sfx';
import { findDuplicate } from '../lib/duplicates';
import { formatDeadline } from '../lib/formatters';
import { CalendarClock, CornerDownLeft, Swords, TriangleAlert, Plus } from 'lucide-react';

/** A busy line for the help under the box: the one kind of line that is not a quest. */
const BUSY_EXAMPLE = 'meeting 2-3pm';
const CHIP_LOOK = { background: 'color-mix(in srgb, var(--color-primary) 14%, transparent)', color: 'var(--color-primary)' };

export function QuickAddBar() {
  const add = useQuestStore((s) => s.add);
  const removeQuest = useQuestStore((s) => s.remove);
  const quests = useQuestStore((s) => s.quests);
  const rounds = useQuestStore((s) => s.recurring);
  const pushToast = useToastStore((s) => s.push);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Kept as it is typed, so a box that remounts (the welcome box, W4.13) starts with it.
  const [text, setTextState] = useState(readQuickDraft);
  const setText = (v: string) => {
    setTextState(v);
    writeQuickDraft(v);
  };
  const box = useRef<HTMLDivElement>(null);
  const onToday = pathname === PAGES.today.path;

  // On Today, the + stays away while this box is in view: it is the same
  // action, and it covered the box's hint and the Energy check row (X4.8, S4.11).
  useEffect(() => {
    const el = box.current;
    if (!onToday || !el || typeof IntersectionObserver === 'undefined') return;
    const me = Symbol('quick-add');
    const watch = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1];
      if (e) setFabHiddenBy(me, e.isIntersecting);
    });
    watch.observe(el);
    return () => {
      watch.disconnect();
      setFabHiddenBy(me, false);
    };
  }, [onToday]);
  const [busy, setBusy] = useState(false);
  /** A category picked by tapping the chip; it outranks the guess until the box is cleared. */
  const [pickedCategory, setPickedCategory] = useState<Category | null>(null);

  const parsed = useMemo(() => parseQuickAdd(text, new Date(), { busy: true }), [text]);
  const busyTime = parsed.busy ?? null;
  const ready = parsed.title.length > 0 || !!busyTime;
  const category = pickedCategory ?? parsed.category;

  // Already on the list: an active quest, or failing that a routine. It never blocks adding.
  const dupQuest = useMemo(() => (busyTime ? undefined : findDuplicate(parsed.title, quests)), [busyTime, parsed.title, quests]);
  const dupRound = useMemo(() => (busyTime || dupQuest ? undefined : findDuplicate(parsed.title, rounds)), [busyTime, parsed.title, dupQuest, rounds]);
  const dup = dupQuest ?? dupRound;
  const dupNote = dup
    ? `Already on your list: “${dup.title}”${dupQuest ? (dupQuest.deadline ? ` · ${formatDeadline(dupQuest.deadline)}` : '') : ` · a ${WORDS.routine.toLowerCase()}`}`
    : null;

  /** Tap the category chip: the next category round. */
  const nextCategory = () => {
    const now = category ?? 'deep_work';
    setPickedCategory(CATEGORY_ORDER[(CATEGORY_ORDER.indexOf(now) + 1) % CATEGORY_ORDER.length]!);
  };

  /** Save a busy time, then say so with Undo. */
  const addBusy = async (b: BusyParse) => {
    const entry = await useBusyStore.getState().add(
      b.days ? { title: b.title, startMin: b.startMin, endMin: b.endMin, days: b.days } : { title: b.title, startMin: b.startMin, endMin: b.endMin, date: b.date! },
    );
    sfxClick();
    setText('');
    clearQuickDraft();
    setPickedCategory(null);
    pushToast({
      icon: CalendarClock,
      ...busyNotice(b),
      variant: 'xp',
      action: {
        label: 'Undo',
        run: () => {
          useBusyStore.getState().remove(entry.id).catch(() => {
            pushToast({ icon: TriangleAlert, title: 'Could not undo that', sub: 'The busy time is still there. Remove it on the Plan.', variant: 'error' });
          });
        },
      },
    });
  };

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    if (busyTime) {
      try {
        await addBusy(busyTime);
      } catch {
        pushToast({ icon: TriangleAlert, title: 'Could not add that busy time', sub: 'Your text is still in the box. Try again.', variant: 'error' });
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      const fields = { ...questFields(parsed), ...(pickedCategory ? { category: pickedCategory } : {}) };
      const created = await add(fields);
      sfxClick();
      const kind = parsed.openEnded ? 'log' : parsed.isRecurring ? 'routine' : 'todo';
      if (dup) {
        pushToast({
          icon: Swords,
          title: `Added again: ${parsed.title}`,
          sub: 'You already had one. Undo to take this one back.',
          variant: 'xp',
          action: {
            label: 'Undo',
            run: () => {
              removeQuest(created.id).catch(() => {
                pushToast({ icon: TriangleAlert, title: 'Could not undo that', sub: 'The quest is still on your list.', variant: 'error' });
              });
            },
          },
        });
      } else if (kind === 'todo' && !isLate(created)) {
        // Free the box at once; the notice follows when the plan has the quest.
        const title = parsed.title;
        const tier = created.priorityTier ?? fields.priorityTier ?? null;
        void landing(created.id).then(({ planned, issue, today }) => {
          const { openPlan, ...notice } = placedNotice({
            planned,
            title,
            priorityTier: tier,
            minutes: created.estimatedMinutes ?? fields.estimatedMinutes ?? null,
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
          // A deadline already behind it: say it is under Late, not "Added" with no place.
          title: quickAddNotice({ kind, created, planned: null }),
          sub: parsed.title,
          variant: 'xp',
        });
      }
      setText('');
      clearQuickDraft();
      setPickedCategory(null);
    } catch {
      pushToast({ icon: TriangleAlert, title: 'Could not add that quest', sub: 'Your text is still in the box. Try again.', variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const showPreview = text.trim() && (busyTime || parsed.chips.length > 0 || parsed.warnings.length > 0 || parsed.unread.length > 0 || dupNote);

  return (
    <div ref={box} className="mt-3 rounded-(--radius-card) border border-(--color-border-strong) bg-(--color-bg) py-2 pl-3.5 pr-2 transition-colors focus-within:border-(--color-primary)">
      <div className="flex items-center gap-2.5">
        <Plus size={18} className="shrink-0 text-(--color-muted)" aria-hidden />
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (!e.target.value.trim()) setPickedCategory(null);
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }}
          // Short enough to show whole in a phone's box (S3.14).
          placeholder={`e.g. ${QUICK_EXAMPLES[0]}`}
          aria-label="Jot down a quest"
          aria-describedby={text.trim() ? 'quick-add-preview' : 'quick-add-help'}
          className="h-9 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-(--color-muted)"
          style={{ color: 'var(--color-text)' }}
          enterKeyHint="done"
          // Read-only while saving, not disabled: a disabled field drops focus, and the next jot could not be typed straight away.
          readOnly={busy}
          aria-busy={busy}
        />
        <button
          onClick={() => void submit()}
          disabled={!ready || busy}
          type="button"
          className="btn-primary min-h-9 shrink-0 px-3 text-xs"
          style={!ready ? { visibility: 'hidden' } : undefined}
        >
          {busy ? 'Adding…' : <span className="inline-flex items-center gap-1">Add <CornerDownLeft size={12} aria-hidden /></span>}
        </button>
      </div>

      {!text.trim() && (
        <p id="quick-add-help" className="mt-1 pl-7 text-[11px]" style={{ color: 'var(--color-muted)' }}>
          Try: {[...QUICK_EXAMPLES.slice(1), BUSY_EXAMPLE].join(' · ')}
        </p>
      )}

      {/* Live parse preview */}
      <AnimatePresence>
        {showPreview && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            {busyTime ? (
              <div id="quick-add-preview" className="mt-2 flex flex-wrap items-center gap-1.5 pl-7">
                <span className="text-[11px]" style={{ color: 'var(--color-muted)' }}>
                  {busyTime.title}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold" style={CHIP_LOOK}>
                  <CalendarClock size={11} aria-hidden /> {WORDS.busy} {clockFull(busyTime.startMin)} to {clockFull(busyTime.endMin)}
                </span>
                {(busyTime.dayLabel !== 'today' || busyTime.over) && (
                  <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold" style={CHIP_LOOK}>
                    {busyTime.over ? 'today, already over' : busyTime.dayLabel}
                  </span>
                )}
                <span className="w-full text-[0.65rem]" style={{ color: 'var(--color-muted)' }}>
                  {busyTime.over ? 'Already over: it is saved for today and nothing moves.' : 'A busy time: nothing is planned over it.'}
                </span>
              </div>
            ) : (
            <>
            <div id="quick-add-preview" className="mt-2 flex flex-wrap items-center gap-1.5 pl-7">
              <span className="text-[11px]" style={{ color: 'var(--color-muted)' }}>
                {parsed.title || '(no title yet)'}
              </span>
              {parsed.chips.map((c, i) => {
                const look = CHIP_LOOK;
                if (c.key === 'category' && category) {
                  return (
                    // The whole 44px row is the target; the chip inside looks like the others.
                    <button
                      key={i}
                      type="button"
                      onClick={nextCategory}
                      className="-my-3 inline-flex min-h-11 items-center"
                      aria-label={`${CATEGORY_CHIP[category].tip}${pickedCategory ? '' : ' (guessed from the first word)'}. Tap to change`}
                      title={`${CATEGORY_CHIP[category].tip}${pickedCategory ? '' : ' (guessed from the first word)'}. Tap to change`}
                    >
                      <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold underline decoration-dotted underline-offset-2" style={look}>
                        <c.icon size={11} aria-hidden /> {CATEGORY_CHIP[category].label}
                      </span>
                    </button>
                  );
                }
                return (
                  <span key={i} className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold" style={look}>
                    <c.icon size={11} aria-hidden /> {c.label}
                  </span>
                );
              })}
            </div>
            {dupNote && (
              <p className="mt-1 pl-7 text-[0.65rem]" style={{ color: 'var(--color-gold)' }}>
                {dupNote}
              </p>
            )}
            {parsed.unread.length > 0 && (
              <p className="mt-1 pl-7 text-[0.65rem]" style={{ color: 'var(--color-gold)' }}>
                Not understood: {parsed.unread.map((u) => `“${u}”`).join(', ')} (left in the title)
              </p>
            )}
            {parsed.warnings.map((w) => (
              <p key={w} className="mt-1 pl-7 text-[0.65rem]" style={{ color: 'var(--color-gold)' }}>
                {w}
              </p>
            ))}
            </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
