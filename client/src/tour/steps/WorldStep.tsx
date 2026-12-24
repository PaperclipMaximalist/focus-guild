/**
 * Pick the world to focus in, by feel. A tap changes the whole app there and
 * then: the new world opens out from the finger. It is the same choice as
 * Settings → Experience (lines/current.ts), saved on this device, and one is
 * already chosen, so nobody has to decide to go on.
 */

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { Check, Dices } from 'lucide-react';
import { isSceneEnabled } from '../../lib/scene';
import { sfxClick } from '../../lib/sfx';
import { PAGES, WORDS } from '../../lib/names';
import { allLines, chooseLine, currentLine, subscribeLine } from '../../lines/current';
import { mountLayers } from '../../lines/engine';
import { SceneWindow } from '../../lines/SceneWindow';
import type { Line, SceneFrame } from '../../lines/types';
import { StepFoot, StepHeading } from '../StepParts';
import { worldsOf, type World } from '../worlds';
import { useTourStore } from '../useTourStore';

/** The size a small picture is composed at; the card then shows it smaller. */
const THUMB = { w: 380, h: 214 };

function WorldPicture({ line }: { line: Line }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    return mountLayers<SceneFrame>({
      canvas: ref.current,
      layers: line.scene,
      extend: (base) => ({ ...base, visitor: { phase: 'stopped', k: 1 } }),
      size: THUMB,
      still: true,
      maxDpr: 1,
    });
  }, [line]);
  return <canvas ref={ref} className="block aspect-video w-full" style={{ background: line.scene.sky }} aria-hidden />;
}

/** Changes the world, opening the new one out from a point where the browser can. */
function enter(id: string, x: number, y: number) {
  if (id === currentLine().id) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || !document.startViewTransition) {
    void chooseLine(id);
    return;
  }
  const root = document.documentElement;
  root.style.setProperty('--tour-x', `${x}px`);
  root.style.setProperty('--tour-y', `${y}px`);
  root.dataset.tourReveal = id;
  const change = document.startViewTransition(async () => {
    await chooseLine(id);
    // One turn for the screen to be drawn in the new world before it is photographed.
    await new Promise((r) => setTimeout(r, 40));
  });
  // Cut short by the next tap: that one is in charge of the mark by then.
  change.finished
    .catch(() => {})
    .finally(() => {
      if (root.dataset.tourReveal === id) delete root.dataset.tourReveal;
    });
}

const tilt = (e: PointerEvent<HTMLElement>) => {
  if (e.pointerType !== 'mouse') return;
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--tilt-y', `${((e.clientX - r.left) / r.width - 0.5) * 16}deg`);
  e.currentTarget.style.setProperty('--tilt-x', `${((e.clientY - r.top) / r.height - 0.5) * -14}deg`);
};
const level = (e: PointerEvent<HTMLElement>) => {
  e.currentTarget.style.removeProperty('--tilt-x');
  e.currentTarget.style.removeProperty('--tilt-y');
};

export function WorldStep() {
  const go = useTourStore((s) => s.go);
  const [worlds, setWorlds] = useState<World[]>([]);
  const [chosen, setChosen] = useState(currentLine());
  useEffect(() => {
    let alive = true;
    void allLines().then((all) => alive && setWorlds(worldsOf(all)));
    const stop = subscribeLine(() => setChosen(currentLine()));
    return () => {
      alive = false;
      stop();
    };
  }, []);

  const now = worldsOf([chosen])[0]!;
  const pick = (id: string, e: MouseEvent<HTMLElement>) => {
    sfxClick();
    const r = e.currentTarget.getBoundingClientRect();
    // From the keyboard a click has no place: open from the middle of the button.
    enter(id, e.detail ? e.clientX : r.left + r.width / 2, e.detail ? e.clientY : r.top + r.height / 2);
  };
  const surprise = (e: MouseEvent<HTMLElement>) => {
    const others = worlds.filter((w) => w.id !== chosen.id);
    const one = others[Math.floor(Math.random() * others.length)];
    if (one) pick(one.id, e);
  };

  return (
    // On a laptop the worlds stand beside the window, so the way on is in view without scrolling.
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-x-10">
      <div className="lg:self-end">
        <StepHeading title="Pick the world you want to focus in">
          Go by feel. They all do the same things, and you can change worlds any time in {PAGES.settings.label}.
        </StepHeading>

        {isSceneEnabled() && (
          <div className="mt-4" aria-hidden>
            <SceneWindow />
          </div>
        )}
        <p className="mt-3 text-[15px] leading-snug" aria-live="polite">
          <span className="font-semibold">{now.name}.</span> <span className="text-(--color-muted)">{now.feel}</span>
        </p>
      </div>

      <div role="group" aria-label="Worlds" className="mt-4 grid grid-cols-2 gap-3 sm:max-lg:grid-cols-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0" style={{ perspective: 1100 }}>
        {(worlds.length ? worlds : [null, null, null, null, null, null, null]).map((w, i) =>
          w ? (
            <button
              key={w.id}
              type="button"
              aria-pressed={w.id === chosen.id}
              onClick={(e) => pick(w.id, e)}
              onPointerMove={tilt}
              onPointerLeave={level}
              className={`tour-world ${w.id === chosen.id ? 'is-on' : ''}`}
              style={{ animationDelay: `${i * 55}ms` }}
            >
              <WorldPicture line={w.line} />
              <span className="flex items-center gap-2 px-2.5 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold leading-tight">{w.mood}</span>
                  <span className="block truncate text-xs text-(--color-muted)">{w.name}</span>
                </span>
                {w.id === chosen.id && <Check size={17} strokeWidth={3} className="shrink-0 text-(--color-primary)" aria-hidden />}
              </span>
            </button>
          ) : (
            <div key={i} className="skeleton aspect-[4/3]" />
          ),
        )}
        {worlds.length > 1 && (
          <button type="button" onClick={surprise} className="tour-world is-dice" style={{ animationDelay: `${worlds.length * 55}ms` }}>
            <Dices size={26} aria-hidden />
            <span className="text-sm font-semibold">{WORDS.pickOne}</span>
          </button>
        )}
      </div>

      <div className="h-6 lg:hidden" />
      <div className="contents lg:block">
        <StepFoot back="hello" next={() => go('jot')} nextLabel="Focus here" />
      </div>
    </div>
  );
}
