/**
 * How the focus machine works, as numbers: wheels that mesh, a drive that turns
 * and then rests, a crank, a trip hammer on its cam, and an escapement. `run`
 * is seconds of running. Everything else follows from it, so nothing slips.
 */

import * as THREE from 'three';
import { clamp, mix, TAU } from './ease';

const HALF = Math.PI / 2;

export interface Wheel { x: number; y: number; teeth: number; m: number; phase: number; /** Turns for each turn of the first wheel; the sign is the way round. */ ratio: number }

/** The radius where two wheels touch. */
export const pitch = (teeth: number, m: number): number => (teeth * m) / 2;

export const wheel = (x: number, y: number, teeth: number, m: number, phase = 0, ratio = 1): Wheel => ({ x, y, teeth, m, phase, ratio });

/** The wheel that `by` drives, set at `angle` from it, turned so that its gap meets the other's tooth. */
export function driven(by: Wheel, teeth: number, angle: number): Wheel {
  const d = pitch(by.teeth, by.m) + pitch(teeth, by.m), k = by.teeth / teeth;
  return { x: by.x + Math.cos(angle) * d, y: by.y + Math.sin(angle) * d, teeth, m: by.m, phase: angle + Math.PI + Math.PI / teeth + (angle - by.phase) * k, ratio: -by.ratio * k };
}

/** A second wheel on the same shaft. */
export const onShaft = (w: Wheel, teeth: number, m = w.m, phase = w.phase): Wheel => ({ ...w, teeth, m, phase });

/** A wheel with real teeth: narrow at the tip, a curved flank, a rounded root, and arms cut out of it. */
export function gear(teeth: number, m: number, depth: number, arms = 0, bore = 0): THREE.BufferGeometry {
  const s = new THREE.Shape(), r = pitch(teeth, m), step = TAU / teeth, tip = r + m * 0.92, root = r - m * 1.12, q = Math.PI / 2 / teeth;
  const at = (a: number, d: number, first = false) => { const x = Math.cos(a) * d, y = Math.sin(a) * d; if (first) s.moveTo(x, y); else s.lineTo(x, y); };
  for (let i = 0; i < teeth; i += 1) {
    const a = i * step;
    at(a - q * 1.42, root, i === 0);
    at(a - q * 1.16, mix(root, r, 0.45)); at(a - q * 0.94, r); at(a - q * 0.74, mix(r, tip, 0.55)); at(a - q * 0.42, tip);
    at(a + q * 0.42, tip); at(a + q * 0.74, mix(r, tip, 0.55)); at(a + q * 0.94, r); at(a + q * 1.16, mix(root, r, 0.45)); at(a + q * 1.42, root);
  }
  s.closePath();
  cutArms(s, root - Math.max(m * 1.1, r * 0.1), Math.max(bore * 1.9, r * 0.2), arms, r * 0.085);
  if (bore > 0) { const h = new THREE.Path(); h.absarc(0, 0, bore, 0, TAU, true); s.holes.push(h); }
  const e = Math.min(0.03, m * 0.2);
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - e * 2, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: Math.max(10, teeth >> 1) });
  g.translate(0, 0, -depth / 2 + e);
  return g;
}

/** Windows between the arms of a wheel, their sides parallel to the arms. */
function cutArms(s: THREE.Shape, outer: number, inner: number, arms: number, half: number) {
  for (let i = 0; i < arms; i += 1) {
    const h = new THREE.Path(), a0 = (i / arms) * TAU, a1 = ((i + 1) / arms) * TAU;
    const o0 = a0 + Math.asin(half / outer), o1 = a1 - Math.asin(half / outer), i0 = a0 + Math.asin(Math.min(0.98, (half * 1.5) / inner)), i1 = a1 - Math.asin(Math.min(0.98, (half * 1.5) / inner));
    h.absarc(0, 0, outer, o0, o1, false);
    if (i1 > i0) h.absarc(0, 0, inner, i1, i0, true); else h.lineTo(Math.cos((a0 + a1) / 2) * inner, Math.sin((a0 + a1) / 2) * inner);
    h.closePath();
    s.holes.push(h);
  }
}

export function plate(s: THREE.Shape, depth: number, e = 0.03): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - e * 2, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: 14 });
  g.translate(0, 0, -depth / 2 + e);
  return g;
}

// ── The press line: once every 1.2 s ──────────────────────────────────────

/** One turn of the drive shaft. Two of these are a bar of the music, and the hammer lands on the beat. */
export const TURN = 1.2;
export const SLOTS = 6;
/** From the drive shaft to the slotted wheel, and what follows from it. */
export const APART = 1.4;
export const PIN = APART * Math.sin(Math.PI / SLOTS);
export const SLOTTED = APART * Math.cos(Math.PI / SLOTS);

export const shaftAt = (run: number): number => (run / TURN) * TAU;

/**
 * The slotted wheel, to the left of the shaft: a pin on the shaft walks into a
 * slot, carries it a sixth of a turn, and leaves it locked until next time round.
 */
export function slottedAt(run: number): number {
  const a = shaftAt(run), k = Math.floor(a / TAU), d = a - k * TAU - Math.PI, free = HALF - Math.PI / SLOTS;
  const s = d <= -free ? Math.PI / SLOTS : d >= free ? -Math.PI / SLOTS : Math.atan2(-PIN * Math.sin(d), APART - PIN * Math.cos(d));
  return s - (k * TAU) / SLOTS;
}

/** How many places the line has moved on. */
export const moved = (run: number): number => (Math.PI / SLOTS - slottedAt(run)) / (TAU / SLOTS);

/** The cam's radius at `a` round it: a slow climb, a short rest, then a cliff. */
export function camAt(a: number): number {
  const q = (((a / TAU) % 1) + 1) % 1;
  return q < 0.045 ? mix(CAM.high, CAM.low, (q / 0.045) ** 2) : mix(CAM.low, CAM.high, clamp((q - 0.14) / 0.4) ** 0.85);
}
export const CAM = { low: 0.42, high: 1.02 } as const;
/** How far the hammer is off the work: its foot rides on top of the cam, which turns with the shaft. */
export const hammerAt = (run: number): number => camAt(shaftAt(run)) - CAM.low;

// ── The crank ─────────────────────────────────────────────────────────────

export const THROW = 0.78;
export const ROD = 2.7;
/** How far above the crank's middle the piston is: a rod of one length, really. */
export const pistonAt = (a: number): number => THROW * Math.sin(a) + Math.sqrt(ROD * ROD - (THROW * Math.cos(a)) ** 2);

// ── The escapement: ten ticks every three seconds ─────────────────────────

export const TICK = 0.3;
export const TEETH = 15;
/** The balance swings; each time it passes the middle it lets one half-tooth by. */
export function escapement(run: number): { balance: number; fork: number; wheel: number } {
  const b = run / TICK, k = Math.floor(b), q = b - k, side = k % 2 ? -1 : 1;
  // Unlock, slip back a hair, then drop onto the other stone.
  const go = clamp(q / 0.2), drop = go * go * (3 - 2 * go), recoil = Math.sin(clamp(q / 0.09) * Math.PI) * 0.12, settle = q > 0.2 ? Math.sin((q - 0.2) * 40) * Math.exp(-(q - 0.2) * 16) * 0.07 : 0;
  return { balance: Math.sin(b * Math.PI) * 2.3, fork: side * mix(-1, 1, drop) * 0.13, wheel: -(k + drop - recoil + settle) * (Math.PI / TEETH) };
}
