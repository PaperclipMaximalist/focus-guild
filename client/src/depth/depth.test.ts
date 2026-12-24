import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  RISE_MS, RISE_STEP_MS, RISE_STEPS, alphaOf, ease, leanToward, maxLean, pieceCount, riseDelays, speedOf, wrap, xpIn,
} from './space';

const box = { left: 100, top: 50, width: 400, height: 200 };
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

describe('leaning', () => {
  it('is flat with the pointer in the middle and dips the corner under it', () => {
    expect(leanToward(300, 150, box)).toEqual({ x: 0, y: 0 });
    const corner = leanToward(500, 50, box);
    expect(corner.x).toBeGreaterThan(0);
    expect(corner.y).toBeGreaterThan(0);
  });
  it('never leans past its limit, however far out the pointer is', () => {
    const far = leanToward(9999, -9999, box);
    expect(Math.abs(far.x)).toBeLessThanOrEqual(maxLean(400, 200));
    expect(Math.abs(far.y)).toBeLessThanOrEqual(maxLean(400, 200));
  });
  it('leans a big surface least, and a box with no size not at all', () => {
    expect(maxLean(1000, 300)).toBeLessThan(maxLean(500, 150));
    expect(maxLean(500, 150)).toBeLessThan(maxLean(180, 120));
    expect(leanToward(5, 5, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
  });
});

describe('easing', () => {
  it('lands exactly, so the lean can be taken off', () => {
    let v = 9;
    for (let i = 0; i < 200 && v !== 0; i += 1) v = ease(v, 0, 1 / 60);
    expect(v).toBe(0);
  });
  it('goes as far in one long frame as in two short ones', () => {
    expect(ease(ease(0, 10, 0.02), 10, 0.02)).toBeCloseTo(ease(0, 10, 0.04), 6);
  });
});

describe('floating up', () => {
  it('starts at the top, together for blocks side by side', () => {
    expect(riseDelays([200, 0, 200])).toEqual([RISE_STEP_MS, 0, RISE_STEP_MS]);
  });
  it('has a whole page in place in under half a second, however long it is', () => {
    const last = Math.max(...riseDelays(Array.from({ length: 60 }, (_, i) => i * 40)));
    expect(last).toBe(RISE_STEPS * RISE_STEP_MS);
    expect(last + RISE_MS).toBeLessThan(500);
  });
});

describe('the air behind the page', () => {
  it('keeps to the contract: at most 40 pieces, under 15 px a second, fainter than 35 %', () => {
    expect(pieceCount(2560, 1440)).toBeLessThanOrEqual(40);
    expect(pieceCount(375, 812)).toBeGreaterThan(0);
    for (const z of [0, 0.5, 1]) {
      expect(speedOf(z)).toBeLessThan(15);
      expect(alphaOf(z)).toBeLessThan(0.35);
    }
  });
  it('brings back at the foot what leaves by the top', () => {
    expect(wrap(-30, 800, 24)).toBe(818);
    expect(wrap(400, 800, 24)).toBe(400);
  });
});

describe('the XP that rises from a tick', () => {
  it('is what the notice says, and nothing for any other notice', () => {
    expect(xpIn('+8 XP · Call the plumber')).toBe('+8 XP');
    expect(xpIn('+1,250 XP · Thesis')).toBe('+1,250 XP');
    expect(xpIn('Taken back')).toBeNull();
    expect(xpIn('Trophy: First Steps +25 XP')).toBeNull();
  });
});

describe('every line', () => {
  const lines = readdirSync(fileURLToPath(new URL('../lines', import.meta.url)), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  it.each(lines)('%s brings its own floating pieces', (id) => {
    expect(read(`../lines/${id}/motes.ts`)).toMatch(/export default defineMotes\(/);
    expect(read(`../lines/${id}/index.ts`)).toMatch(/^\s+motes,$/m);
  });
});

describe('depth.css', () => {
  // A transform or filter on something that holds a dialog would trap it: position: fixed is measured from there.
  it('never leaves a transform or a filter on a page, a panel or a row at rest', () => {
    const css = read('./depth.css').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/(\.page|\.panel|\.rows|\.next-card|\.scene-window|\[data-tilt\])/.test(selector)) continue;
      if (/:hover|data-leaning/.test(selector)) continue;
      expect(body, selector.trim()).not.toMatch(/(^|[\s;])(transform|filter|translate|scale|rotate|perspective|will-change)\s*:/);
    }
  });
});
