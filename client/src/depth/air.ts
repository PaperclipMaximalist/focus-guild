/**
 * The air behind the page: a few of the line's own small pieces floating up at
 * different depths. Near ones are larger, rise faster and shift further when
 * the pointer moves or the page scrolls, which is what makes it read as space
 * rather than wallpaper. It sits over the line's backdrop and under every
 * surface, so nothing is ever read through it.
 *
 * With a mouse it runs all the time, at 20 frames a second. On a touch screen
 * it runs only while the page is being moved and for a moment after, so a
 * phone left on the desk is not drawing.
 */
import { currentLine } from '../lines/current';
import { readPose } from '../lines/engine';
import type { Motes } from '../lines/types';
import { alphaOf, ease, pieceCount, radiusOf, speedOf, wrap, type Piece } from './space';

const GAP = 1000 / 20 - 1;
const AWAKE_MS = 3500;
const PAD = 24;

/** One piece at its place in a tumble: the turn squeezes it, and past the edge you see its back. */
export function paintPiece(ctx: CanvasRenderingContext2D, motes: Motes, r: number, turn: number, kind: number, spin: number): void {
  const face = motes.tumbles === false ? 1 : Math.cos(turn);
  ctx.rotate(spin);
  ctx.scale(Math.max(0.1, Math.abs(face)), 1);
  motes.paint({ ctx, r, back: face < 0, kind });
}

export function startAir(canvas: HTMLCanvasElement, moving: boolean): () => void {
  const ctx = canvas.getContext('2d');
  const motes = currentLine().motes;
  if (!ctx || !motes) return () => {};
  const still = !moving || !!readPose();
  const mouse = window.matchMedia('(pointer: fine)').matches;

  let W = 0;
  let H = 0;
  let pieces: Piece[] = [];
  // The same layout every time, so a still is a still.
  let seed = 20261224;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  const layout = () => {
    const dpr = Math.min(mouse ? 1 : 2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed = 20261224;
    pieces = Array.from({ length: pieceCount(W, H) }, () => ({
      x: rnd() * W, y: rnd() * H, z: rnd() ** 1.4, sway: 6 + rnd() * 12, phase: rnd() * Math.PI * 2, kind: rnd(),
    })).sort((a, b) => a.z - b.z);
  };

  let px = 0;
  let toX = 0;
  let scroll = 0;
  let t = 40;
  const paint = () => {
    ctx.clearRect(0, 0, W, H);
    for (const p of pieces) {
      const y = wrap(p.y - t * speedOf(p.z) - scroll * (0.08 + p.z * 0.3), H, PAD);
      const x = p.x + Math.sin(t * 0.5 + p.phase) * p.sway - px * (4 + p.z * 26);
      ctx.save();
      ctx.globalAlpha = alphaOf(p.z);
      ctx.translate(x, y);
      paintPiece(ctx, motes, radiusOf(p.z), t * (0.5 + p.z * 0.5) + p.phase, p.kind, Math.sin(t * 0.3 + p.phase) * 0.5);
      ctx.restore();
    }
  };

  layout();
  paint();
  const resize = () => { layout(); paint(); };
  window.addEventListener('resize', resize);
  if (still) return () => window.removeEventListener('resize', resize);

  let raf = 0;
  let last = performance.now();
  let awakeUntil = mouse ? Infinity : last + AWAKE_MS;
  const frame = (now: number) => {
    raf = 0;
    if (now > awakeUntil || document.hidden) return;
    raf = requestAnimationFrame(frame);
    if (now - last < GAP) return;
    const dt = Math.min(0.08, (now - last) / 1000);
    last = now;
    t += dt;
    px = ease(px, toX, dt, 6);
    paint();
  };
  const run = () => {
    if (raf || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const wake = () => {
    if (!mouse) awakeUntil = performance.now() + AWAKE_MS;
    run();
  };

  const onPoint = (e: PointerEvent) => { if (e.pointerType === 'mouse') toX = (e.clientX / W) * 2 - 1; };
  // #root is the scroller; scroll does not bubble, so listen on the way down.
  const onScroll = (e: Event) => {
    if (!(e.target instanceof HTMLElement) || e.target.id !== 'root') return;
    scroll = e.target.scrollTop;
    wake();
  };
  document.addEventListener('pointermove', onPoint, { passive: true });
  document.addEventListener('scroll', onScroll, { passive: true, capture: true });
  document.addEventListener('visibilitychange', run);
  run();
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    document.removeEventListener('pointermove', onPoint);
    document.removeEventListener('scroll', onScroll, { capture: true });
    document.removeEventListener('visibilitychange', run);
  };
}
