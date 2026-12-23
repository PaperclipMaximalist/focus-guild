/**
 * Swap a block on the Plan for another quest: pick one from the list, or let
 * the app pick. The two quests are drawn side by side with the time each one
 * gets, so what will happen is on screen before anything changes.
 */

import { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeftRight, CircleHelp, Dices, X } from 'lucide-react';
import { api, errorText, type ScheduleBlock, type SwapOption } from '../../lib/api';
import { formatDayAndTime, formatDeadline, formatMinutes } from '../../lib/formatters';
import { WORDS } from '../../lib/names';
import { pickAtRandom } from '../../lib/planMoves';
import { sfxSpin } from '../../lib/sfx';
import { useDialog } from '../../lib/useDialog';

/** The first look at the list; the rest is one tap away (max five quests by default). */
const FIRST = 5;
/** The random pick runs through this many names before it stops. */
const FLIPS = 9;
const FLIP_MS = 70;

const clock = (at: string) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** "3:35 PM" today, "tomorrow at 9:00 AM" after. */
const when = (at: string) => {
  const text = formatDayAndTime(at);
  return text.startsWith('today') ? clock(at) : text;
};

function Side({ label, title, sub, hue, strong }: { label: string; title: string; sub: string; hue: string | null; strong?: boolean }) {
  return (
    <div
      className="min-w-0 rounded-md border-2 px-3 py-2.5"
      style={strong
        ? { borderColor: 'var(--color-primary)', background: 'var(--color-surface)' }
        : { borderColor: 'var(--color-border-strong)', borderStyle: 'dashed', background: 'var(--color-bg)' }}
    >
      <p className="text-[11px] font-bold leading-none" style={{ color: strong ? 'var(--color-primary)' : 'var(--color-muted)' }}>{label}</p>
      <p className="mt-1.5 flex min-h-10 items-start gap-1.5 text-[14px] font-semibold leading-snug">
        {hue ? (
          <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: hue }} aria-hidden />
        ) : (
          <CircleHelp size={14} className="mt-0.5 shrink-0 text-(--color-muted)" aria-hidden />
        )}
        <span className="line-clamp-2 min-w-0 break-words">{title}</span>
      </p>
      <p className="tnum mt-1 text-[12px] leading-snug text-(--color-muted)">{sub}</p>
    </div>
  );
}

