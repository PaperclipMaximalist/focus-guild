/**
 * Tock, the guild courier, drawn at a size.
 *
 *   <Tock size={40} headOnly face="happy" />   the small mark (ships with the first load)
 *   <Tock size={150} face="idle" pose="hero" rings={[0.6, 0.3, 1]} />   the full figure
 *
 * The full figure's art (courier.ts, about 68 kB of markup) is loaded the
 * first time a full figure is shown; until then its box is kept empty at the
 * same size, so nothing moves when it arrives.
 *
 * The markup is generated here from fixed shapes (no member text reaches it)
 * and memoised by what changes it. Rings ease to new values in place, on the
 * figure already drawn, rather than drawing it again each frame; under
 * reduced motion they jump.
 *
 * `size` is the height in CSS pixels. Without a title the drawing is hidden
 * from screen readers (the words beside it say what it shows).
 */

import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { tockMark } from './tockMark';
import type { TockFace, TockPose } from './tockShapes';
import './tock.css';

type CourierModule = typeof import('./courier');

let art: CourierModule | null = null;
let loading: Promise<CourierModule> | null = null;

/** Load the full figure's art once; later calls share it. */
function loadTockArt(): Promise<CourierModule> {
  if (art) return Promise.resolve(art);
  loading ??= import('./courier').then((m) => (art = m)).catch((e) => {
    loading = null; // a failed chunk may load on the next try
    throw e;
  });
  return loading;
}

/** The part of the drawing's 512 square the full figure is shown in: every pose fits. */
const FIGURE_VB = '24 0 464 504';
const FIGURE_ASPECT = 464 / 504;
const HEAD_ASPECT = 256 / 216;
/** How long a ring takes to ease to a new value. */
const RING_MS = 600;

type Rings = readonly [number, number, number];
const EMPTY: Rings = [0, 0, 0];

export interface TockProps {
  /** Height in CSS pixels. */
  size: number;
  face?: TockFace;
  pose?: TockPose;
  /** The three day rings, 0 to 1 (full figure only). */
  rings?: Rings;
  /** The small head mark instead of the full figure. */
  headOnly?: boolean;
  /** Read out by screen readers; leave out when the words beside the drawing say it. */
  title?: string;
  className?: string;
}

const prefersReduced = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function Figure({ size, face, pose, rings, pid }: { size: number; face: TockFace; pose: TockPose; rings: Rings; pid: string }) {
  const [mod, setMod] = useState<CourierModule | null>(art);
  const host = useRef<HTMLDivElement | null>(null);
  // The rings as they are on screen now, so a redraw (a new pose) starts from them.
  const shown = useRef<number[]>([...EMPTY]);

  useEffect(() => {
    if (mod) return;
    let live = true;
    loadTockArt()
      .then((m) => live && setMod(m))
      .catch(() => {
        // No art (offline, a stale chunk): the box stays empty; the words beside it still say the day.
      });
    return () => {
      live = false;
    };
  }, [mod]);

  // Drawn with empty rings; the effects below put the real values in. The
  // { __html } object is memoised too: React 19 compares it by identity, and
  // a fresh one on every render would redraw the figure (and lose the rings).
  const markup = useMemo(
    () => (mod ? mod.courier({ pid, face, pose, rings: EMPTY, vb: FIGURE_VB }) : ''),
    [mod, pid, face, pose],
  );
  const html = useMemo(() => ({ __html: markup }), [markup]);

  // A fresh drawing shows the rings where they were, before it is painted.
  useLayoutEffect(() => {
    if (mod && host.current) mod.setRingValues(host.current, shown.current);
  }, [mod, markup]);

  const [r1, r2, r3] = rings;
  useEffect(() => {
    const el = host.current;
    if (!mod || !el) return;
    const from = [...shown.current];
    const to = [r1, r2, r3];
    if (from.every((v, i) => v === to[i])) return;
    if (prefersReduced()) {
      shown.current = to;
      mod.setRingValues(el, to);
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = easeOut(Math.min(1, (t - t0) / RING_MS));
      shown.current = from.map((v, i) => v + (to[i]! - v) * k);
      mod.setRingValues(el, shown.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [mod, markup, r1, r2, r3]);

  return (
    <div
      ref={host}
      className="tock-art"
      style={{ width: Math.round(size * FIGURE_ASPECT), height: size }}
      dangerouslySetInnerHTML={html}
    />
  );
}

function TockImpl({ size, face = 'idle', pose = 'hero', rings = EMPTY, headOnly = false, title, className }: TockProps) {
  // Ids in the drawing must be unique on the page and safe in url(#...).
  const pid = 't' + useId().replace(/[^a-zA-Z0-9]/g, '');
  // Memoised as the { __html } object itself, so a re-render never redraws it.
  const head = useMemo(() => ({ __html: headOnly ? tockMark({ pid, face }) : '' }), [headOnly, pid, face]);
  const label = title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true };

  return (
    <span className={`inline-block shrink-0 ${className ?? ''}`} {...label}>
      {headOnly ? (
        <span
          className="tock-art block"
          data-head=""
          style={{ width: Math.round(size * HEAD_ASPECT), height: size }}
          dangerouslySetInnerHTML={head}
        />
      ) : (
        <Figure size={size} face={face} pose={pose} rings={rings} pid={pid} />
      )}
    </span>
  );
}

export const Tock = memo(TockImpl);
