/**
 * The same thing made personal: the member slides to what slips away on a
 * normal day, and a year of days goes dark from January 1. The sum is plain
 * arithmetic on their own number (pitch.ts), and the number is not kept.
 * What half an hour a day would win back glows inside what is lost, so the
 * screen never shows a cost without the way out of it.
 */

import { useState } from 'react';
import { StepFoot, StepHeading } from '../StepParts';
import { runsTo, spanText, wakingDays, WIN_BACK_MIN } from '../pitch';
import { useCount } from '../useCount';
import { useTourStore } from '../useTourStore';

const MAX_MIN = 360;
const STEP_MIN = 15;
const START_MIN = 90;

/** The days of a year without a leap day, month by month, numbered from 0. */
const MONTHS = (() => {
  let day = 0;
  return Array.from({ length: 12 }, (_, m) => ({
    letter: 'JFMAMJJASOND'[m]!,
    days: Array.from({ length: new Date(2027, m + 1, 0).getDate() }, () => day++),
  }));
})();

function Year({ lost, back }: { lost: number; back: number }) {
  return (
    <div className="tour-year" aria-hidden>
      {MONTHS.map((month, m) => (
        <div key={m} className="contents">
          <span style={{ gridColumn: 1 }} className="tnum text-[10px] leading-none text-(--color-muted)">{month.letter}</span>
          {month.days.map((d, i) => (
            <i key={d} className={d >= lost ? 'is-lit' : d >= lost - back ? 'is-back' : ''} style={{ gridColumn: i + 2 }} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CostStep() {
  const go = useTourStore((s) => s.go);
  const [minutes, setMinutes] = useState(START_MIN);
  const days = wakingDays(minutes);
  const back = Math.min(days, wakingDays(WIN_BACK_MIN));
  // The first time, the year goes dark as it is watched; after that it follows the thumb closely.
  const [touched, setTouched] = useState(false);
  const shown = Math.round(useCount(days, { from: 0, ms: touched ? 220 : 1300, delay: touched ? 0 : 350 }));

  return (
    <>
      <StepHeading title="What does it cost you?">
        Slide to the time that slips away on a normal day. Be honest: it stays on this screen and isn’t saved.
      </StepHeading>

      <div className="mt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center lg:gap-10">
        <div>
          <label className="block">
            <span className="flex items-baseline justify-between text-sm">
              <span>Slips away each day</span>
              <span className="tnum text-lg font-bold">{spanText(minutes)}</span>
            </span>
            <input
              type="range"
              min={0}
              max={MAX_MIN}
              step={STEP_MIN}
              value={minutes}
              aria-valuetext={`${spanText(minutes)} a day, ${days} waking days a year`}
              onChange={(e) => {
                setTouched(true);
                setMinutes(Number(e.target.value));
              }}
              className="mt-2 w-full"
              style={{ height: 44 }}
            />
          </label>
          <p className="mt-2 flex items-baseline gap-3">
            <span className="tnum text-[3.4rem] font-bold leading-none text-(--color-primary) lg:text-[4.6rem]">{shown}</span>
            <span className="text-[17px] font-semibold leading-tight">waking days a year</span>
          </p>
          <p className="mt-2 min-h-[2.6em] text-[15px] leading-snug text-(--color-muted)">
            {days > 0 ? (
              <>
                That’s every waking hour from January 1 to <span className="font-semibold text-(--color-text)">{runsTo(days)}</span>, gone.
              </>
            ) : (
              'Nothing slips? Then come for the part where you never have to plan by hand again.'
            )}
          </p>
        </div>

        <div className="mt-3 lg:mt-0">
          <Year lost={shown} back={back} />
          <p className="mt-3 flex min-h-[2.6em] items-start gap-2 text-sm leading-snug">
            {days > 0 && (
              <>
                <i className="tour-key" aria-hidden />
                <span>
                  {back === days
                    ? `Win that back and ${days === 1 ? 'that day is' : `all ${days} days are`} yours again.`
                    : `Win back just ${WIN_BACK_MIN} minutes of it a day, and these ${back} days are yours again.`}
                </span>
              </>
            )}
          </p>
        </div>
      </div>

      <div className="h-4 lg:hidden" />
      <StepFoot back="pitch" next={() => go('hello')} nextLabel={days > 0 ? 'How do I get it back?' : 'Show me'} />
    </>
  );
}
