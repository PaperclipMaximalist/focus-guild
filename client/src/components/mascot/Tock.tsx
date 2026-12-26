/**
 * Tock, the guild courier, shown at a size.
 *
 *   <Tock size={40} headOnly face="happy" />   the small mark
 *   <Tock size={150} face="idle" worlds={{ shown: 4, lit: 2 }} />   the full figure
 *
 * He is a 3D model, photographed in layers (design/mascots/pairs, bake_app.py):
 * the ring behind him, his legs, body, two hands, head, eyes and mouth, and the
 * ring in front. So little pictures make a lot of movement:
 *   - The worlds on the ring really orbit him, and pass behind him and in front
 *     of him (worlds.ts says how many there are and which are lit).
 *   - Now and then, and after a seal, his legs fold up into a ball and he hops:
 *     a strip of twelve pictures, played forwards and later backwards.
 *   - A seal swaps the hand with the stamp: up high, then down (tock.css).
 *
 * The hands for the stamp and the cheer are fetched ahead while the page is
 * quiet, so a seal only switches pictures. With reduced motion, or with
 * Scenery off in Settings, everything holds still and the legs stay out.
 *
 * `size` is the height in CSS pixels. Without a title the picture is hidden
 * from screen readers (the words beside it say what it shows).
 */

import { memo, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { isSceneEnabled, subscribeScene } from '../../lib/scene';
import { ART, FOLD_STEPS, FRAME, MARK, WORLDS, type ArtPiece } from './tockArt';
import { BLINKS, TOCK_FACES, type TockFace, type TockPose } from './tockShapes';
import { ALL_LIT, MAX_WORLDS, crossing, type Worlds } from './worlds';
import './tock-orbit.css';
import './tock.css';

/** One trip round the ring. Slow, so it stays calm beside a list. */
const ORBIT_S = 24;
/** How long he stays a ball. */
const BALL_MS = 4200;
/** At rest he folds his legs away this long after the last time: somewhere between the two. */
const BALL_REST_MS = [35_000, 70_000] as const;
/** After a seal, or when the day is complete, it comes at once. */
const BALL_SOON_MS = 350;

export interface TockProps {
  /** Height in CSS pixels. */
  size: number;
  face?: TockFace;
  pose?: TockPose;
  /** The worlds round him: how many, and how many are lit (full figure only). */
  worlds?: Worlds;
  /** Wave a hand (a newcomer's hello; full figure only). */
  wave?: boolean;
  /** The small head mark instead of the full figure. */
  headOnly?: boolean;
  /** Read out by screen readers; leave out when the words beside the picture say it. */
  title?: string;
  className?: string;
}

const REDUCE = '(prefers-reduced-motion: reduce)';
const subscribeReduce = (cb: () => void) => {
  const mq = window.matchMedia?.(REDUCE);
  mq?.addEventListener('change', cb);
  return () => mq?.removeEventListener('change', cb);
};
const readReduce = () => !!window.matchMedia?.(REDUCE).matches;

const box = ([left, top, width, height]: ArtPiece['at']): CSSProperties => ({
  left: `${left}%`,
  top: `${top}%`,
  width: `${width}%`,
  height: `${height}%`,
});

function Piece({ art, className }: { art: ArtPiece; className?: string }) {
  return <img src={art.src} alt="" draggable={false} decoding="async" className={className} style={box(art.at)} />;
}

/** The eyes or the mouth of one face, out of a strip of all of them. */
function FacePart({ art, face, blink }: { art: ArtPiece; face: TockFace; blink?: boolean }) {
  const i = TOCK_FACES.indexOf(face);
  return (
    <span
      className={`tock-face ${blink && BLINKS.has(face) ? 'tock-blink' : ''}`}
      style={{
        ...box(art.at),
        backgroundImage: `url("${art.src}")`,
        backgroundSize: `${TOCK_FACES.length * 100}% 100%`,
        backgroundPosition: `${(i / (TOCK_FACES.length - 1)) * 100}% 0`,
      }}
    />
  );
}

/** The worlds. Each is there once and orbits by CSS; which side of him it is on is set here, at each crossing. */
function Orbit({ shown, lit, still }: Worlds & { still: boolean }) {
  const [w, h] = WORLDS.size;
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  // A timer for each crossing (twice a trip), not an animation: a second one that switches
  // sides would keep a phone's main thread busy on every frame.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const sort = () => {
      let next = Infinity;
      for (const el of refs.current) {
        const a = el?.getAnimations?.()[0];
        if (!el || !a) continue;
        const { side, wait } = crossing(Number(a.effect?.getComputedTiming().progress ?? 0), ORBIT_S * 1000);
        if (el.dataset.side !== side) el.dataset.side = side;
        next = Math.min(next, wait);
      }
      if (!still && next < Infinity) t = setTimeout(sort, next + 30);
    };
    sort();
    // A page left in the background runs its timers late.
    document.addEventListener('visibilitychange', sort);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', sort);
    };
  }, [shown, still]);
  return (
    <>
      {Array.from({ length: shown }, (_, k) => (
        <span
          key={k}
          ref={(el) => {
            refs.current[k] = el;
          }}
          className="tock-world"
          style={{ ...box([50 - w / 2, 50 - h / 2, w, h]), animationDelay: `${(-ORBIT_S * (k + 0.3)) / shown}s`, animationDuration: `${ORBIT_S}s` }}
        >
          <i
            data-lit={k < lit || undefined}
            style={{
              backgroundImage: `url("${WORLDS.src}")`,
              backgroundSize: `${MAX_WORLDS * 100}% 200%`,
              backgroundPosition: `${(k / (MAX_WORLDS - 1)) * 100}% ${k < lit ? 100 : 0}%`,
            }}
          />
        </span>
      ))}
    </>
  );
}

