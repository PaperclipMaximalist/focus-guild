/**
 * Tock, solid: the model made for the whole project (design/mascots/tock3d),
 * painted with the film's own light so he belongs to every room he is in.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import model from './art/tock.glb?url';
import type { V3 } from './parts';
import { KIND, toon } from './toon';

export type TockFace = 'idle' | 'happy' | 'focused' | 'proud' | 'delighted' | 'sleepy' | 'worried' | 'wink';

export function loadTock(): Promise<THREE.Group> {
  return new Promise((ok, no) => new GLTFLoader().load(model, (g) => ok(g.scene), undefined, () => no(new Error('Tock did not load'))));
}

export interface TockPose {
  at: V3;
  turn?: number;
  scale?: number;
  face?: TockFace;
  /** How loud he is right now, 0 to 1. */
  talk?: number;
  /** 0 to 1: a hand up and waving. */
  wave?: number;
  /** 0 to 1: the other hand held out, showing something. */
  show?: number;
  nod?: number;
}

export class Tock {
  readonly root = new THREE.Group();
  private readonly faces = new Map<string, THREE.Object3D>();
  private readonly head: THREE.Object3D;
  private readonly hands: [THREE.Object3D, THREE.Object3D];
  private readonly rest: [THREE.Vector3, THREE.Vector3];

  constructor(source: THREE.Group) {
    const body = source.clone(true), paint = toon({ rim: 0.55 });
    const hide = ['slip', 'seal'];
    let head: THREE.Object3D | undefined, a: THREE.Object3D | undefined, b: THREE.Object3D | undefined;
    body.traverse((o) => {
      if (o.name === 'head') head = o;
      if (o.name.startsWith('hand-right')) a = o;
      if (o.name.startsWith('hand-left')) b = o;
      if (o.name.startsWith('face-')) this.faces.set(o.name.slice(5), o);
      if (hide.includes(o.name)) o.visible = false;
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.MeshStandardMaterial, name = m.name;
      const g = (o.geometry as THREE.BufferGeometry).clone();
      const lit = /^(face|glow|lift|shine|seal-glow)/.test(name), n = g.getAttribute('position').count;
      // The file's colours are light; the film paints in the numbers a screen shows.
      const c = m.color.clone().convertLinearToSRGB();
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i += 1) c.toArray(col, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(n).fill(lit ? KIND.glow : /metal|glass/.test(name) ? KIND.metal : /scarf/.test(name) ? KIND.cloth : KIND.skin), 1));
      o.geometry = g;
      o.material = paint;
      o.castShadow = !lit;
      o.receiveShadow = !lit;
      o.frustumCulled = false;
    });
    if (!head || !a || !b) throw new Error('Tock is missing a part');
    this.head = head;
    this.hands = [a, b];
    this.rest = [a.position.clone(), b.position.clone()];
    this.root.add(body);
  }

  hide() {
    this.root.visible = false;
  }

  pose(t: number, { at, turn = 0, scale = 1, face = 'idle', talk = 0, wave = 0, show = 0, nod = 0 }: TockPose) {
    this.root.visible = true;
    this.root.position.set(at[0], at[1] + Math.sin(t * 2.1) * 0.06 * scale, at[2]);
    this.root.rotation.set(0, turn, Math.sin(t * 1.4) * 0.03);
    this.root.scale.setScalar(scale);
    // A blink now and then.
    const now = talk > 0.42 ? 'talk' : t % 3.4 < 0.12 && face === 'idle' ? 'happy' : face;
    for (const [name, o] of this.faces) o.visible = name === now;
    this.head.rotation.set(nod + talk * 0.09, Math.sin(t * 0.9) * 0.08, Math.sin(t * 1.7) * 0.03 + talk * 0.04);
    const [a, b] = this.hands, [ra, rb] = this.rest;
    a.position.set(ra.x - show * 0.25, ra.y - 0.35 + Math.sin(t * 2.4 + 1) * 0.05 + talk * 0.1 + show * 0.35, ra.z + show * 0.2);
    a.rotation.z = show * 0.7 + Math.sin(t * 2) * 0.06;
    b.position.set(rb.x + wave * 0.3, rb.y + Math.sin(t * 2.2) * 0.05 + wave * 1.0 + talk * 0.07, rb.z + wave * 0.1);
    b.rotation.z = -wave * (0.25 + Math.sin(t * 10) * 0.35);
  }
}
