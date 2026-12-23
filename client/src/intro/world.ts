/**
 * The second world and everywhere in it: the fall, the ledge, the guild's
 * room, the inside of the crystal ball, and his own desk at the end. One
 * camera; every frame is worked out from the time alone, so the film can
 * start, stop and jump anywhere.
 */

import * as THREE from 'three';
import { clamp, inCubic, inOut, mix, outCubic, ramp, rnd, smooth, TAU, window01 } from './ease';
import { ESCAPE, PRESS } from './engine';
import { graphRide } from './graph';
import { HALL } from './hall';
import { bakeSky, crystalMaterial, lamp, light, skyDome } from './materials';
import { crystalGeometry, many, place, type V3 } from './parts';
import { CLOAKS, Hero } from './people';
import { buildBall } from './set-ball';
import { buildFall, fallView } from './set-fall';
import { buildDesk } from './set-desk';
import { BALL, buildRoom, SHE } from './set-room';
import { buildVista, walkerAt, DOOR } from './set-vista';
import { setMood } from './light';
import { CUE, DURATION, line } from './timeline';
import { Tock } from './tock3d';
import { day } from './toon';

type Set3 = 'fall' | 'tunnel' | 'vista' | 'room' | 'ball' | 'desk';

export interface WorldFrame { set: Set3; flash: number; haze: number; /** 1 is a pencil drawing, 0 full colour. */ drawn: number; /** 1 is light pencil on dark paper, as in the opening. */ night: number; /** Where the colour comes in from, as a share of the frame from the top left. */ from: [number, number]; /** How far off things are sharp, and how quickly they stop being so. */ focus: number; open: number; /** Whoever is nearer than this is talking to us, and stays sharp. */ keep: number; beam: string }

interface Shot { from: number; set: Set3; pos: (k: number, t: number) => V3; look: (k: number, t: number) => V3; fov: number; roll?: (t: number) => number; /** On an upright frame, how far the aim moves across. */ tall?: number; /** And how much further off it stands. */ back?: number; /** What is sharp, if it is not what is aimed at, and how open the lens is. */ sharp?: (k: number, t: number) => V3; open?: number; keep?: number }

/** Tock comes and stands beside him once the day fits again. */
const inMachine = (p: V3, x: number, y: number, z: number): V3 => [HALL.engine[0] + p[0] + x, HALL.engine[1] + p[1] + y, HALL.engine[2] + p[2] + z];
const BESIDE = CUE.replan + 2.2;
const lerp3 = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const through: V3 = [DOOR[0], DOOR[1] + 1.55, DOOR[2] + 0.5];

/** Whether the frame stands on end: there, some shots have to step back. */
let tallView = false;

