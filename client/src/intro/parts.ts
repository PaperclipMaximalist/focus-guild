/** Pieces every set in the second world is built from. */

import * as THREE from 'three';
import { clamp, rnd, TAU } from './ease';
import { lamp, light, solid } from './materials';
import type { Picture } from './sprites';

export type V3 = readonly [number, number, number];

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();
const C = new THREE.Color();

export function place(mesh: THREE.InstancedMesh, i: number, p: V3, r: V3, s: V3) {
  M.compose(P.set(p[0], p[1], p[2]), Q.setFromEuler(E.set(r[0], r[1], r[2])), S.set(s[0], s[1], s[2]));
  mesh.setMatrixAt(i, M);
}

export function many(geo: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.frustumCulled = false;
  return m;
}

/** Six-sided, pointed at both ends, longer above: the crystal everything grows from. */
export function crystalGeometry(): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry([new THREE.Vector2(0.001, -0.5), new THREE.Vector2(0.34, -0.2), new THREE.Vector2(0.38, 0.35), new THREE.Vector2(0.001, 1)], 6);
  return g.toNonIndexed();
}

export const PINKS = ['#FFFFFF', '#F3C6FF', '#C9B4FF', '#FFC4E0', '#BFD8FF'];

/** Clusters of crystals: [x, y, z, size, lean] each grows five to seven. */
export function clusters(geo: THREE.BufferGeometry, mat: THREE.Material, spots: readonly (readonly [number, number, number, number, number?])[]): THREE.InstancedMesh {
  const each = 7;
  const m = many(geo, mat, spots.length * each);
  spots.forEach(([x, y, z, size, down = 0], c) => {
    for (let i = 0; i < each; i += 1) {
      const a = rnd(c, i) * TAU, r = i === 0 ? 0 : size * (0.25 + rnd(c + 3, i) * 0.4);
      const h = size * (i === 0 ? 1.25 : 0.35 + rnd(c + 7, i) * 0.65);
      const tilt = i === 0 ? 0.08 : 0.25 + rnd(c + 5, i) * 0.4;
      place(m, c * each + i, [x + Math.cos(a) * r, y, z + Math.sin(a) * r], [Math.sin(a) * tilt + (down ? Math.PI : 0), a, -Math.cos(a) * tilt], [h * 0.55, h, h * 0.55]);
      m.setColorAt(c * each + i, C.set(PINKS[Math.floor(rnd(c, i + 9) * PINKS.length)]));
    }
  });
  return m;
}

export function rock(seed: number, detail = 1, dome = 0.12): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.78 + rnd(Math.round(x * 9) + seed, Math.round(y * 9) * 13 + Math.round(z * 9)) * 0.4;
    // Flat on top, drawn to a point underneath.
    p.setXYZ(i, x * k, y > 0.1 ? 0.12 + (y - 0.1) * dome : y * k * 1.5, z * k);
  }
  return g;
}

export function billboardMaterial(map: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uMap: { value: map }, uAlpha: { value: 1 }, uTintK: { value: 0 }, uTint: { value: new THREE.Color('#FF85B8') }, uDim: lamp.uDim },
    vertexShader: 'varying vec2 vUv2; void main(){ vUv2=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 vUv2; uniform sampler2D uMap; uniform float uAlpha,uTintK,uDim; uniform vec3 uTint; void main(){ vec4 c=texture2D(uMap,vUv2); if(c.a<.004) discard; gl_FragColor=vec4(mix(c.rgb,uTint,uTintK)*(1.-uDim*.7),c.a*uAlpha); }',
  });
}

