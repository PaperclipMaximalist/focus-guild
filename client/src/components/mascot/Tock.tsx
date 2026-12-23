/**
 * Tock, the guild courier, shown at a size.
 *
 *   <Tock size={40} headOnly face="happy" />   the small mark
 *   <Tock size={150} face="idle" pose="hero" rings={[0.6, 0.3, 1]} />   the full figure
 *
 * He is a 3D model, photographed (design/mascots/tock3d). Each pose is four
 * pictures laid over each other: the body, a strip of faces, and the two
 * hands, which float beside him with what they hold. So a new face is a
 * different part of a picture already there, and the hands drift on their own.
 * The day's rings are drawn here, under him, because they show live numbers.
 *
 * A pose's pictures load the first time it is shown. Each pose shown so far
 * stays in place, hidden when it is not the pose, and the stamp is fetched
 * ahead while the page is quiet, so a seal only switches layers. Rings ease to
 * new values on the elements already drawn; under reduced motion they jump.
 *
 * `size` is the height in CSS pixels. Without a title the picture is hidden
 * from screen readers (the words beside it say what it shows).
 */

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import mark from './art/mark.webp?no-inline';
import markFace from './art/mark-face.webp?no-inline';
import { ringDot, ringPath, setRingValues } from './dayRings';
import { ART, FRAME, MARK, RING_AT, type ArtPiece } from './tockArt';
import { BLINKS, RING_COLORS, TOCK_FACES, type TockFace, type TockPose } from './tockShapes';
import './tock.css';

/** How long a ring takes to ease to a new value. */
const RING_MS = 600;
/** A ring that rises this soon after a seal pulses once. */
const PULSE_WINDOW_MS = 4000;
const PULSE_MS = 760;

type Rings = readonly [number, number, number];
const EMPTY: Rings = [0, 0, 0];

export interface TockProps {
  /** Height in CSS pixels. */
  size: number;
  face?: TockFace;
  pose?: TockPose;
  /** The three day rings, 0 to 1 (full figure only). */
  rings?: Rings;
  /** Rings that ask nothing today, drawn dim (full figure only). */
  dim?: readonly [boolean, boolean, boolean];
  /** Bumped on every seal: a ring that rises just after it pulses once (full figure only). */
  seal?: number;
  /** Wave a hand (a newcomer's hello; full figure only). */
  wave?: boolean;
  /** The small head mark instead of the full figure. */
  headOnly?: boolean;
  /** Read out by screen readers; leave out when the words beside the picture say it. */
  title?: string;
  className?: string;
}

const prefersReduced = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

const box = ([left, top, width, height]: ArtPiece['at']): CSSProperties => ({
  left: `${left}%`,
  top: `${top}%`,
  width: `${width}%`,
  height: `${height}%`,
});

/** One face out of a strip of all of them. */
function Face({ art, face }: { art: ArtPiece; face: TockFace }) {
  const i = TOCK_FACES.indexOf(face);
  return (
    <span
      className={`tock-face ${BLINKS.has(face) ? 'tock-blink' : ''}`}
      style={{
        ...box(art.at),
        backgroundImage: `url("${art.src}")`,
        backgroundSize: `${TOCK_FACES.length * 100}% 100%`,
        backgroundPosition: `${(i / (TOCK_FACES.length - 1)) * 100}% 0`,
      }}
    />
  );
}

function Piece({ art, className }: { art: ArtPiece; className?: string }) {
  return <img src={art.src} alt="" draggable={false} decoding="async" className={className} style={box(art.at)} />;
}

