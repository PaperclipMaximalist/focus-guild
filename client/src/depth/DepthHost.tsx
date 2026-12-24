/**
 * Depth and movement for the whole app, on every line (mounted once, in
 * main.tsx). Pages know nothing about it: it works on the shared pieces they
 * are built from (.page, .panel, .rows, .next-card, .scene-window) and on
 * anything marked data-tilt.
 *
 *   depth.css     how thick a surface is, and what it does under a pointer or a finger
 *   rise.ts       pages and new rows float up into place
 *   tilt.ts       the loud card and the window lean toward the pointer
 *   parallax.ts   the room behind the page shifts against it
 *   air.ts        the line's small pieces floating up behind the page
 *   burst.ts      what comes off a finished quest
 *
 * Settings → Experience → Scenery switches all the movement off, and so does
 * the system's reduce-motion setting. Thickness stays: it does not move.
 */
import { useEffect, useRef, useState } from 'react';
import { isSceneEnabled, subscribeScene } from '../lib/scene';
import { currentLine, subscribeLine } from '../lines/current';
import { startAir } from './air';
import { startBurst } from './burst';
import { startParallax } from './parallax';
import { startRise } from './rise';
import { startTilt } from './tilt';
import './depth.css';

const REDUCE = '(prefers-reduced-motion: reduce)';

export function DepthHost() {
  const [line, setLine] = useState(currentLine());
  const [scenery, setScenery] = useState(isSceneEnabled());
  const [reduce, setReduce] = useState(() => window.matchMedia(REDUCE).matches);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const moving = scenery && !reduce;

  useEffect(() => subscribeLine(() => setLine(currentLine())), []);
  useEffect(() => subscribeScene(() => setScenery(isSceneEnabled())), []);
  useEffect(() => {
    const mq = window.matchMedia(REDUCE);
    const read = () => setReduce(mq.matches);
    mq.addEventListener('change', read);
    return () => mq.removeEventListener('change', read);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.finish = line.finish ?? 'flat';
  }, [line]);

  useEffect(() => {
    document.documentElement.dataset.depth = moving ? 'live' : 'still';
    if (!moving) return;
    const stops = [startRise(), startTilt(), startParallax(), startBurst()];
    return () => stops.forEach((stop) => stop());
  }, [moving]);

  useEffect(() => {
    if (!canvas.current || !scenery) return;
    return startAir(canvas.current, moving);
  }, [line, scenery, moving]);

  return scenery ? <canvas ref={canvas} className="depth-air" aria-hidden /> : null;
}
