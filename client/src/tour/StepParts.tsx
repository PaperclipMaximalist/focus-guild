/** What every screen of the tour shares: its heading, and the way on. */

import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { TourStep } from './tourState';
import { useTourStore } from './useTourStore';

/** A screen's heading and its line. Focus lands here on each step, so a screen reader reads the new screen. */
export function StepHeading({ title, children, focus = true }: { title: string; children: ReactNode; focus?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus({ preventScroll: true });
  }, [focus]);
  return (
    <div className="pt-3 lg:pt-0">
      {/* Inline: the app's focus ring is unlayered, so a class cannot take it off words that are only read. */}
      <h1 ref={ref} id="tour-title" tabIndex={-1} className="page-title" style={{ outline: 'none' }}>
        {title}
      </h1>
      <p className="mt-2.5 max-w-[34rem] text-[15px] leading-relaxed text-(--color-muted)">{children}</p>
    </div>
  );
}

/** The way on, always in the same place: at the foot of the screen, within a thumb's reach. */
export function StepFoot({
  back,
  next,
  nextLabel = 'Next',
  disabled,
  busy,
  hint,
  quiet,
}: {
  back?: TourStep;
  next: () => void;
  nextLabel?: string;
  disabled?: boolean;
  busy?: boolean;
  /** Why it is not ready yet, or a nudge. */
  hint?: string;
  /** The screen has something louder to press first. */
  quiet?: boolean;
}) {
  const go = useTourStore((s) => s.go);
  return (
    <div className="sticky bottom-0 -mx-4 mt-auto bg-(--color-bg) px-4 pb-4 pt-3 sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:mt-8 lg:bg-transparent lg:p-0 edge:max-lg:pb-[calc(1rem+var(--safe-bottom))]">
      {hint && (
        <p id="tour-hint" className="mb-2 text-[13px] text-(--color-muted)">
          {hint}
        </p>
      )}
      <div className="flex items-center gap-2">
        {back && (
          <button type="button" onClick={() => go(back)} disabled={busy} className="btn-quiet min-h-11">
            <ArrowLeft size={16} aria-hidden /> Back
          </button>
        )}
        <button
          type="button"
          onClick={next}
          disabled={disabled || busy}
          aria-busy={busy || undefined}
          aria-describedby={hint ? 'tour-hint' : undefined}
          className={`${quiet ? 'btn-quiet' : 'btn-primary'} min-h-11 px-5 max-lg:flex-1`}
        >
          {nextLabel} {!busy && <ArrowRight size={16} aria-hidden className="shrink-0" />}
        </button>
      </div>
    </div>
  );
}
