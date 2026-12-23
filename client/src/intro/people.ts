/**
 * The people of the second world, solid and lit like everything round them:
 * big heads, small hands, an ink line round each shape. The adventurer never
 * speaks and has no face but two lights in a hood. The receptionist has a
 * drawn face that can blink, smile and talk.
 */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, mix, rnd, TAU } from './ease';
import { day, HOLE, Kit, toon, type Kind } from './toon';

type V3 = readonly [number, number, number];
const O: V3 = [0, 0, 0];

const ink = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, uniforms: { uInk: { value: new THREE.Color('#2A1838') }, uDark: day.uDark, uWide: { value: 0.0032 }, uHole: day.uHole, uHoleN: day.uHoleN, uWay: { value: 0 }, uStain: { value: 0 } },
  vertexShader: `uniform float uWide; varying vec3 vPos; void main(){ vPos=(modelMatrix*vec4(position,1.)).xyz; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*normal); vec2 d=normalize((projectionMatrix*vec4(n,0.)).xy+1e-5);
    float w=clamp(p.w,.6,9.); p.xy+=d*uWide*w*vec2(projectionMatrix[0][0]/projectionMatrix[1][1],1.); gl_Position=p; }`,
  fragmentShader: `uniform vec3 uInk; uniform float uDark,uStain; varying vec3 vPos; ${HOLE} void main(){ if(hidden(vPos)) discard; gl_FragColor=vec4(uInk*(1.-uDark),1.-uStain); }`,
});

/** One moving part: its own little kit, drawn once in colour and once as its outline. */
class Part extends THREE.Group {
  readonly kit = new Kit();
  round(geo: THREE.BufferGeometry, color: string, p: V3 = O, r: V3 = O, s: V3 = [1, 1, 1], kind: Kind = 'plain') {
    this.kit.add(geo, color, kind, p, r, s, true);
  }
  block(w: number, h: number, d: number, radius: number, color: string, p: V3, r: V3 = O, kind: Kind = 'plain') {
    this.kit.add(new RoundedBoxGeometry(w, h, d, 3, radius), color, kind, p, r, [1, 1, 1], true);
  }
  close(paint: THREE.Material, line: THREE.Material): this {
    const m = this.kit.mesh(paint);
    const o = new THREE.Mesh(m.geometry, line);
    m.frustumCulled = false;
    o.frustumCulled = false;
    this.add(m, o);
    return this;
  }
}

/** Turned on a wheel. Profiles are written from the top down; the wheel wants them from the bottom up. */
const lathe = (pts: readonly (readonly [number, number])[], seg = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), seg);
const ball = (r = 1, a = 28, b = 20) => new THREE.SphereGeometry(r, a, b);

export interface Pose {
  at: V3;
  /** Which way they face, in radians; 0 looks along +z. */
  turn?: number;
  scale?: number;
  /** Steps taken: a whole number is one full stride. */
  stride?: number;
  /** Arms: how far each is lifted forward, and out to the side. */
  left?: readonly [number, number];
  right?: readonly [number, number];
  nod?: number;
  look?: number;
  tilt?: number;
  lean?: number;
  squash?: number;
  roll?: number;
  flat?: number;
}

abstract class Figure {
  readonly root = new THREE.Group();
  protected readonly body: Part;
  protected readonly head: Part;
  protected readonly arms: [Part, Part];
  protected readonly feet: [Part, Part];
  protected readonly paint = toon({ rim: 0.55 });
  protected readonly line = ink();
  protected abstract readonly neck: number;
  protected abstract readonly shoulder: readonly [number, number];
  protected readonly inner = new THREE.Group();

  constructor() {
    this.body = new Part();
    this.head = new Part();
    this.arms = [new Part(), new Part()];
    this.feet = [new Part(), new Part()];
    this.inner.add(this.body, this.head, ...this.arms, ...this.feet);
    this.root.add(this.inner);
  }

  protected seal() {
    for (const p of [this.body, this.head, ...this.arms, ...this.feet]) p.close(this.paint, this.line);
  }

