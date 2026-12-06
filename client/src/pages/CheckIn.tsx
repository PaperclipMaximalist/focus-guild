import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCheckInStore } from '../store/useCheckInStore';
import { useScheduleStore } from '../store/useScheduleStore';
import { useToastStore } from '../components/toastStore';
import { rangeFill } from '../lib/rangeFill';
import { errorText } from '../lib/api';
import { availableText } from '../store/routePlan';
import { checkInWindow, CHECKIN_MAX_MIN, CHECKIN_STEP_MIN } from './checkInTime';
import { ENERGY_WORDS, PAGES } from '../lib/names';
import { busyLine, useBusyStore } from '../store/useBusyStore';
import { BatteryFull, BatteryLow, BatteryMedium, BatteryWarning, CalendarClock, CalendarOff, ChevronLeft, TriangleAlert, Zap } from 'lucide-react';

// A battery that fills with the level: readable without colour or faces.
// The words are the one copy in names.ts (contract 8), level 1 to 5.
const ENERGY_ICONS = [BatteryWarning, BatteryLow, BatteryMedium, BatteryFull, Zap] as const;
const ENERGY_LABELS = ENERGY_WORDS.map((label, i) => ({ label, Icon: ENERGY_ICONS[i]! }));

export default function CheckIn() {
  const { today, submit, load } = useCheckInStore();
  const available = useScheduleStore((s) => s.available);
  const pushToast = useToastStore((s) => s.push);
  const navigate = useNavigate();
  const busyEntries = useBusyStore((s) => s.entries);
  const loadBusy = useBusyStore((s) => s.load);

  // Nothing chosen until the member picks, unless today's check already says (N3.6).
  const [energy, setEnergy] = useState<number | null>(null);
  // Null until the member moves it: until then it shows the time the plan already has.
  const [picked, setPicked] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  // The clock the "until" is read from: set when the page opens and whenever the time is moved.
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    load();
    // The day's busy times, said in one line under the time.
    void loadBusy();
    // The time available is the plan's: read it, so this page shows the same value as the Plan's slider.
    if (!useScheduleStore.getState().available) void useScheduleStore.getState().fetch();
  }, [load, loadBusy]);

  // Start from today's energy once it is known (set while rendering).
  const [prevToday, setPrevToday] = useState<typeof today>(null);
  if (prevToday !== today) {
    setPrevToday(today);
    if (today) setEnergy(today.energyLevel);
  }

  // One place gives the label and what is saved: untouched, the plan's own
  // window (the working hours, from their start); moved, from the window start.
  // With busy times in the window the label leads with the free part, as the
  // Plan's Time available panel does ("19m free (30m busy), …", N5.3).
  const time = checkInWindow(picked, available, today, now, busyEntries);
  const { minutes } = time;
  // `now` is the clock this page reads from (set on open and when the time moves).
  const busyToday = busyLine(busyEntries, new Date(now));

  const save = async () => {
    if (energy === null) return;
    setSaving(true);
    try {
      // null (slider untouched) keeps the time available as it is; a number is
      // the member's own pick, sent with setAvailable: true (PD3, in api.ts).
      await submit({
        energyLevel: energy,
        availableMinutes: time.save,
      });
    } catch (e) {
      // Stay here with the answers still set, so Save works again once the connection is back.
      pushToast({ icon: TriangleAlert, title: `${PAGES.energy.label} not saved`, sub: errorText(e), variant: 'error' });
      setSaving(false);
      return;
    }
    const schedule = useScheduleStore.getState();
    // Moved: the check sets the time available (the Plan's slider), which re-makes the plan.
    // Untouched: the time stays; a re-plan applies the energy level.
    const replanned = time.save !== null ? await schedule.setAvailable(time.save) : await schedule.replan();
    setSaving(false);
    if (replanned) {
      pushToast(
        time.save !== null
          ? { icon: CalendarClock, title: availableText(useScheduleStore.getState().available), sub: `${PAGES.energy.label} saved`, variant: 'xp' }
          : { icon: CalendarClock, title: `${PAGES.energy.label} saved. Plan updated.`, variant: 'xp' },
      );
    } else {
      pushToast({
        icon: TriangleAlert,
        title: `${PAGES.energy.label} saved, plan not updated`,
        sub: `Tap Try again on the ${PAGES.plan.label} page to update it.`,
        variant: 'error',
      });
    }
    navigate(PAGES.plan.path);
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-8 flex flex-col gap-8">
      {/* The page has no navigation (it is a focused flow), so it needs its own way out. */}
      <Link to={PAGES.today.path} className="btn-quiet -mb-4 self-start bg-transparent px-2 text-sm">
        <ChevronLeft size={16} aria-hidden /> Back to {PAGES.today.label}
      </Link>
      <header>
        <h1 className="text-3xl font-bold text-(--color-text)">{PAGES.energy.label}</h1>
        <p className="mt-2 text-(--color-muted)">
          {PAGES.energy.sub}. This shapes how your quests are ordered.
        </p>
      </header>

      <section className="flex flex-col gap-3">
        <h2 id="energy-label" className="text-sm text-(--color-text)">Energy level</h2>
        <div className="grid grid-cols-5 gap-2" role="group" aria-labelledby="energy-label">
          {ENERGY_LABELS.map(({ label, Icon }, i) => {
            const v = i + 1;
            return (
              <button
                key={v}
                type="button"
                onClick={() => setEnergy(v)}
                aria-pressed={energy === v}
                className={`rounded-lg border p-3 text-sm transition-colors ${
                  energy === v
                    ? 'border-(--color-primary) bg-(--color-primary)/15 text-(--color-text)'
                    : 'border-(--color-border) text-(--color-muted) hover:border-(--color-muted)'
                }`}
              >
                <span className="flex flex-col items-center gap-1"><Icon size={20} aria-hidden />{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <label htmlFor="checkin-hours" className="text-sm text-(--color-text)">
          Time available today:{' '}
          <span className="font-medium text-(--color-text)">
            {time.label}
          </span>
        </label>
        <input
          id="checkin-hours"
          type="range"
          min={0}
          max={CHECKIN_MAX_MIN}
          step={CHECKIN_STEP_MIN}
          value={minutes}
          aria-describedby="checkin-hours-hint"
          aria-valuetext={minutes > 0 ? time.label : 'None today'}
          onChange={(e) => {
            setPicked(Number(e.target.value));
            setNow(Date.now());
          }}
          className="w-full"
          style={{ accentColor: 'var(--color-primary)', ...rangeFill(minutes, 0, CHECKIN_MAX_MIN) }}
        />
        <p id="checkin-hours-hint" className="text-xs text-(--color-muted)">
          The same as Time available on the {PAGES.plan.label} page: your plan fills this much.
        </p>
        {busyToday && (
          // Meetings and classes already take their time out of the day (they are set on the Plan page).
          <p className="flex items-start gap-1.5 text-xs text-(--color-muted)">
            <CalendarOff size={14} className="mt-px shrink-0" aria-hidden />
            <span>
              {busyToday}.{' '}
              <Link to={PAGES.plan.path} className="underline underline-offset-2">Change on the {PAGES.plan.label} page</Link>
            </span>
          </p>
        )}
      </section>

      {energy === null && (
        <p id="checkin-pick-first" className="-mb-6 text-xs text-(--color-muted)">Pick an energy level to save.</p>
      )}
      <button
        type="button"
        onClick={save}
        disabled={saving || energy === null}
        aria-describedby={energy === null ? 'checkin-pick-first' : undefined}
        className="rounded-lg bg-(--color-primary) px-4 py-3 font-medium text-(--color-on-primary) hover:bg-(--color-primary-d) disabled:opacity-40 transition-colors"
      >
        {saving ? 'Saving…' : 'Save and see my plan'}
      </button>
    </div>
  );
}
