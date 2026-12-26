/**
 * How Tock moves at rest: where everything is at a moment. Pure, so it can be
 * tested; Tock.tsx sets it on the page about 24 times a second.
 *
 * Why not CSS keyframes: Safari gives every element with an endless transform a
 * layer of its own, and hands the movement to the system's compositor. Tock is a
 * dozen overlapping pictures, and in the iPhone simulator that filled the Mac's
 * memory until it froze. A transform that is only set, now and then, is drawn as
 * part of the page. At these speeds a step is under a pixel.
 */

import { ORBIT_PATH } from './tockArt';

/** One trip round the ring, in seconds. Slow, so it stays calm beside a list. */
export const ORBIT_S = 24;
const BOB_S = 3.4;

/** 0 at the start and the end of a turn, 1 halfway, eased both ways. */
const swell = (t: number, period: number) => (1 - Math.cos((2 * Math.PI * t) / period)) / 2;

/** He floats up and down by a few pixels. */
export const bob = (t: number) => `translateY(${(-1.6 * swell(t, BOB_S)).toFixed(3)}%)`;

/** His hands drift, each on its own beat. */
const swing = (t: number) => `rotate(${(1.2 - 3 * swell(t, BOB_S)).toFixed(3)}deg)`;
export const nearHand = (t: number) => swing(t + 1.1);
export const farHand = (t: number) => swing(-t - 0.4);

/** The eyes shut for a moment. The small mark blinks on its own beat, so two Tocks on one page do not blink together. */
export function blink(t: number, mark: boolean): string {
  const period = mark ? 4.4 : 5.3;
  const at = ((mark ? t + 3.3 : t) % period) / period;
  if (at < 0.945 || at > 0.98) return '';
  return at < 0.95 || at > 0.975 ? 'scaleY(0.5)' : 'scaleY(0.1)';
}

export interface OnRing {
  transform: string;
  /** Which side of him it is on: behind for the first half of its trip. */
  side: 'back' | 'front';
}

/** World k of `shown`, evenly spread round the ring. */
export function onRing(t: number, k: number, shown: number): OnRing {
  const trip = (((t / ORBIT_S + (k + 0.3) / shown) % 1) + 1) % 1;
  const n = ORBIT_PATH.length;
  const i = Math.floor(trip * n) % n;
  const f = trip * n - Math.floor(trip * n);
  const a = ORBIT_PATH[i]!;
  const b = ORBIT_PATH[(i + 1) % n]!;
  const mix = (j: 0 | 1 | 2) => a[j] + (b[j] - a[j]) * f;
  return {
    transform: `translate(${mix(0).toFixed(2)}%, ${mix(1).toFixed(2)}%) scale(${mix(2).toFixed(3)})`,
    side: trip < 0.5 ? 'back' : 'front',
  };
}