  pose({ at, turn = 0, scale = 1, stride = 0, left = [0, 0.18], right = [0, 0.18], nod = 0, look = 0, tilt = 0, lean = 0, squash = 0, roll = 0, flat = 0 }: Pose) {
    this.root.visible = scale > 0.002;
    this.root.position.set(at[0], at[1], at[2]);
    this.root.rotation.set(0, turn, 0);
    this.root.scale.set(scale * (1 + squash * 0.6), scale * (1 - squash), scale * (1 + squash * 0.6));
    const step = Math.sin(stride * TAU);
    const moving = stride === 0 ? 0 : 1;
    this.inner.rotation.set(lean + flat, 0, roll + step * 0.05 * moving, 'YXZ');
    this.inner.position.y = Math.abs(step) * 0.07 * moving;
    this.body.rotation.y = step * 0.1 * moving;
    this.head.position.set(0, this.neck, 0);
    this.head.rotation.set(nod, look, tilt - step * 0.03 * moving, 'YXZ');
    this.arms.forEach((a, i) => {
      const [up, out] = i ? right : left, s = i ? -1 : 1;
      a.position.set(s * this.shoulder[0], this.shoulder[1], 0);
      a.rotation.set(-up + s * step * 0.7 * moving, 0, s * out, 'ZXY');
    });
    this.feet.forEach((f, i) => {
      const k = Math.sin(stride * TAU + (i ? Math.PI : 0)) * moving;
      f.position.set((i ? -1 : 1) * 0.17, Math.max(0, k) * 0.13, Math.cos(stride * TAU + (i ? Math.PI : 0)) * 0.2 * moving);
      f.rotation.set(Math.max(0, k) * 0.5, 0, 0);
    });
  }

  hide() {
    this.root.visible = false;
  }

  /** How much of their colour is left in a drawing, and whether they can fall through a hole in it. */
  drawnAs(stain: number, falls = false) {
    for (const m of [this.paint, this.line]) { m.uniforms.uStain!.value = stain; m.uniforms.uWay!.value = falls ? -1 : 0; }
  }
}

export type HeroEyes = 'open' | 'wide' | 'worried' | 'happy' | 'set' | 'shut';

const TEAL = { cloak: '#1F9A98', lit: '#33B9B0', deep: '#125D70', lining: '#F2D9A0', gold: '#F2B84B', tan: '#C08D56', tanDark: '#8A5D3A', boot: '#7A4456', glove: '#F4F0FF' };
export type Colours = typeof TEAL;
/** The same small hooded shape in other cloaks: the student at the desk, and everybody else in the guild. */
export const CLOAKS: Record<'student' | 'red' | 'blue' | 'cream' | 'plum', Colours> = {
  student: { ...TEAL, cloak: '#5B5488', lit: '#6D66A0', deep: '#3D3868', lining: '#A69CE0', gold: '#8E86C4', boot: '#4A4470' },
  red: { ...TEAL, cloak: '#B8433F', lit: '#D65E4C', deep: '#7A2834', lining: '#FFD98A' },
  blue: { ...TEAL, cloak: '#3F62B0', lit: '#5C82D0', deep: '#2A3F78', lining: '#8FE3F2' },
  cream: { ...TEAL, cloak: '#E8D3AE', lit: '#F7E8CC', deep: '#A88A66', lining: '#E0764A' },
  plum: { ...TEAL, cloak: '#7A4A9E', lit: '#9A68BE', deep: '#4C2C68', lining: '#FFB36B' },
};

export class Hero extends Figure {
  protected readonly neck = 1.02;
  protected readonly shoulder = [0.3, 0.9] as const;
  readonly pack = new Part();
  private readonly eyes: Record<HeroEyes, THREE.Group>;
  private readonly badge = new Part();

