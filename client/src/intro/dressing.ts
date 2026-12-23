/**
 * What a room collects when people live in it. Lanterns on long cords, pennants
 * strung between the posts, ivy that nobody planted, and a counter that has never
 * once been cleared. Everything is drawn many at a time, so all of it together
 * costs a dozen draws.
 */

import * as THREE from 'three';
import { rnd, TAU } from './ease';
import { beam, light } from './materials';
import { many, place, type V3 } from './parts';
import { Kit } from './toon';

const WOOD = '#6B3E2C', BRASS = '#C08A3E', PAPER = '#F0DDB8';

/** Every shape here is made once and stamped out. */
export const shape = (material: THREE.Material, build: (k: Kit) => void) => { const k = new Kit(); build(k); return k.mesh(material).geometry; };

/** Where the two lanterns nearest the counter hang: they are what lights it. */
export const COUNTER_LAMPS: readonly V3[] = [[-4.0, 3.1, -7.0], [3.7, 3.25, -7.0]];

/** Leaves along a line, thinning towards the end of it. */
export function ivy(material: THREE.Material, leafy: THREE.Material, vines: readonly (readonly V3[])[], each: number, size = 1): THREE.InstancedMesh {
  const leaves = many(shape(material, (k) => { const l = new THREE.BufferGeometry(); l.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, -0.13, 0.13, 0.03, 0, 0.32, 0.08, 0, 0, 0, 0, 0.32, 0.08, 0.13, 0.13, 0.03]), 3)); k.add(l, '#FFFFFF', 'leaf'); }), leafy, vines.length * each);
  const tint = new THREE.Color();
  vines.forEach((v, j) => {
    const c = new THREE.CatmullRomCurve3(v.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    for (let i = 0; i < each; i += 1) {
      const n = j * each + i, p = c.getPointAt(i / each), s = size * (0.6 + rnd(n, 1) * 0.8) * (1 - (i / each) * 0.45);
      place(leaves, n, [p.x + (rnd(n, 2) - 0.5) * 0.3 * size, p.y + (rnd(n, 3) - 0.5) * 0.2 * size, p.z + (rnd(n, 4) - 0.5) * 0.46 * size], [2.4 + rnd(n, 5) * 0.9, rnd(n, 6) * TAU, rnd(n, 7) - 0.5], [s, s, s]);
      leaves.setColorAt(n, tint.set(['#4F7A56', '#3C6650', '#6E8F52', '#2F5550'][Math.floor(rnd(n, 8) * 4)]!));
    }
  });
  return leaves;
}