export function SwapSheet({ block, title, hueOf, category, onSwap, onClose }: {
  block: ScheduleBlock;
  /** The quest there now. */
  title: string;
  hueOf: (category: string | null | undefined) => string;
  category: string | null | undefined;
  /** Resolves with why it was refused, or null once the plan has changed. */
  onSwap: (option: SwapOption) => Promise<string | null>;
  onClose: () => void;
}) {
  const boxRef = useDialog(true, onClose);
  const titleId = useId();
  const [options, setOptions] = useState<SwapOption[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [picked, setPicked] = useState<SwapOption | null>(null);
  const [byChance, setByChance] = useState(false);
  /** The name going by while the app picks. */
  const [passing, setPassing] = useState<SwapOption | null>(null);
  const [all, setAll] = useState(false);
  const [saving, setSaving] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearInterval(timer.current), []);

  useEffect(() => {
    let live = true;
    api.schedule.swapOptions(block.id).then(
      (r) => { if (live) setOptions(r.options); },
      (e: unknown) => { if (live) setProblem(errorText(e)); },
    );
    return () => { live = false; };
  }, [block.id]);

  const open = options?.filter((o) => !o.why) ?? [];
  const rolling = passing !== null;
  const shown = passing ?? picked;

  const roll = () => {
    const pick = pickAtRandom(open, picked?.questId ?? null);
    if (!pick || rolling) return;
    setProblem(null);
    setByChance(true);
    sfxSpin();
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (still || open.length < 2) {
      setPicked(pick);
      return;
    }
    let n = 0;
    setPassing(open[0]!);
    timer.current = window.setInterval(() => {
      n += 1;
      if (n < FLIPS) {
        setPassing(open[n % open.length]!);
        return;
      }
      window.clearInterval(timer.current);
      setPassing(null);
      setPicked(pick);
    }, FLIP_MS);
  };

  const swap = async () => {
    if (!picked || saving) return;
    setSaving(true);
    setProblem(null);
    const why = await onSwap(picked);
    if (why === null) return;
    setSaving(false);
    setProblem(why);
  };

  // The one the app picked is always among the rows on screen.
  const rows = all ? options ?? [] : (options ?? []).filter((o, i) => i < FIRST || o.questId === picked?.questId);
  const hidden = (options?.length ?? 0) - rows.length;

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        className="fixed inset-0 z-[180] bg-black/60"
        onClick={onClose}
        aria-hidden
      />
      <motion.div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="fixed inset-x-0 bottom-0 z-[185] mx-auto flex max-h-[calc(100dvh-3rem)] flex-col rounded-t-lg shadow-xl shadow-black/50 outline-none edge:max-lg:pb-[var(--safe-bottom)] lg:bottom-auto lg:left-60 lg:top-[8vh] lg:max-h-[84vh] lg:max-w-lg lg:rounded-lg"
        style={{ background: 'var(--color-surface2)', border: '1px solid var(--color-border)' }}
      >
        <div className="flex items-start gap-2 px-4 pt-4">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-bold leading-tight">Swap this block</h2>
            <p className="tnum mt-0.5 text-xs text-(--color-muted)">{when(block.start)}, {formatMinutes(block.durationMin)}</p>
          </div>
          <button type="button" onClick={onClose} className="icon-btn -mr-2 -mt-1 max-lg:h-11 max-lg:w-11" aria-label="Close">
            <X size={18} aria-hidden />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-4">
          <Side
            label="Out"
            title={title}
            hue={hueOf(category)}
            sub={!picked || rolling ? 'Keeps its place on the list' : picked.plannedAt ? `Moves to about ${when(picked.plannedAt)}` : 'Gets a new time'}
          />
          <ArrowLeftRight size={20} className="text-(--color-primary)" aria-hidden />
          <Side
            label="In"
            strong={!!shown}
            title={shown?.title ?? 'Pick a quest'}
            hue={shown ? hueOf(shown.category) : null}
            sub={rolling ? 'Picking…' : picked ? `Takes ${when(block.start)}, ${formatMinutes(picked.minutes)}` : 'From the list, or at random'}
          />
        </div>
        <p className="sr-only" role="status">{byChance && picked && !rolling ? `Picked ${picked.title}` : ''}</p>

        <div className="mt-3 px-4">
          <button type="button" onClick={roll} disabled={open.length === 0 || rolling || saving} className="btn-strong min-h-11 w-full justify-center disabled:opacity-40">
            <Dices size={16} aria-hidden /> {byChance && picked ? 'Pick another one' : WORDS.pickOne}
          </button>
        </div>

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain border-y border-(--color-border)" role="radiogroup" aria-label="Quests that can go here">
          {options === null && !problem && [0, 1, 2].map((i) => (
            <div key={i} className="px-4 py-3" aria-hidden><div className="skeleton h-8 w-full" /></div>
          ))}
          {options?.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-(--color-muted)">No other open quests to swap in. Add one and it shows up here.</p>
          )}
          {rows.map((o) => {
            const on = picked?.questId === o.questId && !rolling;
            return (
              <button
                key={o.questId}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!!o.why || saving || rolling}
                onClick={() => { setPicked(o); setByChance(false); setProblem(null); }}
                className="focus-inset flex min-h-14 w-full items-center gap-3 border-b border-(--color-border) px-4 py-2 text-left last:border-b-0 disabled:cursor-default"
                style={{
                  background: on ? 'color-mix(in srgb, var(--color-primary) 16%, var(--color-surface2))' : undefined,
                  boxShadow: on ? 'inset 3px 0 0 var(--color-primary)' : undefined,
                  opacity: o.why ? 0.55 : 1,
                }}
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: hueOf(o.category) }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold leading-snug">{o.title}</span>
                  <span className="block truncate text-[12px] text-(--color-muted)">
                    {[o.why, o.parentTitle, o.deadline ? formatDeadline(o.deadline) : 'no deadline'].filter(Boolean).join(' · ')}
                  </span>
                </span>
                {!o.why && (
                  <span className="tnum shrink-0 text-right text-[12px] leading-snug text-(--color-muted)">
                    <span className="block text-[13px] font-semibold text-(--color-text)">{formatMinutes(o.minutes)}</span>
                    {o.plannedAt ? `now ${when(o.plannedAt).replace('tomorrow at', 'tomorrow')}` : 'no time yet'}
                  </span>
                )}
              </button>
            );
          })}
          {hidden > 0 && (
            <button type="button" onClick={() => setAll(true)} className="focus-inset min-h-11 w-full px-4 text-left text-[13px] font-semibold text-(--color-primary)">
              Show {hidden} more
            </button>
          )}
        </div>

        <div className="px-4 py-3">
          <p role="alert" className="mb-2 text-xs empty:hidden" style={{ color: 'var(--color-fire)' }}>{problem ?? ''}</p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void swap()} disabled={!picked || rolling || saving} className="btn-primary max-lg:min-h-11">
              {saving ? 'Swapping…' : 'Swap'}
            </button>
            <button type="button" onClick={onClose} className="btn-quiet min-h-10 max-lg:min-h-11">Cancel</button>
          </div>
        </div>
      </motion.div>
    </>
  );
}