/** The flash and rays of a seal, played once by tock.css as the stamp lands. */
function SealFlash() {
  const [left, top, width, height] = ART.nearDown.at;
  const x = ((left + width * SEAL_X) / 100) * FRAME.w;
  const y = ((top + height) / 100) * FRAME.h - 14;
  return (
    <svg className="tock-fx" viewBox={`0 0 ${FRAME.w} ${FRAME.h}`}>
      <g style={{ transformOrigin: `${x}px ${y}px` }}>
        <ellipse cx={x} cy={y} rx={96} ry={26} fill="#FF3DA8" opacity={0.35} />
        <ellipse cx={x} cy={y} rx={66} ry={16} fill="#FFD3EC" opacity={0.7} />
        <g stroke="#FF8FCB" strokeWidth={7} strokeLinecap="round">
          {[-158, -128, -52, -22].map((a) => {
            const cos = Math.cos((a * Math.PI) / 180);
            const sin = Math.sin((a * Math.PI) / 180);
            return <line key={a} x1={x + cos * 88} y1={y + sin * 74} x2={x + cos * 122} y2={y + sin * 108} />;
          })}
        </g>
      </g>
    </svg>
  );
}
/** Where the seal's middle is across the lowered hand's picture. */
const SEAL_X = 0.62;

/** Whether his legs are out, folding in, or coming out again. */
function useBall(pose: TockPose, still: boolean): 'in' | 'out' | undefined {
  const [ball, setBall] = useState<'in' | 'out' | undefined>(undefined);
  const lastPose = useRef(pose);
  useEffect(() => {
    const was = lastPose.current;
    lastPose.current = pose;
    if (still || pose === 'stamp') return;
    let t: ReturnType<typeof setTimeout>;
    const wait = (ms: number) => {
      t = setTimeout(() => {
        if (document.hidden) return wait(BALL_REST_MS[0]);
        setBall('in');
        t = setTimeout(() => {
          setBall('out');
          rest();
        }, BALL_MS);
      }, ms);
    };
    const rest = () => wait(BALL_REST_MS[0] + Math.random() * (BALL_REST_MS[1] - BALL_REST_MS[0]));
    if (was === 'stamp' || pose === 'cheer') wait(BALL_SOON_MS);
    else rest();
    return () => {
      clearTimeout(t);
      setBall((b) => (b === 'in' ? 'out' : b));
    };
  }, [pose, still]);
  return still ? undefined : ball;
}

/** The hands a seal or a cheer needs, fetched once the page is quiet (never where Tock holds still). */
function useSpareHands(needed: boolean, still: boolean): boolean {
  const [ready, setReady] = useState(needed);
  if (needed && !ready) setReady(true);
  useEffect(() => {
    if (ready || still) return;
    const add = () => setReady(true);
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(add, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(add, 1200);
    return () => clearTimeout(t);
  }, [ready, still]);
  return ready;
}

function Figure({ size, face, pose, worlds, wave }: { size: number; face: TockFace; pose: TockPose; worlds: Worlds; wave: boolean }) {
  const reduce = useSyncExternalStore(subscribeReduce, readReduce, () => false);
  const scenery = useSyncExternalStore(subscribeScene, isSceneEnabled, () => true);
  const still = reduce || !scenery;
  const ball = useBall(pose, still);
  const open = wave || pose === 'cheer';
  const spare = useSpareHands(open || pose !== 'hero', reduce);

  return (
    <div
      className="tock-art"
      data-pose={pose}
      data-face={face}
      data-wave={wave || undefined}
      data-ball={ball}
      data-still={still || undefined}
      style={{ width: Math.round((size * FRAME.w) / FRAME.h), height: size }}
    >
      <Piece art={ART.ringBack} />
      {pose === 'stamp' && <SealFlash />}
      <div className="tock-lean">
        <div className="tock-bob">
          <span
            className="tock-legs"
            style={{
              ...box(ART.legs.at),
              backgroundImage: `url("${ART.legs.src}")`,
              backgroundSize: `${FOLD_STEPS * 100}% 100%`,
              animationTimingFunction: `steps(${FOLD_STEPS - 1})`,
            }}
          />
          <Piece art={ART.body} />
          <Piece art={ART.nearHold} className="tock-near tock-near-hold" />
          {spare && <Piece art={ART.nearUp} className="tock-near tock-near-up" />}
          {spare && <Piece art={ART.nearDown} className="tock-near tock-near-down" />}
          <Piece art={ART.head} />
          <FacePart art={ART.mouth} face={face} />
          <FacePart art={ART.eyes} face={face} blink />
          <Piece art={open ? ART.farOpen : ART.farSlip} className="tock-far" />
        </div>
      </div>
      <Piece art={ART.ringFront} className="tock-ring-front" />
      <Orbit {...worlds} still={still} />
    </div>
  );
}

function TockImpl({ size, face = 'idle', pose = 'hero', worlds = ALL_LIT, wave = false, headOnly = false, title, className }: TockProps) {
  const label = title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true };
  return (
    <span className={`inline-block shrink-0 ${className ?? ''}`} {...label}>
      {headOnly ? (
        <span className="tock-art block" data-head="" data-face={face} style={{ width: Math.round((size * MARK.w) / MARK.h), height: size }}>
          <img src={MARK.src} alt="" draggable={false} style={{ inset: 0, width: '100%', height: '100%' }} />
          <FacePart art={MARK.mouth} face={face} />
          <FacePart art={MARK.eyes} face={face} blink />
        </span>
      ) : (
        <Figure size={size} face={face} pose={pose} worlds={worlds} wave={wave} />
      )}
    </span>
  );
}

export const Tock = memo(TockImpl);
