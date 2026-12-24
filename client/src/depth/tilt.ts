/**
 * Surfaces that lean toward the pointer, with what is on them standing a
 * little off the surface. Only a few do: the one loud card, the window, and
 * anything marked data-tilt.
 *
 * The lean is an animation held on the element while it leans and cancelled
 * when it settles, so nothing of it stays. That matters: a transform left on a
 * card would become the frame for any dialog drawn inside it (position: fixed
 * is measured from a transformed ancestor), and the app draws its dialogs in
 * place.
 *
 * It is an animation and not an inline style because a line's drawn frames
 * reach the card as large data URLs in CSS variables: a style change on the
 * card makes the browser work through them again, 6 ms a frame on the painted
 * lines (measured 2026-12-24).
 */
import { ease, leanToward, type Lean } from './space';

const LEANS = '.next-card, .scene-window, [data-tilt]';
/** Under 20 frames a second, for this many frames more than not. */
const SLOW_MS = 50;
const SLOW_FRAMES = 24;

/** An animation that never moves by itself: the pose is put in it frame by frame. */
function hold(el: HTMLElement): Animation {
  const a = el.animate({ transform: ['none', 'none'] }, { duration: 1000, fill: 'both' });
  a.pause();
  return a;
}

export function startTilt(): () => void {
  /** `box` is where it lies flat, measured once as the pointer arrives: asking again while it leans would chase its own tilt. */
  interface Live { now: Lean; to: Lean; lift: number; liftTo: number; box: DOMRect | null; held: Animation }
  const live = new Map<HTMLElement, Live>();
  if (typeof Element.prototype.animate !== 'function') return () => {};
  let raf = 0;
  let last = 0;
  // A computer that cannot keep up gets flat cards for the rest of the visit, not a slideshow.
  let slow = 0;
  let tooSlow = false;

  const rest = (el: HTMLElement) => {
    live.get(el)?.held.cancel();
    delete el.dataset.leaning;
    live.delete(el);
  };

  const frame = (t: number) => {
    slow = t - last > SLOW_MS ? slow + 1 : Math.max(0, slow - 1);
    if (slow > SLOW_FRAMES) tooSlow = true;
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    for (const [el, s] of live) {
      if (tooSlow) {
        rest(el);
        continue;
      }
      if (!el.isConnected || el.querySelector('[role="dialog"], [role="menu"]')) {
        rest(el);
        continue;
      }
      s.now = { x: ease(s.now.x, s.to.x, dt), y: ease(s.now.y, s.to.y, dt) };
      s.lift = ease(s.lift, s.liftTo, dt, 11);
      if (s.lift === 0 && s.now.x === 0 && s.now.y === 0) {
        rest(el);
        continue;
      }
      // Written only when it changes: what stands off the card is moved by CSS, and
      // touching the card's attributes every frame would restyle all of it.
      const way = s.liftTo ? 'up' : 'down';
      if (el.dataset.leaning !== way) el.dataset.leaning = way;
      const pose = `perspective(900px) translateY(${(-4 * s.lift).toFixed(2)}px) rotateX(${s.now.x.toFixed(2)}deg) rotateY(${s.now.y.toFixed(2)}deg)`;
      (s.held.effect as KeyframeEffect).setKeyframes({ transform: [pose, pose] });
    }
    raf = live.size ? requestAnimationFrame(frame) : 0;
  };
  const run = () => {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  /** Everything but this one goes back to flat. */
  const settleOthers = (keep: HTMLElement | null) => {
    for (const [el, s] of live) {
      if (el === keep) continue;
      s.to = { x: 0, y: 0 };
      s.liftTo = 0;
    }
  };

  const point = (e: PointerEvent) => {
    if (tooSlow) return;
    // A finger leans a card only while it is down on it.
    const reach = e.pointerType === 'mouse' || e.type === 'pointerdown' || e.buttons > 0;
    const el = reach && e.target instanceof Element ? e.target.closest<HTMLElement>(LEANS) : null;
    settleOthers(el);
    if (el) {
      let s = live.get(el);
      if (!s) {
        s = { now: { x: 0, y: 0 }, to: { x: 0, y: 0 }, lift: 0, liftTo: 0, box: null, held: hold(el) };
        live.set(el, s);
      }
      s.box ??= el.getBoundingClientRect();
      s.to = leanToward(e.clientX, e.clientY, s.box);
      s.liftTo = 1;
    }
    if (live.size) run();
  };
  const leave = (e: PointerEvent) => {
    if (e.type === 'pointerup' && e.pointerType === 'mouse') return;
    settleOthers(null);
    if (live.size) run();
  };

  // The page moved under the pointer: lie flat, and measure again next time.
  const onScroll = () => {
    if (!live.size) return;
    settleOthers(null);
    for (const s of live.values()) s.box = null;
    run();
  };

  const opts = { passive: true } as const;
  document.addEventListener('scroll', onScroll, { passive: true, capture: true });
  document.addEventListener('pointermove', point, opts);
  document.addEventListener('pointerdown', point, opts);
  document.addEventListener('pointerup', leave, opts);
  document.addEventListener('pointercancel', leave, opts);
  document.documentElement.addEventListener('pointerleave', leave, opts);
  return () => {
    cancelAnimationFrame(raf);
    document.removeEventListener('scroll', onScroll, { capture: true });
    document.removeEventListener('pointermove', point);
    document.removeEventListener('pointerdown', point);
    document.removeEventListener('pointerup', leave);
    document.removeEventListener('pointercancel', leave);
    document.documentElement.removeEventListener('pointerleave', leave);
    for (const el of [...live.keys()]) rest(el);
  };
}
