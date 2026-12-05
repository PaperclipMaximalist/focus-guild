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

/** The part of the drawing the full figure is shown in: every pose fits, the cheer's jump too (R3.11). */
const FIGURE_VB = '24 -24 464 528';
const FIGURE_ASPECT = 464 / 528;
const HEAD_ASPECT = 256 / 216;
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
  /** Wave the far arm (a newcomer's hello; full figure only). */
  wave?: boolean;
  /** The small head mark instead of the full figure. */
  headOnly?: boolean;
  /** The neon ears (default on). The main page turns them off: there they pulled the eye from the day. */
  ears?: boolean;
  /** Read out by screen readers; leave out when the words beside the drawing say it. */
  title?: string;
  className?: string;
}

const prefersReduced = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

interface FigureProps {
  size: number;
  face: TockFace;
  pose: TockPose;
  rings: Rings;
  pid: string;
  dim?: readonly [boolean, boolean, boolean];
  seal?: number;
  wave?: boolean;
  ears: boolean;
}

function Figure({ size, face, pose, rings, pid, dim, seal = 0, wave = false, ears }: FigureProps) {
  const [mod, setMod] = useState<CourierModule | null>(art);
  const host = useRef<HTMLDivElement | null>(null);
  // The rings as they are on screen now, so a redraw (a new pose) starts from them.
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
    () => (mod ? mod.courier({ pid, face, pose, rings: EMPTY, vb: FIGURE_VB, ears }) : ''),
    [mod, pid, face, pose, ears],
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
      data-pose={pose}
      data-dim={dim ? dim.map((d, i) => (d ? String(i + 1) : '')).filter(Boolean).join(' ') || undefined : undefined}
      data-wave={wave || undefined}
      data-settle={settle || undefined}
      style={{ width: Math.round(size * FIGURE_ASPECT), height: size }}
      dangerouslySetInnerHTML={html}
    />
  );
}

function TockImpl({ size, face = 'idle', pose = 'hero', rings = EMPTY, dim, seal, wave, headOnly = false, ears = true, title, className }: TockProps) {
  // Ids in the drawing must be unique on the page and safe in url(#...).
  const pid = 't' + useId().replace(/[^a-zA-Z0-9]/g, '');
  // Memoised as the { __html } object itself, so a re-render never redraws it.
  const head = useMemo(() => ({ __html: headOnly ? tockMark({ pid, face, ears }) : '' }), [headOnly, pid, face, ears]);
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
        <Figure size={size} face={face} pose={pose} rings={rings} pid={pid} dim={dim} seal={seal} wave={wave} ears={ears} />
      )}
    </span>
  );
}

export const Tock = memo(TockImpl);
