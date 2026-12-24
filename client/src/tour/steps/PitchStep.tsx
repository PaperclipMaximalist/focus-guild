/**
 * The first thing a new member sees: where time goes, in four published
 * numbers. They turn over one after another and count up, each beside a small
 * drawing of what it means. It frightens a little on purpose, so the way on is
 * always in reach and the next two screens lead out of it.
 */

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { StepFoot, StepHeading } from '../StepParts';
import { TIME_FACTS, type TimeFact } from '../pitch';
import { useCount } from '../useCount';
import { useTourStore } from '../useTourStore';

const DEAL_MS = 380;
const COUNT_MS = 1100;

/** What the number means, drawn: a third of a dial, a hopping light, a line that wanders off, a day with a bite out of it. */
function Motif({ id }: { id: TimeFact['id'] }) {
  if (id === 'screens') {
    return (
      <svg viewBox="0 0 96 24" className="tour-motif">
        {Array.from({ length: 24 }, (_, h) => (
          <rect key={h} x={h * 4} y="5" width="3" height="14" className={h < 8 ? 'tour-hour is-gone' : 'tour-hour'} style={{ animationDelay: `${600 + h * 70}ms` }} />
        ))}
      </svg>
    );
  }
  if (id === 'switching') {
    return (
      <svg viewBox="0 0 96 24" className="tour-motif">
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={i} x={i * 16.4} y="5" width="13" height="14" rx="1.5" className="tour-tab" style={{ animationDelay: `${((i * 5) % 6) * 0.45}s` }} />
        ))}
      </svg>
    );
  }
  if (id === 'interrupted') {
    return (
      <svg viewBox="0 0 96 24" className="tour-motif">
        <path d="M0 12H28" className="tour-line" />
        <path d="M28 12C34 -4 42 26 50 10S62 24 68 12" className="tour-line is-lost" pathLength="1" />
        <path d="M68 12H96" className="tour-line" />
        <circle r="3.4" className="tour-dot" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 96 24" className="tour-motif">
      <rect x="0" y="5" width="96" height="14" className="tour-day" />
      <rect x="0" y="5" width="34" height="14" className="tour-bite" />
    </svg>
  );
}

function FactCard({ fact, i }: { fact: TimeFact; i: number }) {
  const k = useCount(1, { from: 0, ms: COUNT_MS, delay: 250 + i * DEAL_MS });
  return (
    <li className="panel tour-flip flex flex-col px-3.5 py-3.5 sm:px-4 sm:py-4" style={{ animationDelay: `${i * DEAL_MS}ms` }}>
      <Motif id={fact.id} />
      <p className="tnum mt-3 whitespace-nowrap text-[1.7rem] font-bold leading-none text-(--color-primary) sm:text-[2.1rem]">
        <span aria-hidden>{fact.at(k)}</span>
        <span className="sr-only">{fact.at(1)}</span>
      </p>
      <p className="mt-2 text-[13px] leading-snug text-(--color-text) sm:text-sm">{fact.line}</p>
    </li>
  );
}

export function PitchStep() {
  const go = useTourStore((s) => s.go);
  const [open, setOpen] = useState(false);
  const sources = [...new Map(TIME_FACTS.map((f) => [f.source.url, f.source])).values()];
  return (
    <>
      <StepHeading title="Where does the time go?">
        Mostly in pieces too small to notice. Then it’s 11 pm, and the one thing that mattered hasn’t been started.
      </StepHeading>

      <ul className="mt-5 grid grid-cols-2 gap-3 lg:mt-7 lg:grid-cols-4 lg:gap-4">
        {TIME_FACTS.map((fact, i) => (
          <FactCard key={fact.id} fact={fact} i={i} />
        ))}
      </ul>

      <div className="mt-3 text-[13px] text-(--color-muted)">
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="btn-quiet min-h-11 bg-transparent px-3 text-(--color-muted)">
          Where these come from
          <ChevronDown size={15} aria-hidden className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && (
          <ul className="animate-pop-in flex flex-col gap-1.5 px-3 pb-2">
            {sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="h-4 lg:hidden" />
      <StepFoot next={() => go('cost')} nextLabel="What’s it costing me?" />
    </>
  );
}
