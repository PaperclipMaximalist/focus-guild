/** Small maths the film's painters share. Everything is a pure function of its arguments. */

export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** 0 before `a`, 1 after `b`, straight between. */
export const ramp = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
export const smooth = (k: number): number => k * k * (3 - 2 * k);
export const outCubic = (k: number): number => 1 - (1 - k) ** 3;
export const inCubic = (k: number): number => k * k * k;
export const inOut = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
/** Past the mark and back. */
export const outBack = (k: number, s = 1.7): number => 1 + (s + 1) * (k - 1) ** 3 + s * (k - 1) ** 2;
/** A ramp up at `a`, and down again by `b`, each taking its own time. */
export const window01 = (t: number, a: number, b: number, up = 0.3, down = 0.3): number => Math.min(ramp(t, a, a + up), 1 - ramp(t, b - down, b));
/** A number in [0, 1) that is always the same for the same seeds. */
export const rnd = (a: number, b = 0): number => {
  const x = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453;
  return x - Math.floor(x);
};
export const TAU = Math.PI * 2;
