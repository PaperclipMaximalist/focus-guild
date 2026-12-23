/**
 * The focus machine. A crystal for a mainspring, turning a train of wheels down
 * to an escapement that ticks; a crank and flywheel; and a line that carries each
 * quest under the four questions and then the press, which stamps what comes
 * first. It all really drives: the sums are in gears.ts.
 *
 * It stands on the floor with its back to the wall, facing +z.
 */

import * as THREE from 'three';
import { clamp, mix, outBack, ramp, rnd, TAU } from './ease';
import { APART, camAt, driven, escapement, gear, hammerAt, moved, onShaft, PIN, pistonAt, pitch, plate, ROD, shaftAt, SLOTS, SLOTTED, slottedAt, TEETH, THROW, TURN, wheel, type Wheel } from './gears';
import { icon, type IconName } from './icons';
import { light } from './materials';
import { gem, metal, rays, steam } from './metal';
import { many, place, type V3 } from './parts';
import { Kit, type Kind } from './toon';

const BRASS = '#D9A047', GOLD = '#F0BC5C', ROSE = '#C9785A', STEEL = '#B9BCCB', BLUE = '#3E56A8', IRON = '#3A3546', RUBY = '#FF3E7E', WOOD = '#4A2A2C';
const HALF = Math.PI / 2;

// ── Where the shafts are ──────────────────────────────────────────────────

/** The going train: the crystal's great wheel, and each wheel driving a smaller one on the next shaft. */
const GREAT = wheel(3.5, 7.7, 48, 0.11);
const P1 = driven(GREAT, 24, 2.98), W1 = onShaft(P1, 40, 0.11);
const P2 = driven(W1, 20, 3.62), W2 = onShaft(P2, 36, 0.11);
const P3 = driven(W2, 10, 2.92);
/** The escape wheel, the fork above it, the balance above that. */
export const ESCAPE: V3 = [P3.x, P3.y, 1.62];
const RIM = 0.98, FORK: V3 = [P3.x, P3.y + RIM * 1.155, 1.62], BALANCE: V3 = [P3.x, P3.y + RIM * 1.155 + 1.5, 1.18];

/** The power side: the shaft that works the line, the flywheel that keeps it even, and the cam over the press. */
const SHAFT = wheel(3.6, 2.9, 20, 0.12);
const FLY = driven(SHAFT, 40, 0.17);
const IDLE = driven(SHAFT, 16, 2.25);
const CAMS = driven(IDLE, 20, 2.25);
const SLOT: V3 = [SHAFT.x - APART, SHAFT.y, 2.5];
/** The line: how far apart the places are, where it runs, and the press's place on it. */
const GAP = 1.3, CHAIN = GAP / (TAU / SLOTS), TOP = SLOT[1] + CHAIN, ENDS: readonly [number, number] = [-7.6, SLOT[0]];
const PLACES = Math.ceil((ENDS[1] - ENDS[0]) / GAP) + 1;
const seat = (s: number): number => ENDS[1] + 0.1 - (PLACES - 1 - s) * GAP;
const PRESS_SEAT = PLACES - 3;
export const PRESS: V3 = [seat(PRESS_SEAT), TOP, 3.05];
const HAMMER_REST = 1.12;

const DIALS = [['DUE', 'when?'], ['HEAVY', 'how hard?'], ['TIME', 'how long?'], ['MATTERS', 'how much?']] as const;
const ASKS = DIALS.map((_d, i) => PRESS_SEAT - 4 + i);

function dialFace(i: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(220, 190, 40, 256, 256, 256);
  g.addColorStop(0, '#FFF9EA'); g.addColorStop(0.75, '#F0E0C2'); g.addColorStop(1, '#B99A78');
  x.fillStyle = g; x.beginPath(); x.arc(256, 256, 256, 0, TAU); x.fill();
  const from = Math.PI * 0.8, to = Math.PI * 2.2;
  ['#5B9C86', '#D79B3E', '#C8396C'].forEach((col, j) => { x.strokeStyle = col; x.lineWidth = 26; x.beginPath(); x.arc(256, 256, 206, from + ((to - from) * j) / 3 + 0.03, from + ((to - from) * (j + 1)) / 3 - 0.03); x.stroke(); });
  x.strokeStyle = '#2A1A36';
  for (let j = 0; j <= 36; j += 1) { const a = from + ((to - from) * j) / 36, big = j % 6 === 0; x.lineWidth = big ? 8 : 3; x.beginPath(); x.moveTo(256 + Math.cos(a) * 180, 256 + Math.sin(a) * 180); x.lineTo(256 + Math.cos(a) * (big ? 146 : 162), 256 + Math.sin(a) * (big ? 146 : 162)); x.stroke(); }
  x.fillStyle = '#2A1A36'; x.textAlign = 'center';
  x.font = '700 70px "Oxanium Variable", sans-serif'; x.fillText(DIALS[i]![0], 256, 390, 300);
  x.font = '44px "Patrick Hand", cursive'; x.fillText(DIALS[i]![1], 256, 446);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

/** What rides the line: an enamel tile with a quest's picture on it. */
const LOAD: readonly IconName[] = ['letter', 'exam', 'book', 'groceries', 'slime', 'gift', 'sock', 'wand'];
const PRIORITY = ['#FF4F98', '#FF4F98', '#5FC4DC', '#FFB04A', '#FFB04A', '#5FC4DC', '#5FC4DC', '#FFB04A'] as const;
function tileFace(n: IconName): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 320;
  const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 90, 320);
  g.addColorStop(0, '#FFFAEE'); g.addColorStop(1, '#EBD8BA');
  x.fillStyle = g; x.fillRect(0, 0, 256, 320);
  x.strokeStyle = 'rgba(120,70,60,.5)'; x.lineWidth = 5; x.strokeRect(16, 16, 224, 288);
  x.save(); x.translate(128, 150); icon(x, n, 0, 0, 176); x.restore();
  x.fillStyle = 'rgba(70,40,60,.45)'; x.fillRect(52, 262, 152, 9); x.fillRect(76, 281, 104, 9);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

function sign(text: string, w: number, h: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = '#1B1038'; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#FFB05A'; x.lineWidth = 6; x.strokeRect(10, 10, w - 20, h - 20);
  x.fillStyle = '#FFD9A0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${h * 0.56}px "Oxanium Variable", sans-serif`; x.fillText(text, w / 2, h * 0.54, w - 60);
  return new THREE.CanvasTexture(c);
}