/** The three rings he floats over: a faint track, the lit part with its glow, a dot at its leading end. */
function DayRings() {
  return (
    <svg className="tock-rings" viewBox={`0 0 ${FRAME.w} ${FRAME.h}`}>
      {RING_AT.map(([cx, cy, rx, ry], i) => {
        const r = { cx, cy, rx, ry };
        const d = ringPath(r);
        const n = i + 1;
        const arc = { d, pathLength: 100, fill: 'none', stroke: RING_COLORS[i], 'data-ring': n, 'data-part': 'arc', strokeDasharray: '0 200', opacity: 0 };
        const dot = ringDot(r, 0);
        return (
          <g key={n} data-day-ring={n}>
            <path d={d} fill="none" stroke={RING_COLORS[i]} strokeWidth={6} opacity={0.2} />
            <g className="tock-ring-glow">
              <path {...arc} strokeWidth={26} strokeOpacity={0.12} />
              <path {...arc} strokeWidth={16} strokeOpacity={0.22} />
            </g>
            <path {...arc} strokeWidth={8} strokeLinecap="round" />
            <path {...arc} stroke="#fff" strokeOpacity={0.75} strokeWidth={2.6} strokeLinecap="round" />
            <circle data-ring={n} data-part="dot" data-cx={cx} data-cy={cy} data-rx={rx} data-ry={ry} cx={dot.cx} cy={dot.cy} opacity={0} r={7} fill="#fff" stroke={RING_COLORS[i]} strokeWidth={3} />
          </g>
        );
      })}
    </svg>
  );
}

/** Where the seal lands in the stamp pose, for the flash. */
const HIT = { x: 438, y: 548 };
/** The flash and rays of a seal, played once by tock.css as the stamp lands. */
function SealFlash() {
  return (
    <svg className="tock-fx" viewBox={`0 0 ${FRAME.w} ${FRAME.h}`}>
      <g style={{ transformOrigin: `${HIT.x}px ${HIT.y}px` }}>
        <ellipse cx={HIT.x} cy={HIT.y} rx={96} ry={26} fill="#FF3DA8" opacity={0.35} />
        <ellipse cx={HIT.x} cy={HIT.y} rx={66} ry={16} fill="#FFD3EC" opacity={0.7} />
        <g stroke="#FF8FCB" strokeWidth={7} strokeLinecap="round">
          {[-158, -128, -52, -22].map((a) => {
            const x = Math.cos((a * Math.PI) / 180);
            const y = Math.sin((a * Math.PI) / 180);
            return <line key={a} x1={HIT.x + x * 88} y1={HIT.y + y * 74} x2={HIT.x + x * 122} y2={HIT.y + y * 108} />;
          })}
        </g>
      </g>
    </svg>
  );
}

/** What is drawn: the poses, the wave (a hello), and the moment before the stamp comes down. */
type Layer = keyof typeof ART;
const layersFor = (pose: TockPose, wave: boolean): readonly Layer[] =>
  pose === 'stamp' ? ['windup', 'stamp'] : pose === 'hero' && wave ? ['wave'] : [pose];
/** The layers kept, in a steady order so a new one never moves the others. */
const ORDER: readonly Layer[] = ['hero', 'wave', 'cheer', 'windup', 'stamp'];
const STAMP: readonly Layer[] = ['windup', 'stamp'];

function PoseLayer({ layer, face, on }: { layer: Layer; face: TockFace; on: boolean }) {
  const art = ART[layer];
  return (
    <div className="tock-layer" data-layer={layer} data-on={on || undefined}>
      {layer === 'stamp' && <SealFlash />}
      <div className="tock-bob">
        <Piece art={art.body} />
        <Face art={art.face} face={face} />
      </div>
      <Piece art={art.far} className="tock-hand tock-hand-far" />
      <Piece art={art.near} className="tock-hand tock-hand-near" />
    </div>
  );
}

interface FigureProps {
  size: number;
  face: TockFace;
  pose: TockPose;
  rings: Rings;
  dim?: readonly [boolean, boolean, boolean];
  seal?: number;
  wave?: boolean;
}

