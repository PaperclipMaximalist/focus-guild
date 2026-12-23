/**
 * The second world: the tunnel, the sight of the guild across the gap, its
 * gate, and the hall inside. Four sets, one camera; every frame is worked out
 * from the time alone, so the film can start, stop and jump anywhere.
 */

import * as THREE from 'three';
import { CUE } from './timeline';
import { clamp, inCubic, inOut, mix, outBack, outCubic, ramp, rnd, smooth, TAU, window01 } from './ease';
import { bakeSky, beam, crystalMaterial, floorMaterial, lamp, light, planet, skyDome, SKY, solid } from './materials';
import type { Cast, Picture } from './sprites';

type Set3 = 'tunnel' | 'vista' | 'gate' | 'hall';
type V3 = readonly [number, number, number];

const v3 = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();
const C = new THREE.Color();

function place(mesh: THREE.InstancedMesh, i: number, p: V3, r: V3, s: V3) {
  M.compose(P.set(p[0], p[1], p[2]), Q.setFromEuler(E.set(r[0], r[1], r[2])), S.set(s[0], s[1], s[2]));
  mesh.setMatrixAt(i, M);
}

function many(geo: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.frustumCulled = false;
  return m;
}

/** Six-sided, pointed at both ends, longer above: the crystal everything grows from. */
function crystalGeometry(): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry([new THREE.Vector2(0.001, -0.5), new THREE.Vector2(0.34, -0.2), new THREE.Vector2(0.38, 0.35), new THREE.Vector2(0.001, 1)], 6);
  return g.toNonIndexed();
}

const PINKS = ['#FFFFFF', '#F3C6FF', '#C9B4FF', '#FFC4E0', '#BFD8FF'];

/** Clusters of crystals: [x, y, z, size, lean] each grows five to seven. */
function clusters(geo: THREE.BufferGeometry, mat: THREE.Material, spots: readonly (readonly [number, number, number, number, number?])[]): THREE.InstancedMesh {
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

function rock(seed: number, detail = 1, dome = 0.12): THREE.BufferGeometry {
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

function billboardMaterial(map: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uMap: { value: map }, uAlpha: { value: 1 }, uTintK: { value: 0 }, uTint: { value: new THREE.Color('#FF85B8') }, uDim: lamp.uDim },
    vertexShader: 'varying vec2 vUv2; void main(){ vUv2=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 vUv2; uniform sampler2D uMap; uniform float uAlpha,uTintK,uDim; uniform vec3 uTint; void main(){ vec4 c=texture2D(uMap,vUv2); if(c.a<.004) discard; gl_FragColor=vec4(mix(c.rgb,uTint,uTintK)*(1.-uDim*.7),c.a*uAlpha); }',
  });
}

