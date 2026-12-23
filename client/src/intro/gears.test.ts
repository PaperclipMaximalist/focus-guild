import { describe, expect, it } from 'vitest';

import { TAU } from './ease';
import { CAM, driven, hammerAt, moved, pistonAt, ROD, shaftAt, THROW, TURN, wheel } from './gears';

const part = (n: number) => ((n % 1) + 1) % 1;

describe('the focus machine', () => {
  it('has wheels whose teeth meet gaps, however far they have turned', () => {
    const a = wheel(0, 0, 24, 0.2, 0.3);
    for (const [teeth, angle] of [[10, 0.4], [17, -2.1], [36, 2.9]] as const) {
      const b = driven(a, teeth, angle);
      expect(Math.hypot(b.x, b.y)).toBeCloseTo(((24 + teeth) * 0.2) / 2);
      for (const turned of [0, 0.37, 1.9, 40]) {
        const onA = part(((angle - a.phase - turned) / TAU) * a.teeth), onB = part(((angle + Math.PI - b.phase - turned * b.ratio) / TAU) * b.teeth);
        expect(Math.cos((onA + onB) * TAU)).toBeCloseTo(-1);
      }
    }
  });
  it('moves the belt one place a turn, and holds it still under the hammer', () => {
    for (const n of [0, 1, 7]) {
      expect(moved((n + 1) * TURN) - moved(n * TURN)).toBeCloseTo(1);
      expect(moved((n + 0.1) * TURN)).toBeCloseTo(moved((n - 0.1) * TURN));
    }
    // The hammer is clear of the work for as long as the belt is moving.
    for (let q = 0; q < 1; q += 0.01) if (Math.abs(moved((q + 0.01) * TURN) - moved(q * TURN)) > 0.02) expect(hammerAt(q * TURN)).toBeGreaterThan(0.15);
    expect(hammerAt(0.06 * TURN)).toBeCloseTo(0);
    expect(hammerAt(0.99 * TURN)).toBeCloseTo(CAM.high - CAM.low);
  });
  it('has a connecting rod that never changes length', () => {
    for (let q = 0; q < 1; q += 0.07) { const a = shaftAt(q * TURN); expect(Math.hypot(THROW * Math.cos(a), pistonAt(a) - THROW * Math.sin(a))).toBeCloseTo(ROD); }
  });
});
