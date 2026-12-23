/**
 * Everything he has to do, and what leans on what. Seven quests that matter to
 * the story, hung in front of the crystal, among the small ones that
 * can wait. The order they light in is the order the app's own planner gave.
 */

import * as THREE from 'three';
import { clamp, inOut, mix, outBack, ramp, rnd } from './ease';
import { light } from './materials';
import { many, place, type V3 } from './parts';
import { CUE } from './timeline';

export interface Node { id: string; at: V3 }

/** Read like a page: along the top, then back along the bottom. */
const WHERE: readonly V3[] = [[-11.5, 10.6, 5], [-3.8, 11.8, 2], [4.0, 10.4, 5.5], [11.6, 11.4, 2.5], [10.2, 4.6, 5.5], [2.2, 3.6, 3.5], [-5.0, 4.8, 6]];
/** In the order they will be done. */
export const NODES: readonly Node[] = ['wizard', 'exam', 'library', 'groceries', 'count', 'feed', 'slides'].map((id, i) => ({ id, at: WHERE[i]! }));
/** When the path reaches each. */
export const litAt = (i: number): number => CUE.graph + 1.5 + i * 0.9;

const DOTS = 74;
const dot = (i: number): V3 => { const a = i * 2.39996, r = 6 + Math.sqrt(rnd(i, 1)) * 17; const z = Math.cos(a) * r; return [Math.sin(a) * r * 1.2, 0.6 + rnd(i, 2) * 17, z > 4 ? -z : z]; };

export class Graph {
  readonly group = new THREE.Group();
  private readonly dots: THREE.InstancedMesh;
  private readonly links: THREE.InstancedMesh;
  private readonly path: THREE.InstancedMesh;
  private readonly rings: THREE.InstancedMesh;
  private readonly gems: THREE.InstancedMesh;
  private readonly pulses: THREE.InstancedMesh;
  private readonly pairs: [V3, V3, number][] = [];

  constructor() {
    const all: V3[] = [...NODES.map((n) => n.at), ...Array.from({ length: DOTS }, (_, i) => dot(i))];
    // Each small one is tied to its nearest two.
    for (let i = 0; i < all.length; i += 1) {
      const near = all.map((p, j) => ({ j, d: (p[0] - all[i]![0]) ** 2 + (p[1] - all[i]![1]) ** 2 + (p[2] - all[i]![2]) ** 2 })).filter((q) => q.j !== i).sort((a, b) => a.d - b.d).slice(0, i < NODES.length ? 4 : 2);
      for (const { j } of near) if (j > i || i < NODES.length) this.pairs.push([all[i]!, all[j]!, i]);
    }
    const bar = new THREE.CylinderGeometry(0.018, 0.018, 1, 5);
    this.dots = many(new THREE.OctahedronGeometry(0.2), light('#C9B8FF', 1.3), DOTS);
    this.links = many(bar, light('#9C8CF0', 1.0), this.pairs.length);
    this.path = many(new THREE.CylinderGeometry(0.06, 0.06, 1, 8), light('#FF8FCB', 2.2), NODES.length - 1);
    this.rings = many(new THREE.TorusGeometry(0.95, 0.055, 8, 40), light('#FFD98A', 1.9), NODES.length * 2);
    this.gems = many(new THREE.OctahedronGeometry(0.5), light('#FFB4DA', 1.7), NODES.length);
    this.pulses = many(new THREE.SphereGeometry(0.1, 8, 6), light('#FFFFFF', 2.4), 60);
    this.group.add(this.dots, this.links, this.path, this.rings, this.gems, this.pulses);
  }

  private tie(m: THREE.InstancedMesh, i: number, a: V3, b: V3, k: number, thick = 1) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length() * k;
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    place(m, i, [a[0] + d.x * len * 0.5, a[1] + d.y * len * 0.5, a[2] + d.z * len * 0.5], [e.x, e.y, e.z], [thick, Math.max(0.001, len), thick]);
  }

  set(t: number) {
    const on = t >= CUE.graph - 0.5 && t < CUE.engine + 0.1;
    this.group.visible = on;
    if (!on) return;
    const born = (i: number) => outBack(ramp(t, CUE.graph - 0.4 + rnd(i, 5) * 1.0, CUE.graph + rnd(i, 5) * 1.0));
    for (let i = 0; i < DOTS; i += 1) { const s = Math.max(0.001, born(i) * (0.7 + rnd(i, 6) * 0.8)); place(this.dots, i, dot(i), [0, t + i, 0], [s, s * 1.4, s]); }
    this.pairs.forEach(([a, b, i], n) => this.tie(this.links, n, a, b, ramp(t, CUE.graph + rnd(n, 7) * 1.1, CUE.graph + 0.5 + rnd(n, 7) * 1.1), i < NODES.length ? 1.5 : 1));
    NODES.forEach((node, i) => {
      const k = born(i + 200), lit = outBack(ramp(t, litAt(i), litAt(i) + 0.35), 2.4);
      place(this.gems, i, node.at, [0, t * 0.8 + i, 0], [Math.max(0.001, k * (0.8 + lit * 0.5)), Math.max(0.001, k * (1.2 + lit * 0.8)), Math.max(0.001, k * (0.8 + lit * 0.5))]);
      for (let j = 0; j < 2; j += 1) { const s = Math.max(0.001, lit * (1 + j * 0.35)); place(this.rings, i * 2 + j, node.at, [Math.PI / 2 + Math.sin(t + i + j) * 0.5, t * (j ? -0.9 : 0.7) + i, 0], [s, s, s]); }
      const next = NODES[i + 1];
      if (next) this.tie(this.path, i, node.at, next.at, ramp(t, litAt(i) + 0.15, litAt(i + 1)));
    });
    for (let i = 0; i < 60; i += 1) {
      const [a, b] = this.pairs[(i * 7) % this.pairs.length]!, q = (t * (0.5 + rnd(i, 8) * 0.5) + rnd(i, 9)) % 1, s = clamp(ramp(t, CUE.graph + 1, CUE.graph + 1.8)) * Math.sin(q * Math.PI) + 0.001;
      place(this.pulses, i, [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q], [0, 0, 0], [s, s, s]);
    }
    for (const m of [this.dots, this.links, this.path, this.rings, this.gems, this.pulses]) m.instanceMatrix.needsUpdate = true;
  }
}

const WAY = new THREE.CatmullRomCurve3(NODES.map((n) => new THREE.Vector3(...(n.at as [number, number, number]))));

/** The camera's way through it: along the path as it lights, close enough to read, then back until it is all in view. */
export function graphRide(t: number, tall = false): { pos: V3; look: V3 } {
  const last = litAt(NODES.length - 1), s = clamp((t - litAt(0) - 0.1) / (last - litAt(0)));
  const q = WAY.getPoint(s), all = inOut(ramp(t, last - 0.5, last + 1.3)), near = inOut(ramp(t, CUE.graph - 0.2, litAt(0) + 0.1));
  const wide = new THREE.Vector3(0, 7.0, 3), close = new THREE.Vector3(q.x, q.y - 0.9, q.z).lerp(wide, 0.16);
  const look = wide.clone().lerp(close, near * (1 - all));
  const far = mix(24, mix(12.5, tall ? 36 : 20.5, all), near);
  return { pos: [look.x * 0.72 + Math.sin(t * 0.5) * 0.7, look.y + 0.9, look.z + far], look: [look.x, look.y, look.z] };
}