const SHOTS: readonly Shot[] = [
  { from: 0, set: 'fall', pos: (_k, t) => fallView(t).pos, look: (_k, t) => fallView(t).look, fov: 44, back: 0.25 },
  { from: CUE.through, set: 'tunnel', pos: (_k, t) => [Math.sin(t * 1.3) * 0.7, Math.cos(t * 1.1) * 0.7, 6 - tunnelRun(t)], look: (_k, t) => [Math.sin(t * 0.9) * 1.2, Math.cos(t * 1.2), -30 - tunnelRun(t)], fov: 62, roll: (t) => (t - CUE.through) * 0.32 },
  { from: CUE.vista, set: 'vista', pos: (k) => lerp3([1.1, 1.3, 4.2], [3.2, 4.4, 13.5], inOut(clamp(k * 1.12))), look: (k) => lerp3([0, 1.4, -10], [-1.5, 7.5, -60], smooth(k)), fov: 46, tall: -4 },
  { from: 37.2, open: 1.1, sharp: (_k, t) => walkerAt(t), set: 'vista', pos: (k) => lerp3([-3.4, 1.5, 4.6], [-2.6, 1.6, 4.1], k), look: () => [1.6, 2.2, -14], fov: 40, tall: 5.2 },
  { from: CUE.face, open: 1.4, sharp: () => [0, 1.5, 0], set: 'vista', pos: (k) => lerp3([0.9, 1.7, -7.4], [0.1, 1.25, -4.0], smooth(k)), look: (k) => lerp3([0, 1.75, 0], [0, 1.35, 0], k), fov: 40 },
  { from: CUE.door, open: 1.2, sharp: (_k, t) => walkerAt(t), set: 'vista', back: 0.55, pos: (k) => (k < 0.6 ? lerp3([0.7, 1.9, 8.2], [0.4, 1.7, 6.9], smooth(k / 0.6)) : lerp3([0.4, 1.7, 6.9], through, inCubic((k - 0.6) / 0.4))), look: (k) => lerp3([-0.75, 1.55, -1.0], [DOOR[0], DOOR[1] + 1.55, DOOR[2] - 3], smooth(clamp((k - 0.5) / 0.3))), fov: 44 },
  { from: CUE.room, open: 1.0, sharp: () => [0, 2, -7], set: 'room', pos: (k) => lerp3([0, 1.5, 8.4], [1.6, 3.0, 5.6], outCubic(k)), look: (k) => lerp3([0, 3.0, -8], [0, 4.6, -12], smooth(k)), fov: 58 },
  { from: 77.4, open: 2.0, sharp: () => SHE, set: 'room', pos: (k) => lerp3([-0.5, 2.5, -4.6], [-0.2, 2.45, -5.0], k), look: () => [SHE[0] - 0.35, 2.4, SHE[2]], fov: 40 },
  { from: 80.7, open: 1.1, sharp: () => [0.6, 2, -7.6], set: 'room', pos: (k) => lerp3([4.6, 3.0, -2.6], [4.0, 2.8, -3.0], smooth(k)), look: () => [-0.35, 2.55, -6.5], fov: 48, back: 0.7, tall: -1.2 },
  { from: 85.2, open: 1.4, sharp: () => [0, 2, -6.7], set: 'room', pos: (k) => lerp3([2.9, 2.7, -3.5], [0, BALL[1], BALL[2] + 0.72], inCubic(k)), look: (k) => lerp3([-0.25, 2.2, -6.6], BALL, smooth(clamp(k * 1.6))), fov: 44 },
  { from: CUE.ball, keep: 7.6, set: 'ball', back: 0.75, pos: (k) => lerp3([2.2, 6.4, 18.4], [-1.0, 9.8, 16.6], outCubic(k)), look: (k) => lerp3([0, 4.8, 0], [0, 2.7, 0], smooth(k)), fov: 52 },
  { from: CUE.labels, open: 1.0, keep: 7.6, sharp: () => [0, 4, 0], set: 'ball', pos: (k, t) => { const a = 0.5 + (t - CUE.labels) * 0.045; return [Math.sin(a) * 13, 4.6 - k * 0.8, Math.cos(a) * 13]; }, look: () => [0, 5.0, 0], fov: 50 },
  { from: CUE.graph, set: 'ball', pos: (_k, t) => graphRide(t, tallView).pos, look: (_k, t) => graphRide(t).look, fov: 54, back: 0.75 },
  // The machine, three looks: what keeps time, what gives each quest its place, and then all of it.
  { from: CUE.engine, open: 1.5, sharp: () => inMachine(ESCAPE, 0, 0.6, 0.2), set: 'room', pos: (k) => lerp3(inMachine(ESCAPE, 2.6, -0.5, 3.4), inMachine(ESCAPE, 0.9, 0.4, 3.9), smooth(k)), look: (k) => lerp3(inMachine(ESCAPE, 0.5, 0.0, 0), inMachine(ESCAPE, 0.35, 0.7, 0), smooth(k)), fov: 42 },
  { from: CUE.engine + 2.4, open: 1.3, sharp: () => inMachine(PRESS, 0, 0.6, 0.3), set: 'room', pos: (k) => lerp3(inMachine(PRESS, -3.4, 1.3, 3.6), inMachine(PRESS, 1.5, 1.7, 4.3), smooth(k)), look: (k) => lerp3(inMachine(PRESS, -1.3, 0.75, 0), inMachine(PRESS, -0.2, 0.85, 0), smooth(k)), fov: 46 },
  { from: CUE.engine + 4.8, open: 0.5, sharp: () => [0, 6, -12], set: 'room', pos: (k) => lerp3([2.6, 5.0, -6.6], [0.2, 5.6, -1.4], outCubic(k)), look: (k) => lerp3([2.4, 6.6, -14.0], [0, 6.0, -14.0], smooth(k)), fov: 56 },
  { from: CUE.board, open: 0.8, keep: 7.6, set: 'room', pos: (k) => lerp3([0.6, 4.4, -2.6], [0, 4.6, -3.2], k), look: () => [0, 5.4, -14], fov: 56 },
  { from: CUE.start, open: 1.5, sharp: () => [-2.7, 1.5, -5.6], set: 'room', pos: (k) => lerp3([-5.6, 2.1, -1.7], [-5.0, 2.0, -2.2], k), look: (k) => lerp3([-2.6, 1.4, -5.4], [-2.2, 1.9, -5.4], smooth(k)), fov: 42 },
  { from: CUE.exam, open: 1.4, sharp: () => [0, 1.5, 0], set: 'room', pos: (k) => lerp3([2.2, 2.5, 6.0], [-0.6, 0.75, 5.6], smooth(k)), look: (k) => [0, mix(1.2, 2.7, smooth(k)), 0], fov: 50 },
  { from: CUE.book, open: 1.1, sharp: () => [0.72, 1.5, -6.5], set: 'room', pos: (k) => lerp3([1.7, 2.5, -4.1], [1.45, 2.45, -4.5], k), look: () => [0.75, 1.85, -8.0], fov: 44, tall: -0.75 },
  { from: CUE.late, open: 0.8, keep: 7.6, set: 'room', pos: (k) => lerp3([0, 4.6, -3.2], [0.4, 4.4, -2.9], k), look: () => [0, 5.4, -14], fov: 56 },
  { from: BESIDE, open: 1.25, sharp: () => [-0.5, 1.5, -4.85], set: 'room', pos: (k) => lerp3([1.4, 1.9, 0.2], [1.0, 1.85, -0.3], k), look: () => [-0.5, 1.75, -4.8], fov: 40 },
  { from: CUE.desk, open: 0.9, sharp: () => [0, 1.8, 0.8], set: 'desk', pos: (k) => lerp3([0, 2.9, 6.4], [0, 3.1, 8.6], outCubic(k)), look: () => [0, 2.75, 0], fov: 44 },
  { from: CUE.screen, open: 1.0, sharp: () => [0, 1.8, 0.8], set: 'desk', pos: (k) => lerp3([2.0, 3.0, 7.2], [1.4, 3.0, 6.9], k), look: () => [0.6, 2.7, 0], fov: 44 },
  { from: CUE.title, open: 1.2, sharp: () => [0, 1.8, 0.8], set: 'desk', pos: (k) => lerp3([0, 3.5, 8.2], [0, 3.9, 9.4], outCubic(k)), look: () => [0, 4.0, 0], fov: 44 },
];