  constructor(K: Colours = TEAL) {
    super();
    const { body, head } = this;
    // The cloak, with a hem that waves.
    const cloak = lathe([[0.001, 1.06], [0.2, 1.05], [0.3, 0.96], [0.36, 0.78], [0.43, 0.52], [0.53, 0.24], [0.6, 0.14], [0.56, 0.11], [0.4, 0.2], [0.001, 0.24]], 40);
    const p = cloak.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), k = clamp((0.8 - y) / 0.6);
      const w = 1 + Math.sin(a * 7) * 0.05 * k;
      p.setXYZ(i, x * w, y + Math.sin(a * 7 + 1) * 0.025 * k, z * w);
    }
    cloak.computeVertexNormals();
    body.round(cloak, K.cloak);
    body.round(new THREE.TorusGeometry(0.585, 0.03, 8, 40), K.gold, [0, 0.165, 0], [Math.PI / 2, 0, 0], [1, 1, 1], 'metal');
    // The front falls open.
    for (const s of [-1, 1]) body.round(new THREE.CapsuleGeometry(0.022, 0.74, 4, 8), K.deep, [s * 0.105, 0.56, 0.43], [-0.3, 0, s * 0.13]);
    body.block(0.17, 0.72, 0.06, 0.03, '#2B2470', [0, 0.57, 0.4], [-0.29, 0, 0]);
    body.block(0.3, 0.07, 0.06, 0.02, '#6A4030', [0, 0.52, 0.455], [-0.28, 0, 0]);
    body.block(0.1, 0.1, 0.05, 0.02, K.gold, [0, 0.52, 0.49], [-0.28, 0, 0], 'metal');
    body.round(new THREE.OctahedronGeometry(0.075), K.lining, [0, 0.98, 0.33], O, [0.9, 1.25, 0.6]);
    // A shoulder cape.
    body.round(lathe([[0.16, 1.12], [0.33, 1.02], [0.43, 0.84], [0.41, 0.82], [0.2, 0.95]], 36), K.lit);
    body.round(new THREE.TorusGeometry(0.42, 0.018, 6, 36), K.gold, [0, 0.832, 0], [Math.PI / 2, 0, 0], [1, 1, 1], 'metal');

    // The hood: round, pulled to a point behind.
    const hood = ball(0.56, 72, 54);
    const q = hood.getAttribute('position');
    for (let i = 0; i < q.count; i += 1) {
      const x = q.getX(i), y = q.getY(i), z = q.getZ(i);
      const tip = clamp((y - 0.2) / 0.36) ** 2 * clamp(0.5 - z * 1.2);
      // Hollow where the face would be.
      const hole = z > 0 && Math.hypot(x / 0.44, (y + 0.035) / 0.4) < 1;
      q.setXYZ(i, x * (1 - tip * 0.35), y * 0.96 + tip * 0.34, hole ? Math.min(z * 0.95, 0.16) : z * 0.95 - tip * 0.3);
    }
    hood.computeVertexNormals();
    head.round(hood, K.cloak, [0, 0.46, 0]);
    head.round(new THREE.TorusGeometry(0.42, 0.062, 12, 56), K.gold, [0, 0.42, 0.35], [-0.1, 0, 0], [1.02, 0.92, 1.15], 'metal');
    head.round(ball(0.43, 32, 24), '#160E38', [0, 0.42, 0.2], O, [1, 0.89, 0.44]);
    for (const s of [-1, 1]) head.round(new THREE.CapsuleGeometry(0.02, 0.3, 4, 8), K.deep, [s * 0.36, 0.5, -0.36], [0.4, 0, s * -0.5]);

    this.arms.forEach((a) => {
      a.round(lathe([[0.001, 0.05], [0.09, 0.04], [0.11, -0.1], [0.15, -0.33], [0.13, -0.35], [0.001, -0.3]], 18), K.cloak);
      a.round(new THREE.TorusGeometry(0.142, 0.018, 6, 20), K.gold, [0, -0.335, 0], [Math.PI / 2, 0, 0], [1, 1, 1], 'metal');
      a.round(ball(0.105, 16, 12), K.glove, [0, -0.42, 0.01], O, [1, 1.05, 1.1]);
      a.round(new THREE.CapsuleGeometry(0.036, 0.05, 4, 8), K.glove, [0, -0.41, 0.11], [0.5, 0, 0]);
    });
    this.feet.forEach((f) => {
      f.round(new THREE.CapsuleGeometry(0.105, 0.14, 6, 14), K.boot, [0, 0.19, -0.02]);
      f.round(ball(0.15, 18, 12), K.boot, [0, 0.1, 0.08], O, [0.86, 0.68, 1.35]);
      f.block(0.25, 0.05, 0.42, 0.024, '#3A2030', [0, 0.02, 0.07]);
      f.round(new THREE.TorusGeometry(0.11, 0.02, 6, 18), K.gold, [0, 0.24, -0.02], [Math.PI / 2, 0, 0], [1, 1, 1], 'metal');
    });
    this.seal();

    // Everything still to do, strapped on.
    const k = this.pack;
    k.block(0.72, 0.68, 0.4, 0.12, K.tan, [0, 0, 0]);
    k.block(0.75, 0.32, 0.43, 0.1, K.tanDark, [0, 0.2, -0.01]);
    k.block(0.4, 0.26, 0.14, 0.05, '#D8AE74', [0, -0.16, -0.2]);
    for (const s of [-1, 1]) { k.block(0.07, 0.52, 0.03, 0.012, '#5A3440', [s * 0.2, 0.08, -0.225]); k.block(0.1, 0.09, 0.04, 0.015, K.gold, [s * 0.2, -0.04, -0.245], O, 'metal'); }
    k.round(new THREE.CapsuleGeometry(0.13, 0.62, 6, 16), '#8D6BE8', [0, 0.45, 0], [0, 0, Math.PI / 2]);
    for (const [x, y, z, a, b, c] of [[-0.18, 0.66, 0.02, 0.5, 0.2, '#FFF2DC'], [0.16, 0.7, -0.04, -0.45, -0.1, '#FFF2DC'], [0.02, 0.78, 0.05, 0.08, 0.3, '#EBDDFF']] as const) {
      k.round(new THREE.CylinderGeometry(0.07, 0.07, 0.56, 14), c, [x, y, z], [b, 0, a]);
      k.round(new THREE.CylinderGeometry(0.076, 0.076, 0.06, 14), K.lining, [x, y, z], [b, 0, a]);
    }
    k.round(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 12), '#FFC46A', [-0.45, -0.1, 0.02], O, [1, 1, 1], 'glow');
    for (const y of [-0.22, 0.02]) k.round(new THREE.CylinderGeometry(0.125, 0.125, 0.04, 12), K.gold, [-0.45, y, 0.02], O, [1, 1, 1], 'metal');
    k.round(ball(0.13, 16, 10), '#8E93BC', [0.46, -0.08, 0.02], [0, 0, 0.2], [1, 1, 0.4], 'metal');
    k.round(new THREE.CapsuleGeometry(0.025, 0.24, 4, 8), '#7A4456', [0.49, -0.3, 0.02], [0, 0, 0.15]);
    k.close(this.paint, this.line);
    k.position.set(0, 0.86, -0.46);
    this.inner.add(k);

    this.badge.round(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 20), K.gold, O, [Math.PI / 2, 0, 0], [1, 1, 1], 'metal');
    this.badge.round(ball(0.032, 12, 8), '#FF7DB4', [0, 0, 0.02]);
    this.badge.round(new THREE.TorusGeometry(0.05, 0.009, 6, 20), '#FFFFFF', [0, 0, 0.025], [1.15, 0, 0.4]);
    this.badge.close(this.paint, this.line);
    this.badge.position.set(0.24, 0.9, 0.35);
    this.badge.rotation.set(-0.4, 0.5, 0);
    this.inner.add(this.badge);

    this.eyes = Object.fromEntries((['open', 'wide', 'worried', 'happy', 'set', 'shut'] as const).map((e) => {
      const g = new Part();
      const c = '#CFFFF2';
      const at = (x: number, y: number): V3 => { const d = new THREE.Vector3(x / 0.43, y / 0.383, 0); return [x, y, 0.189 * Math.sqrt(Math.max(0, 1 - d.x * d.x - d.y * d.y))]; };
      const dash = (pts: readonly (readonly [number, number])[], r = 0.02) => g.round(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => { const a = at(x, y); return new THREE.Vector3(a[0], a[1], a[2] + 0.01); })), 14, r, 6), c, O, O, [1, 1, 1], 'glow');
      for (const s of [-1, 1]) {
        const x = s * 0.145;
        const dot = (rx: number, ry: number) => { const a = at(x, 0.0); g.round(ball(1, 18, 14), c, a, [0, s * 0.4, 0], [rx, ry, 0.03], 'glow'); };
        if (e === 'open') dot(0.052, 0.085);
        if (e === 'wide') dot(0.074, 0.104);
        if (e === 'worried') { dot(0.046, 0.064); dash([[x - s * 0.06, 0.15], [x + s * 0.02, 0.135], [x + s * 0.08, 0.095]]); }
        if (e === 'happy') dash([[x - 0.075, -0.03], [x, 0.05], [x + 0.075, -0.03]], 0.026);
        if (e === 'set') { dot(0.054, 0.07); dash([[x - s * 0.08, 0.085], [x + s * 0.08, 0.135]]); }
        if (e === 'shut') dash([[x - 0.075, 0.0], [x, -0.03], [x + 0.075, 0.0]], 0.022);
      }
      g.close(this.paint, new THREE.MeshBasicMaterial({ visible: false }));
      g.position.set(0, 0.42, 0.2);
      this.head.add(g);
      return [e, g];
    })) as unknown as Record<HeroEyes, THREE.Group>;
    this.wear({});
  }

  wear({ eyes = 'open', pack = true, badge = false }: { eyes?: HeroEyes; pack?: boolean; badge?: boolean }) {
    for (const [k, g] of Object.entries(this.eyes)) g.visible = k === eyes;
    this.pack.visible = pack;
    this.badge.visible = badge;
  }
}

