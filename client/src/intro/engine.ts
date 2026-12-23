/**
 * The focus machine. Not a clock: a contraption somebody kept adding to. Four
 * dials that ask the four questions, a crystal in a tube for a mainspring, wheel
 * trains in three planes, a crankshaft with its pistons, organ pipes, bellows,
 * and a belt that carries each quest from one end to the other.
 *
 * It stands on the floor with its back to the wall, facing +z.
 */

import * as THREE from 'three';
import { clamp, mix, outBack, ramp, rnd, TAU } from './ease';
import { light } from './materials';
import { many, place } from './parts';
import { Kit, type Kind } from './toon';

type V3 = readonly [number, number, number];
const IRON = '#5A5478', STEEL = '#7E7A9E', BRONZE = '#A8733F', COPPER = '#96543F', GOLD = '#C9974A', WOOD = '#6B4036', DARK = '#3A2A42';

function gear(teeth: number, r: number, depth: number, spokes: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), step = TAU / teeth, t = Math.min(0.26, (r * TAU) / teeth / 2.4);
  for (let i = 0; i < teeth; i += 1) {
    const a = i * step;
    for (const [q, d] of [[-0.27, -t / 2], [-0.15, t / 2], [0.15, t / 2], [0.27, -t / 2]] as const) { const x = Math.cos(a + q * step) * (r + d), y = Math.sin(a + q * step) * (r + d); if (i === 0 && q === -0.27) s.moveTo(x, y); else s.lineTo(x, y); }
  }
  s.closePath();
  if (spokes > 0) {
    const inner = r * 0.3, outer = r * 0.74, gap = 0.17;
    for (let i = 0; i < spokes; i += 1) { const a0 = (i / spokes) * TAU + gap, a1 = ((i + 1) / spokes) * TAU - gap, h = new THREE.Path(); h.absarc(0, 0, outer, a0, a1, false); h.absarc(0, 0, inner, a1 - gap * 0.6, a0 + gap * 0.6, true); h.closePath(); s.holes.push(h); }
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 1, curveSegments: 8 });
  g.translate(0, 0, -depth / 2);
  return g;
}

const DIALS = [['DUE', 'when?'], ['HEAVY', 'how hard?'], ['TIME', 'how long?'], ['MATTERS', 'how much?']] as const;

