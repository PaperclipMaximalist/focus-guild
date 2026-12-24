/**
 * Step 2: today's energy check, in two taps. Saved the way the energy check
 * page saves it (pages/CheckIn.tsx): the check, then the time available,
 * which makes the plan.
 */

import { useState } from 'react';
import { BatteryFull, BatteryLow, BatteryMedium, BatteryWarning, Zap } from 'lucide-react';
import { useCheckInStore } from '../../store/useCheckInStore';
import { useScheduleStore } from '../../store/useScheduleStore';
import { errorText } from '../../lib/api';
import { ENERGY_WORDS, WORDS } from '../../lib/names';
import { StepFoot, StepHeading } from '../StepParts';
import { useTourStore } from '../useTourStore';

const ENERGY_ICONS = [BatteryWarning, BatteryLow, BatteryMedium, BatteryFull, Zap] as const;
const TIMES = [
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 hour' },
  { minutes: 120, label: '2 hours' },
  { minutes: 240, label: '4 hours' },
  { minutes: 0, label: 'None today' },
] as const;

/** Half hours drawn under the times; the longest choice fills them all. */
const SLOTS = 8;

const choice = (on: boolean) =>
  `min-h-11 rounded-lg border text-sm transition active:scale-95 ${
    on
      ? 'border-(--color-primary) bg-(--color-primary)/15 -translate-y-0.5 font-semibold text-(--color-text)'
      : 'border-(--color-border-strong) bg-(--color-surface) text-(--color-muted) hover:text-(--color-text)'
  }`;

export function EnergyStep() {
  const go = useTourStore((s) => s.go);
  const before = useCheckInStore((s) => s.today);
  const [energy, setEnergy] = useState<number | null>(before?.energyLevel ?? null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const makePlan = async () => {
    if (energy === null || minutes === null || busy) return;
    setBusy(true);
    setError(null);
    try {
      // The quests just jotted may still be on their way into the plan: let that answer land first.
      await useScheduleStore.getState().whenPlanned();
      await useCheckInStore.getState().submit({ energyLevel: energy, availableMinutes: minutes });
      if (!(await useScheduleStore.getState().setAvailable(minutes))) {
        throw new Error(useScheduleStore.getState().error ?? 'Try again.');
      }
      go('plan');
    } catch (e) {
      setError(`No plan yet. ${errorText(e)}`);
      setBusy(false);
    }
  };

  return (
    <>
      <StepHeading title="How are you, really?">
        A plan made for your best day is no use on a bad one. Tell me how today is, and I’ll build it around that.
      </StepHeading>

      <section className="mt-6">
        <h2 id="tour-energy" className="section-label">
          Energy
        </h2>
        <div className="mt-2 grid grid-cols-5 gap-2" role="group" aria-labelledby="tour-energy">
          {ENERGY_WORDS.map((label, i) => {
            const Icon = ENERGY_ICONS[i]!;
            return (
              <button key={label} type="button" aria-pressed={energy === i + 1} onClick={() => setEnergy(i + 1)} className={`${choice(energy === i + 1)} px-1 py-3`}>
                <span className="flex flex-col items-center gap-1">
                  <Icon key={String(energy === i + 1)} size={20} aria-hidden className={energy === i + 1 ? 'animate-pop-in text-(--color-primary)' : ''} />
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="mt-6">
        <h2 id="tour-time" className="section-label">
          Time for quests today
        </h2>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby="tour-time">
          {TIMES.map((t) => (
            <button key={t.minutes} type="button" aria-pressed={minutes === t.minutes} onClick={() => setMinutes(t.minutes)} className={`${choice(minutes === t.minutes)} px-4`}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex max-w-[24rem] gap-1" aria-hidden>
          {Array.from({ length: SLOTS }, (_, i) => (
            <span key={i} className={`tour-slot ${(minutes ?? 0) > i * 30 ? 'is-full' : ''}`} style={{ transitionDelay: `${i * 45}ms` }} />
          ))}
        </div>
        <p className="mt-2 text-[13px] text-(--color-muted)">
          {minutes === 0 ? 'Fair enough. Your plan starts on your next day.' : 'Less than you wish is fine. You can change it any time.'}
        </p>
      </section>

      {error && (
        <p role="alert" className="mt-4 text-sm" style={{ color: 'var(--color-fire)' }}>
          {error}
        </p>
      )}

      <div className="h-6 lg:hidden" />
      <StepFoot
        back="jot"
        next={() => void makePlan()}
        nextLabel={busy ? 'Putting it in order…' : WORDS.makePlan}
        busy={busy}
        disabled={energy === null || minutes === null}
        hint={energy === null || minutes === null ? 'Pick one of each.' : undefined}
      />
    </>
  );
}