export type FaceLook = 'smile' | 'happy' | 'wow' | 'wink' | 'calm';

const G = { skin: '#FFE8DA', hair: '#C4583A', hairLit: '#E07A4A', vest: '#3D3A98', vestDark: '#2C2A78', shirt: '#FFF8EE', gold: '#F2B84B', rose: '#F0568E', skirt: '#4A46AE' } as const;

/** A drawn face, 512 square: `open` 0 to 1 is the mouth. */
function drawFace(x: CanvasRenderingContext2D, look: FaceLook, open: number, blink: boolean) {
  x.clearRect(0, 0, 512, 512);
  x.lineCap = 'round'; x.lineJoin = 'round';
  const dark = '#5A2A30';
  for (const s of [-1, 1]) {
    x.save();
    x.translate(256 + s * 112, 238);
    x.fillStyle = 'rgba(255,120,120,.34)';
    x.beginPath(); x.ellipse(s * 26, 92, 44, 22, 0, 0, TAU); x.fill();
    x.strokeStyle = dark;
    const shut = blink || look === 'happy' || (look === 'wink' && s > 0);
    if (shut) {
      x.lineWidth = 13;
      x.beginPath();
      if (blink && look !== 'happy') { x.moveTo(-46, 8); x.quadraticCurveTo(0, 34, 46, 8); } else { x.moveTo(-46, 24); x.quadraticCurveTo(0, -38, 46, 24); }
      x.stroke();
    } else {
      const r = look === 'wow' ? 1.08 : look === 'calm' ? 0.86 : 1;
      x.scale(1, r);
      x.beginPath(); x.ellipse(0, 6, 43, 62, 0, 0, TAU); x.fillStyle = '#fff'; x.fill(); x.save(); x.clip();
      const g = x.createLinearGradient(0, -56, 0, 70);
      g.addColorStop(0, '#1E5A4E'); g.addColorStop(0.45, '#2FA383'); g.addColorStop(1, '#A9F2C8');
      x.fillStyle = g; x.beginPath(); x.ellipse(-s * 3, 10, 36, 56, 0, 0, TAU); x.fill();
      x.fillStyle = '#143C38'; x.beginPath(); x.ellipse(-s * 3, 6, 15, 27, 0, 0, TAU); x.fill();
      x.fillStyle = 'rgba(30,20,60,.28)'; x.fillRect(-60, -70, 120, 38);
      x.fillStyle = '#fff'; x.beginPath(); x.ellipse(-15, -22, 13, 18, 0.2, 0, TAU); x.fill(); x.beginPath(); x.ellipse(15, 38, 8, 9, 0, 0, TAU); x.fill();
      x.restore();
      x.lineWidth = 14; x.beginPath(); x.moveTo(-s * 40, -26); x.quadraticCurveTo(-s * 6, -74, s * 50, -32); x.stroke();
      x.lineWidth = 9; x.beginPath(); x.moveTo(s * 46, -34); x.lineTo(s * 62, -46); x.moveTo(s * 48, -22); x.lineTo(s * 62, -28); x.stroke();
    }
    x.restore();
    x.strokeStyle = '#A2452F'; x.lineWidth = 10;
    const up = look === 'wow' ? -20 : look === 'calm' ? 6 : 0;
    x.beginPath(); x.moveTo(256 + s * 78, 138 + up); x.quadraticCurveTo(256 + s * 118, 114 + up, 256 + s * 158, 140 + up); x.stroke();
  }
  x.strokeStyle = '#E09A86'; x.lineWidth = 7; x.beginPath(); x.moveTo(252, 300); x.lineTo(260, 304); x.stroke();
  const y = 348;
  if (open > 0.12) {
    x.fillStyle = '#A23048'; x.strokeStyle = dark; x.lineWidth = 7;
    const w = 24 + (1 - open) * 14, h = 12 + open * 40;
    x.beginPath(); x.moveTo(256 - w, y - 4); x.quadraticCurveTo(256, y - 12, 256 + w, y - 4); x.quadraticCurveTo(256 + w * 0.7, y + h, 256, y + h); x.quadraticCurveTo(256 - w * 0.7, y + h, 256 - w, y - 4); x.fill(); x.save(); x.clip();
    x.fillStyle = '#FF8F9C'; x.beginPath(); x.ellipse(256, y + h, w * 0.8, h * 0.45, 0, 0, TAU); x.fill(); x.fillStyle = '#fff'; x.fillRect(256 - w, y - 14, w * 2, 11 + open * 3);
    x.restore();
    x.beginPath(); x.moveTo(256 - w, y - 4); x.quadraticCurveTo(256, y - 12, 256 + w, y - 4); x.quadraticCurveTo(256 + w * 0.7, y + h, 256, y + h); x.quadraticCurveTo(256 - w * 0.7, y + h, 256 - w, y - 4); x.stroke();
  } else {
    x.strokeStyle = dark; x.lineWidth = 8;
    x.beginPath(); x.moveTo(226, y - 2); x.quadraticCurveTo(256, y + (look === 'calm' ? 12 : 26), 286, y - 2); x.stroke();
  }
}

