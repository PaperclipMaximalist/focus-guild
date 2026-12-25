/**
 * Everything he has to do, going round the crystal: flat drawn badges in a
 * solid room, each on its ring and tied to the middle by a thread. The cards
 * are picked off them, and when the graph opens they fly out to their places in it.
 */

import * as THREE from 'three';
import { inOut, outBack, ramp, rnd, TAU } from './ease';
import { NODES, tie } from './graph';
import { icon, type IconName } from './icons';
import { light } from './materials';
import { many, type V3 } from './parts';
import { CUE } from './timeline';

export const RINGS = [3.7, 5.0, 6.1, 7.3] as const;
/** Where the rings are centred. */
export const MIDDLE = 5.6;
const E = new THREE.Euler(), P = new THREE.Vector3(), Q = new THREE.Quaternion();

export function ringTurn(i: number, t: number): THREE.Euler {
  return E.set(Math.PI / 2 + 0.4 + Math.sin(t * 0.5 + i * 1.6) * 0.12, Math.cos(t * 0.42 + i * 2.1) * 0.16, 0);
}

/** The first seven are the graph's, in its order; the rest only go round. */
const ALL: readonly { id: string; name: string; icon: IconName; ring: 1 | 3; seat: number }[] = [
  { id: 'wizard', name: '', icon: 'letter', ring: 1, seat: 0.33 },
  { id: 'exam', name: 'Levitation exam', icon: 'exam', ring: 3, seat: 0.38 },
  { id: 'library', name: 'Library book', icon: 'book', ring: 3, seat: 0.05 },
  { id: 'groceries', name: 'Groceries', icon: 'groceries', ring: 1, seat: 0.53 },
  { id: 'count', name: 'Count the slimes', icon: 'slime', ring: 3, seat: 0.55 },
  { id: 'feed', name: 'Feed the slimes', icon: 'slime', ring: 1, seat: 0.99 },
  { id: 'slides', name: 'Slime slides', icon: 'star', ring: 3, seat: 0.88 },
  { id: 'laundry', name: 'Laundry', icon: 'sock', ring: 1, seat: 0.74 },
  { id: 'dragon', name: 'Dragon’s birthday', icon: 'gift', ring: 3, seat: 0.22 },
  { id: 'wand', name: 'Fix the wand', icon: 'wand', ring: 3, seat: 0.72 },
];

/** Where a quest is, on its ring or on its way out to the graph. */
export function orbitAt(id: string, t: number): V3 {
  const i = ALL.findIndex((n) => n.id === id), n = ALL[i]!, a = -n.seat * TAU - (t - CUE.ball) * (n.ring === 1 ? 0.3 : 0.2), r = RINGS[n.ring];
  P.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyEuler(ringTurn(n.ring, t));
  P.y += MIDDLE;
  const node = NODES[i];
  if (node) P.lerp(new THREE.Vector3(...node.at), inOut(ramp(t, CUE.graph - 0.35 + i * 0.05, CUE.graph + 0.75 + i * 0.05)));
  return [P.x, P.y, P.z];
}

const face = (w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): THREE.MeshBasicMaterial => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const map = new THREE.CanvasTexture(c);
  map.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.5 });
};

const badge = (n: IconName, first: boolean) => face(256, 256, (x) => {
  x.translate(128, 128);
  for (const [r, c] of [[124, '#1A0B38'], [113, first ? '#FF6FB1' : '#FFD98A'], [101, '#1A0B38'], [94, '#FFF6EA']] as const) { x.fillStyle = c; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill(); }
  icon(x, n, 0, 0, 142);
});

function plate(name: string): THREE.MeshBasicMaterial {
  return face(640, 104, (x) => {
    let px = 54;
    const font = () => { x.font = `700 ${px}px "Atkinson Hyperlegible Next Variable", sans-serif`; };
    font();
    let text = name;
    while (x.measureText(text).width > 560 && px > 38) { px -= 2; font(); }
    while (x.measureText(text).width > 560) text = `${Array.from(text.replace(/…$/, '')).slice(0, -1).join('').trimEnd()}…`;
    const w = x.measureText(text).width + 60;
    x.fillStyle = '#170A40'; x.beginPath(); x.roundRect(320 - w / 2, 6, w, 92, 46); x.fill();
    x.lineWidth = 5; x.strokeStyle = '#8E7BFF'; x.stroke();
    x.fillStyle = '#FFF6EA'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 320, 55);
  });
}

export class Orbit {
  readonly group = new THREE.Group();
  private readonly faces: THREE.Mesh[];
  private readonly names: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
  private readonly threads: THREE.InstancedMesh;

  constructor() {
    const disc = new THREE.PlaneGeometry(1, 1), strip = new THREE.PlaneGeometry(1, 104 / 640);
    this.faces = ALL.map((n, i) => new THREE.Mesh(disc, badge(n.icon, i === 0)));
    this.names = ALL.map((n) => new THREE.Mesh(strip, plate(n.name)));
    this.threads = many(new THREE.CylinderGeometry(0.016, 0.016, 1, 5), light('#FFB4DA', 1.5), ALL.length);
    this.group.add(...this.faces, ...this.names, this.threads);
  }

  /** The visitor's own quest is one of them. */
  setQuest(quest: string) {
    const m = this.names[0]!;
    m.material.map?.dispose();
    m.material.dispose();
    m.material = plate(quest);
  }

  set(t: number, cam: THREE.Camera, tall: boolean) {
    this.group.visible = t < CUE.engine + 0.1;
    cam.getWorldQuaternion(Q);
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(Q), near = new THREE.Vector3(0, 0, 1).applyQuaternion(Q), out = ramp(t, CUE.graph - 0.4, CUE.graph + 0.1), away = ramp(t, CUE.labels - 0.3, CUE.labels);
    ALL.forEach((n, i) => {
      const at = orbitAt(n.id, t), stays = i < NODES.length, born = outBack(ramp(t, CUE.ball + 0.3 + i * 0.12, CUE.ball + 0.7 + i * 0.12), 2);
      const s = Math.max(0.001, born * (stays ? 1 : 1 - out)) * (tall ? 1.9 : 1.7) * (1 + Math.sin(t * 2 + i) * 0.02), f = this.faces[i]!, w = this.names[i]!;
      f.position.set(...(at as [number, number, number]));
      f.quaternion.copy(Q);
      f.rotateZ(Math.sin(t * 1.3 + i * 2) * 0.06);
      f.scale.setScalar(s);
      w.position.copy(f.position).addScaledVector(down, s * 0.78).addScaledVector(near, 3.2);
      // In front of the ring it rides on, so no line goes through a face or a name.
      f.position.addScaledVector(near, 1.9 - 1.5 * out);
      w.quaternion.copy(Q);
      // The cards say the names next, and out in the graph the path does (overlay.ts).
      const low = ramp(w.position.clone().project(cam).y, -0.66, -0.5), read = Math.max(0.001, s * (1 - away) * low) * 2.45;
      w.scale.set(read, read, 1);
      w.visible = away < 1 && low > 0;
      tie(this.threads, i, [0, MIDDLE - 0.4, 0], at, born * (1 - out), 1 + rnd(i, 3) * 0.4);
    });
    this.threads.instanceMatrix.needsUpdate = true;
  }
}