export class Actor {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly textures = new Map<Picture, THREE.CanvasTexture>();
  private readonly height: number;
  constructor(scene: THREE.Object3D, first: Picture, height: number) {
    this.height = height;
    const geo = new THREE.PlaneGeometry(1, 1);
    // Feet at the bottom of the picture (y = 470 of 512) stand on y = 0.
    geo.translate(0, 0.5 - 42 / 512, 0);
    this.mesh = new THREE.Mesh(geo, billboardMaterial(this.texture(first)));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  private texture(p: Picture): THREE.CanvasTexture {
    let t = this.textures.get(p);
    if (!t) {
      t = new THREE.CanvasTexture(p);
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.anisotropy = 4;
      this.textures.set(p, t);
    }
    return t;
  }
  show(p: Picture, at: V3, camera: THREE.Camera, { size = 1, squash = 0, tilt = 0, alpha = 1, tint = 0, flip = false }: { size?: number; squash?: number; tilt?: number; alpha?: number; tint?: number; flip?: boolean } = {}) {
    const m = this.mesh;
    m.visible = alpha > 0.003;
    m.material.uniforms.uMap.value = this.texture(p);
    m.material.uniforms.uAlpha.value = alpha;
    m.material.uniforms.uTintK.value = tint;
    m.position.set(at[0], at[1], at[2]);
    m.rotation.set(0, Math.atan2(camera.position.x - at[0], camera.position.z - at[2]), tilt);
    m.rotation.order = 'YXZ';
    m.scale.set(this.height * size * (1 + squash) * (flip ? -1 : 1), this.height * size * (1 - squash), 1);
  }
  hide() {
    this.mesh.visible = false;
  }
}

/** A flock of slimes: a wobbling body, two eyes and a shine each. */
export class Slimes {
  readonly group = new THREE.Group();
  private readonly body: THREE.InstancedMesh;
  private readonly eyes: THREE.InstancedMesh;
  private readonly shine: THREE.InstancedMesh;
  private readonly n: number;
  constructor(n: number) {
    this.n = n;
    const geo = new THREE.SphereGeometry(0.5, 20, 14);
    const p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) {
      const y = p.getY(i);
      const wide = 1 + clamp(-y * 0.55, 0, 0.3);
      p.setXYZ(i, p.getX(i) * wide, y < -0.28 ? -0.28 : y * (y > 0 ? 1.12 : 1), p.getZ(i) * wide);
    }
    geo.translate(0, 0.28, 0);
    this.body = many(geo, solid({ shade: '#B7A8D8', base: '#E4DEF6', lit: '#FFFFFF', rim: '#FFFFFF', emit: 0, stain: 1 }), n);
    const dot = new THREE.SphereGeometry(0.066, 10, 8);
    this.eyes = many(dot, solid({ shade: '#1A0B38', base: '#1A0B38', lit: '#1A0B38', rim: '#1A0B38', stain: 1 }), n * 2);
    this.shine = many(dot, light('#FFFFFF', 1.2), n);
    const tones = ['#4FE39A', '#58CFFF', '#FF9E57', '#B9E04A', '#FF7DB9'];
    for (let i = 0; i < n; i += 1) this.body.setColorAt(i, C.set(tones[i % tones.length]));
    this.group.add(this.body, this.eyes, this.shine);
  }
  /** `where` gives each slime a place, a size (0 hides it) and how high it is in its hop (0 to 1). */
  set(where: (i: number) => { at: V3; size: number; hop: number; face: number }) {
    for (let i = 0; i < this.n; i += 1) {
      const { at, size, hop, face } = where(i);
      const up = Math.sin(hop * Math.PI);
      const sq = hop < 0.12 || hop > 0.9 ? 0.2 : -0.12 * up;
      const h = size * (1 - sq), w = size * (1 + sq * 0.6);
      const y = at[1] + up * 0.7 * size;
      place(this.body, i, [at[0], y, at[2]], [0, face, 0], [w, h, w]);
      const fx = Math.sin(face), fz = Math.cos(face);
      for (const side of [-1, 1]) {
        const ox = side * 0.15 * w;
        place(this.eyes, i * 2 + (side > 0 ? 1 : 0), [at[0] + fx * 0.5 * w + fz * ox, y + 0.36 * h, at[2] + fz * 0.5 * w - fx * ox], [0, face, 0], [size, size * 1.5, size * 0.5]);
      }
      place(this.shine, i, [at[0] + fx * 0.36 * w - fz * 0.22 * w, y + 0.64 * h, at[2] + fz * 0.36 * w + fx * 0.22 * w], [0, face, 0.5], [size * 1.5, size * 0.8, size * 0.5]);
    }
    for (const m of [this.body, this.eyes, this.shine]) m.instanceMatrix.needsUpdate = true;
  }
}

/** Motes that drift and never land. */
export function motes(n: number, spread: V3, color: string): { mesh: THREE.InstancedMesh; drift: (t: number, origin: V3) => void } {
  const mesh = many(new THREE.OctahedronGeometry(0.05), light(color, 1.6), n);
  return {
    mesh,
    drift(t, o) {
      for (let i = 0; i < n; i += 1) {
        const k = (rnd(i, 3) + t * (0.012 + rnd(i, 4) * 0.02)) % 1;
        const s = 0.5 + rnd(i, 6) * 1.3;
        place(mesh, i, [o[0] + (rnd(i, 1) - 0.5) * spread[0] + Math.sin(t * 0.4 + i) * 0.4, o[1] + k * spread[1], o[2] + (rnd(i, 2) - 0.5) * spread[2]], [t + i, t * 0.7 + i, 0], [s * Math.sin(k * Math.PI), s * Math.sin(k * Math.PI) * 1.6, s * Math.sin(k * Math.PI)]);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export const stone = () => solid({ shade: '#15103A', base: '#2A2168', lit: '#4B3FA6' });
export const pale = () => solid({ shade: '#3A2E8C', base: '#7468D8', lit: '#C6BEFF' });
export const brass = () => solid({ shade: '#8A4E3A', base: '#E9A05C', lit: '#FFE0B0', rim: '#FFF3D8', emit: 0.1 });
