/**
 * Step 4: finish something now. A two-minute quest, picked, done away from
 * the screen, and ticked: the real completion (lib/useCompleteQuest.ts), with
 * its XP, first trophy and Undo. The quest is made when it is picked and taken
 * back if the member picks another or moves on without doing it.
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, GlassWater, LampDesk, PersonStanding } from 'lucide-react';
import { useCompleteQuest } from '../../lib/useCompleteQuest';
import { errorText } from '../../lib/api';
import { useQuestStore } from '../../store/useQuestStore';
import { StepFoot, StepHeading } from '../StepParts';
import type { GuidePose } from '../guide';
import { useTourStore } from '../useTourStore';

const TINY = [
  { title: 'Drink a glass of water', Icon: GlassWater },
  { title: 'Clear one thing off my desk', Icon: LampDesk },
  { title: 'Stand up and stretch', Icon: PersonStanding },
] as const;
const TINY_MIN = 2;
/** Long enough to see the stamp land and the XP arrive before the last screen. */
const SAVOUR_MS = 1700;
const STAMP_MS = 900;
const SPARKS = 10;

export function WinStep({ onSeal }: { onSeal: (pose: GuidePose | null) => void }) {
  const go = useTourStore((s) => s.go);
  const tiny = useTourStore((s) => s.record.tiny);
  const setTiny = useTourStore((s) => s.setTiny);
  const complete = useCompleteQuest();
  const [busy, setBusy] = useState(false);
  const [ticked, setTicked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      onSeal(null);
    },
    [onSeal],
  );

  const pick = async (title: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const quest = await useQuestStore.getState().add({ title, estimatedMinutes: TINY_MIN });
      setTiny({ id: quest.id, title });
    } catch (e) {
      setError(`Not added. ${errorText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const putBack = () => {
    if (!tiny) return;
    setTiny(null);
    // Best effort: left on the list, it is only a two-minute quest.
    void useQuestStore.getState().remove(tiny.id).catch(() => {});
  };

  const tick = async () => {
    if (!tiny || ticked) return;
    // The tick fills and the guide stamps at the tap; the server catches up.
    setTicked(true);
    onSeal('stamp');
    try {
      await complete(tiny.id);
    } catch {
      // The notice says why; the circle opens again.
      setTicked(false);
      onSeal(null);
      return;
    }
    // Done, so it is the member's: nothing takes it back now.
    setTiny(null);
    timers.current.push(
      setTimeout(() => onSeal('cheer'), STAMP_MS),
      setTimeout(() => go('done'), SAVOUR_MS),
    );
  };

  // Kept on screen while the tick is savoured, after the record has let go of it.
  const [shown, setShown] = useState(tiny);
  if (tiny && tiny !== shown) setShown(tiny);
  const current = tiny ?? (ticked ? shown : null);

  return (
    <>
      <StepHeading title="Now finish one">
        Starting is the hard part, so start tiny. Pick one, go and actually do it, then come back and tick it.
      </StepHeading>

      {current ? (
        <div className="panel next-card animate-pop-in mt-6 p-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => void tick()}
              aria-label={`Complete ${current.title}`}
              aria-pressed={ticked}
              className="relative grid h-14 w-14 shrink-0 place-items-center"
            >
              {ticked && (
                <span className="tour-burst" aria-hidden>
                  {Array.from({ length: SPARKS }, (_, i) => (
                    <i key={i} style={{ '--turn': `${(360 / SPARKS) * i}deg` } as CSSProperties} />
                  ))}
                </span>
              )}
              <span
                className={`quest-check grid h-10 w-10 place-items-center rounded-full border-2 transition-colors ${ticked ? 'is-done' : ''}`}
                style={
                  ticked
                    ? { borderColor: 'var(--color-green)', background: 'var(--color-green)', color: 'var(--color-on-primary)' }
                    : { borderColor: 'var(--color-primary)', color: 'var(--color-green)' }
                }
              >
                <Check size={22} strokeWidth={3} className={ticked ? '' : 'opacity-0 transition-opacity'} aria-hidden />
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <p className={`text-[17px] font-bold leading-snug ${ticked ? 'text-(--color-muted) line-through' : ''}`}>{current.title}</p>
              <p className="mt-0.5 text-[13px] text-(--color-muted)">{ticked ? 'Sealed.' : 'I’ll wait. Tap the circle when it’s done.'}</p>
            </div>
          </div>
          {!ticked && (
            <button type="button" onClick={putBack} className="btn-quiet mt-3 min-h-10 bg-transparent px-2 text-(--color-muted)">
              Pick another
            </button>
          )}
        </div>
      ) : (
        <ul className="panel rows mt-6 overflow-hidden">
          {TINY.map(({ title, Icon }, i) => (
            <li key={title} className="tour-rise" style={{ animationDelay: `${120 + i * 90}ms` }}>
              <button
                type="button"
                onClick={() => void pick(title)}
                aria-disabled={busy}
                className="focus-inset flex min-h-14 w-full items-center gap-3.5 px-4 text-left transition-colors hover:bg-(--color-surface2)"
              >
                <Icon size={20} className="shrink-0 text-(--color-muted)" aria-hidden />
                <span className="flex-1 text-[15px] font-semibold">{title}</span>
                <span className="tnum text-[13px] text-(--color-muted)">{TINY_MIN}m</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm" style={{ color: 'var(--color-fire)' }}>
          {error}
        </p>
      )}

      <div className="h-6 lg:hidden" />
      {!ticked && <StepFoot
        back="plan"
        next={() => {
          putBack();
          go('done');
        }}
        nextLabel="Not right now"
        quiet
      />}
    </>
  );
}
