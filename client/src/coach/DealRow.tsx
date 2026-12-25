/** On the timer after "I'm stuck": what was agreed, and once the minutes are in, that it was kept. */

import type { ActiveSession } from '../store/useTimerStore';

export function DealRow({ deal, kept }: { deal: NonNullable<ActiveSession['deal']>; kept: boolean }) {
  return (
    <p className="mx-auto mt-6 max-w-sm px-4 text-center text-[15px] font-semibold [text-wrap:balance]" role="status">
      {kept && deal.partial ? 'That was the deal. Stop here, or keep going.' : deal.line}
    </p>
  );
}
