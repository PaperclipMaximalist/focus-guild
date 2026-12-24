/**
 * The first-open tour: Tock walks a new member from a full head to a real
 * plan and a first finished quest, in about two minutes.
 *
 * It is done, not read. What is jotted becomes the member's own quests, the
 * energy check is today's energy check, the plan is the planner's, and the
 * XP at the end is earned. So whoever finishes it is already set up, and
 * nothing has to be cleaned away. The one pretend thing, "Pretend I lost 30
 * minutes", says so and touches nothing.
 *
 *   hello   who Tock is, and what the Guild does
 *   jot     get it out of your head, one line each
 *   energy  how much is in the tank, and how much time there is
 *   plan    the day in order, and what happens when it slips
 *   win     one two-minute thing, done now, for the first XP
 *   done    where things live
 *
 * Skip is on every screen. It opens over Today (TourHost.tsx), and again from
 * Settings or the command palette.
 */

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Compass } from 'lucide-react';
import { useDialog } from '../lib/useDialog';
import { useMascotStore } from '../store/useMascotStore';
import { useQuestStore } from '../store/useQuestStore';
import { useToastStore } from '../components/toastStore';
import { isSceneEnabled } from '../lib/scene';
import { SceneWindow } from '../lines/SceneWindow';
import { PAGES } from '../lib/names';
import { Tock } from '../components/mascot/Tock';
import type { TockFace, TockPose } from '../components/mascot/tockShapes';
import { COUNTED_STEPS, type TourStep } from './tourState';
import { useTourStore } from './useTourStore';
import { DoneStep } from './steps/DoneStep';
import { EnergyStep } from './steps/EnergyStep';
import { HelloStep } from './steps/HelloStep';
import { JotStep } from './steps/JotStep';
import { PlanStep } from './steps/PlanStep';
import { WinStep } from './steps/WinStep';

/** The ears stay off on the main page (Alex's call), so here too. Spread, so the tour does not care whether Tock still has any. */
const NO_EARS = { ears: false };

interface Mood {
  face: TockFace;
  pose?: TockPose;
}

const MOOD: Record<TourStep, Mood> = {
  hello: { face: 'happy' },
  jot: { face: 'idle' },
  energy: { face: 'idle' },
  plan: { face: 'proud' },
  win: { face: 'focused' },
  done: { face: 'delighted', pose: 'cheer' },
};

function Progress({ step }: { step: TourStep }) {
  const at = COUNTED_STEPS.indexOf(step);
  if (at < 0) return <span className="flex-1" />;
  return (
    <div className="flex flex-1 items-center gap-2.5">
      <span className="flex gap-1" aria-hidden>
        {COUNTED_STEPS.map((s, i) => (
          <span
            key={s}
            className="h-1.5 w-4 rounded-sm min-[360px]:w-6 transition-colors sm:w-8"
            style={{ background: i <= at ? 'var(--color-primary)' : 'var(--color-border)' }}
          />
        ))}
      </span>
      <span className="tnum whitespace-nowrap text-xs text-(--color-muted)">
        {at + 1} of {COUNTED_STEPS.length}
      </span>
    </div>
  );
}

export default function Tour() {
  const step = useTourStore((s) => s.record.step);
  const finish = useTourStore((s) => s.finish);
  const mascotOn = useMascotStore((s) => s.enabled);
  // The win step's tick makes Tock stamp, then cheer.
  const [sealed, setSealed] = useState<TockPose | null>(null);

  /** Off the screen, with the two-minute quest taken back if it was picked and never done. */
  const leave = () => {
    const { tiny } = useTourStore.getState().record;
    if (tiny) {
      useTourStore.getState().setTiny(null);
      // Best effort: left on the list, it is only a two-minute quest.
      void useQuestStore.getState().remove(tiny.id).catch(() => {});
    }
    finish();
  };

  const skip = () => {
    const { userId, record } = useTourStore.getState();
    leave();
    if (record.step === 'done') return;
    useToastStore.getState().push({
      icon: Compass,
      title: 'Tour skipped',
      sub: `It is in ${PAGES.settings.label} whenever you want it.`,
      variant: 'xp',
      action: { label: 'Go back', run: () => userId && useTourStore.getState().resume(userId) },
    });
  };

  const box = useDialog(true, skip);
  // Each screen starts at its top.
  useEffect(() => {
    box.current?.scrollTo({ top: 0 });
  }, [step, box]);

  const mood = MOOD[step];
  const tock = (size: number) => (
    <Tock size={size} face={sealed ? 'delighted' : mood.face} pose={sealed ?? mood.pose ?? 'hero'} wave={step === 'hello'} {...NO_EARS} />
  );

  return (
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
      tabIndex={-1}
      className="fixed inset-0 z-[190] overflow-y-auto overscroll-contain bg-(--color-bg)"
      style={{ outline: 'none' }}
    >
      <div className="mx-auto flex min-h-full w-full max-w-[60rem] flex-col px-4 pt-3 sm:px-6 lg:pt-6 edge:pt-[calc(0.75rem+var(--safe-top))]">
        <div className="flex min-h-11 items-center gap-3">
          <Progress step={step} />
          {step !== 'done' && (
            <button type="button" onClick={skip} className="btn-quiet shrink-0 whitespace-nowrap bg-transparent px-2 text-(--color-muted)">
              Skip the tour
            </button>
          )}
        </div>

        {/* The view from the guild's window: the first thing a new member sees of this place. */}
        {step === 'hello' && isSceneEnabled() && (
          <div className="mt-2" aria-hidden>
            <SceneWindow />
          </div>
        )}

        <div className="flex flex-1 flex-col lg:my-auto lg:grid lg:flex-none lg:grid-cols-[232px_minmax(0,1fr)] lg:items-center lg:gap-12 lg:py-8">
          {mascotOn && (
            <>
              <div className="hidden justify-center lg:flex">{tock(250)}</div>
              <div className="flex justify-center pt-1 lg:hidden">
                {tock(step === 'hello' ? 150 : step === 'done' ? 130 : 104)}
              </div>
            </>
          )}
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={`flex min-w-0 flex-1 flex-col ${mascotOn ? '' : 'lg:col-span-2'}`}
          >
            {step === 'hello' && <HelloStep />}
            {step === 'jot' && <JotStep />}
            {step === 'energy' && <EnergyStep />}
            {step === 'plan' && <PlanStep />}
            {step === 'win' && <WinStep onSeal={setSealed} />}
            {step === 'done' && <DoneStep onLeave={leave} />}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
