/**
 * Step 3: the member's own day, in order, dealt one row at a time; then the
 * thing that sets the Guild apart, a day that slips. "Pretend I lost 30
 * minutes" moves the rows on this screen the way a re-plan would. It is said
 * to be pretend, and the real plan is not touched.
 */

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { RotateCcw, TimerOff } from 'lucide-react';
import { useScheduleStore } from '../../store/useScheduleStore';
import { PAGES, WORDS } from '../../lib/names';
import { StepFoot, StepHeading } from '../StepParts';
import { loseTime, minutesToLose, planPreview } from '../tourPlan';
import { useTourStore } from '../useTourStore';

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function PlanStep() {
  const go = useTourStore((s) => s.go);
  const schedule = useScheduleStore((s) => s.schedule);
  const quests = useScheduleStore((s) => s.blockQuests);
  const until = useScheduleStore((s) => s.available?.until ?? null);
  const loading = useScheduleStore((s) => s.loading);
  const loaded = useScheduleStore((s) => s.loaded);
  const error = useScheduleStore((s) => s.error);
  const fetchPlan = useScheduleStore((s) => s.fetch);
  // The clock as this screen opened: rows do not vanish while they are being read.
  const [now] = useState(() => Date.now());
  const [lost, setLost] = useState(false);

  // Back on this step after a reload: read the plan again.
  useEffect(() => {
    if (!useScheduleStore.getState().loaded) void fetchPlan();
  }, [fetchPlan]);

  const untilMs = until ? Date.parse(until) : NaN;
  const plan = planPreview(schedule, quests, now, untilMs);

  if (!plan) {
    const waiting = !error && (loading || !loaded);
    return (
      <>
        <StepHeading title={waiting ? 'Putting it in order' : 'No plan to show yet'}>
          {waiting
            ? 'One moment.'
            : error
              ? `${error} Your quests are safe.`
              : `Nothing you added needs a time slot yet. Once you add a quest with some work in it, the ${PAGES.plan.label} page puts it in order.`}
        </StepHeading>
        {error && (
          <button type="button" onClick={() => void fetchPlan()} className="btn-quiet mt-4 min-h-11 self-start">
            <RotateCcw size={15} aria-hidden /> Try again
          </button>
        )}
        <StepFoot back="energy" next={() => go('win')} disabled={waiting} />
      </>
    );
  }

  const canPretend = plan.isToday && Number.isFinite(untilMs);
  const minutes = canPretend ? minutesToLose(plan.rows, untilMs) : 0;
  const after = lost ? loseTime(plan.rows, plan.taken, minutes, untilMs) : null;
  const off = after?.filter((r) => r.startMs === null).length ?? 0;
  const slipped =
    off === 0 ? 'It all still fits, just later' : off === plan.rows.length ? 'It moves to another day' : 'What still fits starts later, and the rest moves to another day';

  return (
    <>
      <StepHeading title={plan.isToday ? 'Your day, in order' : `${plan.day}, in order`}>
        {plan.isToday
          ? 'You don’t have to choose what’s next any more. Start at the top and ignore the rest.'
          : `Today is left alone. This is ${plan.day}, ready when you are.`}
      </StepHeading>

      <ol className="panel rows mt-5 overflow-hidden" aria-label="Your plan">
        {plan.rows.map((row, i) => {
          const moved = after?.[i];
          const gone = !!moved && moved.startMs === null;
          return (
            <motion.li
              key={row.id}
              // Off the pile and into its place, the way the example did it.
              initial={{ opacity: 0, x: i % 2 ? 44 : -44, y: 60, rotate: i % 2 ? 7 : -7, scale: 0.92 }}
              animate={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 190, damping: 20, delay: 0.15 + i * 0.13 }}
              className="flex min-h-14 items-center gap-3.5 px-3.5 py-3"
            >
              <span
                key={lost ? 'moved' : 'planned'}
                className="tnum flap w-[4.75rem] shrink-0 text-[15px]"
                style={{ color: gone ? 'var(--color-muted)' : i === 0 && !lost ? 'var(--color-primary)' : undefined }}
              >
                {gone ? 'Later' : clock(moved?.startMs ?? row.startMs)}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[15px] font-semibold leading-snug ${gone ? 'text-(--color-muted)' : ''}`}>{row.title}</span>
                <span className="block text-xs text-(--color-muted)">{gone ? 'Moves to another day' : (row.reason ?? '')}</span>
              </span>
              <span className="tnum shrink-0 text-[13px] text-(--color-muted)">{Math.round((row.endMs - row.startMs) / 60_000)}m</span>
            </motion.li>
          );
        })}
      </ol>
      {plan.more > 0 && (
        <p className="mt-2 text-[13px] text-(--color-muted)">
          {plan.more} more {plan.more === 1 ? 'has' : 'have'} a place after that.
        </p>
      )}

      <section className="mt-6">
        <h2 className="section-label">When the day slips</h2>
        <p className="mt-1.5 max-w-[34rem] text-sm leading-relaxed text-(--color-muted)" aria-live="polite">
          {lost
            ? `${slipped}. Nothing counts against you. For real, it’s one tap: ${WORDS.replan}, on the ${PAGES.plan.label} page.`
            : `It will, and that’s fine. ${WORDS.replan} on the ${PAGES.plan.label} page fits what’s left into the time that’s left.`}
        </p>
        {canPretend && (
          <button type="button" onClick={() => setLost((v) => !v)} className="btn-quiet mt-3 min-h-11">
            {lost ? <RotateCcw size={15} aria-hidden /> : <TimerOff size={15} aria-hidden />}
            {lost ? 'Back to the real plan' : `Pretend I lost ${minutes} minutes`}
          </button>
        )}
      </section>

      <div className="h-6 lg:hidden" />
      <StepFoot back="energy" next={() => go('win')} />
    </>
  );
}