class Actor {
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
class Slimes {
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
    this.body = many(geo, solid({ shade: '#B7A8D8', base: '#E4DEF6', lit: '#FFFFFF', rim: '#FFFFFF', emit: 0 }), n);
    const dot = new THREE.SphereGeometry(0.066, 10, 8);
    this.eyes = many(dot, light('#1A0B38', 1), n * 2);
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
function motes(n: number, spread: V3, color: string): { mesh: THREE.InstancedMesh; drift: (t: number, origin: V3) => void } {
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

const stone = () => solid({ shade: '#15103A', base: '#2A2168', lit: '#4B3FA6' });
const pale = () => solid({ shade: '#3A2E8C', base: '#7468D8', lit: '#C6BEFF' });
const brass = () => solid({ shade: '#8A4E3A', base: '#E9A05C', lit: '#FFE0B0', rim: '#FFF3D8', emit: 0.1 });

/** The guild's emblem, a ringed planet with a spark, on cloth. */
function bannerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 640;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 640);
  g.addColorStop(0, '#4A3FC0'); g.addColorStop(1, '#8A2F86');
  x.fillStyle = g;
  x.beginPath(); x.moveTo(0, 0); x.lineTo(256, 0); x.lineTo(256, 560); x.lineTo(128, 640); x.lineTo(0, 560); x.fill();
  x.strokeStyle = '#FFB99A'; x.lineWidth = 10;
  x.beginPath(); x.moveTo(12, 8); x.lineTo(12, 550); x.lineTo(128, 622); x.lineTo(244, 550); x.lineTo(244, 8); x.stroke();
  x.translate(128, 270); x.rotate(-0.42);
  x.fillStyle = '#FFD9EA'; x.beginPath(); x.arc(0, 0, 46, 0, TAU); x.fill();
  x.strokeStyle = '#FFD9EA'; x.lineWidth = 11; x.beginPath(); x.ellipse(0, 0, 88, 24, 0, 0, TAU); x.stroke();
  x.rotate(0.42); x.translate(64, -86);
  x.beginPath(); for (let i = 0; i < 8; i += 1) { const r = i % 2 ? 7 : 30; x.lineTo(Math.cos((i / 8) * TAU) * r, Math.sin((i / 8) * TAU) * r); } x.fill();
  return new THREE.CanvasTexture(c);
}

export interface WorldFrame { set: Set3; flash: number; bloom: number; haze: number }

interface Shot { from: number; set: Set3; pos: (k: number, t: number) => V3; look: (k: number, t: number) => V3; fov: number; roll?: (t: number) => number }

const lerp3 = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const GUILD: V3 = [0, 6, -150];

const SHOTS: readonly Shot[] = [
  { from: 0, set: 'tunnel', pos: (_k, t) => [Math.sin(t * 1.3) * 0.7, Math.cos(t * 1.1) * 0.7, 6 - tunnelRun(t)], look: (_k, t) => [Math.sin(t * 0.9) * 1.2, Math.cos(t * 1.2), -30 - tunnelRun(t)], fov: 62, roll: (t) => (t - CUE.tear) * 0.32 },
  { from: CUE.vista, set: 'vista', pos: (k) => lerp3([1.1, 1.3, 4.2], [3.2, 4.4, 13.5], inOut(clamp(k * 1.12))), look: (k) => lerp3([0, 3.4, -40], [-1.5, 7.5, -60], smooth(k)), fov: 46 },
  { from: 37.2, set: 'vista', pos: (k) => lerp3([-3.4, 1.5, 4.6], [-2.6, 1.6, 4.1], k), look: () => [1.6, 2.2, -14], fov: 40 },
  { from: CUE.face, set: 'vista', pos: (k) => lerp3([0.9, 1.7, -7.4], [0.1, 1.25, -4.0], smooth(k)), look: (k) => lerp3([0, 1.75, 0], [0, 1.35, 0], k), fov: 40 },
  { from: CUE.door, set: 'gate', pos: (k) => lerp3([0, 1.7, 13], [0, 2.0, 2.2], k < 0.72 ? smooth(k / 0.72) * 0.3 : 0.3 + inCubic((k - 0.72) / 0.28) * 0.7), look: () => [0, 3.1, -8], fov: 46 },
  { from: CUE.hall, set: 'hall', pos: (k) => lerp3([0, 1.5, 17.6], [0, 3.0, 15.4], outCubic(k)), look: (k) => lerp3([0, 7.0, 0], [0, 3.9, 0], smooth(k)), fov: 58 },
  { from: CUE.sort, set: 'hall', pos: (k, t) => { const a = 0.5 + (t - CUE.sort) * 0.05; return [Math.sin(a) * 13, 4.6 - k * 0.8, Math.cos(a) * 13]; }, look: () => [0, 5.2, 0], fov: 50 },
  { from: CUE.first, set: 'hall', pos: (k) => lerp3([-7, 3, 9.6], [-5.4, 3.2, 8.2], k), look: () => [0, 4.6, 0], fov: 50 },
  { from: CUE.start, set: 'hall', pos: (k) => lerp3([4, 1.6, 9.2], [2.6, 2.4, 8.2], outCubic(k)), look: () => [0, 4.4, 0], fov: 50 },
  { from: CUE.float, set: 'hall', pos: (k) => lerp3([-1.6, 0.9, 10.6], [1.8, 3.4, 9.6], smooth(k)), look: (k) => [0, mix(1.6, 4.4, smooth(k)), 3], fov: 46 },
  { from: CUE.slimes, set: 'hall', pos: (k) => lerp3([-5.5, 1.5, 11.4], [5.5, 1.8, 11.4], smooth(k)), look: () => [0, 1.1, 4], fov: 44 },
  { from: CUE.level, set: 'hall', pos: (k) => { const a = -0.7 + k * 1.1; return [Math.sin(a) * 15, 3 + k * 7, Math.cos(a) * 15]; }, look: () => [0, 4.2, 0], fov: 54 },
  { from: CUE.dragon, set: 'hall', pos: (k) => lerp3([0, 2.2, 14], [0, 2.4, 13], k), look: () => [0, 6, 0], fov: 52 },
  { from: CUE.shatter, set: 'hall', pos: (k) => lerp3([0.8, 2.4, 13.4], [0, 2.6, 12.4], k), look: () => [0, 4.6, 0], fov: 52 },
  { from: CUE.replan, set: 'hall', pos: (k) => { const a = inOut(clamp(k * 2)) * TAU; return [Math.sin(a) * 12.4, 2.6 + Math.sin(a / 2) * 3, Math.cos(a) * 12.4]; }, look: () => [0, 4.8, 0], fov: 52 },
  { from: CUE.screen, set: 'hall', pos: (k) => lerp3([0, 5, 13], [0, 9, 15], k), look: () => [0, 6.5, 0], fov: 54 },
  { from: CUE.title, set: 'vista', pos: (k) => lerp3([0, 9, -62], [0, 6.5, -8], outCubic(clamp(k * 1.05))), look: (k) => lerp3([0, 34, -150], [0, 33, -150], outCubic(k)), fov: 46 },
];

function tunnelRun(t: number): number {
  const s = Math.max(0, t - CUE.tear);
  return s * 16 + s ** 3 * 1.55;
}

export class World {
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 2000);
  private readonly sets: Record<Set3, THREE.Scene>;
  private readonly sky: THREE.WebGLRenderTarget;
  private readonly cast: Cast;
  private readonly updates: Record<Set3, (t: number) => void>;

  constructor(renderer: THREE.WebGLRenderer, cast: Cast, quality: 'high' | 'low') {
    this.cast = cast;
    this.sky = bakeSky(renderer, quality === 'high' ? 4096 : 2048);
    const dome = () => skyDome(this.sky.texture);
    const tunnel = this.buildTunnel(quality);
    const vista = this.buildVista(dome());
    const gate = this.buildGate(dome());
    const hall = this.buildHall(dome(), quality);
    this.sets = { tunnel: tunnel.scene, vista: vista.scene, gate: gate.scene, hall: hall.scene };
    this.updates = { tunnel: tunnel.update, vista: vista.update, gate: gate.update, hall: hall.update };
  }

