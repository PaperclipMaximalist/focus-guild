import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ORBIT_S, blink, bob, farHand, nearHand, onRing } from './drift';

const numbers = (s: string) => (s.match(/-?[\d.]+/g) ?? []).map(Number);

describe('the worlds on the ring', () => {
  it('spreads them evenly and brings each back after one trip', () => {
    for (let k = 0; k < 5; k++) expect(onRing(7, k, 5)).toEqual(onRing(7 + ORBIT_S, k, 5));
    const places = new Set([0, 1, 2, 3, 4].map((k) => onRing(0, k, 5).transform));
    expect(places.size).toBe(5);
  });

  it('is behind him, and smaller, on the far half', () => {
    for (let t = 0; t < ORBIT_S; t += 0.25) {
      const { transform, side } = onRing(t, 0, 1);
      const scale = numbers(transform)[2]!;
      if (side === 'back') expect(scale).toBeLessThanOrEqual(1.001);
      else expect(scale).toBeGreaterThanOrEqual(0.999);
    }
  });

  it('never jumps: a step is under two percent of the frame', () => {
    let last = numbers(onRing(0, 0, 3).transform);
    for (let t = 0.042; t < ORBIT_S; t += 0.042) {
      const now = numbers(onRing(t, 0, 3).transform);
      expect(Math.hypot(now[0]! - last[0]!, now[1]! - last[1]!)).toBeLessThan(2);
      last = now;
    }
  });
});

describe('at rest', () => {
  it('keeps the drift small', () => {
    for (let t = 0; t < 10; t += 0.1) {
      expect(Math.abs(numbers(bob(t))[0]!)).toBeLessThanOrEqual(1.6);
      for (const hand of [nearHand, farHand]) expect(Math.abs(numbers(hand(t))[0]!)).toBeLessThanOrEqual(1.8);
    }
  });

  it('blinks for under a fifth of a second, and the two sizes on their own beats', () => {
    const shut = (mark: boolean) => Array.from({ length: 5300 }, (_, ms) => ms).filter((ms) => blink(ms / 1000, mark) !== '');
    expect(shut(false).length).toBeGreaterThan(80);
    expect(shut(false).length).toBeLessThan(200);
    expect(shut(true)[0]).not.toBe(shut(false)[0]);
  });
});

it('has no endless animation in the style sheet (see drift.ts for why)', () => {
  for (const name of ['tock.css', 'latch.css']) expect(readFileSync(new URL(name, import.meta.url), 'utf8')).not.toMatch(/infinite/);
});
