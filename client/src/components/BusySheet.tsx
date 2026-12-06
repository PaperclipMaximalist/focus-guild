/**
 * "+ Busy": say once that you are busy 10:00 to 11:00 (a meeting, a class, a
 * shift), on the day being looked at or every week on chosen days. The
 * planner then plans nothing over it (SD3, WD6; contract in round2-plan.md).
 *
 * Built to be fast: the start is already the next half hour (the working
 * day's start when now is outside the working hours), a tap on a
 * length sets the end, the name is optional ("Busy"), and Enter saves. A
 * meeting takes a few seconds.
 */

import { useId, useState } from 'react';
import { motion, useIsPresent } from 'framer-motion';
import { X } from 'lucide-react';
import { useDialog } from '../lib/useDialog';
import { errorText } from '../lib/api';
import { WORDS } from '../lib/names';
import { WEEK, checkBusyForm, hhmmOf, minutesOf, useBusyStore } from '../store/useBusyStore';
import { busyDefaults, busySaveLabel, type WorkHours } from './busyDefaults';

/**
 * The sheet's fields. The shared field style drops the browser's outline on
 * focus and only recolours the border, which is hard to see (X4.6): a
 * keyboard user gets a ring as well.
 */
const FIELD = 'form-input min-h-11 focus-visible:ring-2 focus-visible:ring-(--color-primary) focus-visible:ring-offset-2 focus-visible:ring-offset-(--color-surface2)';

/** Lengths offered as one tap each. */
const LENGTHS = [30, 60, 90, 120] as const;