  /** Put everything where it is at `t` and say which set to draw. */
  update(t: number, aspect: number): WorldFrame {
    let i = SHOTS.length - 1;
    while (i > 0 && SHOTS[i].from > t) i -= 1;
    const shot = SHOTS[i];
    const end = SHOTS[i + 1]?.from ?? 139.2;
    const from = i === 0 ? CUE.tear : shot.from;
    const k = clamp((t - from) / (end - from));
    const cam = this.camera;
    cam.position.copy(v3(shot.pos(k, t)));
    cam.up.set(0, 1, 0);
    const aim = v3(shot.look(k, t));
    // The walk past the adventurer's shoulder: a narrow frame has to turn further to keep them in it.
    if (shot.from === 37.2 && aspect < 1) aim.x += 5.2 * (1 - aspect);
    cam.lookAt(aim);
    if (shot.roll) cam.rotateZ(shot.roll(t));
    const shake = Math.max(0, 1 - Math.abs(t - CUE.shatter - 0.25) / 0.7) * 0.14 + (t > CUE.dragon && t < CUE.shatter ? ramp(t, CUE.dragon, CUE.shatter) * 0.035 : 0);
    if (shake > 0) {
      cam.position.x += Math.sin(t * 83) * shake;
      cam.position.y += Math.cos(t * 97) * shake;
    }
    // A frame taller than it is wide keeps most of the shot's width and gains height.
    const half = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2));
    cam.aspect = aspect;
    cam.fov = aspect >= 1.5 ? shot.fov : THREE.MathUtils.radToDeg(2 * Math.atan(Math.min(half * Math.min(1.5 / aspect, 1.62), 1.25)));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    lamp.uTime.value = t;
    lamp.uDim.value = 0;
    this.updates[shot.set](t);
    const flash = Math.max(
      ramp(t, CUE.vista - 0.5, CUE.vista) * (1 - ramp(t, CUE.vista, CUE.vista + 0.9)),
      ramp(t, CUE.hall - 0.45, CUE.hall) * (1 - ramp(t, CUE.hall, CUE.hall + 0.8)),
      t >= CUE.shatter ? 0.8 * (1 - ramp(t, CUE.shatter, CUE.shatter + 0.35)) : 0,
      t >= CUE.replan ? 0.7 * (1 - ramp(t, CUE.replan, CUE.replan + 0.5)) : 0,
      t >= CUE.title ? 0.9 * (1 - ramp(t, CUE.title, CUE.title + 0.8)) : 0,
    );
    const haze = window01(t, 57.5, CUE.door - 0.1, 7, 0.3) * 0.5 + window01(t, CUE.sort - 0.2, CUE.start - 0.2, 0.8, 0.3) * 0.36 + window01(t, CUE.screen, CUE.title, 0.4, 0.2) * 0.45;
    return { set: shot.set, flash, bloom: 1, haze };
  }

  scene(set: Set3): THREE.Scene {
    return this.sets[set];
  }

  /** A place in the world as a share of the frame, for words and bubbles that follow it. */
  project(at: V3): [number, number] {
    P.set(at[0], at[1], at[2]).project(this.camera);
    return [P.x * 0.5 + 0.5, 0.5 - P.y * 0.5];
  }

  dispose() {
    this.sky.dispose();
    for (const s of Object.values(this.sets)) {
      s.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          (m as THREE.ShaderMaterial).uniforms?.uMap?.value?.dispose?.();
          m.dispose();
        }
      });
    }
  }

  private buildTunnel(quality: 'high' | 'low') {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#1A0838');
    const n = quality === 'high' ? 900 : 520;
    const walls = many(crystalGeometry(), crystalMaterial(1.05), n);
    const LONG = 230;
    for (let i = 0; i < n; i += 1) {
      const z = -(i / n) * LONG + 4, a = i * 2.39996, r = 8.2 + rnd(i, 1) * 2.2;
      const h = 2.6 + rnd(i, 2) * 4.6;
      // Rooted in the wall, pointing in and a little along the way.
      const dir = new THREE.Vector3(-Math.cos(a), -Math.sin(a), 0.5 - rnd(i, 3) * 1.1).normalize();
      M.compose(P.set(Math.cos(a) * r, Math.sin(a) * r, z), Q.setFromUnitVectors(S.set(0, 1, 0), dir), new THREE.Vector3(h * 0.42, h, h * 0.42));
      walls.setMatrixAt(i, M);
      walls.setColorAt(i, C.set(['#FFFFFF', '#C08CFF', '#8E7BFF', '#FF9AD0', '#7FC4FF', '#A65CFF'][Math.floor(rnd(i, 5) * 6)]));
    }
    const streaks = many(new THREE.BoxGeometry(0.03, 0.03, 1), light('#FFD6F0', 1.8), 150);
    const end = new THREE.Mesh(new THREE.CircleGeometry(9.5, 40), light('#FFE9F6', 2.2));
    end.position.z = -LONG + 2;
    scene.add(walls, streaks, end);
    const ink = new Actor(scene, this.cast.ink, 3.1);
    const hero = new Actor(scene, this.cast.hero.wide, 3.1);
    const update = (t: number) => {
      lamp.uMist.value.set('#FF9AD6');
      lamp.uMistK.value = 0.0075 + ramp(t, 29.6, CUE.vista) * 0.02;
      const run = tunnelRun(t);
      for (let i = 0; i < 150; i += 1) {
        const a = rnd(i, 1) * TAU, r = 2.4 + rnd(i, 2) * 4.6;
        const z = -((rnd(i, 3) * 200 + run * 0.4) % 200);
        place(streaks, i, [Math.cos(a) * r, Math.sin(a) * r, -200 - z + 6], [0, 0, 0], [1, 1, 3 + ramp(t, CUE.tear, CUE.vista) * 11]);
      }
      streaks.instanceMatrix.needsUpdate = true;
      // The student falls ahead of us and picks up colour on the way.
      const s = t - CUE.tear;
      const at: V3 = [Math.sin(s * 1.7) * 0.8 + Math.sin(t * 0.9) * 0.6, -1.5 + Math.cos(s * 1.3) * 0.5, -run - 5.2 - s * 0.9];
      const turn = ramp(t, 28.5, 29.7);
      const spin = Math.sin(s * 1.1) * 0.9 + this.camera.rotation.z;
      const grow = ramp(t, CUE.tear + 0.2, CUE.tear + 0.9);
      ink.show(this.cast.ink, at, this.camera, { alpha: grow * (1 - turn), tilt: spin });
      hero.show(this.cast.hero.wide, at, this.camera, { alpha: grow * smooth(turn), tilt: spin, tint: Math.sin(turn * Math.PI) * 0.85 });
      hero.mesh.renderOrder = 5;
    };
    return { scene, update };
  }

  private buildVista(dome: THREE.Mesh) {
    const scene = new THREE.Scene();
    scene.add(dome);
    const geo = crystalGeometry();
    const crystals = crystalMaterial(1.0);
    const far = planet(62);
    far.position.set(74, 78, -420);
    far.rotation.set(0.5, 0, -0.36);
    const moon = planet(9);
    moon.children[1].visible = false;
    moon.position.set(-120, 96, -380);
    scene.add(far, moon);

    // The ledge.
    const ledge = new THREE.Mesh(rock(4, 3, 0), solid({ shade: '#1A1244', base: '#2F2474', lit: '#5A4BB8' }));
    ledge.scale.set(12, 9, 11);
    ledge.position.set(0, -1.68, 5);
    scene.add(ledge);
    scene.add(clusters(geo, crystals, [[-4.6, -0.3, 1.4, 2.3], [5.4, -0.3, 0.6, 2.9], [-7.6, -0.3, 5, 3.4], [8.2, -0.4, 5.6, 3.6], [3.4, -0.3, -2.2, 0.8], [-2.8, -0.3, -2.4, 0.7], [-5.5, -0.3, 10.5, 3.2], [6.3, -0.3, 11, 3.4], [1.8, -0.3, 14, 2.4], [-1.8, -0.3, 14.6, 2.8]]));

    // Islands adrift.
    const drift: THREE.Group[] = [];
    const isle = [rock(1, 2), rock(2, 2), rock(3, 2)];
    const ground = stone();
    for (let i = 0; i < 13; i += 1) {
      const g = new THREE.Group();
      const s = 3 + rnd(i, 1) * 8;
      const side = i % 2 ? 1 : -1;
      const m = new THREE.Mesh(isle[i % 3], ground);
      m.scale.set(s, s * 0.9, s);
      g.add(m, clusters(geo, crystals, [[0, s * 0.1, 0, s * 0.8], [s * 0.4, s * 0.08, s * 0.2, s * 0.4], [0, -s * 1.0, 0, s * 0.5, 1]]));
      g.position.set(side * (17 + rnd(i, 2) * 74), -6 + rnd(i, 3) * 34, -34 - rnd(i, 4) * 180);
      g.userData.y = g.position.y;
      drift.push(g);
      scene.add(g);
    }

    // The guild itself.
    const guild = new THREE.Group();
    guild.position.set(GUILD[0], GUILD[1], GUILD[2]);
    const base = new THREE.Mesh(rock(9, 3), ground);
    base.scale.set(40, 34, 40);
    base.position.y = -4;
    guild.add(base);
    const wall = pale(), dark = stone(), trim = brass();
    const hex = (r1: number, r2: number, h: number, y: number, mat: THREE.Material, x = 0, z = 0) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 6).toNonIndexed(), mat);
      m.position.set(x, y + h / 2, z);
      m.rotation.y = Math.PI / 6;
      guild.add(m);
    };
    hex(17, 21, 5, -1, dark); hex(14, 15.5, 13, 4, wall); hex(16, 15, 1.4, 17, trim); hex(10.5, 12, 14, 18.4, wall); hex(12, 11, 1.2, 32.4, trim); hex(7, 8.6, 12, 33.6, wall); hex(8.2, 7.4, 1, 45.6, trim); hex(2.6, 6.6, 9, 46.6, dark);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU + Math.PI / 6, r = 22.5, h = i % 2 ? 24 : 17;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      hex(3, 3.8, h, -2, wall, x, z); hex(3.8, 3.4, 0.9, h - 2, trim, x, z); hex(0.1, 3.2, 7, h - 1.1, dark, x, z);
    }
    const tips = many(geo, crystalMaterial(1.5), 7);
    place(tips, 0, [0, 60, 0], [0, 0, 0], [13, 17, 13]);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU + Math.PI / 6, h = i % 2 ? 24 : 17;
      place(tips, i + 1, [Math.cos(a) * 22.5, h + 7.6, Math.sin(a) * 22.5], [0, 0, 0], [3, 4.4, 3]);
    }
    guild.add(tips);
    // Lit windows, all the way round and up.
    const panes = many(new THREE.BoxGeometry(0.95, 2.0, 0.3), light('#FFB878', 2.3), 150);
    let w = 0;
    for (const [r, y, rows, n] of [[13.0, 6, 3, 24], [10.0, 20, 3, 18], [7.1, 35, 2, 12]] as const) {
      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < n && w < 150; i += 1, w += 1) {
          const a = (i / n) * TAU;
          // Onto the six flat sides, not a circle through them.
          const flat = Math.cos(((a + Math.PI / 6) % (Math.PI / 3)) - Math.PI / 6);
          const rr = (r * 0.94) / flat + 0.35;
          place(panes, w, [Math.sin(a) * rr, y + j * 3.7, Math.cos(a) * rr], [0, a, 0], [1, rnd(w, 2) > 0.2 ? 1 : 0.001, 1]);
        }
      }
    }
    panes.count = w;
    guild.add(panes);
    const door = new THREE.Mesh(new THREE.CircleGeometry(4.2, 6), light('#FFE2C4', 2.2));
    door.position.set(0, 5.6, 21.6);
    guild.add(door);
    const halo = [0, 1, 2].map((i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(30 + i * 7, 0.3 + (i === 1 ? 0.2 : 0), 6, 120), light(['#79E4FF', '#FF6FB1', '#A68DFF'][i], 1.7));
      m.position.y = 26 + i * 8;
      guild.add(m);
      return m;
    });
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(30, 330), beam('#FF7ABF', 0.9));
    shaft.position.set(0, 220, 0);
    guild.add(shaft);
    scene.add(guild);

    // Stepping stones of light from the ledge to the gate.
    const steps = many(new THREE.CylinderGeometry(1.5, 1.3, 0.35, 6), solid({ shade: '#5A3FB0', base: '#A78BFF', lit: '#D9C8FF', emit: 0.12 }), 34);
    scene.add(steps);
    // Small ships about their business.
    const ships = many(new THREE.OctahedronGeometry(1), light('#BFEFFF', 1.8), 9);
    scene.add(ships);
    const dust = motes(130, [34, 17, 40], '#FFC2E0');
    scene.add(dust.mesh);

    const slimes = new Slimes(32);
    scene.add(slimes.group);
    const hero = new Actor(scene, this.cast.back, 2.5);
    hero.mesh.renderOrder = 6;
    const crew = [this.cast.knight, this.cast.conductor, this.cast.engineer].map((p) => new Actor(scene, p, 2.7));

    const update = (t: number) => {
      const finale = t >= CUE.title;
      lamp.uMist.value.set(finale ? '#6A3AA0' : '#5A3096');
      lamp.uMistK.value = 0.0042;
      lamp.uGlowPos.value.set(0, 66, -150);
      lamp.uGlowPow.value = 0;
      drift.forEach((g, i) => {
        g.position.y = (g.userData.y as number) + Math.sin(t * 0.5 + i * 1.7) * 1.1;
        g.rotation.y = t * 0.03 * (i % 2 ? 1 : -1) + i;
      });
      far.rotation.y = t * 0.01;
      halo.forEach((m, i) => m.rotation.set(Math.PI / 2 + Math.sin(t * 0.35 + i * 2) * 0.2, Math.cos(t * 0.3 + i) * 0.16, 0));
      shaft.rotation.y = Math.atan2(this.camera.position.x, this.camera.position.z + 150);
      (shaft.material as THREE.ShaderMaterial).uniforms.uOpacity.value = finale ? 0.35 + outBack(ramp(t, CUE.title, CUE.title + 0.9)) * 0.75 : 0.28;
      place(tips, 0, [0, 60 + Math.sin(t * 0.8) * 0.8, 0], [0, t * 0.35, 0], [13, 17, 13]);
      tips.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 34; i += 1) {
        const k = i / 33;
        const lit = finale ? 1 : outBack(ramp(t, CUE.vista + 0.8 + i * 0.09, CUE.vista + 1.3 + i * 0.09));
        place(steps, i, [Math.sin(k * 5) * 5 * (1 - k), -1.1 + k * 6 + Math.sin(t * 1.2 + i) * 0.16, -8 - k * 118], [0, i, 0], [lit + 0.001, 1, lit + 0.001]);
      }
      steps.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 9; i += 1) {
        const a = t * (0.05 + rnd(i, 1) * 0.07) * (i % 2 ? 1 : -1) + i * 2;
        const r = 44 + rnd(i, 2) * 46;
        place(ships, i, [Math.sin(a) * r, 18 + rnd(i, 3) * 42, -150 + Math.cos(a) * r], [0, a + (i % 2 ? 0 : Math.PI), 0], [1.7, 0.32, 0.4]);
      }
      ships.instanceMatrix.needsUpdate = true;
      dust.drift(t, [this.camera.position.x, this.camera.position.y - 6, this.camera.position.z - 16]);

      // The slime farm, multiplying.
      const born = [0, 0.9, 1.7, 2.35, 2.8, 3.2];
      const since = t - 50.0;
      slimes.group.visible = t > CUE.face - 0.1 && t < CUE.door + 0.1;
      if (slimes.group.visible) {
        slimes.set((i) => {
          const gen = i === 0 ? 0 : Math.floor(Math.log2(i)) + 1;
          const b = born[Math.min(gen, 5)] + rnd(i, 8) * 0.25;
          const size = since < b ? 0 : (0.8 + rnd(i, 4) * 0.45) * outBack(clamp((since - b) / 0.32), 2.4);
          const parent = i === 0 ? 0 : i - 2 ** (gen - 1);
          const spot = (j: number): V3 => [((j * 0.618 + 0.18) % 1) * 9 - 4.5 + (rnd(j, 5) - 0.5), -0.55, 2.0 + rnd(j, 6) * 5.6];
          const jump = clamp((since - b) / 0.45);
          const home = spot(i), birth = spot(parent);
          const beat = (t * 1.667 + rnd(i, 7) * 0.4) % 1;
          return { at: lerp3(birth, home, outCubic(jump)), size, hop: jump < 1 ? jump : beat < 0.62 ? beat / 0.62 : 0, face: Math.PI + (rnd(i, 9) - 0.5) * 0.9 };
        });
      }

      // The adventurer.
      const breathe = Math.sin(t * 2.2) * 0.012;
      if (finale) {
        hero.hide();
        crew.forEach((c) => c.hide());
        return;
      }
      crew.forEach((c) => c.hide());
      if (t < CUE.face) {
        const land = outBack(ramp(t, CUE.vista + 0.1, CUE.vista + 0.7));
        hero.show(this.cast.back, [0, -0.6 + (1 - land) * 2, 0], this.camera, { squash: breathe + window01(t, CUE.vista + 0.6, CUE.vista + 0.95, 0.1, 0.2) * 0.1 });
      } else {
        const jolt = [41.0, 45.2, 47.62, 48.42, 49.3, 53.9, 56.7, 58, 59.7, 60.8, 61.9, 62.6].reduce((s, b) => s + (t > b ? Math.exp(-(t - b) * 9) : 0), 0);
        const face = t < 45.2 ? this.cast.hero.open : t < 53.9 ? this.cast.hero.wide : this.cast.hero.worried;
        const weight = ramp(t, CUE.pile, CUE.buried);
        // Practising for the exam. It does not go well.
        const hop = [47.2, 48.0].reduce((s, b) => s + (t > b && t < b + 0.42 ? Math.sin(((t - b) / 0.42) * Math.PI) * 0.34 : 0), 0);
        hero.show(face, [0, -0.6 + hop, 0], this.camera, { squash: breathe + jolt * 0.09 + weight * 0.1, tilt: Math.sin(t * 1.3) * 0.02 + weight * Math.sin(t * 9) * 0.012 });
      }
    };
    return { scene, update };
  }

  private buildGate(dome: THREE.Mesh) {
    const scene = new THREE.Scene();
    scene.add(dome);
    const wall = stone(), trim = brass(), face = pale();
    const back = new THREE.Mesh(new THREE.BoxGeometry(44, 26, 1), wall);
    back.position.set(0, 9, -6.6);
    scene.add(back);
    for (const x of [-19, -14.6, -10.2, 10.2, 14.6, 19]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 24, 6), face);
      m.position.set(x, 9, -5.4);
      scene.add(m);
    }
    const frame = new THREE.Mesh(new THREE.TorusGeometry(5.7, 0.75, 6, 6), trim);
    frame.position.set(0, 4.2, -5.6);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(5.0, 0.16, 6, 6), light('#FF8AC4', 2));
    inner.position.set(0, 4.2, -5.1);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(5.2, 6), light('#FFA888', 0.92));
    glow.position.set(0, 4.2, -6.0);
    scene.add(frame, inner, glow);
    const leaf = [-1, 1].map((side) => {
      const g = new THREE.Group();
      const shape = new THREE.Shape();
      // Half of the six-sided doorway each.
      const R = 5.15;
      shape.moveTo(0, -R * 0.866); shape.lineTo(side * R * 0.5, -R * 0.866); shape.lineTo(side * R, 0); shape.lineTo(side * R * 0.5, R * 0.866); shape.lineTo(0, R * 0.866); shape.closePath();
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false }), face);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 6.6, 0.12), light('#79E4FF', 1.8));
      bar.position.set(side * 0.7, 0, 0.42);
      g.add(m, bar);
      g.position.set(0, 4.2, -5.9);
      scene.add(g);
      return g;
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(40, 1, 40), solid({ shade: '#1A1244', base: '#2A2070', lit: '#3C3190' }));
    floor.position.set(0, -0.8, 8);
    scene.add(floor);
    for (let i = 0; i < 3; i += 1) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(12 - i * 1.4, 0.32, 3.4 - i), face);
      m.position.set(0, -0.2 + i * 0.3, -4.2 - i * 0.35);
      scene.add(m);
    }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(13, 15), beam('#FFB08A', 0.0));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, -0.26, 2.4);
    scene.add(pool);
    scene.add(clusters(crystalGeometry(), crystalMaterial(1.1), [[-8.2, -0.3, -3.6, 2.5], [8.2, -0.3, -3.6, 2.5], [-11, -0.3, 1, 1.9], [11, -0.3, 1, 1.9], [-7.6, -0.3, 6.6, 1.5], [7.8, -0.3, 6.2, 1.6]]));
    const cloth = bannerTexture();
    for (const x of [-12.4, 12.4]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(3, 7.5), billboardMaterial(cloth));
      b.position.set(x, 8.6, -4.0);
      scene.add(b);
    }
    const dust = motes(70, [18, 9, 14], '#FFE0C0');
    scene.add(dust.mesh);
    const tock = new Actor(scene, this.cast.tock.happy, 3.0);
    const hero = new Actor(scene, this.cast.back, 2.5);
    tock.mesh.renderOrder = 4;
    hero.mesh.renderOrder = 6;
    const update = (t: number) => {
      lamp.uMist.value.set('#5A3096');
      lamp.uMistK.value = 0.006;
      const open = outCubic(ramp(t, CUE.door + 0.1, CUE.door + 1.2));
      leaf.forEach((g, i) => { g.position.x = (i ? 1 : -1) * open * 5.0; });
      lamp.uGlowPos.value.set(0, 4, 1);
      lamp.uGlowCol.value.set('#FFB48C');
      lamp.uGlowPow.value = open * 0.8;
      (pool.material as THREE.ShaderMaterial).uniforms.uOpacity.value = open * 0.4;
      dust.drift(t, [0, -0.5, 2]);
      const talk = t > 68.9 && t < 71.2 ? Math.abs(Math.sin((t - 68.9) * 9)) * 0.03 : 0;
      const come = outCubic(ramp(t, CUE.door + 0.5, CUE.door + 1.3));
      tock.show(t < 70 ? this.cast.tock.happy : this.cast.tock.wink, [1.5 * come, 0.75 + Math.sin(t * 2.1) * 0.07, -4.6 + come * 1.4], this.camera, { alpha: ramp(t, CUE.door + 0.3, CUE.door + 0.7), squash: -talk });
      const walk = inOut(ramp(t, 70.7, CUE.hall));
      hero.show(this.cast.back, [-1.1 + walk * 0.8, -0.3 + walk * 0.9 + Math.abs(Math.sin(walk * 14)) * 0.12, 4.4 - walk * 8.4], this.camera, { tilt: Math.sin(walk * 14) * 0.05 });
    };
    return { scene, update };
  }

  private buildHall(dome: THREE.Mesh, quality: 'high' | 'low') {
    const scene = new THREE.Scene();
    scene.add(dome);
    const floorMat = floorMaterial();
    const floor = new THREE.Mesh(new THREE.CircleGeometry(20, 72), floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const wall = stone(), face = pale(), trim = brass();
    const N = 12, R = 18.6;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(20.5, 20.5, 6, N, 1, true).toNonIndexed(), wall);
    drum.position.y = 3;
    const ledge = new THREE.Mesh(new THREE.TorusGeometry(19.8, 0.45, 5, N), trim);
    ledge.rotation.x = Math.PI / 2;
    ledge.position.y = 6;
    const crown = new THREE.Mesh(new THREE.TorusGeometry(19.4, 0.9, 5, N), face);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 17;
    const crownLight = new THREE.Mesh(new THREE.TorusGeometry(18.4, 0.12, 5, 72), light('#FF8AC4', 2));
    crownLight.rotation.x = Math.PI / 2;
    crownLight.position.y = 16.3;
    scene.add(drum, ledge, crown, crownLight);
    const shaft = many(new THREE.CylinderGeometry(0.75, 1.0, 17, 6), face, N);
    const foot = many(new THREE.CylinderGeometry(1.5, 1.7, 1.2, 6), trim, N);
    const head = many(new THREE.CylinderGeometry(1.6, 0.9, 1.4, 6), trim, N);
    const rib = many(new THREE.BoxGeometry(0.7, 0.9, 19), wall, N);
    const strip = many(new THREE.BoxGeometry(0.14, 12, 0.14), light('#79E4FF', 1.6), N);
    const spots: [number, number, number, number][] = [];
    const cloth = bannerTexture();
    const banners: THREE.Mesh[] = [];
    for (let i = 0; i < N; i += 1) {
      const a = ((i + 0.5) / N) * TAU, x = Math.sin(a), z = Math.cos(a);
      place(shaft, i, [x * R, 8.5, z * R], [0, a, 0], [1, 1, 1]);
      place(foot, i, [x * R, 0.6, z * R], [0, a, 0], [1, 1, 1]);
      place(head, i, [x * R, 16.2, z * R], [0, a, 0], [1, 1, 1]);
      place(strip, i, [x * (R - 0.95), 8.2, z * (R - 0.95)], [0, a, 0], [1, 1, 1]);
      // Ribs lean in to an open eye in the roof; the sky shows between them.
      place(rib, i, [x * 11.4, 20.6, z * 11.4], [0.42, a, 0], [1, 1, 0.86]);
      spots.push([x * (R - 2.1), 0, z * (R - 2.1), 0.9 + rnd(i, 1) * 0.9]);
      const b = ((i + 1) / N) * TAU;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 8.4), billboardMaterial(cloth));
      m.position.set(Math.sin(b) * 18.4, 10.6, Math.cos(b) * 18.4);
      m.rotation.y = b + Math.PI;
      banners.push(m);
      scene.add(m);
    }
    const eye = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.4, 6, N), trim);
    eye.rotation.x = Math.PI / 2;
    eye.position.y = 24.3;
    scene.add(shaft, foot, head, rib, strip, eye);
    const geo = crystalGeometry();
    scene.add(clusters(geo, crystalMaterial(1.05), spots));

    // The heart: one great crystal over a stepped plinth, with the day turning round it.
    for (let i = 0; i < 3; i += 1) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(3.6 - i * 0.8, 3.8 - i * 0.8, 0.45, 6), i === 1 ? trim : wall);
      m.position.y = 0.22 + i * 0.45;
      scene.add(m);
    }
    const heart = many(geo, crystalMaterial(1.2), 1);
    const shards = many(geo, crystalMaterial(1.35), 26);
    for (let i = 0; i < 26; i += 1) shards.setColorAt(i, C.set(PINKS[i % PINKS.length]));
    const orbit = ['#79E4FF', '#FF6FB1', '#A68DFF', '#FFB27A'].map((c, i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(3.5 + i * 0.95, 0.045 + (i === 1 ? 0.03 : 0), 6, 110), light(c, 1.9));
      scene.add(m);
      return m;
    });
    const beads = many(new THREE.OctahedronGeometry(0.24), light('#FFFFFF', 1.8), 24);
    const column = [0, 1].map((i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 26), beam('#FF6FB1', 0.4));
      m.rotation.y = (i * Math.PI) / 2;
      m.position.y = 13;
      scene.add(m);
      return m;
    });
    scene.add(heart, shards, beads);
    const lanterns = many(new THREE.OctahedronGeometry(0.3), light('#FFCF9A', 1.9), 40);
    scene.add(lanterns);
    const dust = motes(quality === 'high' ? 130 : 70, [26, 15, 26], '#FFD0E8');
    scene.add(dust.mesh);
    const hoops = [0, 1, 2, 3].map(() => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.07, 6, 48), light('#8FF0FF', 2));
      scene.add(m);
      return m;
    });
    const slimes = new Slimes(28);
    scene.add(slimes.group);
    const hero = new Actor(scene, this.cast.back, 2.5);
    const crew = [
      { p: this.cast.conductor, a: new Actor(scene, this.cast.conductor, 2.9), at: [-5.4, 0.05, 3.4] as V3 },
      { p: this.cast.knight, a: new Actor(scene, this.cast.knight, 3.1), at: [5.4, 0.05, 3.4] as V3 },
      { p: this.cast.engineer, a: new Actor(scene, this.cast.engineer, 3.0), at: [-7.6, 0.4, -0.6] as V3 },
    ];
    const tock = new Actor(scene, this.cast.tock.idle, 2.9);
    [...crew.map((c) => c.a), tock, hero].forEach((a, i) => { a.mesh.renderOrder = 4 + i; });

    const update = (t: number) => {
      // How awake the hall is: it wakes as the plan is made, dies at the sneeze, and comes back.
      const day = smooth(ramp(t, CUE.sort, CUE.start)) * 0.7 + ramp(t, CUE.start, CUE.level) * 0.3;
      const down = t < CUE.shatter ? 0 : 1 - ramp(t, CUE.replan, CUE.replan + 0.5);
      const life = (0.45 + day * 0.55) * (1 - down * 0.85);
      lamp.uDim.value = down * 0.5 + window01(t, CUE.sort, CUE.start, 0.8, 0.3) * 0.12;
      lamp.uMist.value.set('#3A2284');
      lamp.uMistK.value = 0.011;
      lamp.uGlowPos.value.set(0, 6, 0);
      lamp.uGlowCol.value.set('#FF4FA8');
      lamp.uGlowPow.value = 0.9 * life;
      const hours = ramp(t, 81.6, 83.4) * 0.334;
      floorMat.uniforms.uFill.value = t < CUE.level ? hours : mix(hours, 1, smooth(ramp(t, CUE.level, CUE.level + 1.4)));
      const pulse = [CUE.start + 0.35, CUE.float + 1.75, CUE.slimes + 1.75, CUE.level, CUE.replan].reduce((r, b) => (t >= b && t < b + 1.1 ? (t - b) * 19 : r), -1);
      floorMat.uniforms.uPulse.value = pulse;
      const beat = 1 + Math.max(0, 1 - ((t % 0.6) / 0.6) * 3) * 0.035 * (t > CUE.start && t < CUE.dragon ? 1 : 0);
      place(heart, 0, [0, 5.0 + Math.sin(t * 0.9) * 0.22, 0], [0, t * 0.4, 0], [3.1 * beat, 3.7 * beat, 3.1 * beat]);
      heart.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 26; i += 1) {
        const a = i * 2.4 + t * (0.22 + rnd(i, 1) * 0.2), r = 2.6 + rnd(i, 2) * 2.2;
        const fall = down * outCubic(ramp(t, CUE.shatter, CUE.shatter + 0.8 + rnd(i, 4) * 0.5));
        const y = mix(4.2 + rnd(i, 3) * 5 + Math.sin(t + i) * 0.3, 0.2, fall);
        const s = 0.25 + rnd(i, 5) * 0.4;
        place(shards, i, [Math.sin(a) * r * (1 + fall), y, Math.cos(a) * r * (1 + fall)], [t * 0.5 + i, t * 0.7, fall * 1.4], [s, s * 1.5, s]);
      }
      shards.instanceMatrix.needsUpdate = true;
      orbit.forEach((m, i) => {
        // Out of the way while somebody is flying through the middle of them.
        const on = t >= CUE.float && t < CUE.slimes ? 0 : outBack(ramp(t, CUE.hall + 0.5 + i * 0.35, CUE.hall + 1.4 + i * 0.35));
        const broken = down * ramp(t, CUE.shatter, CUE.shatter + 0.9);
        m.rotation.set(Math.PI / 2 + Math.sin(t * 0.5 + i * 1.6) * (0.28 + broken * 0.9), Math.cos(t * 0.42 + i * 2.1) * (0.26 + broken * 0.8), 0);
        m.position.y = 5.6 - broken * (2.4 + i * 0.6);
        m.scale.setScalar(Math.max(0.001, on * (1 + (t > CUE.level && t < CUE.shatter ? Math.sin((t - CUE.level) * 2) * 0.04 : 0))));
      });
      for (let i = 0; i < 24; i += 1) {
        const o = orbit[i % 4], r = 3.5 + (i % 4) * 0.95, a = (i / 24) * TAU * 4 + t * (0.3 + (i % 4) * 0.08);
        P.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyEuler(o.rotation).multiplyScalar(o.scale.x);
        place(beads, i, [P.x, P.y + o.position.y, P.z], [t + i, t, 0], [1, 1.5, 1]);
      }
      beads.instanceMatrix.needsUpdate = true;
      column.forEach((m) => { (m.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.14 + life * 0.5; });
      for (let i = 0; i < 40; i += 1) {
        const a = i * 2.399, r = 8 + rnd(i, 1) * 8.5;
        const s = 0.7 + rnd(i, 3) * 0.7;
        place(lanterns, i, [Math.sin(a) * r, 8 + rnd(i, 2) * 9 + Math.sin(t * 0.7 + i) * 0.4, Math.cos(a) * r], [0, t * 0.5 + i, 0], [s, s * 1.5, s]);
      }
      lanterns.instanceMatrix.needsUpdate = true;
      dust.drift(t, [0, 0, 0]);
      banners.forEach((b, i) => { b.rotation.z = Math.sin(t * 1.1 + i) * 0.02; });

      // Practising levitation: up through the hoops.
      const flying = t >= CUE.float && t < CUE.slimes;
      hoops.forEach((m, i) => {
        m.visible = flying;
        m.position.set(0, 1.2 + i * 1.5, 3);
        m.rotation.x = Math.PI / 2 + Math.sin(t * 3 + i) * 0.1;
        m.scale.setScalar(Math.max(0.001, outBack(ramp(t, CUE.float + i * 0.12, CUE.float + 0.3 + i * 0.12))));
      });

      // Slimes, counted: they come in rows and hop on the beat.
      const level = t >= CUE.level && t < CUE.dragon;
      const parade = t >= CUE.slimes && t < CUE.dragon;
      slimes.group.visible = parade;
      if (parade) {
        slimes.set((i) => {
          const row = Math.floor(i / 7), col = i % 7;
          const s = outBack(ramp(t, CUE.slimes + col * 0.07 + row * 0.12, CUE.slimes + 0.3 + col * 0.07 + row * 0.12));
          const beatK = ((t - CUE.slimes) / 0.6 + (row % 2) * 0.5) % 1;
          if (level) {
            const a = (i / 28) * TAU;
            return { at: [Math.sin(a) * 9.4, 0, Math.cos(a) * 9.4], size: 0.9, hop: beatK < 0.7 ? beatK / 0.7 : 0, face: a };
          }
          return { at: [(col - 3) * 1.5, 0, 6.6 - row * 1.55], size: 0.98 * s, hop: beatK < 0.7 ? beatK / 0.7 : 0, face: 0 };
        });
      }

      const bob = (n: number) => Math.sin(t * 2 + n * 1.7) * 0.07;
      const face = this.camera;
      const carded = t >= CUE.sort && t < CUE.slimes;
      // From the sneeze on, these two are drawn large in front of the picture instead.
      const front = t >= CUE.shatter;
      crew.forEach(({ p, a, at }, i) => {
        const pop = outBack(ramp(t, CUE.hall + 1.2 + i * 0.3, CUE.hall + 1.7 + i * 0.3));
        const cheer = t > CUE.level && t < CUE.dragon ? Math.abs(Math.sin(t * 5.236 + i)) * 0.6 : 0;
        a.show(p, [at[0], at[1] + bob(i) + cheer, at[2]], face, { size: Math.max(0.001, pop), alpha: carded || (parade && !level) ? 0 : 1, flip: i === 0 });
      });
      tock.show(t > CUE.level && t < CUE.dragon ? this.cast.tock.cheer : this.cast.tock.idle, [2.5, 0.05 + bob(5) + (t > CUE.level && t < CUE.dragon ? Math.abs(Math.sin(t * 5.236)) * 0.7 : 0), 6.2], face, { alpha: carded || front || (parade && !level) ? 0 : 1 });
      if (flying) {
        const up = smooth(ramp(t, CUE.float + 0.1, CUE.float + 1.9));
        hero.show(up > 0.6 ? this.cast.member.happy : this.cast.member.wide, [Math.sin(t * 3) * 0.1, up * 3.3 + Math.sin(t * 4) * 0.05, 3], face, { tilt: Math.sin(t * 3.4) * 0.08 });
      } else if (t < CUE.sort) {
        const walk = ramp(t, CUE.hall, CUE.hall + 2.2);
        hero.show(this.cast.back, [-0.4, Math.abs(Math.sin(walk * 11)) * 0.12 * (1 - walk), mix(10.8, 6.8, outCubic(walk))], face, { tilt: Math.sin(walk * 11) * 0.04 });
      } else {
        const cheer = t > CUE.level && t < CUE.dragon;
        hero.show(cheer ? this.cast.member.happy : this.cast.member.open, [-1.6, cheer ? Math.abs(Math.sin(t * 5.236 + 1)) * 0.6 : 0, 6.6], face, { alpha: carded || front || (parade && !level) ? 0 : 1, squash: Math.sin(t * 2.2) * 0.012 });
      }
    };
    return { scene, update };
  }
}

export const MIST = SKY.mist;
