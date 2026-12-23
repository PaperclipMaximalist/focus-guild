import { describe, expect, it } from 'vitest';
import { ringDot, ringPath, setRingValues } from './dayRings';
import { ART, FRAME, MARK, RING_AT } from './tockArt';
import { RING_COLORS, TOCK_FACES, TOCK_POSES } from './tockShapes';

const g = { cx: 256, cy: 460, rx: 118, ry: 21 };

describe('the day rings', () => {
  it('puts a ring’s dot on the ellipse at its fill, starting at the back centre and running clockwise (R4.7)', () => {
    expect(ringDot(g, 0)).toEqual({ cx: 256, cy: 439, shown: false });
    // a quarter is the right end, a half the front: a half ring lights the right half
    expect(ringDot(g, 0.25)).toEqual({ cx: 374, cy: 460, shown: true });
    expect(ringDot(g, 0.5)).toEqual({ cx: 256, cy: 481, shown: true });
    expect(ringDot(g, 0.75).cx).toBe(138);
    expect(ringDot(g, 1).shown).toBe(false);
    expect(ringDot(g, Number.NaN).shown).toBe(false);
  });

  it('draws a ring from its back centre, right side first', () => {
    expect(ringPath(g)).toBe('M256,439 A118,21 0 0 1 256,481 A118,21 0 0 1 256,439');
  });

  it('moves the rings of a drawn figure in place', () => {
    // A stand-in for the page: each ring's arc and dot, with their attributes.
    const el = (attrs: Record<string, string>) => ({
      attrs,
      getAttribute: (k: string) => attrs[k] ?? null,
      setAttribute: (k: string, v: string) => void (attrs[k] = v),
    });
    const at = { 'data-cx': '256', 'data-cy': '460', 'data-rx': '118', 'data-ry': '21' };
    const arcs = ['1', '2', '3', '4'].map((n) => el({ 'data-ring': n, 'data-part': 'arc' }));
    const dots = ['1', '2', '3', '4'].map((n) => el({ 'data-ring': n, 'data-part': 'dot', ...at }));
    const root = { querySelectorAll: () => [...arcs, ...dots] } as unknown as ParentNode;
    setRingValues(root, [1, 0.5, 0]);
    // a ring with no value given is empty, not broken
    expect(arcs.map((a) => a.attrs['stroke-dasharray'])).toEqual(['100 200', '50 200', '0 200', '0 200']);
    expect(arcs.map((a) => a.attrs.opacity)).toEqual(['1', '1', '0', '0']);
    expect(dots.map((d) => d.attrs.opacity)).toEqual(['0', '1', '0', '0']);
    expect([dots[1]!.attrs.cx, dots[1]!.attrs.cy]).toEqual(['256', '481']);
  });
});

describe('Tock’s pictures', () => {
  it('has every part of every pose, each inside the frame', () => {
    for (const pose of [...TOCK_POSES, 'wave', 'windup'] as const) {
      for (const part of ['body', 'far', 'near', 'face'] as const) {
        const { src, at } = ART[pose][part];
        expect(src).toContain(`${pose}-${part}`);
        const [left, top, width, height] = at;
        expect(Math.min(left, top)).toBeGreaterThanOrEqual(0);
        expect(Math.min(width, height)).toBeGreaterThan(5);
        expect(left + width).toBeLessThanOrEqual(100.01);
        expect(top + height).toBeLessThanOrEqual(100.01);
      }
    }
    expect(MARK.face[0] + MARK.face[2]).toBeLessThan(100);
  });

  it('keeps the rings under him inside the frame, widest lowest', () => {
    expect(RING_AT).toHaveLength(RING_COLORS.length);
    for (const [cx, cy, rx, ry] of RING_AT) {
      expect(cx - rx).toBeGreaterThan(0);
      expect(cx + rx).toBeLessThan(FRAME.w);
      expect(cy + ry).toBeLessThanOrEqual(FRAME.h + 12);
    }
    expect(RING_AT[0][2]).toBeGreaterThan(RING_AT[1][2]);
    expect(RING_AT[0][1]).toBeGreaterThan(RING_AT[1][1]);
  });

  it('knows eight faces, in the order bake.py lays them in a strip', async () => {
    const { readFileSync } = await import('node:fs');
    const py = readFileSync(new URL('../../../../design/mascots/tock3d/robots.py', import.meta.url), 'utf8');
    const list = /^FACES = \[(.*)\]$/m.exec(py)![1]!.split(',').map((s) => s.trim().replace(/"/g, ''));
    expect(list).toEqual([...TOCK_FACES]);
  });
});