function dialFace(i: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#EBDCC0'; x.beginPath(); x.arc(256, 256, 256, 0, TAU); x.fill();
  const from = Math.PI * 0.8, to = Math.PI * 2.2;
  ['#6FA08A', '#C79A4A', '#B8456A'].forEach((col, j) => { x.strokeStyle = col; x.lineWidth = 30; x.beginPath(); x.arc(256, 256, 200, from + ((to - from) * j) / 3 + 0.03, from + ((to - from) * (j + 1)) / 3 - 0.03); x.stroke(); });
  x.strokeStyle = '#3A2A42'; x.lineWidth = 7;
  for (let j = 0; j <= 12; j += 1) { const a = from + ((to - from) * j) / 12; x.beginPath(); x.moveTo(256 + Math.cos(a) * 172, 256 + Math.sin(a) * 172); x.lineTo(256 + Math.cos(a) * (j % 4 ? 156 : 138), 256 + Math.sin(a) * (j % 4 ? 156 : 138)); x.stroke(); }
  x.fillStyle = '#3A2A42'; x.textAlign = 'center';
  x.font = '700 62px "Oxanium Variable", sans-serif'; x.fillText(DIALS[i]![0], 256, 392, 300);
  x.font = '44px "Patrick Hand", cursive'; x.fillText(DIALS[i]![1], 256, 446);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

/** The belt's road, end to end, seen from the front. */
const BELT: readonly V3[] = [[-8.2, 7.6, 1.6], [-4.6, 6.3, 2.2], [-1.0, 7.3, 2.4], [2.6, 5.7, 2.2], [6.0, 6.5, 2.0], [7.6, 4.4, 2.6], [4.4, 3.2, 3.2], [0.4, 2.6, 3.6]];

export class Engine {
  readonly group = new THREE.Group();
  private readonly turning: { m: THREE.Object3D; rate: number; phase: number; axis: 'x' | 'y' | 'z' }[] = [];
  private readonly rods: { rod: THREE.Object3D; head: THREE.Object3D; phase: number }[] = [];
  private readonly needles: THREE.Object3D[] = [];
  private readonly bellows: THREE.Object3D[] = [];
  private readonly core: THREE.Mesh;
  private readonly tubeLight: THREE.Mesh;
  private readonly cards: THREE.InstancedMesh;
  private readonly slats: THREE.InstancedMesh;
  private readonly runes: THREE.InstancedMesh;
  private readonly road = new THREE.CatmullRomCurve3(BELT.map((p) => new THREE.Vector3(...(p as [number, number, number]))));

  constructor(material: THREE.Material, crystal: THREE.Material) {
    const g = this.group, k = new Kit(), gems = new Kit(k);
    const solo = (build: (q: Kit) => void): THREE.Mesh => { const q = new Kit(); build(q); const m = q.mesh(material); g.add(m); return m; };
    const pipe = (pts: readonly V3[], r: number, color: string, kind: Kind = 'metal', cuffs: readonly number[] = [0.05, 0.95]) => {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...(p as [number, number, number]))));
      k.add(new THREE.TubeGeometry(c, pts.length * 9, r, 10), color, kind, [0, 0, 0], [0, 0, 0], [1, 1, 1], true);
      for (const q of cuffs) { const p = c.getPointAt(q), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), c.getTangentAt(q))); k.add(new THREE.TorusGeometry(r * 1.15, r * 0.34, 6, 16), GOLD, 'metal', [p.x, p.y, p.z], [e.x, e.y, e.z], [1, 1, 1], true); }
    };
    const rivets = (x: number, y: number, w: number, h: number, z: number) => { for (const sx of [-1, 1]) for (let i = 0; i <= 4; i += 1) k.add(new THREE.SphereGeometry(0.06, 6, 5), GOLD, 'metal', [x + (sx * w) / 2, y - h / 2 + (i / 4) * h, z], [0, 0, 0], [1, 1, 0.5], true); };
    const cabinet = (x: number, y: number, z: number, w: number, h: number, d: number, color: string, kind: Kind = 'metal') => {
      k.box(w, h, d, color, kind, [x, y + h / 2, z]);
      for (const s of [-1, 1]) { k.box(w + 0.16, 0.2, d + 0.16, GOLD, 'metal', [x, y + h / 2 + (s * h) / 2, z]); k.box(0.2, h, 0.2, BRONZE, 'metal', [x + (s * w) / 2, y + h / 2, z + d / 2]); }
      rivets(x, y + h / 2, w - 0.45, h - 0.6, z + d / 2 + 0.02);
    };
    // Cabinets of all sizes, piled up over the years.
    cabinet(-8.0, 0, 0.4, 3.4, 6.2, 2.4, IRON); cabinet(-8.5, 6.2, 0.1, 2.2, 3.0, 1.8, WOOD, 'wood'); cabinet(-4.7, 0, 0.7, 2.8, 4.2, 2.9, WOOD, 'wood'); cabinet(-0.9, 0, 0.5, 4.4, 5.0, 2.4, IRON);
    cabinet(3.4, 0, 0.9, 3.6, 2.7, 3.2, WOOD, 'wood'); cabinet(7.6, 0, 0.3, 3.8, 5.0, 2.2, IRON); cabinet(8.3, 5.0, 0.1, 2.4, 4.6, 1.8, COPPER); cabinet(1.7, 5.0, -0.2, 2.6, 2.4, 1.4, COPPER); cabinet(-3.2, 5.2, -0.3, 2.0, 5.6, 1.2, WOOD, 'wood');
    // Gantries and struts.
    k.box(19.6, 0.36, 0.5, WOOD, 'wood', [0, 9.4, 0.2]); k.box(12, 0.3, 0.4, WOOD, 'wood', [2.4, 11.9, 0.0], [0, 0, 0.05]);
    for (const [x, y, a, l] of [[-6, 8.3, 0.8, 3.2], [5.4, 8.2, -0.7, 3.4], [0.2, 10.6, 0.5, 2.8], [6.4, 10.7, -0.35, 2.7], [-2.0, 11.0, -0.6, 3.0]] as const) k.box(0.26, l, 0.3, WOOD, 'wood', [x, y, 0.3], [0, 0, a]);
    // Organ pipes, uneven.
    for (let i = 0; i < 9; i += 1) { const h = 2.4 + Math.abs(Math.sin(i * 1.3 + 0.6)) * 3.0, x = 3.6 + i * 0.52; k.add(new THREE.CylinderGeometry(0.2, 0.2, h, 12), i % 3 ? BRONZE : STEEL, 'metal', [x, 9.6 + h / 2, -0.1], [0, 0, 0], [1, 1, 1], true); k.add(new THREE.ConeGeometry(0.2, 0.4, 12), BRONZE, 'metal', [x, 9.5, -0.1], [Math.PI, 0, 0], [1, 1, 1], true); k.box(0.2, 0.12, 0.1, DARK, 'plain', [x, 10.1, 0.1]); if (i % 3 === 0) gems.add(new THREE.OctahedronGeometry(0.17), '#FFFFFF', 'glow', [x, 9.9 + h, -0.1], [0, i, 0], [0.8, 1.6, 0.8]); }
    // Pipework.
    pipe([[-9.4, 9.0, 0.4], [-9.6, 11.2, 0.6], [-7.6, 12.2, 0.6], [-5.6, 11.0, 0.8], [-4.0, 10.9, 0.4]], 0.24, COPPER); pipe([[-6.4, 4.4, 1.4], [-6.0, 5.6, 1.9], [-4.6, 5.2, 2.0], [-3.8, 4.4, 1.7]], 0.17, BRONZE); pipe([[1.2, 4.2, 1.5], [2.0, 4.6, 2.2], [3.0, 3.9, 2.5], [3.0, 2.8, 2.0]], 0.2, COPPER); pipe([[9.4, 9.4, 0.4], [10.0, 7.0, 0.9], [9.7, 3.0, 1.4], [9.4, 0.6, 1.6]], 0.28, COPPER, 'metal', [0.1, 0.4, 0.7, 0.96]); pipe([[-9.8, 0.6, 1.4], [-10.1, 4.0, 1.2], [-9.8, 7.4, 0.8]], 0.22, STEEL, 'metal', [0.1, 0.5, 0.9]); pipe([[5.4, 0.5, 2.2], [5.6, 2.2, 1.7], [5.4, 4.6, 0.8], [4.6, 7.8, 0.3], [4.0, 9.2, 0.1]], 0.15, STEEL);
    // The crystal's tube, off to one side, with cages round it.
    const TX = 5.3, TY = 5.0;
    for (const y of [-0.1, 1.2, 2.5, 3.7]) k.add(new THREE.TorusGeometry(0.82, 0.09, 8, 28), GOLD, 'metal', [TX, TY + y, 1.0], [Math.PI / 2, 0, 0], [1, 1, 1], true);
    for (let i = 0; i < 5; i += 1) { const a = (i / 5) * TAU + 0.3; k.add(new THREE.CylinderGeometry(0.045, 0.045, 3.9, 6), GOLD, 'metal', [TX + Math.cos(a) * 0.82, TY + 1.8, 1.0 + Math.sin(a) * 0.82]); }
    k.add(new THREE.CylinderGeometry(0.95, 1.15, 0.5, 20), BRONZE, 'metal', [TX, TY - 0.3, 1.0], [0, 0, 0], [1, 1, 1], true); k.add(new THREE.ConeGeometry(0.95, 0.8, 20), BRONZE, 'metal', [TX, TY + 4.2, 1.0], [0, 0, 0], [1, 1, 1], true);
    // Levers, valves and a little clock hung crooked.
    for (let i = 0; i < 4; i += 1) { k.box(0.1, 0.9, 0.1, STEEL, 'metal', [2.4 + i * 0.5, 3.1, 2.35], [0.35 - i * 0.2, 0, 0]); k.add(new THREE.SphereGeometry(0.13, 10, 8), ['#B8456A', GOLD, '#5F8FA8', '#B8456A'][i]!, 'metal', [2.4 + i * 0.5, 3.52, 2.5 - i * 0.09], [0, 0, 0], [1, 1, 1], true); }
    for (const [x, y, z, r] of [[-9.0, 3.4, 1.7, 0.42], [8.6, 3.6, 1.55, 0.5], [-2.0, 1.4, 1.85, 0.38]] as const) { k.add(new THREE.TorusGeometry(r, 0.07, 8, 24), '#A33F5A', 'metal', [x, y, z], [0, 0, 0], [1, 1, 1], true); for (let j = 0; j < 3; j += 1) k.box(r * 2, 0.06, 0.06, '#A33F5A', 'metal', [x, y, z], [0, 0, (j * Math.PI) / 3]); }
    // Belt rails.
    for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3(BELT.map(([x, y, z]) => new THREE.Vector3(x, y - 0.12, z + s * 0.5))); k.add(new THREE.TubeGeometry(c, 90, 0.07, 6), GOLD, 'metal', [0, 0, 0], [0, 0, 0], [1, 1, 1], true); }
    for (const q of [0.08, 0.24, 0.4, 0.56, 0.7]) { const p = this.road.getPointAt(q); k.box(0.16, 1.5, 0.16, WOOD, 'wood', [p.x, p.y - 0.95, p.z - 0.3], [-0.5, 0, 0]); }
    // A hopper at the head of it and a chute at the foot.
    k.add(new THREE.CylinderGeometry(1.25, 0.5, 1.2, 4), BRONZE, 'metal', [-8.4, 8.9, 1.6], [0, Math.PI / 4, 0]);
    k.box(1.7, 0.14, 2.2, BRONZE, 'metal', [0.1, 2.0, 4.6], [0.42, 0, 0]); for (const s of [-1, 1]) k.box(0.12, 0.5, 2.2, GOLD, 'metal', [0.1 + s * 0.85, 2.2, 4.6], [0.42, 0, 0]);

    // The four dials, each on its own arm.
    DIALS.forEach((_d, i) => {
      const x = -6.9 + i * 3.05 + (i > 1 ? 0.35 : 0), y = 4.65 + [0.2, -0.75, 0.35, -0.55][i]!, z = 3.0;
      k.add(new THREE.CylinderGeometry(0.98, 0.98, 0.3, 32), DARK, 'metal', [x, y, z - 0.18], [Math.PI / 2, 0, 0], [1, 1, 1], true);
      k.add(new THREE.TorusGeometry(0.95, 0.11, 10, 40), GOLD, 'metal', [x, y, z], [0, 0, 0], [1, 1, 1], true);
      k.box(0.2, 0.2, 1.6, BRONZE, 'metal', [x, y, z - 1.0]);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.9, 40), new THREE.MeshBasicMaterial({ map: dialFace(i) }));
      face.position.set(x, y, z + 0.0);
      g.add(face);
      const n = new THREE.Group();
      n.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.03).translate(0, 0.24, 0), new THREE.MeshBasicMaterial({ color: '#2A1838' })), new THREE.Mesh(new THREE.CircleGeometry(0.09, 16).translate(0, 0, 0.02), new THREE.MeshBasicMaterial({ color: '#B8456A' })));
      n.position.set(x, y, z + 0.05);
      this.needles.push(n);
      g.add(n);
    });

    // Wheels: trains that mesh, facing out, sideways and up.
    const M = 0.115;
    const train = (at: V3, axis: 'x' | 'y' | 'z', list: readonly (readonly [number, string, number, number])[], rate0: number) => {
      let x = 0, y = 0, teeth0 = 0, phase0 = 0, rate = rate0;
      list.forEach(([teeth, color, spokes, angle], i) => {
        const r = teeth * M;
        let phase = 0;
        if (i) { const R = teeth0 * M + r; x += Math.cos(angle) * R; y += Math.sin(angle) * R; phase = angle + Math.PI + Math.PI / teeth + (angle - phase0) * (teeth0 / teeth); rate = (-rate * teeth0) / teeth; }
        teeth0 = teeth; phase0 = phase;
        const m = solo((q) => { q.add(gear(teeth, r, 0.24, spokes), color, 'metal'); q.add(new THREE.CylinderGeometry(0.13, 0.13, 0.7, 10), STEEL, 'metal', [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 1], true); });
        const holder = new THREE.Group();
        holder.add(m);
        holder.position.set(at[0] + (axis === 'x' ? 0 : x), at[1] + (axis === 'y' ? 0 : y), at[2] + (axis === 'x' ? -x : axis === 'y' ? -y : 0));
        if (axis === 'x') holder.rotation.y = Math.PI / 2;
        if (axis === 'y') holder.rotation.x = -Math.PI / 2;
        g.add(holder);
        this.turning.push({ m, rate, phase, axis: 'z' });
      });
    };
    train([-0.9, 8.1, 0.7], 'z', [[17, BRONZE, 5, 0], [9, STEEL, 3, 2.7], [13, COPPER, 4, 1.9], [8, GOLD, 3, 0.9]], 0.5);
    train([2.3, 8.9, 0.8], 'z', [[11, GOLD, 4, 0], [19, IRON, 6, 0.75], [8, BRONZE, 3, -0.4]], -0.7);
    train([-6.2, 2.0, 2.0], 'z', [[10, COPPER, 4, 0], [14, BRONZE, 5, -0.35], [8, STEEL, 3, 0.8]], 0.8);
    train([6.8, 2.2, 1.7], 'z', [[13, BRONZE, 4, 0], [9, GOLD, 3, 0.55], [7, STEEL, 0, 2.2]], -0.6);
    train([-6.55, 7.9, 0.4], 'x', [[12, GOLD, 4, 0], [9, STEEL, 3, 1.1]], 0.9);
    train([3.4, 2.95, 1.0], 'y', [[14, BRONZE, 5, 0], [8, COPPER, 3, 2.6]], 0.7);
    train([-4.7, 4.45, 0.9], 'y', [[11, STEEL, 4, 0]], -0.9);

    // Crankshaft and pistons along the front of the low cabinet.
    const shaft = solo((q) => { q.add(new THREE.CylinderGeometry(0.1, 0.1, 5.4, 10), STEEL, 'metal', [0, 0, 0], [0, 0, Math.PI / 2], [1, 1, 1], true); for (let i = 0; i < 4; i += 1) q.box(0.16, 0.7, 0.24, BRONZE, 'metal', [-1.8 + i * 1.2, 0, 0], [(i * Math.PI) / 2, 0, 0]); });
    shaft.position.set(-0.9, 1.0, 2.5);
    this.turning.push({ m: shaft, rate: 1.2, phase: 0, axis: 'x' });
    for (let i = 0; i < 4; i += 1) {
      const x = -2.7 + i * 1.2;
      k.add(new THREE.CylinderGeometry(0.36, 0.36, 1.1, 16), COPPER, 'metal', [x, 3.0, 2.3], [0, 0, 0], [1, 1, 1], true); k.add(new THREE.TorusGeometry(0.37, 0.06, 6, 20), GOLD, 'metal', [x, 2.5, 2.3], [Math.PI / 2, 0, 0], [1, 1, 1], true);
      const rod = solo((q) => q.box(0.12, 1.3, 0.12, STEEL, 'metal', [0, 0, 0])), head = solo((q) => q.add(new THREE.CylinderGeometry(0.28, 0.28, 0.4, 14), GOLD, 'metal', [0, 0, 0], [0, 0, 0], [1, 1, 1], true));
      rod.position.set(x, 1.7, 2.4); head.position.set(x, 2.4, 2.3);
      this.rods.push({ rod, head, phase: (i * Math.PI) / 2 });
    }
    // Bellows on the wooden side.
    for (const [x, y, z] of [[-4.7, 4.3, 2.4], [8.9, 0, 2.2]] as const) { const b = solo((q) => { for (let i = 0; i < 6; i += 1) q.add(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 4), i % 2 ? '#7A3F50' : '#5E2F42', 'cloth', [0, 0.1 + i * 0.22, 0], [0, Math.PI / 4, 0], [i % 2 ? 1 : 0.8, 1, i % 2 ? 1 : 0.8]); q.box(1.0, 0.1, 1.0, WOOD, 'wood', [0, 1.36, 0]); }); b.position.set(x, y, z); this.bellows.push(b); }

    const cut = gems.mesh(crystal);
    cut.castShadow = false;
    g.add(k.mesh(material), cut);
    const ck = new Kit();
    ck.add(new THREE.LatheGeometry([new THREE.Vector2(0.001, -1), new THREE.Vector2(0.42, -0.35), new THREE.Vector2(0.45, 0.5), new THREE.Vector2(0.001, 1.25)], 6), '#FFFFFF', 'glow');
    this.core = ck.mesh(crystal);
    this.core.castShadow = false;
    this.core.position.set(TX, TY + 1.7, 1.0);
    this.tubeLight = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 3.7, 24, 1, true), light('#FF6FB8', 1, 0.12));
    this.tubeLight.position.set(TX, TY + 1.8, 1.0);
    g.add(this.core, this.tubeLight);

    // What it is working on: papers riding the belt, and the belt's own slats.
    this.cards = many(new THREE.BoxGeometry(0.62, 0.84, 0.05), light('#F6E8CC', 0.86), 9);
    this.slats = many(new THREE.BoxGeometry(0.12, 0.05, 0.96), light('#4A3548', 0.9), 74);
    // Letters of light that lift off the works.
    this.runes = many(new THREE.TorusGeometry(0.16, 0.022, 4, 5), light('#FF9AD2', 1.5), 26);
    g.add(this.cards, this.slats, this.runes);
  }

  /** `run` is how far it has turned (it can stop, or run back); `power` 0 to 1 is how awake it is. */
  set(run: number, power: number, t: number) {
    for (const w of this.turning) w.m.rotation[w.axis] = w.phase + w.rate * run;
    for (const { rod, head, phase } of this.rods) { const y = Math.sin(run * 1.2 + phase) * 0.34; head.position.y = 2.42 + y; rod.position.y = 1.72 + y * 0.6; rod.rotation.x = Math.cos(run * 1.2 + phase) * 0.18; }
    this.bellows.forEach((b, i) => { b.scale.y = 0.75 + 0.3 * Math.sin(run * 0.9 + i * 2); });
    this.core.rotation.y = t * 0.5 + run * 0.4;
    this.core.position.y = 6.7 + Math.sin(t * 1.4) * 0.12;
    (this.tubeLight.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 0.05 + power * 0.22;
    // Each paper stops the needles somewhere new.
    this.needles.forEach((n, i) => { const s = run * 0.55 + i * 0.3, j = Math.floor(s), q = outBack(ramp(s - j, 0, 0.35), 2.2); const a = mix(rnd(j, i), rnd(j + 1, i), q); n.rotation.z = mix(2.2, -2.2, mix(0.08, a, clamp(power * 1.4))) + Math.sin(t * 9 + i) * 0.03 * power; });
    for (let i = 0; i < 9; i += 1) {
      const q = ((i / 9 + run * 0.035) % 1 + 1) % 1, p = this.road.getPointAt(q), d = this.road.getTangentAt(q);
      const s = power < 0.3 ? 0.001 : Math.min(1, q * 14, (1 - q) * 14);
      place(this.cards, i, [p.x, p.y + 0.44, p.z], [0, 0, Math.atan2(d.y, d.x) * (d.x < 0 ? -1 : 1) * 0.4 + Math.sin(run * 3 + i) * 0.05], [s, s, 1]);
    }
    for (let i = 0; i < 74; i += 1) { const q = ((i / 74 + run * 0.035) % 1 + 1) % 1, p = this.road.getPointAt(q), d = this.road.getTangentAt(q); place(this.slats, i, [p.x, p.y - 0.06, p.z], [0, 0, Math.atan2(d.y, d.x)], [1, 1, 1]); }
    for (let i = 0; i < 26; i += 1) { const q = (t * (0.08 + rnd(i, 1) * 0.08) + rnd(i, 2)) % 1, s = Math.sin(q * Math.PI) * power * (0.6 + rnd(i, 5) * 0.8) + 0.001; place(this.runes, i, [-8 + rnd(i, 3) * 17, 2 + rnd(i, 4) * 5 + q * 4.5, 3.4 + rnd(i, 6) * 0.8], [0, 0, t * 0.7 + i], [s, s, 1]); }
    for (const m of [this.cards, this.slats, this.runes]) m.instanceMatrix.needsUpdate = true;
  }
}
