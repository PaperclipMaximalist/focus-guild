/** The last screen: what was earned, and the three places worth knowing. */

import { useEffect } from 'react';
import { ArrowRight, CalendarDays, House, PenLine } from 'lucide-react';
import { useScheduleStore } from '../../store/useScheduleStore';
import { useUserStore } from '../../store/useUserStore';
import { levelFromXP, nextLevel, progressToNextLevel } from '../../lib/levels';
import { markPlanSeen } from '../../lib/welcome';
import { PAGES, WORDS } from '../../lib/names';
import { StepHeading } from '../StepParts';

const PLACES = [
  { Icon: House, name: PAGES.today.label, line: 'Opens on the one thing to do next. When in doubt, press Start.' },
  { Icon: CalendarDays, name: PAGES.plan.label, line: `The whole day in order. ${WORDS.replan} here when life happens.` },
  { Icon: PenLine, name: 'Something new?', line: 'Jot it in the box on Today. It finds its own place in the plan.' },
];

export function DoneStep({ onLeave }: { onLeave: () => void }) {
  const userId = useUserStore((s) => s.user?.id ?? null);
  const xp = useUserStore((s) => s.user?.totalXP ?? 0);
  const hasPlan = useScheduleStore((s) => s.schedule.some((b) => b.type === 'work'));
  const rank = levelFromXP(xp);
  const next = nextLevel(xp);

  // The plan was the third screen, so Today's own guide need not send them to it again.
  useEffect(() => {
    if (hasPlan) markPlanSeen(userId);
  }, [hasPlan, userId]);

  return (
    <>
      <StepHeading title={xp > 0 ? 'That’s the whole loop' : 'You’re set'}>
        {xp > 0
          ? 'Jot it, follow the plan, tick it off. Every quest you finish earns XP, and a missed day pauses your streak rather than breaking it.'
          : 'Jot it, follow the plan, tick it off. Your first finished quest earns your first XP.'}
      </StepHeading>

      <div className="panel mt-6 p-4">
        <p className="flex items-center gap-2 text-[15px] font-semibold">
          <rank.icon size={18} style={{ color: 'var(--color-rank)' }} aria-hidden /> {rank.title}
          <span className="tnum ml-auto text-[13px] font-normal text-(--color-muted)">
            {next ? `${xp} of ${next.xpRequired} XP` : `${xp} XP`}
          </span>
        </p>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-sm bg-(--color-border)" aria-hidden>
          <div className="h-full" style={{ width: `${Math.max(xp > 0 ? 2 : 0, progressToNextLevel(xp).pct)}%`, background: 'var(--color-rank)' }} />
        </div>
        {next && <p className="mt-2 text-xs text-(--color-muted)">Next rank: {next.title}</p>}
      </div>

      <ul className="mt-5 flex flex-col gap-4">
        {PLACES.map(({ Icon, name, line }) => (
          <li key={name} className="flex gap-3.5">
            <Icon size={20} className="mt-0.5 shrink-0 text-(--color-muted)" aria-hidden />
            <span>
              <span className="block text-[15px] font-semibold">{name}</span>
              <span className="block text-sm leading-relaxed text-(--color-muted)">{line}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="h-6 lg:hidden" />
      <div className="sticky bottom-0 mt-auto bg-(--color-bg) pb-4 pt-3 lg:static lg:mt-8 lg:p-0 edge:max-lg:pb-[calc(1rem+var(--safe-bottom))]">
        <button type="button" onClick={onLeave} className="btn-primary min-h-11 px-5 max-lg:w-full">
          Show me what’s first <ArrowRight size={16} aria-hidden />
        </button>
      </div>
    </>
  );
}
