import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCheckInStore } from '../store/useCheckInStore';
import { useScheduleStore } from '../store/useScheduleStore';
import { useToastStore } from '../components/toastStore';
import { rangeFill } from '../lib/rangeFill';
import { errorText } from '../lib/api';
import { availableText, spellMinutes } from '../store/routePlan';
import { checkInMinutes, CHECKIN_MAX_MIN, CHECKIN_STEP_MIN } from './checkInTime';
import { PAGES } from '../lib/names';
import { busyLine, useBusyStore } from '../store/useBusyStore';
import { BatteryFull, BatteryLow, BatteryMedium, BatteryWarning, CalendarClock, CalendarOff, ChevronLeft, TriangleAlert, Zap } from 'lucide-react';

// A battery that fills with the level: readable without colour or faces.
const ENERGY_LABELS = [
  { label: 'Fried', Icon: BatteryWarning },
  { label: 'Low', Icon: BatteryLow },
  { label: 'Meh', Icon: BatteryMedium },
  { label: 'Good', Icon: BatteryFull },
  { label: 'Peak', Icon: Zap },
] as const;

export default function CheckIn() {
  const { today, submit, load } = useCheckInStore();
  const available = useScheduleStore((s) => s.available);
  const pushToast = useToastStore((s) => s.push);
  const navigate = useNavigate();
  const busyEntries = useBusyStore((s) => s.entries);
  const loadBusy = useBusyStore((s) => s.load);

  const [energy, setEnergy] = useState(3);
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

  const minutes = checkInMinutes(picked, available, today);
  // `now` is the clock this page reads from (set on open and when the time moves).
  const busyToday = busyLine(busyEntries, new Date(now));
  // Untouched, it is the plan's own end of today, word for word the Plan's; moved, it is from now.
  const untilMs = picked === null && available?.until ? Date.parse(available.until) : now + minutes * 60_000;
  const until = new Date(untilMs).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  const save = async () => {
    setSaving(true);
    try {
      await submit({ energyLevel: energy, availableMinutes: minutes });
    } catch (e) {
      // Stay here with the answers still set, so Save works again once the connection is back.
      pushToast({ icon: TriangleAlert, title: `${PAGES.energy.label} not saved`, sub: errorText(e), variant: 'error' });
      setSaving(false);
      return;
    }
    // One value: the check sets the time available (the Plan's slider), which re-makes the plan.
    const replanned = await useScheduleStore.getState().setAvailable(minutes);
    setSaving(false);
    if (replanned) {
      pushToast({ icon: CalendarClock, title: availableText(useScheduleStore.getState().available), sub: `${PAGES.energy.label} saved`, variant: 'xp' });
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
            {minutes > 0 ? `${spellMinutes(minutes)}, until ${until}` : 'none'}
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
          aria-valuetext={minutes > 0 ? `${spellMinutes(minutes)}, until ${until}` : 'None today'}
          onChange={(e) => {
            setPicked(Number(e.target.value));
            setNow(Date.now());
          }}
          className="w-full"
          style={{ accentColor: 'var(--color-primary)', ...rangeFill(minutes, 0, CHECKIN_MAX_MIN) }}
        />
        <p id="checkin-hours-hint" className="text-xs text-(--color-muted)">
          From now. The same as Time available on the {PAGES.plan.label} page: your plan fills this much.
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

      <button
        type="button"
        onClick={save}
        disabled={saving}
        className="rounded-lg bg-(--color-primary) px-4 py-3 font-medium text-(--color-on-primary) hover:bg-(--color-primary-d) disabled:opacity-40 transition-colors"
      >
        {saving ? 'Saving…' : 'Save and see my plan'}
      </button>
    </div>
  );
}
