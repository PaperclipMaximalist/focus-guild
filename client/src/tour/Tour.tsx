/**
 * The first-open tour: from "where does the time go?" to a real plan and a
 * first finished quest, in a few minutes. Why it is built the way it is:
 * docs/FIRST_OPEN_TOUR.md.
 *
 * After the pitch it is done, not read. What is jotted becomes the member's own quests, the
 * energy check is today's energy check, the plan is the planner's, and the
 * XP at the end is earned. So whoever finishes it is already set up, and
 * nothing has to be cleaned away. The one pretend thing, "Pretend I lost 30
 * minutes", says so and touches nothing.
 *
 *   pitch   where time goes, in four published numbers
 *   cost    what that is for this member, on their own number
 *   hello   the way out: a pile becomes a day, and who does it
 *   world   which look to focus in, by feel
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
import { allLines } from '../lines/current';
import { Backdrop } from '../lines/Dressing';
import { PAGES } from '../lib/names';
import { Guide, type GuideFace, type GuidePose } from './guide';
import { COUNTED_STEPS, type TourStep } from './tourState';
import { useTourStore } from './useTourStore';
import { CostStep } from './steps/CostStep';
import { DoneStep } from './steps/DoneStep';
import { EnergyStep } from './steps/EnergyStep';
import { HelloStep } from './steps/HelloStep';
import { JotStep } from './steps/JotStep';
import { PitchStep } from './steps/PitchStep';
import { PlanStep } from './steps/PlanStep';
import { WinStep } from './steps/WinStep';
import { WorldStep } from './steps/WorldStep';
import './tour.css';

interface Mood {
  face: GuideFace;
  pose?: GuidePose;
}

/** How the guide stands on each screen. The pitch and the worlds have the screen to themselves. */
const MOOD: Record<TourStep, Mood | null> = {
  pitch: null,
  cost: null,
  world: null,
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
  const forward = useTourStore((s) => s.forward);
  const mascotOn = useMascotStore((s) => s.enabled);
  // The win step's tick makes the guide stamp, then cheer.
  const [sealed, setSealed] = useState<GuidePose | null>(null);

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
  // The worlds are fetched while the screen before them is read, so they are there to be picked from.
  useEffect(() => {
    if (step === 'hello') void allLines();
  }, [step]);

  const mood = mascotOn ? MOOD[step] : null;
  const guide = (size: number) =>
    mood && <Guide size={size} face={sealed ? 'delighted' : mood.face} pose={sealed ?? mood.pose ?? 'hero'} wave={step === 'hello'} />;

  return (
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
      tabIndex={-1}
      className="fixed inset-0 z-[190] overflow-y-auto overflow-x-hidden overscroll-contain bg-(--color-bg)"
      // Its own stack, so the world's backdrop lies on this ground and under these words.
      style={{ outline: 'none', isolation: 'isolate' }}
    >
      <Backdrop />
      <div className="mx-auto flex min-h-full w-full max-w-[60rem] flex-col px-4 pt-3 sm:px-6 lg:pt-6 edge:pt-[calc(0.75rem+var(--safe-top))]">
        <div className="flex min-h-11 items-center gap-3">
          <Progress step={step} />
          {step !== 'done' && (
            <button type="button" onClick={skip} className="btn-quiet shrink-0 whitespace-nowrap bg-transparent px-2 text-(--color-muted)">
              Skip the tour
            </button>
          )}
        </div>

        <div
          className={`flex flex-1 flex-col lg:my-auto lg:flex-none lg:py-8 ${
            mood ? 'lg:grid lg:grid-cols-[232px_minmax(0,1fr)] lg:items-center lg:gap-12' : ''
          }`}
        >
          {mood && (
            <>
              <div className="tour-rise hidden justify-center lg:flex">{guide(250)}</div>
              <div className="tour-rise flex justify-center pt-1 lg:hidden">{guide(step === 'done' ? 130 : 104)}</div>
            </>
          )}
          <motion.div
            key={step}
            // Each screen swings in from the side it lies on.
            initial={{ opacity: 0, x: forward ? 56 : -56, rotateY: forward ? 9 : -9, transformPerspective: 1100 }}
            animate={{ opacity: 1, x: 0, rotateY: 0, transformPerspective: 1100 }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            className="flex min-w-0 flex-1 flex-col"
          >
            {step === 'pitch' && <PitchStep />}
            {step === 'cost' && <CostStep />}
            {step === 'hello' && <HelloStep />}
            {step === 'world' && <WorldStep />}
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