function lengthLabel(m: number): string {
  if (m < 60) return `${m}m`;
  return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`;
}

interface Props {
  /** The day being looked at (local midnight, ms): a one-off goes on it. */
  day: number;
  onClose: () => void;
  /** After a save, with what to say ("Busy 10:00 to 11:00 added"). */
  onSaved: (text: string) => void;
  /** The member's working hours: outside them, the start is the working day's start. */
  workHours?: WorkHours | null;
  /** The plan's window start (`available.from`), when the hours are not known. */
  availableFrom?: string | null;
}

export function BusySheet({ day, onClose, onSaved, workHours, availableFrom }: Props) {
  const add = useBusyStore((s) => s.add);
  const present = useIsPresent();
  const boxRef = useDialog(present, onClose);
  const titleId = useId();
  const nameId = useId();
  const startId = useId();
  const endId = useId();

  // Read once, when the sheet opens: the fields are the member's after that.
  const [first] = useState(() => busyDefaults(day, Date.now(), workHours, availableFrom));
  const [name, setName] = useState('');
  const [start, setStart] = useState(hhmmOf(first.startMin));
  const [end, setEnd] = useState(hhmmOf(first.endMin));
  const [repeat, setRepeat] = useState(false);
  const [days, setDays] = useState<number[]>(() => [new Date(day).getDay()]);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const dayName = new Date(day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
  const s = minutesOf(start);
  const e = minutesOf(end);
  const length = s !== null && e !== null && e > s ? e - s : null;

  const setLength = (m: number) => {
    const from = minutesOf(start);
    if (from === null) return;
    setEnd(hhmmOf(Math.min(from + m, 23 * 60 + 59)));
    setProblem(null);
  };

  const save = async () => {
    if (saving) return;
    const check = checkBusyForm({ title: name, start, end, repeat, days, date: new Date(day), defaultTitle: WORDS.busy });
    if (!check.ok) {
      setProblem(check.message);
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      await add(check.entry);
      onSaved(`${check.entry.title} ${start} to ${end} added. The plan moves around it.`);
      onClose();
    } catch (err) {
      setProblem(`Not saved. ${errorText(err)}`);
      setSaving(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-[160] bg-black/40" onClick={onClose} aria-hidden />
      <motion.div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        initial={{ y: 320, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 320, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        className="fixed inset-x-3 bottom-20 z-[170] rounded-lg shadow-xl shadow-black/50 outline-none lg:bottom-6 lg:left-60 lg:right-0 lg:mx-auto lg:max-w-md edge:max-lg:bottom-[calc(5rem+var(--safe-bottom))]"
        style={{ background: 'var(--color-surface2)', border: '1px solid var(--color-border)' }}
      >
        <form
          className="p-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            void save();
          }}
        >
          <div className="mb-3 flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-base font-bold leading-tight">{WORDS.busy}</h2>
              <p className="mt-0.5 text-xs text-(--color-muted)">A meeting, a class, a shift: nothing is planned over it.</p>
            </div>
            {/* 44px on a phone (X4.7): the icon is drawn the same size. */}
            <button type="button" onClick={onClose} className="icon-btn -mr-2 -mt-1 max-lg:h-11 max-lg:w-11" aria-label="Close">
              <X size={18} aria-hidden />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor={startId} className="mb-1 block text-xs text-(--color-muted)">From</label>
              <input
                id={startId}
                type="time"
                required
                autoFocus
                className={FIELD}
                value={start}
                onChange={(ev) => {
                  const next = ev.target.value;
                  // Moving the start keeps the length, as a calendar does.
                  const from = minutesOf(next);
                  if (from !== null && length !== null) setEnd(hhmmOf(Math.min(from + length, 23 * 60 + 59)));
                  setStart(next);
                  setProblem(null);
                }}
              />
            </div>
            <div>
              <label htmlFor={endId} className="mb-1 block text-xs text-(--color-muted)">To</label>
              <input
                id={endId}
                type="time"
                required
                className={FIELD}
                value={end}
                onChange={(ev) => {
                  setEnd(ev.target.value);
                  setProblem(null);
                }}
              />
            </div>
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Length">
            {LENGTHS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setLength(m)}
                aria-pressed={length === m}
                className="btn-quiet min-h-11 min-w-11 px-3 text-xs"
                style={length === m ? { boxShadow: 'inset 0 0 0 1.5px var(--color-primary)' } : undefined}
              >
                {lengthLabel(m)}
              </button>
            ))}
          </div>

          <label htmlFor={nameId} className="mb-1 mt-3 block text-xs text-(--color-muted)">Name (optional)</label>
          <input
            id={nameId}
            type="text"
            maxLength={80}
            className={FIELD}
            placeholder={WORDS.busy}
            value={name}
            onChange={(ev) => setName(ev.target.value)}
            enterKeyHint="done"
          />

          <fieldset className="mt-3">
            <legend className="mb-1 text-xs text-(--color-muted)">When</legend>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setRepeat(false)}
                aria-pressed={!repeat}
                className="min-h-11 rounded-md border px-2 text-left text-xs font-semibold"
                style={!repeat ? { borderColor: 'var(--color-primary)', color: 'var(--color-text)' } : { borderColor: 'var(--color-border)', color: 'var(--color-muted)' }}
              >
                Just this day
                <span className="block truncate font-normal text-(--color-muted)">{dayName}</span>
              </button>
              <button
                type="button"
                onClick={() => setRepeat(true)}
                aria-pressed={repeat}
                className="min-h-11 rounded-md border px-2 text-left text-xs font-semibold"
                style={repeat ? { borderColor: 'var(--color-primary)', color: 'var(--color-text)' } : { borderColor: 'var(--color-border)', color: 'var(--color-muted)' }}
              >
                Every week
                <span className="block font-normal text-(--color-muted)">on the days below</span>
              </button>
            </div>
            {repeat && (
              <div className="mt-2 grid grid-cols-7 gap-1" role="group" aria-label="Repeat on">
                {WEEK.map((w) => {
                  const on = days.includes(w.day);
                  return (
                    <button
                      key={w.day}
                      type="button"
                      aria-pressed={on}
                      aria-label={w.long}
                      onClick={() => {
                        setDays((prev) => (on ? prev.filter((d) => d !== w.day) : [...prev, w.day]));
                        setProblem(null);
                      }}
                      className="min-h-11 rounded-md border text-[11px] font-bold"
                      style={
                        on
                          ? { borderColor: 'var(--color-primary)', background: 'var(--color-primary)', color: 'var(--color-on-primary)' }
                          : { borderColor: 'var(--color-border)', color: 'var(--color-muted)' }
                      }
                    >
                      {w.short}
                    </button>
                  );
                })}
              </div>
            )}
          </fieldset>

          <p role="alert" className="mt-2 min-h-0 text-xs empty:hidden" style={{ color: 'var(--color-fire)' }}>
            {problem ?? ''}
          </p>

          <div className="mt-3 flex items-center gap-2">
            <button type="submit" disabled={saving} className="btn-primary max-lg:min-h-11">
              {saving ? 'Saving…' : busySaveLabel(repeat, days)}
            </button>
            <button type="button" onClick={onClose} className="btn-quiet min-h-10 max-lg:min-h-11">
              Cancel
            </button>
          </div>
        </form>
      </motion.div>
    </>
  );
}