export class Engine {
  readonly group = new THREE.Group();
  private readonly turning: { o: THREE.Object3D; w: Wheel; by: 'going' | 'power' }[] = [];
  private readonly solos: Record<'escape' | 'fork' | 'balance' | 'slotted' | 'pin' | 'cam' | 'crank' | 'rod' | 'piston' | 'hammer' | 'governor' | 'back1' | 'back2' | 'back3' | 'fan', THREE.Object3D>;
  private readonly needles: THREE.Object3D[] = [];
  private readonly balls: THREE.Object3D[] = [];
  private readonly spring: THREE.Mesh;
  private readonly core: THREE.Mesh;
  private readonly fan: THREE.ShaderMaterial;
  private readonly stone: THREE.ShaderMaterial;
  private readonly tiles: { o: THREE.Group; face: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; band: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> }[] = [];
  private readonly faces: THREE.CanvasTexture[];
  private readonly links: THREE.InstancedMesh;
  private readonly sparks: THREE.InstancedMesh;
  private readonly puffs: THREE.InstancedMesh;
  private readonly fire: THREE.ShaderMaterial;
  private readonly strike: THREE.ShaderMaterial;

  constructor(material: THREE.Material, zero: number) {
    const g = this.group, far = { deep: 0.16, from: zero - 1.4, to: zero + 1.5 };
    const still = metal(far), lathe = metal({ ...far, round: true });
    const k = new Kit(), wood = new Kit(k), hot = new Kit(k), gems = new Kit(k);
    const solo = (build: (q: Kit) => void, at: V3, mat: THREE.Material = lathe): THREE.Object3D => { const q = new Kit(); build(q); const m = q.mesh(mat), h = new THREE.Group(); h.add(m); h.position.set(at[0], at[1], at[2]); g.add(h); return h; };
    const cyl = (q: Kit, r0: number, r1: number, h: number, color: string, kind: Kind, p: V3, turn: V3 = [HALF, 0, 0], sides = 28) => q.add(new THREE.CylinderGeometry(r0, r1, h, sides), color, kind, p, turn, [1, 1, 1], true);
    const screw = (q: Kit, x: number, y: number, z: number, r = 0.07) => { cyl(q, r, r * 1.1, 0.05, BLUE, 'metal', [x, y, z], [HALF, 0, 0], 14); q.box(r * 1.7, r * 0.26, 0.02, '#141226', 'plain', [x, y, z + 0.022], [0, 0, rnd(Math.round(x * 31), Math.round(y * 17)) * 3]); };
    /** A bearing: a ruby in a gold setting, held by three blued screws. */
    const jewel = (x: number, y: number, z: number, r = 0.15) => { k.add(new THREE.TorusGeometry(r * 1.3, r * 0.34, 8, 28), GOLD, 'metal', [x, y, z], [0, 0, 0], [1, 1, 1], true); k.add(new THREE.SphereGeometry(r * 1.06, 18, 10), RUBY, 'skin', [x, y, z - r * 0.35], [0, 0, 0], [1, 1, 0.7], true); for (let i = 0; i < 3; i += 1) screw(k, x + Math.cos(i * 2.094 + 0.5) * r * 2.1, y + Math.sin(i * 2.094 + 0.5) * r * 2.1, z, r * 0.42); };
    /** A bridge: a plate from bearing to bearing, waisted between them, striped and screwed down. */
    const bridge = (pts: readonly (readonly [number, number, number])[], z: number, color = STEEL, depth = 0.2, waist = 0.55) => {
      const s = new THREE.Shape(), left: THREE.Vector2[] = [], right: THREE.Vector2[] = [];
      const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0))), n = pts.length - 1;
      for (let i = 0; i <= n * 14; i += 1) { const q = i / (n * 14), a = c.getPoint(q), d = c.getTangent(q), j = Math.min(n - 1, Math.floor(q * n)), u = q * n - j, r = mix(pts[j]![2], pts[j + 1]![2], u) * (1 - waist * Math.sin(u * Math.PI) ** 2 * 0.8); left.push(new THREE.Vector2(a.x - d.y * r, a.y + d.x * r)); right.push(new THREE.Vector2(a.x + d.y * r, a.y - d.x * r)); }
      const cap = (p: readonly [number, number, number], from: THREE.Vector2) => { const a0 = Math.atan2(from.y - p[1], from.x - p[0]); return Array.from({ length: 11 }, (_, i) => { const a = a0 - ((i + 1) / 12) * Math.PI; return new THREE.Vector2(p[0] + Math.cos(a) * p[2], p[1] + Math.sin(a) * p[2]); }); };
      const loop = [...left, ...cap(pts[n]!, left[left.length - 1]!), ...right.reverse(), ...cap(pts[0]!, right[right.length - 1]!)];
      s.setFromPoints(loop);
      k.add(plate(s, depth, 0.035), color, 'tile', [0, 0, z]);
    };
    const pipe = (pts: readonly V3[], r: number, color: string, kind: Kind = 'metal', cuffs: readonly number[] = [0.04, 0.96]) => {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      k.add(new THREE.TubeGeometry(c, pts.length * 12, r, 14), color, kind, [0, 0, 0], [0, 0, 0], [1, 1, 1], true);
      for (const q of cuffs) { const p = c.getPointAt(q), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), c.getTangentAt(q))); k.add(new THREE.TorusGeometry(r * 1.2, r * 0.36, 8, 22), GOLD, 'metal', [p.x, p.y, p.z], [e.x, e.y, e.z], [1, 1, 1], true); }
    };
    const louvre = (x: number, y: number, z: number, w: number, n: number) => { hot.box(w, n * 0.17, 0.02, '#FFFFFF', 'glow', [x, y, z - 0.05]); for (const s of [-1, 1]) { k.box(0.1, n * 0.17 + 0.22, 0.14, BRASS, 'metal', [x + (s * (w + 0.1)) / 2, y, z + 0.03]); k.box(w + 0.3, 0.1, 0.14, BRASS, 'metal', [x, y + s * (n * 0.085 + 0.06), z + 0.03]); } for (let i = 0; i < n; i += 1) k.box(w, 0.12, 0.04, IRON, 'stone', [x, y + (i - (n - 1) / 2) * 0.17, z + 0.03], [0.75, 0, 0]); };

    // The case: black iron columns, a truss over the top, and a dark back with something always turning in it.
    k.box(21.4, 13.6, 0.3, '#1C1430', 'stone', [0, 6.8, -1.3]);
    for (const x of [-9.9, 9.9]) {
      for (const [dx, dz] of [[-0.42, -0.35], [0.42, -0.35], [-0.42, 0.35], [0.42, 0.35]] as const) k.box(0.18, 12.6, 0.18, IRON, 'stone', [x + dx, 6.3, 0.9 + dz]);
      for (let i = 0; i < 11; i += 1) for (const z of [0.55, 1.25]) { k.box(0.1, 1.42, 0.08, IRON, 'stone', [x, 0.9 + i * 1.12, z], [0, 0, i % 2 ? 0.66 : -0.66]); screw(k, x - 0.42, 0.4 + i * 1.12, z + 0.1, 0.06); screw(k, x + 0.42, 0.4 + i * 1.12, z + 0.1, 0.06); }
      k.box(1.5, 0.7, 1.4, IRON, 'stone', [x, 0.35, 0.9]); k.box(1.4, 0.3, 1.3, BRASS, 'metal', [x, 12.5, 0.9]);
    }
    for (const y of [12.3, 13.5]) k.box(20.6, 0.2, 0.5, IRON, 'stone', [0, y, 0.9]);
    for (let i = 0; i < 17; i += 1) k.box(0.12, 1.55, 0.14, IRON, 'stone', [-9.4 + i * 1.175, 12.9, 0.95], [0, 0, i % 2 ? 0.72 : -0.72]);
    // Panels low down, with the furnace behind them.
    for (const [x, w, h] of [[-7.6, 3.2, 3.0], [-4.1, 3.4, 2.5], [-0.4, 3.4, 2.2]] as const) { k.box(w, h, 0.5, '#2F2A40', 'stone', [x, h / 2, 1.5]); for (const s of [-1, 1]) for (let i = 0; i < 5; i += 1) screw(k, x + (s * (w - 0.3)) / 2, 0.3 + (i / 4) * (h - 0.6), 1.78, 0.06); louvre(x, h * 0.55, 1.82, w - 1.0, 7); }
    k.box(20.4, 0.22, 0.7, IRON, 'stone', [0, 0.11, 2.2]);

    // Slow giants at the back.
    const giant = (n: number, m: number, arms: number, c: string, at: V3) => solo((q) => { q.add(gear(n, m, 0.34, arms, 0.3), c, 'metal'); q.add(new THREE.TorusGeometry(pitch(n, m) * 0.86, 0.06, 6, 60), c, 'metal', [0, 0, 0.18], [0, 0, 0], [1, 1, 1], true); cyl(q, 0.42, 0.42, 0.7, c, 'metal', [0, 0, 0]); }, at);
    const back1 = giant(46, 0.17, 6, ROSE, [-3.0, 10.0, -0.55]), back2 = giant(34, 0.17, 5, '#8E90A6', [7.2, 10.4, -0.6]), back3 = giant(30, 0.17, 5, BRASS, [-8.2, 4.4, -0.6]);

    const spin = (w: Wheel, z: number, depth: number, color: string, arms: number, by: 'going' | 'power', extra?: (q: Kit) => void) => {
      const o = solo((q) => { q.add(gear(w.teeth, w.m, depth, arms, 0.11), color, 'metal'); cyl(q, 0.2, 0.2, depth + 0.12, STEEL, 'metal', [0, 0, 0]); extra?.(q); }, [w.x, w.y, z]);
      this.turning.push({ o, w, by });
      return o;
    };
    // The going train, each wheel in its own plane.
    const rGreat = pitch(48, 0.11);
    spin(GREAT, 0.7, 0.3, GOLD, 6, 'going', (q) => { q.add(new THREE.TorusGeometry(rGreat * 0.5, 0.09, 10, 60), BRASS, 'metal', [0, 0, 0.12], [0, 0, 0], [1, 1, 1], true); for (let i = 0; i < 6; i += 1) { const a = ((i + 0.0) / 6) * TAU; screw(q, Math.cos(a) * rGreat * 0.86, Math.sin(a) * rGreat * 0.86, 0.18, 0.09); } });
    spin(P1, 0.7, 0.34, STEEL, 0, 'going'); spin(W1, 1.08, 0.2, ROSE, 5, 'going'); spin(P2, 1.08, 0.26, STEEL, 0, 'going'); spin(W2, 1.4, 0.16, GOLD, 5, 'going'); spin(P3, 1.4, 0.22, STEEL, 0, 'going');
    // Bridges behind and before them, with a jewel at every shaft.
    bridge([[GREAT.x, GREAT.y, 0.95], [P1.x, P1.y, 0.72], [P2.x, P2.y, 0.6], [P3.x, P3.y, 0.45]], 0.12, '#A8A6BC', 0.26, 0.4);
    bridge([[P1.x + 0.2, P1.y + 3.0, 0.32], [P1.x, P1.y, 0.44]], 1.42, STEEL, 0.16); jewel(P1.x, P1.y, 1.54, 0.19); screw(k, P1.x + 0.2, P1.y + 3.0, 1.52, 0.13);
    bridge([[P2.x + 0.5, P2.y - 2.5, 0.3], [P2.x, P2.y, 0.42]], 1.68, STEEL, 0.16); jewel(P2.x, P2.y, 1.8, 0.18); screw(k, P2.x + 0.5, P2.y - 2.5, 1.78, 0.12);
    // The escapement's own: a cock under the escape wheel, one for the fork, and the balance cock over the top.
    bridge([[ESCAPE[0] - 1.7, ESCAPE[1] - 1.1, 0.24], [ESCAPE[0], ESCAPE[1], 0.17]], 1.86, STEEL, 0.13); jewel(ESCAPE[0], ESCAPE[1], 1.95, 0.075); screw(k, ESCAPE[0] - 1.7, ESCAPE[1] - 1.1, 1.94, 0.11);
    bridge([[BALANCE[0] - 2.35, BALANCE[1] + 0.9, 0.46], [BALANCE[0], BALANCE[1], 0.34]], 1.72, GOLD, 0.2, 0.5); jewel(BALANCE[0], BALANCE[1], 1.86, 0.2); screw(k, BALANCE[0] - 2.35, BALANCE[1] + 0.9, 1.84, 0.17);
    const escape = solo((q) => {
      // Club teeth, leaning the way it goes round, and thin as a coin.
      const s = new THREE.Shape(), st = TAU / TEETH;
      for (let i = 0; i < TEETH; i += 1) { const a = -i * st, P = (d: number, r: number) => [Math.cos(a - d * st) * r, Math.sin(a - d * st) * r] as const; const [x0, y0] = P(0.0, RIM * 0.74); if (i) s.lineTo(x0, y0); else s.moveTo(x0, y0); s.lineTo(...P(0.34, RIM * 0.76)); s.lineTo(...P(0.52, RIM * 0.93)); s.lineTo(...P(0.5, RIM * 0.98)); s.lineTo(...P(0.68, RIM * 1.0)); s.lineTo(...P(0.7, RIM * 0.93)); s.lineTo(...P(0.66, RIM * 0.78)); }
      s.closePath();
      for (let i = 0; i < 4; i += 1) { const h = new THREE.Path(), a0 = i * HALF + 0.14, a1 = (i + 1) * HALF - 0.14; h.absarc(0, 0, RIM * 0.62, a0, a1, false); h.absarc(0, 0, RIM * 0.26, a1 - 0.2, a0 + 0.2, true); h.closePath(); s.holes.push(h); }
      q.add(plate(s, 0.09, 0.016), STEEL, 'metal'); cyl(q, 0.13, 0.13, 0.3, GOLD, 'metal', [0, 0, 0]);
    }, ESCAPE);
    const fork = solo((q) => {
      const s = new THREE.Shape();
      // An anchor with two arms, and a long tail with a notch in it that the balance knocks to and fro.
      s.setFromPoints([[-0.62, -0.26], [-0.5, -0.36], [-0.2, -0.1], [0.2, -0.1], [0.5, -0.36], [0.62, -0.26], [0.3, 0.12], [0.09, 0.2], [0.06, 0.92], [0.17, 1.02], [0.17, 1.24], [0.08, 1.24], [0.05, 1.08], [-0.05, 1.08], [-0.08, 1.24], [-0.17, 1.24], [-0.17, 1.02], [-0.06, 0.92], [-0.09, 0.2], [-0.3, 0.12]].map(([x, y]) => new THREE.Vector2(x!, y!)));
      q.add(plate(s, 0.1, 0.018), STEEL, 'metal'); cyl(q, 0.1, 0.1, 0.3, GOLD, 'metal', [0, 0, 0]);
      for (const sx of [-1, 1]) q.box(0.12, 0.3, 0.13, RUBY, 'skin', [sx * 0.52, -0.38, 0], [0, 0, sx * -0.5]);
    }, FORK, still);
    const balance = solo((q) => {
      const R = 1.36;
      q.add(new THREE.TorusGeometry(R, 0.11, 12, 80), GOLD, 'metal', [0, 0, 0], [0, 0, 0], [1, 1, 0.9], true);
      for (let i = 0; i < 3; i += 1) q.add(new THREE.CapsuleGeometry(0.07, R * 0.92, 4, 10), GOLD, 'metal', [Math.cos((i / 3) * TAU) * R * 0.5, Math.sin((i / 3) * TAU) * R * 0.5, 0], [0, 0, (i / 3) * TAU + HALF], [1, 1, 0.7], true);
      for (let i = 0; i < 18; i += 1) { const a = ((i + 0.5) / 18) * TAU; q.add(new THREE.CylinderGeometry(0.075, 0.075, 0.13, 12), i % 3 ? GOLD : BLUE, 'metal', [Math.cos(a) * (R + 0.16), Math.sin(a) * (R + 0.16), 0], [0, 0, a - HALF], [1, 1, 1], true); }
      cyl(q, 0.17, 0.17, 0.24, STEEL, 'metal', [0, 0, 0.06]); q.add(new THREE.CapsuleGeometry(0.04, 0.12, 3, 8), RUBY, 'skin', [0, -0.27, 0.22], [HALF, 0, 0], [1, 1, 1], true);
    }, BALANCE);
    // The hairspring, rewound every frame.
    const sg = new THREE.BufferGeometry(), turns = 220;
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((turns + 1) * 6), 3));
    sg.setIndex(Array.from({ length: turns }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
    this.spring = new THREE.Mesh(sg, light('#7C9CFF', 1.15));
    this.spring.frustumCulled = false;
    this.spring.position.set(BALANCE[0], BALANCE[1], BALANCE[2] + 0.2);
    g.add(this.spring);

    // The crystal that drives it all, in a cage at the middle of the great wheel, throwing light between the arms.
    this.stone = gem(1.25);
    const cut = new THREE.LatheGeometry([[0.001, -1.35], [0.34, -0.85], [0.52, -0.2], [0.56, 0.35], [0.36, 0.95], [0.001, 1.6]].map(([r, y]) => new THREE.Vector2(r!, y!)), 7).toNonIndexed();
    this.core = new THREE.Mesh(cut, this.stone);
    this.core.position.set(GREAT.x, GREAT.y, 1.75);
    this.fan = rays('#FF5CB0', 6);
    const fan = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), this.fan);
    fan.position.set(GREAT.x, GREAT.y, 1.0);
    g.add(this.core, fan);
    for (const y of [-1.75, 1.95]) { k.add(new THREE.TorusGeometry(0.62, 0.09, 10, 36), GOLD, 'metal', [GREAT.x, GREAT.y + y, 1.75], [HALF, 0, 0], [1, 1, 1], true); cyl(k, 0.3, 0.5, 0.3, BRASS, 'metal', [GREAT.x, GREAT.y + y + Math.sign(y) * 0.16, 1.75], [y > 0 ? 0 : Math.PI, 0, 0]); }
    for (let i = 0; i < 4; i += 1) { const a = (i / 4) * TAU + 0.6; const c = new THREE.CatmullRomCurve3([-1.75, -0.8, 0.1, 1.0, 1.95].map((y, j) => new THREE.Vector3(GREAT.x + Math.cos(a) * [0.62, 0.86, 0.94, 0.86, 0.62][j]!, GREAT.y + y, 1.75 + Math.sin(a) * [0.62, 0.86, 0.94, 0.86, 0.62][j]!))); k.add(new THREE.TubeGeometry(c, 24, 0.045, 8), GOLD, 'metal', [0, 0, 0], [0, 0, 0], [1, 1, 1], true); }
    bridge([[GREAT.x - 0.2, GREAT.y + 3.4, 0.4], [GREAT.x, GREAT.y + 2.2, 0.55]], 1.75, STEEL, 0.24, 0.3); bridge([[GREAT.x + 2.3, GREAT.y - 2.5, 0.4], [GREAT.x, GREAT.y - 2.05, 0.5]], 1.7, STEEL, 0.24, 0.3); screw(k, GREAT.x + 2.3, GREAT.y - 2.5, 1.84, 0.16);

    // The flywheel, its crank, a rod of one length, and the piston in a glass-sided cylinder.
    const rFly = pitch(40, 0.12);
    spin(FLY, 1.9, 0.42, '#8D8FA4', 6, 'power', (q) => { q.add(new THREE.TorusGeometry(rFly * 0.84, 0.16, 12, 64), ROSE, 'metal', [0, 0, 0.1], [0, 0, 0], [1, 1, 0.9], true); });
    spin(SHAFT, 1.9, 0.44, GOLD, 4, 'power'); spin(IDLE, 1.9, 0.3, STEEL, 4, 'power'); spin(CAMS, 1.9, 0.3, GOLD, 4, 'power');
    const crank = solo((q) => { const s = new THREE.Shape(); s.absarc(0, THROW, 0.2, 0, Math.PI, false); s.lineTo(-0.34, -0.1); s.absarc(0, -0.5, 0.62, Math.PI * 0.86, Math.PI * 2.14, false); s.closePath(); q.add(plate(s, 0.18), STEEL, 'metal', [0, 0, 0], [0, 0, -HALF]); cyl(q, 0.12, 0.12, 0.5, GOLD, 'metal', [THROW, 0, 0.16]); cyl(q, 0.24, 0.24, 0.24, GOLD, 'metal', [0, 0, 0.04]); }, [FLY.x, FLY.y, 2.3], still);
    const rod = solo((q) => { q.add(new THREE.TorusGeometry(0.21, 0.08, 8, 28), STEEL, 'metal', [0, 0, 0], [0, 0, 0], [1, 1, 1.4], true); q.add(new THREE.TorusGeometry(0.15, 0.06, 8, 24), STEEL, 'metal', [0, ROD, 0], [0, 0, 0], [1, 1, 1.4], true); q.box(0.17, ROD - 0.42, 0.12, STEEL, 'metal', [0, ROD / 2, 0]); q.box(0.07, ROD - 0.7, 0.16, BRASS, 'metal', [0, ROD / 2, 0]); }, [FLY.x, FLY.y, 2.52], still);
    const CY = FLY.y + ROD, piston = solo((q) => { cyl(q, 0.52, 0.52, 0.62, BRASS, 'metal', [0, 0.24, 0], [0, 0, 0], 36); for (const y of [0.08, 0.24, 0.4]) q.add(new THREE.TorusGeometry(0.525, 0.028, 6, 36), IRON, 'stone', [0, y, 0], [HALF, 0, 0], [1, 1, 1], true); cyl(q, 0.1, 0.1, 0.5, STEEL, 'metal', [0, 0, 0.3]); }, [FLY.x, CY, 2.3], still);
    for (const y of [-0.95, 1.75]) { k.add(new THREE.TorusGeometry(0.66, 0.12, 10, 40), GOLD, 'metal', [FLY.x, CY + y, 2.3], [HALF, 0, 0], [1, 1, 1], true); }
    for (let i = 0; i < 6; i += 1) { const a = (i / 6) * TAU + 0.52; cyl(k, 0.055, 0.055, 2.7, STEEL, 'metal', [FLY.x + Math.cos(a) * 0.68, CY + 0.4, 2.3 + Math.sin(a) * 0.68], [0, 0, 0], 10); }
    k.add(new THREE.SphereGeometry(0.66, 28, 12, 0, TAU, 0, HALF), ROSE, 'metal', [FLY.x, CY + 1.78, 2.3], [0, 0, 0], [1, 0.8, 1], true);
    k.add(new THREE.CylinderGeometry(0.6, 0.6, 2.6, 28, 1, true, Math.PI * 0.62, Math.PI * 0.76), '#5A5470', 'metal', [FLY.x, CY + 0.4, 2.3], [0, 0, 0], [1, 1, 1], true);
    pipe([[FLY.x, CY + 2.2, 2.3], [FLY.x + 0.1, CY + 3.0, 2.2], [FLY.x + 1.1, CY + 3.5, 1.7], [FLY.x + 2.0, CY + 3.0, 1.2], [FLY.x + 2.2, CY + 1.4, 1.1], [FLY.x + 2.2, 3.0, 1.2], [FLY.x + 2.1, 0.4, 1.3]], 0.2, ROSE, 'metal', [0.03, 0.3, 0.62, 0.9]);

    // The governor: the faster it goes, the wider they fly.
    const GOV: V3 = [0.2, 11.0, 1.4];
    const governor = solo((q) => { cyl(q, 0.07, 0.07, 2.4, STEEL, 'metal', [0, -0.2, 0], [0, 0, 0], 12); cyl(q, 0.2, 0.26, 0.24, GOLD, 'metal', [0, 0.9, 0], [0, 0, 0], 20); cyl(q, 0.24, 0.24, 0.16, GOLD, 'metal', [0, -0.75, 0], [0, 0, 0], 20); }, GOV, still);
    for (const s of [0, 1]) { const arm = solo((q) => { q.box(0.07, 1.0, 0.07, STEEL, 'metal', [0, -0.5, 0]); q.add(new THREE.SphereGeometry(0.24, 22, 16), GOLD, 'metal', [0, -1.08, 0], [0, 0, 0], [1, 1, 1], true); }, [0, 0.86, 0], still); g.remove(arm); const turn = new THREE.Group(); turn.rotation.y = s * Math.PI; turn.add(arm); governor.add(turn); this.balls.push(arm); }

    // The line. A pin on the shaft walks into a slot, carries the wheel a sixth of a turn, and leaves it locked.
    const pin = solo((q) => { const s = new THREE.Shape(); s.absarc(0, 0, SLOTTED * 0.56, Math.PI * 0.36, Math.PI * 1.64 , false); s.lineTo(0, 0); s.closePath(); q.add(plate(s, 0.16), ROSE, 'metal', [0, 0, 0.0], [0, 0, Math.PI]); q.add(new THREE.CapsuleGeometry(0.13, PIN, 4, 12), STEEL, 'metal', [PIN / 2, 0, -0.16], [0, 0, HALF], [1, 1, 0.6], true); cyl(q, 0.1, 0.1, 0.42, GOLD, 'metal', [PIN, 0, 0.02]); cyl(q, 0.2, 0.2, 0.3, GOLD, 'metal', [0, 0, 0.1]); }, [SHAFT.x, SHAFT.y, SLOT[2]], still);
    const slotted = solo((q) => {
      const s = new THREE.Shape(), w = 0.115, deep = SLOTTED - PIN * 0.98;
      for (let i = 0; i < SLOTS; i += 1) {
        const a = (i / SLOTS) * TAU, c = Math.cos(a), n = Math.sin(a), at = (r: number, o: number) => [c * r - n * o, n * r + c * o] as const;
        if (i) s.lineTo(...at(SLOTTED, -w)); else s.moveTo(...at(SLOTTED, -w));
        s.lineTo(...at(deep, -w)); s.lineTo(...at(deep - w * 0.8, 0)); s.lineTo(...at(deep, w)); s.lineTo(...at(SLOTTED, w));
        // The hollow that rests on the shaft's collar and keeps it still.
        for (let j = 1; j < 8; j += 1) { const b = a + (j / 8) * (TAU / SLOTS), h = Math.sin((j / 8) * Math.PI); s.lineTo(Math.cos(b) * (SLOTTED - h * 0.3), Math.sin(b) * (SLOTTED - h * 0.3)); }
      }
      s.closePath();
      q.add(plate(s, 0.16), GOLD, 'metal'); cyl(q, 0.22, 0.22, 0.3, STEEL, 'metal', [0, 0, 0]);
      for (let i = 0; i < SLOTS; i += 1) screw(q, Math.cos(((i + 0.5) / SLOTS) * TAU) * 0.5, Math.sin(((i + 0.5) / SLOTS) * TAU) * 0.5, 0.09, 0.07);
    }, SLOT);
    for (const z of [2.75, 3.4]) for (const x of ENDS) { this.turning.push({ o: solo((q) => { q.add(gear(24, (CHAIN * 2 - 0.12) / 24, 0.1, 5, 0.12), BRASS, 'metal'); cyl(q, 0.18, 0.18, 0.2, STEEL, 'metal', [0, 0, 0]); }, [x, SLOT[1], z]), w: wheel(0, 0, 0, 0, 0, -9), by: 'power' }); }
    for (const z of [2.72, 3.43]) for (const y of [TOP - 0.13, SLOT[1] - CHAIN - 0.1]) k.box(ENDS[1] - ENDS[0], 0.09, 0.07, BRASS, 'metal', [(ENDS[0] + ENDS[1]) / 2, y, z]);
    for (const x of [-6.9, -4.3, -1.7, 0.9]) { k.box(0.16, TOP - 0.2, 0.16, IRON, 'stone', [x, (TOP - 0.2) / 2, 3.42]); k.box(0.16, TOP - 0.2, 0.16, IRON, 'stone', [x, (TOP - 0.2) / 2, 2.7]); }
    const slat = new Kit();
    slat.box(0.3, 0.07, 0.72, '#8D8FA4', 'metal', [0, 0, 0]); for (const s of [-1, 1]) cyl(slat, 0.06, 0.06, 0.1, GOLD, 'metal', [0, 0, s * 0.38], [HALF, 0, 0], 10);
    this.links = many(slat.mesh(still).geometry, still, 78);

    // The four questions, each with a finger that comes down to the tile in its place.
    DIALS.forEach((_d, i) => {
      const x = seat(ASKS[i]!), y = TOP + 1.95, z = 3.1;
      cyl(k, 0.6, 0.56, 0.3, IRON, 'stone', [x, y, z - 0.16], [HALF, 0, 0], 40); k.add(new THREE.TorusGeometry(0.565, 0.075, 12, 48), GOLD, 'metal', [x, y, z], [0, 0, 0], [1, 1, 1], true);
      for (let j = 0; j < 8; j += 1) screw(k, x + Math.cos(j * 0.785) * 0.565, y + Math.sin(j * 0.785) * 0.565, z + 0.07, 0.034);
      k.box(0.12, 0.4, 0.12, BRASS, 'metal', [x, y - 0.74, z - 0.1]); gems.add(new THREE.OctahedronGeometry(0.09), '#FFFFFF', 'glow', [x, y - 1.0, z - 0.1], [0, 0, 0], [0.8, 1.3, 0.8]);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.53, 48), new THREE.MeshBasicMaterial({ map: dialFace(i), color: '#FFE9CC' }));
      face.position.set(x, y, z + 0.01);
      const n = new THREE.Group();
      n.add(new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.42, 4).translate(0, 0.16, 0), new THREE.MeshBasicMaterial({ color: '#241036' })), new THREE.Mesh(new THREE.CircleGeometry(0.055, 20).translate(0, 0, 0.03), new THREE.MeshBasicMaterial({ color: '#C8396C' })));
      n.position.set(x, y, z + 0.05);
      this.needles.push(n);
      g.add(face, n);
    });
    k.box(GAP * 3 + 1.5, 0.22, 0.3, IRON, 'stone', [seat(ASKS[1]!) + GAP / 2, TOP + 2.0, 2.7]);

    // The press: two steel guides, a hammer hung between them, and the cam that lifts it and lets it go.
    const PX = PRESS[0], camX = CAMS.x, camY = CAMS.y, foot = TOP + HAMMER_REST;
    for (const s of [-1, 1]) { cyl(k, 0.1, 0.1, 4.6, STEEL, 'metal', [PX + s * 0.62, TOP + 1.9, 3.05], [0, 0, 0], 18); cyl(k, 0.2, 0.2, 0.2, GOLD, 'metal', [PX + s * 0.62, TOP + 4.2, 3.05], [0, 0, 0], 20); cyl(k, 0.24, 0.28, 0.3, GOLD, 'metal', [PX + s * 0.62, TOP - 0.05, 3.05], [0, 0, 0], 20); }
    k.box(1.9, 0.34, 0.6, IRON, 'stone', [PX, TOP + 4.2, 2.95]); k.box(1.5, 0.3, 0.9, IRON, 'stone', [PX, TOP - 0.36, 3.05]);
    const reach = camX - PX, hammer = solo((q) => {
      q.box(1.0, 0.5, 0.6, '#8D8FA4', 'metal', [0, 0.25, 0]); q.box(1.06, 0.12, 0.66, GOLD, 'metal', [0, 0.52, 0]); q.box(0.86, 0.1, 0.5, ROSE, 'metal', [0, -0.03, 0]);
      for (const s of [-1, 1]) cyl(q, 0.17, 0.17, 0.42, GOLD, 'metal', [s * 0.62, 0.3, 0], [0, 0, 0], 20);
      cyl(q, 0.13, 0.13, 2.4, STEEL, 'metal', [0, 1.7, 0], [0, 0, 0], 20); for (let i = 0; i < 9; i += 1) q.add(new THREE.TorusGeometry(0.25, 0.04, 6, 24), STEEL, 'metal', [0, 0.7 + i * 0.12, 0], [HALF + 0.1, 0, 0], [1, 1, 1], true);
      q.box(Math.abs(reach) + 0.2, 0.16, 0.2, BRASS, 'metal', [reach / 2, camY + camAt(1) - foot + 0.16, -0.16]); cyl(q, 0.13, 0.13, 0.36, STEEL, 'metal', [reach, camY + camAt(TAU * 0.1) - foot + 0.13, -0.3], [HALF, 0, 0], 20);
    }, [PX, foot, 3.05], still);
    const cam = solo((q) => { const s = new THREE.Shape(); for (let i = 0; i <= 90; i += 1) { const a = (i / 90) * TAU, r = camAt(HALF - a); if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } for (let i = 0; i < 3; i += 1) { const h = new THREE.Path(); h.absarc(Math.cos(i * 2.094) * 0.25, Math.sin(i * 2.094) * 0.25, 0.09, 0, TAU, true); s.holes.push(h); } q.add(plate(s, 0.22), ROSE, 'metal'); cyl(q, 0.12, 0.12, 1.4, STEEL, 'metal', [0, 0, -0.4]); }, [camX, camY, 2.72]);
    // Where the day comes out.
    const outX = ENDS[1] + 0.95;
    k.box(1.5, 1.7, 1.2, '#2F2A40', 'stone', [outX, TOP + 0.45, 3.1]); for (const y of [TOP - 0.4, TOP + 1.3]) k.box(1.64, 0.12, 1.34, GOLD, 'metal', [outX, y, 3.1]);
    const today = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.4), new THREE.MeshBasicMaterial({ map: sign('TODAY', 416, 128) }));
    today.position.set(outX, TOP + 0.95, 3.72);
    g.add(today); louvre(outX, TOP + 0.25, 3.72, 1.0, 4);

    // Hoses, conduits, a few lamps. Not everything has to shine.
    pipe([[-9.2, 0.6, 1.9], [-9.4, 4.0, 1.6], [-9.0, 8.2, 0.9], [-9.3, 11.6, 0.8]], 0.2, ROSE, 'metal', [0.05, 0.35, 0.7, 0.95]);
    pipe([[7.6, 0.4, 0.4], [8.4, 3.0, 0.2], [8.2, 7.2, 0.3], [8.9, 11.8, 0.5]], 0.15, STEEL, 'metal', [0.1, 0.5, 0.9]);
    for (let i = 0; i < 9; i += 1) { const h = 1.6 + Math.abs(Math.sin(i * 1.3 + 0.6)) * 2.2, x = -8.6 + i * 0.5; cyl(k, 0.19, 0.19, h, i % 3 ? BRASS : STEEL, 'metal', [x, 13.5 + h / 2, 0.3], [0, 0, 0], 18); k.box(0.2, 0.14, 0.12, '#120A20', 'plain', [x, 14.0, 0.45]); }
    for (let i = 0; i < 14; i += 1) { const x0 = -9 + rnd(i, 11) * 16, x1 = clamp(x0 + 1.6 + rnd(i, 12) * 3.6, -9.4, 9.4), y0 = 11.9 - rnd(i, 13) * 1.2, y1 = 11.8 - rnd(i, 14) * 2.4, sag = 0.4 + rnd(i, 16) * 1.0; const c = new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((q) => new THREE.Vector3(mix(x0, x1, q), mix(y0, y1, q) - Math.sin(q * Math.PI) * sag, 0.4 + rnd(i, 15) * 0.8))); k.add(new THREE.TubeGeometry(c, 22, 0.035 + rnd(i, 17) * 0.035, 7), ['#1E1630', '#5E1E3C', '#20344E'][i % 3]!, 'plain', [0, 0, 0], [0, 0, 0], [1, 1, 1], true); }
    for (const [x, y] of [[-9.0, 6.4], [-8.2, 11.7], [8.9, 6.0], [1.4, 11.8], [6.2, 11.7]] as const) { hot.add(new THREE.SphereGeometry(0.15, 14, 10), '#FFFFFF', 'glow', [x, y, 1.75], [0, 0, 0], [1, 1.25, 1], true); cyl(k, 0.2, 0.12, 0.16, BRASS, 'metal', [x, y + 0.2, 1.75], [0, 0, 0], 16); k.box(0.05, 0.5, 0.05, BRASS, 'metal', [x, y + 0.5, 1.75]); for (let j = 0; j < 4; j += 1) k.add(new THREE.TorusGeometry(0.19, 0.012, 5, 22), BRASS, 'metal', [x, y, 1.75], [0, (j * Math.PI) / 4, 0], [1, 1.25, 1], true); }

    wood.box(0.01, 0.01, 0.01, WOOD, 'wood', [0, 0.1, -1]);
    this.fire = light('#FF8A3C', 1.2); this.strike = light('#FFE2A8', 2.6);
    const embers = hot.mesh(material), cutMesh = gems.mesh(gem(1.4));
    embers.material = this.fire; embers.castShadow = false; cutMesh.castShadow = false;
    g.add(k.mesh(still), wood.mesh(material), embers, cutMesh, this.links);

    this.faces = LOAD.map(tileFace);
    const slab = new Kit(); slab.box(0.84, 1.02, 0.1, BRASS, 'metal', [0, 0.51, 0]); slab.box(0.9, 0.08, 0.3, IRON, 'stone', [0, 0.0, 0]);
    const slabMesh = slab.mesh(still), cap = new THREE.BoxGeometry(0.86, 0.2, 0.16).translate(0, 0.98, 0);
    for (let i = 0; i < PLACES + 1; i += 1) {
      const o = new THREE.Group(), face = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.94), new THREE.MeshBasicMaterial({ map: this.faces[i % LOAD.length]!, color: '#FFF0DC' })), band = new THREE.Mesh(cap, light('#FF4F98', 1.5));
      face.position.set(0, 0.52, 0.056);
      const body = new THREE.Mesh(slabMesh.geometry, still); body.castShadow = true;
      o.add(body, face, band);
      this.tiles.push({ o, face, band });
      g.add(o);
    }
    this.sparks = many(new THREE.OctahedronGeometry(0.045), this.strike, 90);
    this.puffs = many(new THREE.PlaneGeometry(2, 2), steam(), 26);
    this.puffs.renderOrder = 4;
    for (let i = 0; i < 26; i += 1) this.puffs.setColorAt(i, new THREE.Color(0, 0, 0));
    g.add(this.sparks, this.puffs);
    this.solos = { escape, fork, balance, slotted, pin, cam, crank, rod, piston, hammer, governor, back1, back2, back3, fan };
  }

  /** `run` is how many seconds it has been running (it can stop, or run back); `power` 0 to 1 is how awake it is. */
  set(run: number, power: number, t: number) {
    const s = this.solos, e = escapement(run), a = shaftAt(run);
    // The train moves when the escapement lets it, and only as far.
    for (const { o, w, by } of this.turning) o.rotation.z = w.ratio === -9 ? slottedAt(run) : w.phase + w.ratio * (by === 'going' ? e.wheel / P3.ratio : a);
    s.escape.rotation.z = e.wheel + 0.05; s.fork.rotation.z = e.fork; s.balance.rotation.z = e.balance;
    s.back1.rotation.z = run * 0.09; s.back2.rotation.z = -run * 0.12; s.back3.rotation.z = run * 0.15;
    const p = this.spring.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i <= 220; i += 1) { const u = i / 220, th = u * TAU * 7.5 + e.balance * (1 - u), r = 0.2 + u * 0.72 * (1 + e.balance * 0.035 * Math.sin(u * Math.PI)), w = 0.013; p.setXYZ(i * 2, Math.cos(th) * (r - w), Math.sin(th) * (r - w), 0); p.setXYZ(i * 2 + 1, Math.cos(th) * (r + w), Math.sin(th) * (r + w), 0); }
    p.needsUpdate = true;

    s.pin.rotation.z = a; s.slotted.rotation.z = slottedAt(run); s.cam.rotation.z = a;
    s.hammer.position.y = PRESS[1] + HAMMER_REST + hammerAt(run);
    const fly = FLY.phase + FLY.ratio * a, px = Math.cos(fly) * THROW, py = Math.sin(fly) * THROW, up = pistonAt(fly);
    s.crank.rotation.z = fly; s.rod.position.set(FLY.x + px, FLY.y + py, s.rod.position.z); s.rod.rotation.z = Math.atan2(px, up - py); s.piston.position.y = FLY.y + up;
    s.governor.rotation.y = run * 7; this.balls.forEach((b) => { b.rotation.z = 0.25 + 0.95 * power + Math.sin(t * 5) * 0.02; });

    // Each tile stands still for the question over it, moves on, and is stamped.
    const m = moved(run), step = Math.floor(m + 1e-6), part = m - step, beat = ((run / TURN) % 1 + 1) % 1;
    this.tiles.forEach(({ o, face, band }, i) => {
      const at = i + part - 1, id = (((i - step - PRESS_SEAT + 2) % LOAD.length) + LOAD.length * 2) % LOAD.length, x = seat(at), over = clamp((x - ENDS[1] - 0.3) / 0.6);
      const into = clamp((x - ENDS[0]) / 0.5);
      o.position.set(x, TOP + 0.02 - over * 0.3, 3.05); o.scale.setScalar(Math.max(0.001, into)); o.visible = over < 0.98;
      if (face.material.map !== this.faces[id]) { face.material.map = this.faces[id]!; face.material.needsUpdate = true; }
      const done = at > PRESS_SEAT + 0.02 || (Math.abs(at - PRESS_SEAT) < 0.02 && beat > 0.03 && beat < 0.4);
      band.visible = done && power > 0.3;
      band.material.uniforms.uColor!.value.set(PRIORITY[id]!);
      band.material.uniforms.uPower!.value = 1.15 + (Math.abs(at - PRESS_SEAT) < 0.02 ? Math.exp(-beat * 9) * 2.6 : 0);
    });
    const LEN = (ENDS[1] - ENDS[0]) * 2 + CHAIN * TAU, straight = ENDS[1] - ENDS[0];
    for (let i = 0; i < 78; i += 1) {
      const q = (((i / 78) * LEN + m * GAP) % LEN + LEN) % LEN;
      if (q < straight) place(this.links, i, [ENDS[0] + q, TOP - 0.03, 3.08], [0, 0, 0], [1, 1, 1]);
      else if (q < straight + CHAIN * Math.PI) { const b = HALF - (q - straight) / CHAIN; place(this.links, i, [ENDS[1] + Math.cos(b) * CHAIN, SLOT[1] + Math.sin(b) * CHAIN - 0.03, 3.08], [0, 0, b - HALF], [1, 1, 1]); }
      else if (q < straight * 2 + CHAIN * Math.PI) place(this.links, i, [ENDS[1] - (q - straight - CHAIN * Math.PI), SLOT[1] - CHAIN, 3.08], [0, 0, Math.PI], [1, 1, 1]);
      else { const b = -HALF - (q - straight * 2 - CHAIN * Math.PI) / CHAIN; place(this.links, i, [ENDS[0] + Math.cos(b) * CHAIN, SLOT[1] + Math.sin(b) * CHAIN, 3.08], [0, 0, b - HALF], [1, 1, 1]); }
    }
    this.needles.forEach((n, i) => { const q = outBack(ramp(beat, 0.66, 0.9), 2.2), was = rnd(step - (beat > 0.6 ? 1 : 0) + 40, i + 3), now = rnd(step + (beat > 0.6 ? 0 : 1) + 40 - (beat > 0.6 ? 0 : 1), i + 3); n.rotation.z = mix(2.1, -2.1, mix(0.06, mix(was, now, beat > 0.6 ? q : 1), clamp(power * 1.4))) + Math.sin(t * 31 + i) * 0.012 * power; });

    // The blow: sparks thrown out both sides, falling as sparks do.
    const age = beat * TURN - 0.05;
    for (let i = 0; i < 90; i += 1) {
      const side = i % 2 ? 1 : -1, v = 2.2 + rnd(i, 31) * 5, life = 0.25 + rnd(i, 32) * 0.4, z = power > 0.3 && age > 0 && age < life ? (1 - age / life) * (0.5 + rnd(i, 33)) : 0;
      place(this.sparks, i, [PRESS[0] + side * (0.42 + v * age), PRESS[1] + 1.05 + (rnd(i, 34) * 3.4 - 0.4) * age - 6 * age * age, PRESS[2] + 0.2 + (rnd(i, 35) - 0.3) * 3 * age], [0, 0, side * (HALF - 0.5 + age * 2)], [z * 0.42, z * 2.4, z * 0.42]);
    }
    // Steam, once a turn of the crank, from the cylinder and from under the press.
    for (let i = 0; i < 26; i += 1) {
      const low = i % 3 === 0, c = run / (TURN * 2) + (low ? 0 : 0.25), born = Math.floor(c - (i % 13) * 0.011 - Math.floor(i / 13)), live = ((c - born) * TURN * 2 - (i % 13) * 0.026) / 2.9, q = clamp(live), r = rnd(i, born % 97);
      const at: V3 = low ? [PRESS[0] + (r - 0.5) * 2.2 + (r - 0.5) * q * 3, 1.5 + q * 1.4, 3.7 + q * 0.5] : [FLY.x + 0.75 + q * (1.4 + r * 1.4), FLY.y + ROD + 1.5 + q * (0.6 + r * 2.4), 2.9 + r * 0.6];
      const z = 0.18 + q * (low ? 1.0 : 1.35);
      place(this.puffs, i, at, [0, 0, 0], [z, z, z]);
      this.puffs.instanceColor!.setXYZ(i, q, r, power * (low ? 0.55 : 0.9));
    }
    this.puffs.instanceColor!.needsUpdate = true;
    this.core.rotation.y = t * 0.45; this.core.position.y = GREAT.y + 0.05 + Math.sin(t * 1.3) * 0.06;
    this.stone.uniforms.uFire!.value = 0.35 + power * 1.25 + Math.sin(t * 3.1) * 0.08;
    this.fan.uniforms.uPower!.value = power * power * 0.62; this.fan.uniforms.uTurn!.value = this.turning[0]!.o.rotation.z + Math.PI / 6;
    this.fire.uniforms.uPower!.value = (0.5 + power * 0.8) * (1 + Math.sin(t * 8) * 0.05);
    for (const i of [this.links, this.sparks, this.puffs]) i.instanceMatrix.needsUpdate = true;
  }
}