function tunnelRun(t: number): number {
  const s = Math.max(0, t - CUE.through) * 1.7;
  return s * 18 + s ** 3 * 2.6;
}

/** How much of a drawing the world still is. The door lets the first of the colour in; going through it does the rest. */
function drawnAt(t: number): number {
  if (t >= CUE.room) return 0;
  return 1 - 0.3 * smooth(ramp(t, CUE.open + 0.1, CUE.open + 1.3)) - 0.7 * inOut(ramp(t, CUE.room - 1.7, CUE.room - 0.5));
}

export class World {
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.2, 1500);
  private readonly sets: Record<Set3, THREE.Scene>;
  private readonly sky: THREE.WebGLRenderTarget;
  private readonly updates: Record<Set3, (t: number) => void>;
  private readonly tock: Tock;
  private readonly hero: Hero;
  /** What the visitor typed: it goes round the crystal with the rest. */
  readonly setQuest: (quest: string) => void;

  constructor(renderer: THREE.WebGLRenderer, tockModel: THREE.Group, quality: 'high' | 'low') {
    this.sky = bakeSky(renderer, quality === 'high' ? 4096 : 2048);
    this.tock = new Tock(tockModel);
    const dome = () => skyDome(this.sky.texture);
    const fall = buildFall(), tunnel = this.buildTunnel(quality), vista = buildVista(dome(), quality), room = buildRoom(quality, this.tock), ball = buildBall(renderer, dome(), this.tock, quality), desk = buildDesk(quality);
    this.hero = room.hero;
    this.setQuest = ball.setQuest;
    this.sets = { fall: fall.scene, tunnel: tunnel.scene, vista: vista.scene, room: room.scene, ball: ball.scene, desk: desk.scene };
    this.updates = { fall: fall.update, tunnel: tunnel.update, vista: (t) => vista.update(t, this.camera), room: (t) => room.update(t), ball: (t) => ball.update(t, this.camera), desk: desk.update };
  }

  /** Put everything where it is at `t` and say which set to draw. */
  update(t: number, aspect: number): WorldFrame {
    let i = SHOTS.length - 1;
    while (i > 0 && SHOTS[i]!.from > t) i -= 1;
    const shot = SHOTS[i]!;
    const end = SHOTS[i + 1]?.from ?? DURATION;
    const from = i === 0 ? CUE.laptop : shot.from;
    const k = clamp((t - from) / (end - from));
    const cam = this.camera;
    tallView = aspect < 1;
    cam.position.set(...(shot.pos(k, t) as [number, number, number]));
    cam.up.set(0, 1, 0);
    const [ax, ay, az] = shot.look(k, t);
    if (aspect < 1 && shot.back) cam.position.lerp(new THREE.Vector3(ax, ay, az), -shot.back * (1 - aspect));
    cam.lookAt(ax + (aspect < 1 ? (shot.tall ?? 0) * (1 - aspect) : 0), ay, az);
    if (shot.roll) cam.rotateZ(shot.roll(t));
    // The ground shakes a little when he lands, and when the machine takes a new day.
    const shake = (t > CUE.vista + 0.35 ? Math.exp(-(t - CUE.vista - 0.35) * 5) * 0.12 : 0) + (t > CUE.replan ? Math.exp(-(t - CUE.replan) * 5) * 0.05 : 0);
    if (shake > 0.001) { cam.position.x += Math.sin(t * 83) * shake; cam.position.y += Math.cos(t * 97) * shake; }
    // A frame taller than it is wide keeps most of the shot's width and gains height.
    const half = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2));
    cam.aspect = aspect;
    cam.fov = aspect >= 1.5 ? shot.fov : THREE.MathUtils.radToDeg(2 * Math.atan(Math.min(half * Math.min(1.5 / aspect, 1.62), 1.25)));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    lamp.uTime.value = t;
    lamp.uDim.value = 0;
    day.uTime.value = t;
    day.uHole.value.w = 0;
    this.tock.hide();
    this.updates[shot.set](t);
    if (shot.set === 'ball' || shot.set === 'room') this.guide(t, aspect);
    const flash = Math.max(
      ramp(t, CUE.through - 0.22, CUE.through) * (1 - ramp(t, CUE.through, CUE.through + 0.4)) * 0.55,
      ramp(t, CUE.vista - 0.5, CUE.vista) * (1 - ramp(t, CUE.vista, CUE.vista + 0.7)),
      ramp(t, CUE.room - 0.4, CUE.room) * (1 - ramp(t, CUE.room, CUE.room + 0.6)),
      ramp(t, CUE.ball - 0.4, CUE.ball) * (1 - ramp(t, CUE.ball, CUE.ball + 0.8)),
      ramp(t, CUE.engine - 0.35, CUE.engine) * (1 - ramp(t, CUE.engine, CUE.engine + 0.5)),
      t >= CUE.replan ? 0.35 * (1 - ramp(t, CUE.replan, CUE.replan + 0.5)) : 0,
      ramp(t, CUE.desk - 0.5, CUE.desk) * (1 - ramp(t, CUE.desk, CUE.desk + 0.9)),
    );
    const haze = window01(t, 57.5, CUE.door - 0.1, 7, 0.3) * 0.4 + window01(t, CUE.labels - 0.2, CUE.graph + 0.1, 0.8, 0.4) * 0.4
      + window01(t, CUE.board - 0.1, CUE.start, 0.6, 0.05) * 0.62 + window01(t, CUE.late, BESIDE, 0.3, 0.05) * 0.62 + window01(t, CUE.screen, CUE.title, 0.4, 0.2) * 0.5 + window01(t, CUE.title, DURATION + 9, 0.6, 1) * 0.12;
    const [sx, sy, sz] = shot.sharp ? shot.sharp(k, t) : [ax, ay, az];
    const ahead = cam.getWorldDirection(new THREE.Vector3());
    const focus = Math.max(0.5, new THREE.Vector3(sx, sy, sz).sub(cam.position).dot(ahead));
    return { focus, open: shot.open ?? 0, keep: shot.keep ?? 0, beam: '#FFC98A', set: shot.set, flash: flash * flash, haze, drawn: drawnAt(t), night: t < CUE.through ? 1 : 0, from: this.project([DOOR[0], DOOR[1] + 1.4, DOOR[2]]) };
  }

  /** Tock keeps his place beside the words, whatever the camera does. */
  private guide(t: number, aspect: number) {
    const talk = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', 't10', 't11'].map(line).find((l) => t >= l.at && t < l.at + l.dur);
    const v = talk ? Math.abs(Math.sin((t - talk.at) * 11.3)) * (0.6 + 0.4 * Math.sin((t - talk.at) * 4.1)) : 0;
    const on = window01(t, CUE.ball + 0.5, CUE.engine - 0.05, 0.5, 0.05) + window01(t, CUE.board - 0.02, CUE.start, 0.5, 0.25) + window01(t, line('t10').at - 0.5, BESIDE - 0.02, 0.35, 0.02);
    const cam = this.camera;
    if (on > 0.001) {
      const wide = aspect >= 1, d = 6;
      const h = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * d, w = h * aspect;
      const near = t < CUE.labels;
      const x = wide ? (near ? 0.78 : -0.74) : near ? 0.56 : -0.62, y = wide ? -0.86 : near ? -0.5 : -0.52, s = (wide ? (near ? 0.34 : 0.36) : near ? 0.17 : 0.2) * h;
      const p = new THREE.Vector3(x * w + (on - 1) * w * 0.9 * (near ? -1 : 1), y * h, -d).applyMatrix4(cam.matrixWorld);
      const turn = Math.atan2(cam.position.x - p.x, cam.position.z - p.z) + (near ? -0.25 : 0.32);
      this.tock.pose(t, {
        at: [p.x, p.y, p.z], turn, scale: s, talk: v, wave: window01(t, CUE.ball + 1.0, CUE.ball + 2.9, 0.3, 0.3), show: t > CUE.labels ? 0.6 + v * 0.3 : 0,
        face: near ? 'happy' : t > CUE.replan ? 'proud' : t > line('t10').at - 0.6 ? 'wink' : t > line('t9').at + 2 ? 'wink' : talk ? 'happy' : 'idle',
      });
    }
    // The meeting runs over, and he has seen this before.
    const dread = window01(t, line('b8').at - 0.5, line('t10').at - 0.5, 0.3, 0.2);
    if (dread > 0) {
      const wide = aspect >= 1, d = 6, h = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * d, w = h * aspect;
      const p = new THREE.Vector3((wide ? -0.76 : -0.55) * w, ((wide ? -1.02 : -0.72) + (dread - 1) * 0.9) * h, -d).applyMatrix4(cam.matrixWorld);
      this.hero.wear({ pack: false, badge: true, eyes: 'worried' });
      this.hero.pose({ at: [p.x, p.y, p.z], turn: Math.atan2(cam.position.x - p.x, cam.position.z - p.z) + 0.35, scale: (wide ? 0.4 : 0.24) * h, squash: Math.sin(t * 17) * 0.006 + 0.04, left: [1.9, 0.3], right: [1.9, 0.3], look: 0.2 });
    }
    // Beside him, when it has worked.
    if (t >= BESIDE && t < CUE.desk) this.tock.pose(t, { at: [aspect < 1 ? -0.2 : 0.62, 0.72, -4.9], turn: 0.05 - 0.3 * (1 - v), scale: 0.72, face: 'happy', talk: v, show: 0.3, wave: window01(t, CUE.desk - 1.4, CUE.desk + 0.2, 0.2, 0.2) });
  }

  scene(set: string): THREE.Scene {
    return this.sets[set as Set3];
  }

  /** A place in the world as a share of the frame, for words and bubbles that follow it. */
  project(at: V3): [number, number] {
    const p = new THREE.Vector3(at[0], at[1], at[2]).applyMatrix4(this.camera.matrixWorldInverse);
    if (p.z > -0.1) return [-9, -9];
    p.applyMatrix4(this.camera.projectionMatrix);
    return [p.x * 0.5 + 0.5, 0.5 - p.y * 0.5];
  }

  dispose() {
    this.sky.dispose();
    for (const s of Object.values(this.sets)) {
      s.traverse((o) => {
        if (o instanceof THREE.DirectionalLight) o.dispose();
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          (m as THREE.ShaderMaterial).uniforms?.uMap?.value?.dispose?.();
          (m as THREE.MeshBasicMaterial).map?.dispose();
          m.dispose();
        }
      });
    }
  }

  /** The fall: a shaft of crystals, and every page he ever planned a day on, falling with him. */
  private buildTunnel(quality: 'high' | 'low') {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#B9A8D8');
    const n = quality === 'high' ? 760 : 460, LONG = 250;
    const walls = many(crystalGeometry(), crystalMaterial(1.05), n);
    const m4 = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < n; i += 1) {
      const z = -(i / n) * LONG + 4, a = i * 2.39996, r = 8.2 + rnd(i, 1) * 2.2, h = 2.6 + rnd(i, 2) * 4.6;
      // Rooted in the wall, pointing in and a little along the way.
      const dir = new THREE.Vector3(-Math.cos(a), -Math.sin(a), 0.5 - rnd(i, 3) * 1.1).normalize();
      m4.compose(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(h * 0.42, h, h * 0.42));
      walls.setMatrixAt(i, m4);
      walls.setColorAt(i, c.set(['#FFFFFF', '#C08CFF', '#8E7BFF', '#FF9AD0', '#7FC4FF', '#A65CFF'][Math.floor(rnd(i, 5) * 6)]!));
    }
    const sheet = document.createElement('canvas');
    sheet.width = 128; sheet.height = 176;
    const x = sheet.getContext('2d')!;
    x.fillStyle = '#F4F0E8'; x.fillRect(0, 0, 128, 176);
    x.fillStyle = '#3A3448'; x.fillRect(0, 0, 128, 4); x.fillRect(0, 172, 128, 4); x.fillRect(0, 0, 4, 176); x.fillRect(124, 0, 4, 176);
    for (let i = 0; i < 7; i += 1) { x.fillRect(14, 20 + i * 22, 10, 10); x.fillRect(32, 23 + i * 22, 40 + rnd(i, 1) * 44, 4); }
    const pages = many(new THREE.PlaneGeometry(0.95, 1.3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sheet), side: THREE.DoubleSide }), 70);
    const end = new THREE.Mesh(new THREE.CircleGeometry(9.5, 40), light('#FFE9F6', 2.2));
    end.position.z = -LONG + 2;
    const hero = new Hero(CLOAKS.student);
    hero.drawnAs(0.6);
    scene.add(walls, pages, end, hero.root);
    const update = (t: number) => {
      setMood({ sun: [-0.4, 0.6, 0.7], sunCol: '#FFFFFF', shade: '#9A90C8', sky: '#D8C8FF', haze: '#E8D8F0', hazeK: 0 });
      lamp.uMist.value.set('#F2DCEB');
      lamp.uMistK.value = 0.011 + ramp(t, 29.6, CUE.vista) * 0.02;
      const run = tunnelRun(t), s = t - CUE.through;
      for (let i = 0; i < 70; i += 1) {
        const a = rnd(i, 1) * TAU + t * 0.2, r = 2.2 + rnd(i, 2) * 4.4, z = -run - 60 + ((rnd(i, 3) * 64 + s * (5 + rnd(i, 4) * 7)) % 64);
        place(pages, i, [Math.cos(a) * r, Math.sin(a) * r, z], [t * (1 + rnd(i, 5) * 2), t * (1 + rnd(i, 6) * 2) + i, i], [1, 1, 1]);
      }
      pages.instanceMatrix.needsUpdate = true;
      const grow = ramp(t, CUE.through, CUE.through + 0.5);
      hero.wear({ eyes: 'wide', pack: false });
      hero.pose({
        at: [Math.sin(s * 1.7) * 0.8, -0.6 + Math.cos(s * 1.3) * 0.5, -run + 6 - 5.8 - s * 0.5], turn: 0.5 + s * 1.5, flat: 0.5 + Math.sin(s * 1.4) * 0.6, roll: s * 1.2, scale: 0.4 + grow * 0.55,
        left: [1.8 + Math.sin(t * 13) * 0.7, 1.2], right: [1.8 + Math.cos(t * 12) * 0.7, 1.2],
      });
    };
    return { scene, update };
  }
}
