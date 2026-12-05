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
 * and built once per pose for the page, with every face in it (R4.3): a new
 * face is an attribute (data-face) and CSS, never a new drawing. Each pose
 * shown so far stays drawn in its own layer, hidden when it is not the pose,
 * and the stamp is drawn ahead while the page is quiet, so a seal only
 * switches layers. Rings ease to new values in place, on the figure already
 * drawn, rather than drawing it again each frame; under reduced motion they
 * jump.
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

/**
 * The figure's markup per pose, built once for the page (R4.3): every face is
 * in it (allFaces) and CSS shows one, so a new face never draws it again. The
 * ids carry a stand-in prefix, swapped for the figure's own when it is shown.
 */
const PID_TOKEN = 'TOCKPID';
const poseMarkup = new Map<string, string>();
function markupFor(mod: CourierModule, pose: TockPose, ears: boolean, pid: string): string {
  const key = `${pose}|${ears ? 1 : 0}`;
  let base = poseMarkup.get(key);
  if (base === undefined) {
    base = mod.courier({ pid: PID_TOKEN, face: 'idle', pose, rings: EMPTY, vb: FIGURE_VB, ears, allFaces: true });
    poseMarkup.set(key, base);
  }
  return base.split(PID_TOKEN).join(pid);
}

/**
 * One { __html } object per pose and figure, kept: React compares it by
 * identity, and a fresh one would draw the figure again (and lose the rings).
 */
const htmlCache = new Map<string, { __html: string }>();
function htmlFor(mod: CourierModule, pose: TockPose, ears: boolean, pid: string): { __html: string } {
  const key = `${pose}|${ears ? 1 : 0}|${pid}`;
  let h = htmlCache.get(key);
  if (!h) {
    h = { __html: markupFor(mod, pose, ears, pid) };
    htmlCache.set(key, h);
  }
  return h;
}

/** The poses kept drawn, in a steady order so a new one never moves the others. */
const ORDER: readonly TockPose[] = ['hero', 'cheer', 'stamp'];

function Figure({ size, face, pose, rings, pid, dim, seal = 0, wave = false, ears }: FigureProps) {
  const [mod, setMod] = useState<CourierModule | null>(art);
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

  // Every pose shown so far stays drawn, hidden when it is not the pose, so
  // going back to it costs nothing. The stamp is drawn ahead, once the page
  // is quiet, so the first seal does not have to draw it (not under reduced
  // motion, where Tock never stamps).
  const [kept, setKept] = useState<TockPose[]>([pose]);
  // A pose seen for the first time is kept from now on (state adjusted while rendering).
  if (!kept.includes(pose)) setKept([...kept, pose]);
  const layers = useMemo(() => ORDER.filter((p) => p === pose || kept.includes(p)), [kept, pose]);
  useEffect(() => {
    if (!mod || kept.includes('stamp') || prefersReduced()) return;
    const add = () => setKept((k) => (k.includes('stamp') ? k : [...k, 'stamp']));
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(add, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(add, 1200);
    return () => clearTimeout(t);
  }, [mod, kept]);

  const drawn = mod ? layers.join(' ') + (ears ? ' ears' : '') : '';

  // A freshly drawn pose shows the rings where they are, before it is painted.
  useLayoutEffect(() => {
    if (mod && host.current) mod.setRingValues(host.current, shown.current);
  }, [mod, drawn]);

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
      const k = easeOut(Math.min(1, Math.max(0, t - t0) / RING_MS));
      shown.current = from.map((v, i) => v + (to[i]! - v) * k);
      mod.setRingValues(el, shown.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [mod, r1, r2, r3]);

  return (
    <div
      ref={host}
      className="tock-art"
      data-pose={pose}
      data-face={face}
      data-dim={dim ? dim.map((d, i) => (d ? String(i + 1) : '')).filter(Boolean).join(' ') || undefined : undefined}
      data-wave={wave || undefined}
      data-settle={settle || undefined}
      style={{ width: Math.round(size * FIGURE_ASPECT), height: size }}
    >
      {mod &&
        layers.map((p) => (
          <div key={p} className="tock-layer" data-layer={p} data-on={p === pose || undefined} dangerouslySetInnerHTML={htmlFor(mod, p, ears, pid)} />
        ))}
    </div>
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
