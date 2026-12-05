/**
 * How long today's quests may run for, from now: one slider, on the Plan and
 * on Today, so it is never more than a glance away.
 *
 * The planner fills exactly this much time (five minutes between quests) and
 * stops. Dragging only moves the number; letting go re-plans the day. It
 * starts out at whatever the working hours leave, and the arrow puts it back
 * there once it has been moved.
 *
 * The number is the minutes as they are, not rounded to the slider's step,
 * with the energy check's own formatter (checkInTime.ts), so the two always
 * agree (N4.8). The window counts busy times as part of it (the round 3 client
 * relies on that); when the server says how much of it is busy (`busyMin`),
 * the card shows the free part, "3h 45m free · until 6:00 PM", and names what
 * was taken out (S4.5).
 */

import { useEffect, useRef, useState } from 'react';
import { Hourglass, RotateCcw, TriangleAlert } from 'lucide-react';
import { useScheduleStore } from '../store/useScheduleStore';
import { rangeFill } from '../lib/rangeFill';
import { useToastStore } from './toastStore';
import { spellMinutes as spell } from '../store/routePlan';
import { takenOut, takenOutText } from '../pages/todayPlan';
import type { AvailableTime as Available } from '../lib/api';

const STEP_MIN = 15;
/** Any amount up to a whole day. */
const MAX_MIN = 24 * 60;
/** Arrow keys come one press at a time: wait this long after the last before re-planning. */
const KEY_SETTLE_MS = 600;

/** `busyMin` is new in round 4 (contract 3): absent from an older server's answer. */
type WithBusy = Available & { busyMin?: number };

export function AvailableTime({ className = '' }: { className?: string }) {
  const available = useScheduleStore((s) => s.available) as WithBusy | null;
  const schedule = useScheduleStore((s) => s.schedule);
  const blockQuests = useScheduleStore((s) => s.blockQuests);
  const setAvailable = useScheduleStore((s) => s.setAvailable);
  const pushToast = useToastStore((s) => s.push);
  // The value under the thumb while it is being dragged, and when the drag began; null at rest.
  const [drag, setDrag] = useState<{ minutes: number; from: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const settle = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(settle.current), []);

  if (!available) return null;

  const resting = Math.max(0, Math.round(available.minutes));
  const shown = drag?.minutes ?? resting;
  // At rest the server says when today ends; mid-drag it is the drag's start plus the thumb.
  const ends = drag ? drag.from + drag.minutes * 60_000 : available.until ? Date.parse(available.until) : null;
  const until = ends === null ? '' : new Date(ends).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  // At rest, with busy times inside the window: the free part, and what was taken out.
  const busyMin = !drag && shown > 0 ? Math.min(shown, Math.max(0, Math.round(available.busyMin ?? 0))) : 0;
  const free = shown - busyMin;
  const fromMs = available.from ? Date.parse(available.from) : ends !== null ? ends - shown * 60_000 : NaN;
  const outText =
    busyMin > 0 && ends !== null && Number.isFinite(fromMs) ? takenOutText(takenOut(schedule, blockQuests, fromMs, ends)) : null;

  const failedToast = () =>
    pushToast({ icon: TriangleAlert, title: 'Time available not changed', sub: 'The plan stays as it was. Try again.', variant: 'error' });

  const commit = async () => {
    window.clearTimeout(settle.current);
    if (drag === null || saving) return;
    if (drag.minutes === resting) {
      setDrag(null);
      return;
    }
    setSaving(true);
    try {
      if (!(await setAvailable(drag.minutes))) failedToast();
    } finally {
      setSaving(false);
      setDrag(null);
    }
  };

  const reset = async () => {
    setSaving(true);
    try {
      if (!(await setAvailable(null))) failedToast();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`panel grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-3.5 py-2.5 sm:grid-cols-[auto_1fr_auto] ${className}`}
      style={{ opacity: saving ? 0.7 : 1 }}
    >
      <label htmlFor="available-time" className="section-label flex items-center gap-1.5">
        <Hourglass size={14} aria-hidden /> Time available
      </label>
      <input
        id="available-time"
        type="range"
        min={0}
        max={MAX_MIN}
        step={STEP_MIN}
        value={shown}
        style={rangeFill(shown, 0, MAX_MIN)}
        // Not `disabled` while saving: that would throw keyboard focus off the slider mid-use.
        aria-busy={saving}
        onChange={(e) => {
          if (saving) return;
          const minutes = Number(e.target.value);
          setDrag((d) => ({ minutes, from: d?.from ?? Date.now() }));
        }}
        onPointerUp={commit}
        onKeyUp={() => {
          window.clearTimeout(settle.current);
          settle.current = window.setTimeout(commit, KEY_SETTLE_MS);
        }}
        onBlur={commit}
        aria-valuetext={shown > 0 ? (busyMin > 0 ? `${spell(free)} free, until ${until}` : `${spell(shown)}, until ${until}`) : 'None today'}
        className="order-last col-span-2 h-8 w-full cursor-pointer pointer-coarse:h-11 [accent-color:var(--color-primary)] sm:order-none sm:col-span-1"
      />
      <div className="flex items-center justify-end gap-1.5">
        <div className="text-right">
          <div className="tnum text-[15px] font-bold leading-none text-(--color-text)">{busyMin > 0 ? spell(free) : spell(shown)}</div>
          <div className="mt-1 text-[11px] leading-none text-(--color-muted)">
            {shown > 0 ? (busyMin > 0 ? `free · until ${until}` : `until ${until}`) : 'drag to add time today'}
          </div>
        </div>
        {available.set && (
          <button type="button" onClick={reset} disabled={saving} className="icon-btn" title="Back to working hours" aria-label="Back to working hours">
            <RotateCcw size={15} aria-hidden />
          </button>
        )}
      </div>
      {busyMin > 0 && (
        <p className="order-last col-span-2 text-[11px] leading-snug text-(--color-muted) sm:col-span-3">
          {outText ?? `${spell(busyMin)} busy taken out`}
        </p>
      )}
    </div>
  );
}
