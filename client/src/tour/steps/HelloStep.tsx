import { PileToPlan } from '../PileToPlan';
import { StepFoot, StepHeading } from '../StepParts';
import { GUIDE_NAME, GUIDE_ROLE } from '../guide';
import { useTourStore } from '../useTourStore';

/** The turn: from what it costs to what to do about it, and who will help. */
export function HelloStep() {
  const go = useTourStore((s) => s.go);
  return (
    <>
      <StepHeading title="It isn’t laziness. It’s a pile with no order.">
        I’m {GUIDE_NAME}, {GUIDE_ROLE}. Hand me the pile and I’ll hand back a day, with one clear thing to do now. In studies,
        once something unfinished had a specific plan, it stopped taking up room in people’s heads.
      </StepHeading>
      <div className="mt-5">
        <PileToPlan />
      </div>
      <div className="h-4 lg:hidden" />
      <StepFoot back="cost" next={() => go('world')} nextLabel="Get my day together" />
    </>
  );
}