export class Receptionist extends Figure {
  protected readonly neck = 1.18;
  protected readonly shoulder = [0.235, 1.09] as const;
  private readonly canvas = document.createElement('canvas');
  private readonly face: THREE.CanvasTexture;
  private shown = '';

  constructor() {
    super();
    const { body, head } = this;
    // Skirt, waist, vest, collar.
    const skirt = lathe([[0.17, 0.8], [0.24, 0.7], [0.4, 0.46], [0.45, 0.4], [0.42, 0.385], [0.2, 0.6]], 48);
    const p = skirt.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), w = 1 + (Math.abs(((a / TAU) * 16 + 32) % 1 - 0.5) - 0.25) * 0.24 * clamp((0.75 - y) / 0.35); p.setXYZ(i, x * w, y, z * w); }
    skirt.computeVertexNormals();
    body.round(skirt, G.skirt);
    body.round(new THREE.TorusGeometry(0.437, 0.014, 6, 48), G.gold, [0, 0.41, 0], [Math.PI / 2, 0, 0], [1, 1, 1], 'metal');
    body.round(lathe([[0.001, 1.2], [0.1, 1.19], [0.2, 1.13], [0.235, 1.02], [0.2, 0.86], [0.18, 0.78], [0.001, 0.76]], 30), G.shirt, O, O, [1, 1, 0.84]);
    body.round(lathe([[0.21, 1.12], [0.25, 1.02], [0.215, 0.87], [0.2, 0.74], [0.24, 0.7], [0.22, 0.69], [0.18, 0.76]], 30), G.vest, O, O, [1, 1, 0.86]);
    for (const s of [-1, 1]) for (const y of [0.82, 0.93]) body.round(ball(0.019, 10, 8), G.gold, [s * 0.06, y, 0.19], O, [1, 1, 0.6], 'metal');
    body.block(0.4, 0.07, 0.36, 0.03, '#6A3A34', [0, 0.77, 0]);
    body.block(0.09, 0.085, 0.05, 0.015, G.gold, [0, 0.77, 0.185], O, 'metal');
    // Neckerchief and pin.
    for (const s of [-1, 1]) { body.round(new THREE.ConeGeometry(0.085, 0.22, 10), G.rose, [s * 0.075, 1.06, 0.2], [0.1, 0, s * 0.9 + Math.PI], [1, 1, 0.4]); body.round(new THREE.ConeGeometry(0.06, 0.2, 10), G.rose, [s * 0.04, 0.97, 0.215], [0, 0, s * 0.25], [1, 1, 0.35]); }
    body.round(ball(0.042, 12, 10), G.gold, [0, 1.075, 0.235], O, [1, 1, 0.6], 'metal');
    body.round(new THREE.CapsuleGeometry(0.07, 0.1, 6, 12), G.skin, [0, 1.2, 0], O, [1, 1, 1], 'skin');

    // Head: round above, a small chin.
    const skull = ball(0.44, 40, 32);
    const q = skull.getAttribute('position');
    const chin = (x: number, y: number, z: number): V3 => { const k = clamp(-y / 0.44); return [x * (1 - k * k * 0.3), y * (1 + k * 0.02), z * (1 - k * k * 0.1) + k * k * 0.03]; };
    for (let i = 0; i < q.count; i += 1) q.setXYZ(i, ...(chin(q.getX(i), q.getY(i), q.getZ(i)) as [number, number, number]));
    skull.computeVertexNormals();
    head.round(skull, G.skin, [0, 0.42, 0], O, [1, 0.96, 0.94], 'skin');
    for (const s of [-1, 1]) head.round(ball(0.085, 12, 10), G.skin, [s * 0.43, 0.36, 0.0], O, [0.5, 1, 0.8], 'skin');
    // Hair: a cap behind, a fringe in locks, side locks, a high ponytail.
    const cap = new THREE.SphereGeometry(0.485, 40, 28, 0, TAU, 0, Math.PI * 0.72);
    const c = cap.getAttribute('position');
    for (let i = 0; i < c.count; i += 1) { const x = c.getX(i), y = c.getY(i), z = c.getZ(i); const front = clamp((z - 0.02) / 0.3); const lift = front * clamp((0.26 - y) / 0.2); c.setXYZ(i, x * (1 - lift * 0.12), y + lift * 0.0, z - lift * 0.5); }
    cap.computeVertexNormals();
    head.round(cap, G.hair, [0, 0.45, -0.025], O, [1, 1, 1]);
    const lock = (from: V3, to: V3, r: number, color: string, bend = 0.08) => {
      const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), m = a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(0, 0, bend));
      const tube = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 14, 1, 10);
      const t = tube.getAttribute('position'), curve = new THREE.QuadraticBezierCurve3(a, m, b);
      for (let i = 0; i <= 14; i += 1) { const o = curve.getPointAt(i / 14), w = r * Math.sin(Math.min(1, 0.32 + (i / 14) * 0.68) * Math.PI) ** 0.7 * (i === 14 ? 0.02 : 1); for (let j = 0; j <= 10; j += 1) { const n = i * 11 + j; t.setXYZ(n, o.x + (t.getX(n) - o.x) * w, o.y + (t.getY(n) - o.y) * w, o.z + (t.getZ(n) - o.z) * w * 0.62); } }
      tube.computeVertexNormals();
      head.round(tube, color);
    };
    for (const [x0, x1, y1, r] of [[-0.1, -0.33, 0.47, 0.115], [-0.05, -0.2, 0.5, 0.12], [0.02, -0.05, 0.53, 0.115], [0.07, 0.11, 0.52, 0.12], [0.1, 0.24, 0.49, 0.115], [0.14, 0.35, 0.46, 0.1]] as const) lock([x0, 0.88, 0.13], [x1, y1, Math.sqrt(Math.max(0, 0.232 - x1 * x1)) - 0.005], r, x0 === -0.05 || x0 === 0.1 ? G.hairLit : G.hair, 0.16);
    for (const s of [-1, 1]) { lock([s * 0.38, 0.62, 0.18], [s * 0.37, 0.06, 0.2], 0.085, G.hair, 0.06); lock([s * 0.42, 0.6, 0.06], [s * 0.42, 0.14, 0.06], 0.08, G.hairLit, 0.03); }
    head.round(new THREE.TorusGeometry(0.1, 0.045, 8, 20), G.rose, [0, 0.82, -0.36], [0.9, 0, 0]);
    lock([0, 0.84, -0.36], [0.04, -0.12, -0.62], 0.2, G.hair, -0.42);
    lock([0.06, 0.82, -0.4], [0.2, 0.05, -0.6], 0.13, G.hairLit, -0.34);
    lock([-0.06, 0.82, -0.4], [-0.16, 0.1, -0.62], 0.12, G.hair, -0.34);
    // A guild cap badge on a band.
    head.round(new THREE.TorusGeometry(0.478, 0.026, 8, 48, Math.PI), G.vest, [0, 0.47, 0.0], [-0.42, 0, 0], [1, 1, 1]);
    head.round(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 18), G.gold, [0.3, 0.83, 0.2], [1.0, 0, -0.5], [1, 1, 1], 'metal');

    this.arms.forEach((a) => {
      a.round(lathe([[0.001, 0.06], [0.07, 0.05], [0.1, -0.03], [0.095, -0.12], [0.085, -0.26], [0.1, -0.3], [0.001, -0.31]], 18), G.shirt);
      a.round(new THREE.CylinderGeometry(0.098, 0.098, 0.07, 18), G.vest, [0, -0.29, 0]);
      a.round(ball(0.076, 14, 10), G.skin, [0, -0.385, 0.01], O, [0.9, 1.1, 0.8], 'skin');
      a.round(new THREE.CapsuleGeometry(0.026, 0.045, 4, 8), G.skin, [0, -0.37, 0.07], [0.6, 0, 0], [1, 1, 1], 'skin');
    });
    this.feet.forEach((f) => {
      f.round(new THREE.CapsuleGeometry(0.075, 0.36, 6, 14), '#3A2C54', [0, 0.32, 0]);
      f.round(new THREE.CapsuleGeometry(0.09, 0.16, 6, 14), '#7A3F38', [0, 0.17, -0.01]);
      f.round(ball(0.12, 16, 12), '#7A3F38', [0, 0.075, 0.07], O, [0.8, 0.62, 1.4]);
    });
    this.seal();

    this.canvas.width = 512; this.canvas.height = 512;
    this.face = new THREE.CanvasTexture(this.canvas);
    this.face.generateMipmaps = true;
    this.face.minFilter = THREE.LinearMipmapLinearFilter;
    this.face.anisotropy = 4;
    const patch = new THREE.SphereGeometry(0.4425, 32, 32, Math.PI / 2 - 1.02, 2.04, Math.PI / 2 - 0.62, 1.6);
    const f = patch.getAttribute('position');
    for (let i = 0; i < f.count; i += 1) f.setXYZ(i, ...(chin(f.getX(i), f.getY(i), f.getZ(i)) as [number, number, number]));
    const mask = new THREE.Mesh(patch, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { uMap: { value: this.face }, uDark: day.uDark },
      vertexShader: 'varying vec2 vUv2; void main(){ vUv2=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 vUv2; uniform sampler2D uMap; uniform float uDark; void main(){ vec4 c=texture2D(uMap,vUv2); if(c.a<.01) discard; gl_FragColor=vec4(c.rgb*(1.-uDark),c.a); }',
    }));
    mask.position.set(0, 0.42, 0);
    mask.scale.set(1, 0.96, 0.94);
    mask.renderOrder = 2;
    this.head.add(mask);
    this.express('smile');
  }

  /** `open` is how wide the mouth is, 0 to 1. */
  express(look: FaceLook, open = 0, blink = false) {
    const mouth = Math.round(open * 4) / 4, key = `${look}${mouth}${blink}`;
    if (key === this.shown) return;
    this.shown = key;
    drawFace(this.canvas.getContext('2d')!, look, mouth, blink);
    this.face.needsUpdate = true;
  }
}

/** Blinks now and then, the same way every time the film plays. */
export const blinks = (t: number, seed = 0): boolean => { const n = Math.floor(t / 2.6); const at = n * 2.6 + rnd(n, seed) * 2; return t > at && t < at + 0.13; };
/** A mouth for somebody talking from `at` for `dur`. */
export const talking = (t: number, at: number, dur: number): number => (t < at || t > at + dur ? 0 : mix(0.25, 1, Math.abs(Math.sin((t - at) * 11) * Math.sin((t - at) * 4.3 + 1))));
