/**
 * EndOfDayReflection — banner shown on Today after the member's own working
 * hours end, IF they have completed ≥1 quest today and haven't already
 * reflected.
 *
 * Saved to the Chronicle's journal (with the day's rating). "Saved" shows only
 * once the server has it; on a failure the words stay and the banner says so.
 * Whether today is already reflected is read from the journal, so another
 * device does not ask again.
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { api, errorText } from '../lib/api';
import { Annoyed, Frown, Laugh, Meh, Moon, Smile } from 'lucide-react';
import { endHourFrom, localDayKey, pastEndOfDay, REFLECTION_MAX, reflectedToday } from './reflection';

interface Props {
  /** Completions today — only render if > 0. */
  completionsToday: number;
}

export function EndOfDayReflection({ completionsToday }: Props) {
  const [dismissed, setDismissed] = useState(false);
  const [text, setText] = useState('');
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [now, setNow] = useState(() => new Date());
  /** The member's working-hours end; null until the settings were read. */
  const [endHour, setEndHour] = useState<number | null>(null);
  /** Today's state on the server: null while unknown (not read yet, or the read failed). */
  const [reflected, setReflected] = useState<{ day: string; done: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tick every minute to catch the end of the working day (and a new day) without a refresh.
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const day = localDayKey(now);
  const wanted = completionsToday > 0;
  const minute = now.getTime();

  // The working day's end: read once. A failed read falls back to the planner's default.
  useEffect(() => {
    if (!wanted || endHour !== null) return;
    let gone = false;
    api.settings
      .get()
      .then((r) => { if (!gone) setEndHour(endHourFrom(r)); })
      .catch(() => { if (!gone) setEndHour(endHourFrom(null)); });
    return () => { gone = true; };
  }, [wanted, endHour]);

  // Whether today is already reflected, from the journal: once per day once it is time, retried each minute after a failed read.
  const time = endHour !== null && pastEndOfDay(now, endHour);
  const known = reflected?.day === day;
  useEffect(() => {
    if (!wanted || !time || known) return;
    let gone = false;
    api.chronicle
      .journalPage()
      .then((r) => { if (!gone) setReflected({ day, done: reflectedToday(r.entries, new Date()) }); })
      .catch(() => { /* unknown: asked again on the next minute */ });
    return () => { gone = true; };
  }, [wanted, time, known, day, minute]);

  // Visibility gate.
  if (!wanted || !time || !known) return null;
  if (reflected.done) {
    return (
      <div
        role="status"
        className="mt-3 rounded-(--radius-card) border px-4 py-2.5 text-sm"
        style={{
          background: 'color-mix(in srgb, var(--color-green) 6%, transparent)',
          borderColor: 'color-mix(in srgb, var(--color-green) 30%, transparent)',
          color: 'var(--color-muted)',
        }}
      >
        <span className="inline-flex items-center gap-2"><Moon size={14} aria-hidden /> Reflection saved for today. Rest well.</span>
      </div>
    );
  }
  if (dismissed) return null;

  // Faces from low to high; the label carries the meaning, not the drawing.
  const RATINGS = [null, { Icon: Frown, label: 'Rough' }, { Icon: Annoyed, label: 'Meh' }, { Icon: Meh, label: 'Okay' }, { Icon: Smile, label: 'Good' }, { Icon: Laugh, label: 'Great' }] as const;

  const handleSave = async () => {
    const t = text.trim();
    if (!t || saving) return;
    setSaving(true);
    setError(null);
    try {
      await api.chronicle.journal(t, rating);
      setReflected({ day, done: true });
    } catch (e) {
      // The words stay in the box, so trying again is one tap.
      setError(`Your reflection was not saved. ${errorText(e)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-3 rounded-(--radius-card) border p-4"
        style={{
          background: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div className="flex items-start gap-2.5">
          <Moon size={20} className="mt-0.5 shrink-0" aria-hidden />
          <div className="flex-1">
            <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
              End-of-day reflection
            </p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--color-muted)' }}>
              One line: what went well, what to carry into tomorrow?
            </p>

            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={REFLECTION_MAX}
              aria-label="End-of-day reflection"
              placeholder="Finished the lab report. Tomorrow: start the essay before lunch."
              rows={2}
              className="mt-2 w-full rounded-lg border bg-white/5 px-3 py-2 text-sm outline-none transition-colors"
              style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void handleSave();
                }
              }}
            />

            {/* Faces are icon buttons (36px, tapped as 46 on a touch screen): five 22px targets in a row were easy to miss. */}
            <div className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-1">
              {/* On a phone the question takes its own line, so the five faces stay in one row. */}
              <span className="w-full text-xs sm:mr-1 sm:w-auto" style={{ color: 'var(--color-muted)' }}>How’d today feel?</span>
              {([1, 2, 3, 4, 5] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className="icon-btn transition-transform"
                  style={{
                    opacity: rating === n ? 1 : 0.4,
                    transform: rating === n ? 'scale(1.2)' : 'scale(1)',
                  }}
                  aria-label={`Rating ${n}: ${RATINGS[n]!.label}`}
                  aria-pressed={rating === n}
                  title={RATINGS[n]!.label}
                >
                  {(() => { const R = RATINGS[n]!.Icon; return <R size={22} aria-hidden />; })()}
                </button>
              ))}
            </div>

            {error && (
              <p role="alert" className="mt-2 text-xs" style={{ color: 'var(--color-fire)' }}>
                {error}
              </p>
            )}

            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setDismissed(true)} className="btn-quiet bg-transparent text-xs" style={{ color: 'var(--color-muted)' }}>
                Maybe later
              </button>
              {/* Strong but neutral: the page's one filled button is Start. */}
              <button type="button" onClick={() => void handleSave()} disabled={!text.trim() || saving} aria-busy={saving} className="btn-strong text-xs disabled:opacity-40">
                {saving ? 'Saving…' : error ? 'Try again' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