export function dressRoom(material: THREE.Material, leafy: THREE.Material, quality: 'high' | 'low') {
  const g = new THREE.Group();
  const full = quality === 'high' ? 1 : 0.6;

  // Lanterns: a cage, a hot core, a cord up into the dark.
  const hang: { at: V3; s: number; c: string }[] = COUNTER_LAMPS.map((at) => ({ at, s: 0.8, c: '#FFC070' }));
  for (let i = 0; i < 46; i += 1) {
    const side = i % 2 ? 1 : -1, x = side * (1.6 + rnd(i, 1) * 7.6), z = 6.5 - rnd(i, 2) * 17, y = 6.6 + rnd(i, 3) * 6.2 + (Math.abs(x) < 4 ? 1.6 : 0);
    // Nothing in front of the machine's dials.
    if (z < -3.2 && Math.abs(x) < 8.6) continue;
    hang.push({ at: [x, y, z], s: 0.55 + rnd(i, 4) * 0.5, c: rnd(i, 5) > 0.84 ? '#FF7FC4' : rnd(i, 5) > 0.5 ? '#FFB45E' : '#FFCB86' });
  }
  // The evening sun, coming in at the high windows on the left and down across the floor.
  const sun = new THREE.Vector3(0.62, -0.56, -0.42).normalize(), shaft = beam('#FFB268', 0.2);
  for (const z of [4.5, -1.7, -7.9]) for (const turn of [0, Math.PI / 2]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 17), shaft);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sun);
    m.rotateY(turn);
    m.position.set(-12.8, 10.4, z).addScaledVector(sun, 7.8);
    g.add(m);
  }
  // A row under each gallery.
  for (const s of [-1, 1]) for (let i = 0; i < 9; i += 1) hang.push({ at: [s * 10.4, 5.25 - (i % 2) * 0.25, 6.4 - i * 2.5], s: 0.5, c: '#FFB45E' });
  const cage = many(shape(material, (k) => {
    k.add(new THREE.ConeGeometry(0.36, 0.26, 6), BRASS, 'metal', [0, 0.44, 0]); k.add(new THREE.TorusGeometry(0.08, 0.02, 5, 10), BRASS, 'metal', [0, 0.62, 0]);
    k.add(new THREE.CylinderGeometry(0.3, 0.26, 0.07, 6), BRASS, 'metal', [0, -0.33, 0]); k.add(new THREE.ConeGeometry(0.09, 0.16, 6), BRASS, 'metal', [0, -0.45, 0], [Math.PI, 0, 0]);
    for (let i = 0; i < 6; i += 1) { const a = (i / 6) * TAU; k.box(0.035, 0.66, 0.035, WOOD, 'metal', [Math.sin(a) * 0.27, 0, Math.cos(a) * 0.27], [0, a, 0]); }
    k.add(new THREE.TorusGeometry(0.28, 0.022, 4, 6), BRASS, 'metal', [0, 0.04, 0], [Math.PI / 2, 0, 0]);
  }), material, hang.length);
  const core = many(new THREE.SphereGeometry(0.19, 12, 10), light('#FFFFFF', 1.7), hang.length), halo = many(new THREE.CylinderGeometry(0.24, 0.23, 0.6, 6, 1, true), light('#FFFFFF', 0.7, 0.4), hang.length);
  const cord = many(new THREE.CylinderGeometry(0.014, 0.014, 1, 4), light('#2A1830', 1), hang.length);
  const tint = new THREE.Color();
  hang.forEach(({ c }, i) => { core.setColorAt(i, tint.set(c)); halo.setColorAt(i, tint.set(c)); });
  cage.castShadow = false;
  g.add(cage, core, halo, cord);

  // Pennants, sagging from post to post.
  const lines: [V3, V3, number][] = [];
  for (const [i, z] of [5.4, 0.2, -4.6].entries()) lines.push([[-9.8, 10.8 - (i % 2) * 1.1, z], [9.8, 10.4 + (i % 2) * 0.9, z - 1.2], 2.3 + (i % 3) * 0.4]);
  for (const s of [-1, 1]) lines.push([[s * 9.75, 7.5, 7.4], [s * 9.75, 7.5, 1.4], 0.9], [[s * 9.75, 7.5, 1.4], [s * 9.75, 7.5, -4.8], 0.9], [[s * 9.75, 7.5, -4.8], [s * 9.75, 7.5, -11], 0.9]);
  const flagG = new THREE.BufferGeometry();
  flagG.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.3, 0, 0, 0, -0.74, 0.02, 0.3, 0, 0]), 3));
  const flagK = shape(material, (k) => k.add(flagG, '#FFFFFF', 'cloth'));
  const flags: { p: THREE.Vector3; turn: number; i: number }[] = [];
  const string = new Kit();
  lines.forEach(([a, b, sag], j) => {
    const at = (q: number) => new THREE.Vector3(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q - Math.sin(q * Math.PI) * sag, a[2] + (b[2] - a[2]) * q);
    string.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_v, i) => at(i / 12))), 30, 0.022, 4), WOOD, 'cloth');
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.round(long / 0.86);
    for (let i = 1; i < n; i += 1) flags.push({ p: at(i / n), turn: Math.atan2(-(b[2] - a[2]), b[0] - a[0]), i: i + j * 40 });
  });
  const flag = many(flagK, leafy, flags.length);
  flags.forEach(({ i }, n) => flag.setColorAt(n, tint.set(['#A8345C', '#D08A3A', '#2F6A72', '#E8CFA0', '#6A3A78'][i % 5]!)));
  g.add(flag, string.mesh(material));

  // Ivy: down the posts, along the rails, over the corners of the shelves.
  const vines: V3[][] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 5; i += 1) {
    const z = 7.6 - i * 6.2;
    for (let v = 0; v < 3; v += 1) { const x = s * (9.8 - 0.32 + rnd(i, v) * 0.2), dz = z + (rnd(i + 5, v) - 0.5) * 2.6, len = 1.4 + rnd(i + 9, v + (s > 0 ? 4 : 0)) * 3.2; vines.push([[x, 7.6, dz], [x - s * 0.12, 7.6 - len * 0.5, dz + 0.16], [x - s * 0.05, 7.6 - len, dz - 0.1]]); }
  }
  for (let i = 0; i < 9; i += 1) { const x = -8 + i * 2 + rnd(i, 7), y = 12.2 + rnd(i, 8) * 2; vines.push([[x, y, -13.4], [x + 0.3, y - 1.2, -13.1], [x + 0.1, y - 2.2 - rnd(i, 9) * 1.4, -13.2]]); }
  g.add(ivy(material, leafy, vines, Math.round(46 * full)));

  // The counter, as it is on any working day.
  const k = new Kit();
  const top = 1.18, cz = -7.4;
  const candle = (x: number, z: number, h: number, y = top) => { k.post(0.15, 0.17, 0.05, 12, BRASS, 'metal', [x, y, z]); k.post(0.075, 0.09, h, 9, '#F3E4C6', 'plain', [x, y + 0.05, z]); for (let i = 0; i < 3; i += 1) k.add(new THREE.SphereGeometry(0.03, 6, 5), '#F3E4C6', 'plain', [x + Math.sin(i * 2.2) * 0.085, y + h * (0.4 + i * 0.2), z + Math.cos(i * 2.2) * 0.085], [0, 0, 0], [1, 2.2, 1], true); flames.push([x, y + h + 0.14, z]); };
  const books = (x: number, z: number, n: number, seed: number, y = top) => { let at = y; for (let i = 0; i < n; i += 1) { const h = 0.1 + rnd(seed, i) * 0.09, w = 0.66 + rnd(seed + 1, i) * 0.26; k.box(w, h, 0.52, ['#7A2F44', '#28575E', '#4A3A6E', '#A0642E', '#5E2E3A'][Math.floor(rnd(seed + 2, i) * 5)]!, 'cloth', [x + (rnd(seed + 3, i) - 0.5) * 0.08, at + h / 2, z], [0, (rnd(seed + 4, i) - 0.5) * 0.5, 0]); k.box(w - 0.04, h * 0.66, 0.5, PAPER, 'plain', [x + (rnd(seed + 3, i) - 0.5) * 0.08 + 0.035, at + h / 2, z + 0.02], [0, (rnd(seed + 4, i) - 0.5) * 0.5, 0]); at += h; } return at; };
  const flames: V3[] = [];
  candle(-3.75, cz - 0.25, 0.42); candle(-3.45, cz - 0.05, 0.26); candle(-4.05, cz + 0.02, 0.6); candle(2.55, cz - 0.32, 0.36); candle(2.8, cz - 0.1, 0.22);
  const pile = books(-2.75, cz - 0.32, 4, 3); candle(-2.75, cz - 0.32, 0.2, pile); books(3.85, cz - 0.42, 3, 8);
  for (let i = 0; i < 7; i += 1) k.add(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 9), i % 2 ? PAPER : '#E3C896', 'plain', [2.1 + (i % 4) * 0.115 + (i > 3 ? 0.06 : 0), top + 0.06 + (i > 3 ? 0.1 : 0), cz + 0.36], [Math.PI / 2, 0, 0.12], [1, 1, 1], true);
  for (const [x, z, c] of [[-1.15, 0.38, '#E070B0'], [-0.95, 0.52, '#5FB8B0'], [3.35, 0.5, '#E8A048']] as const) { k.add(new THREE.SphereGeometry(0.115, 12, 9), c, 'glow', [x, top + 0.11, cz + z], [0, 0, 0], [1, 1, 1], true); k.post(0.035, 0.045, 0.14, 8, '#C9BBD0', 'metal', [x, top + 0.2, cz + z]); k.post(0.045, 0.04, 0.05, 8, '#8A5A38', 'wood', [x, top + 0.33, cz + z]); }
  // The two lanterns that light it, on crooked iron stands.
  for (const [i, [x, y, z]] of COUNTER_LAMPS.entries()) { const s = i ? 1 : -1; k.post(0.05, 0.08, y - 0.1, 8, '#3A3038', 'metal', [x + s * 0.42, top, z - 0.1]); k.post(0.2, 0.24, 0.07, 12, '#3A3038', 'metal', [x + s * 0.42, top, z - 0.1]); k.add(new THREE.TorusGeometry(0.22, 0.035, 6, 14, Math.PI), '#3A3038', 'metal', [x + s * 0.2, y + 1.07, z - 0.05]); }
  // Papers that will be dealt with, and coins.
  for (let i = 0; i < 16; i += 1) k.box(0.36, 0.012, 0.48, i % 3 ? PAPER : '#E6D0A2', 'plain', [-3.7 + rnd(i, 21) * 7.4, top + 0.012 + i * 0.002, cz + 0.12 + rnd(i, 22) * 0.52], [0, rnd(i, 23) * 3, 0]);
  for (let i = 0; i < 12; i += 1) k.post(0.055, 0.055, 0.018, 10, '#E8B048', 'metal', [1.25 + rnd(i, 24) * 0.45, top + (i % 3) * 0.018, cz + 0.05 + rnd(i, 25) * 0.4]);
  // Keys on a rail and notes pinned along the front.
  for (let i = 0; i < 11; i += 1) if (i !== 5) k.box(0.3 + rnd(i, 31) * 0.14, 0.36 + rnd(i, 32) * 0.12, 0.012, ['#F0DDB8', '#E8C9A0', '#D9C2D8'][i % 3]!, 'plain', [-3.8 + i * 0.76, 0.74 - rnd(i, 33) * 0.2, cz + 0.772], [0.05, 0, (rnd(i, 34) - 0.5) * 0.4]);
  // Barrels and crates, and rolled maps in one of them.
  const barrel = (x: number, z: number, s: number) => { k.add(new THREE.LatheGeometry([[0.38, 0], [0.47, 0.3], [0.5, 0.55], [0.47, 0.8], [0.38, 1.1], [0.0, 1.1]].map(([r, y]) => new THREE.Vector2(r, y)), 14), '#7A4A30', 'wood', [x, 0, z], [0, 0, 0], [s, s, s]); for (const y of [0.2, 0.86]) k.add(new THREE.TorusGeometry(0.455 * s, 0.03, 5, 20), '#4A3F48', 'metal', [x, y * s, z], [Math.PI / 2, 0, 0], [1, 1, 1], true); };
  barrel(-5.3, -7.9, 1.05); barrel(-6.1, -7.2, 0.9); barrel(5.4, -8.0, 1); barrel(8.6, 5.9, 1.1); barrel(-9.2, 0.6, 1); barrel(-9.0, 1.7, 0.85); barrel(9.1, 0.5, 1);
  for (const [x, z, s, a] of [[5.2, -6.9, 0.8, 0.2], [6.1, -7.4, 1.0, -0.15], [6.05, -7.35, 0.7, 0.4], [-9.4, -1.8, 1, 0.1], [9.2, -8.2, 1.1, 0.3]] as const) { const y = s === 0.7 ? 1.0 : 0; k.box(s, s, s, '#8A5636', 'wood', [x, y + s / 2, z], [0, a, 0]); for (const e of [-1, 1]) { k.box(s + 0.05, 0.12, s + 0.05, WOOD, 'wood', [x, y + s / 2 + (e * (s - 0.12)) / 2, z], [0, a, 0]); } }
  for (let i = 0; i < 6; i += 1) k.add(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 8), PAPER, 'plain', [-5.3 + (rnd(i, 41) - 0.5) * 0.4, 1.45, -7.9 + (rnd(i, 42) - 0.5) * 0.4], [(rnd(i, 43) - 0.5) * 0.4, 0, (rnd(i, 44) - 0.5) * 0.5], [1, 1, 1], true);
  // Tall banners between the windows.
  for (const s of [-1, 1]) for (let i = 0; i < 4; i += 1) { const z = 6.9 - i * 6.2 - 0.35; k.box(0.05, 4.4, 1.15, i % 2 ? '#7E2A50' : '#2B4E5E', 'cloth', [s * 12.95, 10.3, z]); k.box(0.07, 4.5, 0.09, BRASS, 'cloth', [s * 12.9, 10.3, z - 0.46]); k.box(0.07, 4.5, 0.09, BRASS, 'cloth', [s * 12.9, 10.3, z + 0.46]); k.add(new THREE.OctahedronGeometry(0.34), BRASS, 'metal', [s * 12.86, 10.7, z], [0, 0, 0], [0.15, 1.4, 0.9]); }
  g.add(k.mesh(material));
  const fire = many(new THREE.SphereGeometry(0.055, 8, 8), light('#FFC070', 2.6), flames.length);
  g.add(fire);

  // Dust that catches the light, too small to have a shape.
  const N = Math.round(420 * full), dust = many(new THREE.IcosahedronGeometry(0.02, 0), light('#FFD9A0', 0.9, 0.5), N);
  g.add(dust);

  const set = (t: number) => {
    hang.forEach(({ at, s }, i) => {
      const w = Math.sin(t * 0.7 + i * 1.9) * 0.035, x = at[0] + w * 2.2, long = i < COUNTER_LAMPS.length ? 0.3 : 17 - at[1];
      place(cage, i, [x, at[1], at[2]], [0, i, w], [s, s, s]); place(core, i, [x, at[1] - 0.02, at[2]], [0, 0, 0], [s, s * (1.35 + Math.sin(t * 9 + i * 4) * 0.05), s]); place(halo, i, [x, at[1], at[2]], [0, i, w], [s, s, s]);
      place(cord, i, [x - w, at[1] + 0.6 * s + long / 2, at[2]], [0, 0, w * 0.3], [1, long, 1]);
    });
    flags.forEach(({ p, turn, i }, n) => place(flag, n, [p.x, p.y, p.z], [Math.sin(t * 1.4 + i * 0.7) * 0.22, turn, 0], [1, 1, 1]));
    flames.forEach((p, i) => { const f = Math.sin(t * 13 + i * 5) * 0.12 + Math.sin(t * 7.3 + i) * 0.1; place(fire, i, [p[0] + f * 0.03, p[1], p[2]], [0, 0, f * 0.4], [0.8, 1.9 + f, 0.8]); });
    for (let i = 0; i < N; i += 1) { const q = (rnd(i, 3) + t * (0.006 + rnd(i, 4) * 0.01)) % 1, s = (0.5 + rnd(i, 6)) * Math.sin(q * Math.PI); place(dust, i, [(rnd(i, 1) - 0.5) * 21 + Math.sin(t * 0.3 + i) * 0.5, 0.4 + q * 10, 6 - rnd(i, 2) * 18 + Math.cos(t * 0.24 + i) * 0.4], [0, 0, 0], [s, s, s]); }
    for (const m of [cage, core, halo, cord, flag, fire, dust]) m.instanceMatrix.needsUpdate = true;
  };
  return { group: g, set };
}
