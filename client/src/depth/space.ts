/**
 * The sums behind the depth layer, with no page in them so they can be tested:
 * how far a surface leans, how a spring settles, when each block of a page
 * floats up, and where a floating piece is.
 */

/** The most a surface leans, in degrees. A big one leans least: a large tilting plane is what makes people queasy. */
export function maxLean(width: number, height: number): number {
  const side = Math.max(width, height);
  if (side <= 260) return 13;
  if (side >= 900) return 3;
  return 13 - ((side - 260) / 640) * 10;
}

export interface Lean {
  /** Degrees about the horizontal and vertical axes. */
  x: number;
  y: number;
}

/** Lean toward the pointer: the corner under it dips away, as if pressed. */
export function leanToward(px: number, py: number, box: { left: number; top: number; width: number; height: number }): Lean {
  if (!box.width || !box.height) return { x: 0, y: 0 };
  const clamp = (v: number) => Math.min(1, Math.max(-1, v));
  const u = clamp(((px - box.left) / box.width) * 2 - 1);
  const v = clamp(((py - box.top) / box.height) * 2 - 1);
  const max = maxLean(box.width, box.height);
  // The || 0 turns -0 into 0.
  return { x: -v * max || 0, y: u * max || 0 };
}

/** One step of an exponential ease that lands at the same place whatever the frame rate. */
export function ease(from: number, to: number, dt: number, perSecond = 14): number {
  const next = to + (from - to) * Math.exp(-perSecond * dt);
  return Math.abs(next - to) < 0.002 ? to : next;
}

export const RISE_MS = 280;
export const RISE_STEP_MS = 32;
/** After this many blocks the rest come up together, so a long page never keeps anyone waiting. */
export const RISE_STEPS = 6;

/** When each block starts to float up, from its place on the page: top first. */
export function riseDelays(tops: readonly number[]): number[] {
  const order = [...new Set(tops)].sort((a, b) => a - b);
  return tops.map((t) => Math.min(order.indexOf(t), RISE_STEPS) * RISE_STEP_MS);
}

export interface Piece {
  x: number;
  y: number;
  /** 0 is far, 1 is near: near ones are larger, faster and shift more. */
  z: number;
  sway: number;
  phase: number;
  kind: number;
}

/** How many pieces float behind a page of this size. */
export function pieceCount(w: number, h: number): number {
  return Math.round(Math.min(22, Math.max(9, (w * h) / 62000)));
}

export const radiusOf = (z: number) => 5 + z * 13;
/** Pixels a second. The contract's limit for anything behind the page is 15. */
export const speedOf = (z: number) => 5 + z * 9.5;
/** The contract's limit for anything behind the page is 0.35. */
export const alphaOf = (z: number) => 0.22 + z * 0.12;

/** Wrap into [-pad, size + pad), so what leaves by the top comes back at the foot. */
export function wrap(v: number, size: number, pad: number): number {
  const span = size + pad * 2;
  return ((((v + pad) % span) + span) % span) - pad;
}

/** "+8 XP · Call the plumber" gives "+8 XP"; any other notice gives null. */
export function xpIn(title: string): string | null {
  return /^\+\d[\d,]* XP\b/.exec(title)?.[0] ?? null;
}
