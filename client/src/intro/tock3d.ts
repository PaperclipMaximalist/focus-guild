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

/** Every round part of him turns about its own upright. */
const UP = new THREE.Vector3(0, 1, 0), TURN = new THREE.Quaternion();

export function loadTock(): Promise<THREE.Group> {
  return new Promise((ok, no) => new GLTFLoader().load(model, (g) => ok(g.scene), undefined, () => no(new Error('Tock did not load'))));
}

/** The dome: nothing in the middle, bright round the edge, one window in it. */
function dome(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    vertexShader: 'varying vec3 vN,vV; void main(){ vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vN,vV; void main(){ vec3 n=normalize(vN),v=normalize(vV); float f=1.-max(dot(n,v),0.); vec3 r=reflect(-v,n); float edge=pow(f,2.6);
      float win=smoothstep(.86,.9,dot(r,normalize(vec3(-.5,.62,.6)))); float low=smoothstep(.93,.96,dot(r,normalize(vec3(.62,-.1,.7))));
      vec3 c=mix(vec3(.62,.46,1.),vec3(.92,.88,1.),edge)+win*.35; gl_FragColor=vec4(c,clamp(.07+edge*.72+win*.5+low*.22,0.,.95)); }`,
  });
}

/** The far side of it, smoked, so that his face can be read against anything. */
const smoke = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.BackSide,
  vertexShader: 'varying float vY; void main(){ vY=normal.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying float vY; void main(){ gl_FragColor=vec4(mix(vec3(.10,.05,.26),vec3(.20,.09,.40),clamp(vY,0.,1.)),.80); }',
});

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
  /** What turns: the hoops of his body, and the wheels in his head. */
  private readonly spin: { o: THREE.Object3D; rest: THREE.Quaternion; rate: number }[] = [];
  private readonly rest: [THREE.Vector3, THREE.Vector3];

  constructor(source: THREE.Group) {
    const body = source.clone(true), paint = toon({ rim: 0.55 }), clear = dome(), back = smoke();
    const glass: THREE.Mesh[] = [];
    const hide = ['slip', 'seal'];
    let head: THREE.Object3D | undefined, a: THREE.Object3D | undefined, b: THREE.Object3D | undefined;
    body.traverse((o) => {
      if (o.name === 'head') head = o;
      if (o.name.startsWith('hand-right')) a = o;
      if (o.name.startsWith('hand-left')) b = o;
      if (o.name.startsWith('face-')) this.faces.set(o.name.slice(5), o);
      if (hide.includes(o.name)) o.visible = false;
      const rate = ({ 'ring-1': 0.5, 'ring-2': -1.1, 'ring-3': 1.6, 'clock-ring': 0.25, 'wheel-a': 0.9, 'wheel-b': -1.2 } as Record<string, number>)[o.name];
      if (rate) this.spin.push({ o, rest: o.quaternion.clone(), rate });
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.MeshStandardMaterial, name = m.name;
      const g = (o.geometry as THREE.BufferGeometry).clone();
      const lit = /^(face|glow|lift|shine|seal-glow)/.test(name), n = g.getAttribute('position').count;
      // The file's colours are light; the film paints in the numbers a screen shows.
      const c = m.color.clone().convertLinearToSRGB();
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i += 1) c.toArray(col, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(n).fill(lit ? KIND.glow : /metal|works/.test(name) ? KIND.metal : /scarf/.test(name) ? KIND.cloth : KIND.skin), 1));
      o.geometry = g;
      o.material = /^glass-/.test(name) ? clear : paint;
      if (o.material === clear) glass.push(o);
      o.castShadow = !lit && !/^glass-/.test(name);
      o.receiveShadow = !lit;
      o.frustumCulled = false;
    });
    for (const o of glass) { const far = new THREE.Mesh(o.geometry, back); far.frustumCulled = false; far.renderOrder = -1; o.add(far); }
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
    for (const { o, rest, rate } of this.spin) o.quaternion.copy(rest).multiply(TURN.setFromAxisAngle(UP, t * rate));
    const [a, b] = this.hands, [ra, rb] = this.rest;
    a.position.set(ra.x - show * 0.25, ra.y - 0.35 + Math.sin(t * 2.4 + 1) * 0.05 + talk * 0.1 + show * 0.35, ra.z + show * 0.2);
    a.rotation.z = show * 0.7 + Math.sin(t * 2) * 0.06;
    b.position.set(rb.x + wave * 0.3, rb.y + Math.sin(t * 2.2) * 0.05 + wave * 1.0 + talk * 0.07, rb.z + wave * 0.1);
    b.rotation.z = -wave * (0.25 + Math.sin(t * 10) * 0.35);
  }
}
