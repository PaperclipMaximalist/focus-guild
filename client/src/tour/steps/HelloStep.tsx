import { StepFoot, StepHeading } from '../StepParts';
import { useTourStore } from '../useTourStore';

export function HelloStep() {
  const go = useTourStore((s) => s.go);
  return (
    <>
      <StepHeading title="Welcome to the Guild">
        I’m Tock, the guild’s courier. Give me the pile in your head and I’ll hand it back as a day: one thing at a
        time, in an order that fits your time and energy.
      </StepHeading>
      <p className="mt-3 max-w-[34rem] text-[15px] leading-relaxed text-(--color-muted)">
        Let’s do it for real, with your own things. It takes about two minutes, and you leave with a plan.
      </p>
      <div className="h-6 lg:hidden" />
      <StepFoot next={() => go('jot')} nextLabel="Let’s go" />
    </>
  );
}
