/** A number on its way from where it was to where it is going: 0 to 1 once, or following a value. */

import { useEffect, useRef, useState } from 'react';

const still = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const easeOut = (k: number) => 1 - (1 - k) ** 3;

/** Eases to `target` whenever it changes. Starts at `from`. Under reduced motion it is simply `target`. */
export function useCount(target: number, { from = target, ms = 700, delay = 0 }: { from?: number; ms?: number; delay?: number } = {}): number {
  const [shown, setShown] = useState(() => (still() ? target : from));
  const at = useRef(shown);
  useEffect(() => {
    const start = at.current;
    if (start === target) return;
    const t0 = performance.now() + delay;
    const quick = still();
    let raf = requestAnimationFrame(function step(t) {
      const k = quick ? 1 : Math.min(1, Math.max(0, (t - t0) / ms));
      at.current = k === 1 ? target : start + (target - start) * easeOut(k);
      setShown(at.current);
      if (k < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [target, ms, delay]);
  return shown;
}
