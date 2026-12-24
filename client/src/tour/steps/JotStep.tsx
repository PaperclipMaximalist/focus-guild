/**
 * Step 1: get it out of your head. The same one-line grammar as Today's box
 * (lib/quickAdd.ts), with starters to tap for anyone whose mind goes blank:
 * a starter fills the box rather than adding itself, so the member sees what
 * the extra words do and changes them to their own.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, Swords, X } from 'lucide-react';
import { useQuestStore } from '../../store/useQuestStore';
import { useBusyStore } from '../../store/useBusyStore';
import { busySpan, parseQuickAdd, questFields, type QuickAddParse } from '../../lib/quickAdd';
import { errorText } from '../../lib/api';
import { sfxClick } from '../../lib/sfx';
import { WORDS } from '../../lib/names';
import { StepFoot, StepHeading } from '../StepParts';
import { useTourStore } from '../useTourStore';

const STARTERS = ['Study math 45m by fri', 'Reply to Sam 10m', 'Laundry 30m', 'Essay draft 2h by sunday !high', 'Dentist appointment 3-4pm tomorrow'];
/** This many make a plan worth looking at. */
const GOOD_START = 3;

/** What the line was read as: "45m · Fri, Dec 25", without a category nobody typed. */
function factsOf(p: QuickAddParse): string {
  if (p.busy) return `${WORDS.busy} ${p.busy.dayLabel} ${busySpan(p.busy.startMin, p.busy.endMin)}`;
  return p.chips.filter((c) => !(c.key === 'category' && p.categoryGuessed)).map((c) => c.label).join(' · ');
}

const finePointer = () => !!window.matchMedia?.('(pointer: fine)').matches;

export function JotStep() {
  const go = useTourStore((s) => s.go);
  const jots = useTourStore((s) => s.record.jots);
  const addJot = useTourStore((s) => s.addJot);
  const dropJot = useTourStore((s) => s.dropJot);
  const already = useQuestStore((s) => s.quests.length);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // A keyboard is ready to type; on a phone the heading takes focus instead, so no keyboard jumps up.
  const [typeNow] = useState(finePointer);
  useEffect(() => {
    if (typeNow) input.current?.focus({ preventScroll: true });
  }, [typeNow]);

  const parsed = useMemo(() => parseQuickAdd(text, new Date(), { busy: true }), [text]);
  const ready = parsed.title.length > 0 || !!parsed.busy;
  const facts = text.trim() ? factsOf(parsed) : '';
  const starters = STARTERS.filter((s) => !jots.some((j) => s.startsWith(j.title)));

  const add = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (parsed.busy) {
        const b = parsed.busy;
        const span = { title: b.title, startMin: b.startMin, endMin: b.endMin };
        const entry = await useBusyStore.getState().add(b.days ? { ...span, days: b.days } : { ...span, date: b.date! });
        addJot({ id: entry.id, kind: 'busy', title: b.title, facts });
      } else {
        const quest = await useQuestStore.getState().add(questFields(parsed));
        addJot({ id: quest.id, kind: 'quest', title: quest.title, facts });
      }
      sfxClick();
      setText('');
    } catch (e) {
      setError(`Not added. ${errorText(e)}`);
    } finally {
      setBusy(false);
      input.current?.focus({ preventScroll: true });
    }
  };

  const drop = async (id: string, kind: 'quest' | 'busy') => {
    setError(null);
    try {
      await (kind === 'busy' ? useBusyStore.getState().remove(id) : useQuestStore.getState().remove(id));
      dropJot(id);
    } catch (e) {
      setError(`Not removed. ${errorText(e)}`);
    }
  };

  const quests = jots.filter((j) => j.kind === 'quest').length;
  const hint =
    quests === 0 && already === 0
      ? 'Add one to go on.'
      : quests > 0 && quests < GOOD_START && already < GOOD_START
        ? `${quests === 1 ? 'Two or three' : 'One'} more makes a better plan.`
        : undefined;

  return (
    <>
      <StepHeading title="Empty your head" focus={!typeNow}>
        What’s nagging at you? One line each, in any order. Add a length or a deadline if you know it. Sorting is my job.
      </StepHeading>

      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <div className="flex items-center gap-2 rounded-(--radius-card) border border-(--color-border-strong) bg-(--color-surface) py-1.5 pl-3.5 pr-1.5 transition-colors focus-within:border-(--color-primary)">
          <input
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Study math 45m by fri"
            aria-label="Something you have to do"
            aria-describedby="tour-jot-read"
            enterKeyHint="done"
            readOnly={busy}
            className="h-10 min-w-0 flex-1 bg-transparent text-[16px] placeholder:text-(--color-muted)"
            // The box around it lights up instead (inline: the app's focus ring is unlayered).
            style={{ outline: 'none' }}
          />
          <button type="submit" disabled={!ready || busy} className="btn-strong min-h-10 shrink-0">
            {busy ? 'Adding…' : 'Add'}
          </button>
        </div>
        <p id="tour-jot-read" role={error ? 'alert' : undefined} className="mt-1.5 min-h-5 text-[13px] text-(--color-muted)">
          {error ? (
            <span style={{ color: 'var(--color-fire)' }}>{error}</span>
          ) : facts ? (
            <>
              I read: <span className="font-semibold text-(--color-text)">{facts}</span>
            </>
          ) : null}
        </p>
      </form>

      {jots.length > 0 ? (
        <ul className="panel rows mt-1 overflow-hidden" aria-label="What you have added">
          {jots.map((j) => (
            <li key={j.id} className="tour-drop flex min-h-12 items-center gap-3 py-3 pl-3.5 pr-2">
              {j.kind === 'busy' ? (
                <CalendarClock size={16} className="shrink-0 text-(--color-muted)" aria-hidden />
              ) : (
                <Swords size={16} className="shrink-0 text-(--color-muted)" aria-hidden />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{j.title}</span>
                {j.facts && <span className="block truncate text-xs text-(--color-muted)">{j.facts}</span>}
              </span>
              <button type="button" onClick={() => void drop(j.id, j.kind)} className="icon-btn" aria-label={`Remove ${j.title}`}>
                <X size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        already > 0 && <p className="text-sm text-(--color-muted)">You already have {already} on your list, so you can go straight on.</p>
      )}

      {starters.length > 0 && jots.length < GOOD_START && (
        <div className="mt-4">
          <p className="text-[13px] text-(--color-muted)">Mind gone blank? Tap one and make it yours.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {starters.map((s, i) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setText(s);
                  input.current?.focus({ preventScroll: true });
                }}
                className="tour-rise min-h-10 rounded-md border border-(--color-border-strong) bg-(--color-surface) px-3 text-left text-[13px] transition-colors hover:bg-(--color-surface2) max-lg:min-h-11"
                style={{ animationDelay: `${200 + i * 70}ms` }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="h-6 lg:hidden" />
      <StepFoot back="world" next={() => go('energy')} disabled={quests === 0 && already === 0} hint={hint} />
    </>
  );
}