function Figure({ size, face, pose, rings, dim, seal = 0, wave = false }: FigureProps) {
  const host = useRef<HTMLDivElement | null>(null);
  // The rings as they are on screen now, so a newly drawn pose starts from them.
  const shown = useRef<number[]>([...EMPTY]);
  // When the last seal came (performance.now()), so the ring it raised pulses.
  const sealAt = useRef(-Infinity);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstSeal = useRef(seal);
  useEffect(() => {
    if (seal !== firstSeal.current) sealAt.current = performance.now();
  }, [seal]);
  useEffect(() => () => {
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
  }, []);

  // Back from the stamp to standing: a short settle rather than a cut.
  const prevPose = useRef(pose);
  const [settle, setSettle] = useState(false);
  useEffect(() => {
    const was = prevPose.current;
    prevPose.current = pose;
    if (was !== 'stamp' || pose === 'stamp' || prefersReduced()) return;
    setSettle(true);
    const t = setTimeout(() => setSettle(false), 300);
    return () => clearTimeout(t);
  }, [pose]);

  // Every layer shown so far stays in place, hidden when it is not the pose,
  // so going back to it costs nothing. The stamp's pictures are fetched ahead,
  // once the page is quiet, so the first seal does not wait for them (not
  // under reduced motion, where Tock never stamps).
  const now = layersFor(pose, wave);
  const [kept, setKept] = useState<readonly Layer[]>(now);
  // A layer seen for the first time is kept from now on (state adjusted while rendering).
  if (now.some((l) => !kept.includes(l))) setKept([...new Set([...kept, ...now])]);
  const layers = useMemo(() => ORDER.filter((l) => kept.includes(l)), [kept]);
  useEffect(() => {
    if (kept.includes('stamp') || prefersReduced()) return;
    const add = () => setKept((k) => [...new Set([...k, ...STAMP])]);
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(add, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(add, 1200);
    return () => clearTimeout(t);
  }, [kept]);

  // The rings show where they are before the first paint.
  useLayoutEffect(() => {
    if (host.current) setRingValues(host.current, shown.current);
  }, []);

  const [r1, r2, r3] = rings;
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const from = [...shown.current];
    const to = [r1, r2, r3];
    if (from.every((v, i) => v === to[i])) return;
    // A ring a seal just raised pulses once (not on the first load, not under reduced motion).
    const rose = to.map((v, i) => (v > from[i]! + 0.001 ? String(i + 1) : '')).filter(Boolean);
    if (rose.length && performance.now() - sealAt.current < PULSE_WINDOW_MS && !prefersReduced()) {
      el.removeAttribute('data-pulse');
      void el.getBoundingClientRect(); // restart the animation if it is still running
      el.setAttribute('data-pulse', rose.join(' '));
      if (pulseTimer.current) clearTimeout(pulseTimer.current);
      pulseTimer.current = setTimeout(() => el.removeAttribute('data-pulse'), PULSE_MS);
    }
    if (prefersReduced()) {
      shown.current = to;
      setRingValues(el, to);
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = easeOut(Math.min(1, Math.max(0, t - t0) / RING_MS));
      shown.current = from.map((v, i) => v + (to[i]! - v) * k);
      setRingValues(el, shown.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [r1, r2, r3]);

  return (
    <div
      ref={host}
      className="tock-art"
      data-pose={pose}
      data-face={face}
      data-dim={dim ? dim.map((d, i) => (d ? String(i + 1) : '')).filter(Boolean).join(' ') || undefined : undefined}
      data-wave={wave || undefined}
      data-settle={settle || undefined}
      style={{ width: Math.round((size * FRAME.w) / FRAME.h), height: size }}
    >
      <DayRings />
      {layers.map((l) => (
        <PoseLayer key={l} layer={l} face={face} on={now.includes(l)} />
      ))}
    </div>
  );
}

function TockImpl({ size, face = 'idle', pose = 'hero', rings = EMPTY, dim, seal, wave, headOnly = false, title, className }: TockProps) {
  const label = title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true };
  return (
    <span className={`inline-block shrink-0 ${className ?? ''}`} {...label}>
      {headOnly ? (
        <span className="tock-art block" data-head="" data-face={face} style={{ width: Math.round((size * MARK.w) / MARK.h), height: size }}>
          <img src={mark} alt="" draggable={false} style={{ inset: 0, width: '100%', height: '100%' }} />
          <Face art={{ src: markFace, at: MARK.face }} face={face} />
        </span>
      ) : (
        <Figure size={size} face={face} pose={pose} rings={rings} dim={dim} seal={seal} wave={wave} />
      )}
    </span>
  );
}

export const Tock = memo(TockImpl);
