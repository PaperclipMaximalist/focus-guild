/**
 * How he gets there. His desk at night, seen from behind him and drawn in the
 * same light pencil on the same dark paper as everything before it, only now
 * it has depth. His head goes down on the laptop twice. The third time there
 * is no laptop under it.
 */

import * as THREE from 'three';
import { shape } from './dressing';
import { clamp, inCubic, inOut, mix, outBack, outCubic, ramp, rnd, smooth, TAU, window01 } from './ease';
import { setLamp, setMood, type Mood } from './light';
import { lamp } from './materials';
import { many, place, type V3 } from './parts';
import { CLOAKS, Hero } from './people';
import { CUE } from './timeline';
import { day, Kit, toon } from './toon';

const NIGHT: Mood = { sun: [0.5, 0.62, 0.5], sunCol: '#A9A4C8', shade: '#3E3A5C', sky: '#4A4668', haze: '#120E26', hazeK: 0 };

/** The hole: its middle, which way it faces, and how wide it gets. */
const TILT = 0.62;
const P = new THREE.Vector3(0, 2.28, -0.55), N = new THREE.Vector3(0, Math.cos(TILT), Math.sin(TILT)), WIDE = 1.36;
const SEAT: V3 = [0, 0.66, 1.5];

/** Open all at once, a little too far, and then steady; it closes on nobody. */
const openAt = (t: number) => outBack(ramp(t, CUE.tear - 0.2, CUE.tear + 0.02), 2.2) * (1 + Math.sin(t * 9) * 0.02);
/** 0 while he hangs on, 1 when he is gone. */
const pulled = (t: number) => inCubic(ramp(t, CUE.pull, CUE.pull + 0.72));

/** From behind him and a little above; then after him. */
export function fallView(t: number): { pos: V3; look: V3 } {
  const near = smooth(ramp(t, CUE.laptop, CUE.tear - 0.3)), rise = inOut(ramp(t, CUE.tear - 0.25, CUE.pull + 0.1)), dive = inCubic(ramp(t, CUE.pull + 0.3, CUE.through));
  const pos = new THREE.Vector3(mix(5.0, 3.9, near), mix(4.0, 4.3, near), mix(6.6, 5.5, near)).lerp(new THREE.Vector3(0.7, 5.9, 4.9), rise);
  const look = new THREE.Vector3(0, 2.0, 0).lerp(P, rise);
  pos.lerp(P.clone().addScaledVector(N, 0.12), dive);
  look.lerp(P.clone().addScaledVector(N, -6), dive);
  const thump = [CUE.bang, CUE.crack, CUE.tear].reduce((s, b) => s + (t > b ? Math.exp(-(t - b) * 9) : 0), 0) * 0.09 + window01(t, CUE.tear, CUE.through, 0.1, 0.1) * 0.014;
  return { pos: [pos.x + Math.sin(t * 71) * thump * 0.5, pos.y + Math.cos(t * 59) * thump, pos.z], look: [look.x, look.y, look.z] };
}

/** How far over the desk he is leaning: 0 upright, about 1 with his head on the keys. */
function lean(t: number): number {
  const hit = (at: number, back: number) => inCubic(ramp(t, at - 0.24, at)) * (1 - back * smooth(ramp(t, at + 0.35, at + 0.75)));
  if (t < CUE.crack - 0.26) return 0.2 + 0.82 * hit(CUE.bang, 0.78);
  if (t < CUE.tear - 0.34) return 0.38 + 0.64 * hit(CUE.crack, 0.86);
  return mix(0.5, 1.2, inCubic(ramp(t, CUE.tear - 0.34, CUE.tear + 0.02)));
}

function shaft(): THREE.ShaderMaterial {
  const T = new THREE.Vector3(1, 0, 0), B = new THREE.Vector3().crossVectors(N, T);
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uP: { value: P }, uT: { value: T }, uB: { value: B }, uN: { value: N }, uR: { value: 0 }, uTime: lamp.uTime },
    vertexShader: 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    // Not a picture on a disc: each ray is followed down a round shaft to the wall it meets, so the hole is as deep as it looks.
    fragmentShader: /* glsl */ `
      varying vec3 vP; uniform vec3 uP,uT,uB,uN; uniform float uR,uTime;
      float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){
        vec3 o=vP-uP, r=normalize(vP-cameraPosition); vec2 p=vec2(dot(o,uT),dot(o,uB)), d=vec2(dot(r,uT),dot(r,uB)); float dz=max(.02,-dot(r,uN));
        float R=uR*1.002, a=dot(d,d)+1e-5, b=dot(p,d), c=dot(p,p)-R*R; float s=(-b+sqrt(max(0.,b*b-a*c)))/a; vec2 h=p+d*s; float z=s*dz/max(R,.05);
        float an=atan(h.y,h.x)/6.28318, run=z*1.15-uTime*3.4;
        // Long splinters of crystal, leaning round the shaft, each its own flat tone.
        float tw=an+z*.055-uTime*.10; float col=0.,edge=0.; vec2 q=vec2(tw*17.,run*.55); q.y+=hash(vec2(floor(q.x),3.))*7.; vec2 i=floor(q),f=fract(q); i.x=mod(i.x,17.); float id=hash(i);
        float cut=step(f.x,.5+.5*(f.y*2.-1.)*(id-.5)*1.6); col=mix(id,hash(i+9.),cut); edge=smoothstep(.06,.0,min(f.x,1.-f.x))+smoothstep(.035,.0,min(f.y,1.-f.y));
        vec3 k=mix(vec3(.24,.07,.40),vec3(.62,.16,.60),smoothstep(.1,.6,col)); k=mix(k,vec3(1.,.42,.74),smoothstep(.62,.86,col)); k=mix(k,vec3(1.,.86,.96),smoothstep(.93,.97,col));
        k=mix(k,vec3(.10,.04,.22),clamp(edge,0.,1.)*.75);
        float streak=pow(.5+.5*sin((an+z*.10-uTime*.35)*6.28318*5.),14.); k+=vec3(1.,.55,.85)*streak*.55;
        float deep=1.-exp(-z*.13); k=mix(k,vec3(1.35,1.02,1.22),deep*deep); k*=mix(1.25,1.,smoothstep(0.,1.2,z));
        gl_FragColor=vec4(k,0.); gl_FragDepth=.99999;
      }`,
  });
}

export function buildFall() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0A0818');
  // Everything here can have a hole in it.
  const paint = toon({ side: THREE.DoubleSide, way: 1, rim: 0 });
  const grey = ['#8E88B0', '#6E6892', '#A7A1C6', '#585278', '#C6C0E2'] as const;
  const k = new Kit();
  k.box(26, 13, 0.4, '#3B3656', 'plaster', [0, 5, -4.4]);
  k.box(26, 0.3, 16, '#4B4568', 'wood', [0, -0.15, 2]);
  k.box(26, 0.6, 0.2, '#5A5478', 'wood', [0, 0.3, -4.1]);
  // What a wall over a desk collects.
  k.box(4.2, 0.14, 0.7, grey[1], 'wood', [-3.6, 5.0, -3.9]);
  for (let i = 0; i < 12; i += 1) { const h = 0.75 + rnd(i, 1) * 0.55; k.box(0.2 + rnd(i, 2) * 0.12, h, 0.5, grey[i % 5]!, 'cloth', [-5.4 + i * 0.3, 5.07 + h / 2, -3.85], [0, 0, i === 11 ? -0.26 : 0]); }
  for (let i = 0; i < 18; i += 1) k.box(0.44, 0.44, 0.03, grey[(i * 3) % 5]!, 'plain', [1.0 + (i % 6) * 0.62 + (rnd(i, 51) - 0.5) * 0.2, 5.7 - Math.floor(i / 6) * 0.66 + (rnd(i, 52) - 0.5) * 0.18, -4.17], [0.08, 0, (rnd(i, 53) - 0.5) * 0.35]);
  k.box(1.5, 1.9, 0.05, grey[4], 'plain', [-0.7, 5.2, -4.17], [0, 0, 0.03]);
  for (let i = 0; i < 20; i += 1) k.box(0.2, 0.2, 0.02, i === 11 ? grey[3] : grey[2], 'plain', [-1.22 + (i % 5) * 0.26, 5.5 - Math.floor(i / 5) * 0.3, -4.13], [0, 0, 0.03]);
  // The desk.
  k.box(8.8, 0.26, 3.2, '#77709A', 'wood', [0, 1.3, -0.75]); k.box(8.6, 0.42, 0.12, '#5F5880', 'wood', [0, 0.98, 0.72]);
  for (const s of [-1, 1]) for (const z of [0.5, -2.0]) k.box(0.3, 1.2, 0.3, '#5F5880', 'wood', [s * 4.1, 0.6, z]);
  // The lamp, on the other side now that we are behind him, and his books.
  k.add(new THREE.CylinderGeometry(0.45, 0.5, 0.12, 24), grey[1], 'plain', [3.3, 1.49, -1.1], [0, 0, 0], [1, 1, 1], true);
  k.box(0.09, 1.7, 0.09, grey[2], 'plain', [3.52, 2.3, -1.1], [0, 0, -0.26]); k.box(0.09, 1.5, 0.09, grey[2], 'plain', [3.32, 3.6, -1.1], [0, 0, 0.62]);
  k.add(new THREE.ConeGeometry(0.62, 0.74, 24, 1, true), grey[4], 'plain', [2.76, 4.12, -1.1], [0, 0, -0.42], [1, 1, 1], true);
  for (let i = 0; i < 4; i += 1) k.box(1.35 - i * 0.1, 0.25, 0.95, grey[(i * 2 + 1) % 5]!, 'cloth', [-3.3 + i * 0.05, 1.56 + i * 0.25, -1.2], [0, 0.1 - i * 0.13, 0]);
  // The list, over the edge of the desk and away across the floor.
  for (let i = 0; i < 26; i += 1) { const z = 1.2 + i * 0.42; k.box(1.25, 0.02, 0.44, grey[4], 'plain', [-2.1 + Math.sin(i * 0.42) * 0.55, 0.02, z], [0, Math.cos(i * 0.42) * 0.42, 0]); k.box(0.7, 0.025, 0.05, grey[3], 'plain', [-2.0 + Math.sin(i * 0.42) * 0.55, 0.03, z], [0, Math.cos(i * 0.42) * 0.42, 0]); }
  k.box(1.25, 1.42, 0.02, grey[4], 'plain', [-2.1, 0.74, 0.88]); k.box(1.25, 0.02, 1.3, grey[4], 'plain', [-2.1, 1.445, 0.24]);
  for (let i = 0; i < 4; i += 1) { k.box(0.72, 0.05, 0.03, grey[3], 'plain', [-2.0, 1.2 - i * 0.32, 0.895]); k.box(0.12, 0.12, 0.03, grey[3], 'plain', [-2.55, 1.2 - i * 0.32, 0.895]); }
  // The laptop's lower half.
  k.box(2.7, 0.1, 1.7, '#B4AED2', 'plain', [0, 1.49, -0.5]);
  for (let r = 0; r < 4; r += 1) for (let i = 0; i < 11; i += 1) k.box(0.17, 0.03, 0.15, '#4B4568', 'plain', [-1.0 + i * 0.2, 1.55, -1.0 + r * 0.2]);
  scene.add(k.mesh(paint));

  const lid = new THREE.Group(), lk = new Kit();
  lk.box(2.7, 1.75, 0.08, '#A7A1C6', 'plain', [0, 0.88, 0]);
  lk.box(2.5, 1.55, 0.02, '#D9D4F2', 'glow', [0, 0.89, 0.05]);
  for (let i = 0; i < 6; i += 1) { lk.box(0.13, 0.13, 0.02, '#4B4568', 'plain', [-1.0, 1.47 - i * 0.22, 0.065]); lk.box(0.9 + rnd(i, 71) * 0.9, 0.06, 0.02, '#4B4568', 'plain', [-0.28 + rnd(i, 71) * 0.4, 1.47 - i * 0.22, 0.065]); }
  const screen = toon({ side: THREE.DoubleSide, way: 1, rim: 0 });
  lid.add(lk.mesh(screen));
  lid.position.set(0, 1.52, -1.32);
  lid.rotation.x = -0.26;
  scene.add(lid);
  // Where it breaks, the other side shows through.
  const ck = new Kit();
  for (let i = 0; i < 11; i += 1) {
    let x = 0.1, y = 0.42, a = (i / 11) * TAU + rnd(i, 1) * 0.4;
    for (let j = 0; j < 4; j += 1) {
      const len = 0.16 + rnd(i * 9 + j, 3) * 0.26, nx = clamp(x + Math.cos(a) * len, -1.22, 1.22), ny = clamp(y + Math.sin(a) * len, 0.14, 1.62), l2 = Math.hypot(nx - x, ny - y);
      ck.box(l2, 0.035 - j * 0.006, 0.02, '#FF6FB8', 'glow', [(x + nx) / 2, (y + ny) / 2, 0.08], [0, 0, Math.atan2(ny - y, nx - x)]);
      x = nx; y = ny; a += (rnd(i * 9 + j, 4) - 0.5) * 1.1;
    }
  }
  const cracks = ck.mesh(toon({ way: 1, stain: 1 }));
  lid.add(cracks);

  // The stool he leaves behind.
  const stool = new THREE.Group(), sk = new Kit();
  sk.add(new THREE.CylinderGeometry(0.62, 0.58, 0.16, 28), grey[1], 'plain', [0, 0.86, 0], [0, 0, 0], [1, 1, 1], true);
  for (let i = 0; i < 4; i += 1) { const a = (i / 4) * TAU + 0.78; sk.box(0.1, 0.86, 0.1, grey[3], 'plain', [Math.cos(a) * 0.42, 0.42, Math.sin(a) * 0.42], [Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14]); }
  stool.add(sk.mesh(paint));
  scene.add(stool);

  const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 72), shaft());
  hole.position.copy(P);
  hole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), N);
  // Its edge: splinters standing up out of the desk, lit from below.
  const rk = new Kit();
  for (let i = 0; i < 34; i += 1) { const a = (i / 34) * TAU, h = 0.14 + rnd(i, 81) * 0.3; rk.add(new THREE.ConeGeometry(0.075 + rnd(i, 82) * 0.05, h, 4), ['#FF7DBE', '#E9A8FF', '#FFFFFF', '#C06BFF'][i % 4]!, 'glow', [Math.cos(a) * 1.02, Math.sin(a) * 1.02, h * 0.3], [Math.PI / 2 - Math.sin(a) * 0.5, 0, 0], [1, 1, 1]); }
  rk.add(new THREE.TorusGeometry(1.015, 0.028, 8, 90), '#FFC2E2', 'glow', [0, 0, 0.01], [0, 0, 0], [1, 1, 1], true);
  const edge = rk.mesh(toon({ stain: 1, side: THREE.DoubleSide }));
  hole.add(edge);
  scene.add(hole);

  // What goes in with him: every page he planned a day on, a mug, a pencil or two.
  const loose = toon({ side: THREE.DoubleSide, way: -1, rim: 0 });
  const sheets = many(shape(loose, (q) => { q.box(0.62, 0.84, 0.012, '#CFC9EA', 'plain', [0, 0, 0]); for (let i = 0; i < 5; i += 1) q.box(0.36, 0.035, 0.02, '#4B4568', 'plain', [0.04, 0.28 - i * 0.14, 0]); }), loose, 34);
  const pens = many(shape(loose, (q) => { q.box(0.05, 0.05, 0.7, '#A7A1C6', 'plain', [0, 0, 0]); }), loose, 7);
  const mug = many(shape(loose, (q) => { q.add(new THREE.CylinderGeometry(0.27, 0.24, 0.56, 20), '#C6C0E2', 'plain', [0, 0.28, 0], [0, 0, 0], [1, 1, 1], true); q.add(new THREE.TorusGeometry(0.17, 0.05, 8, 18), '#C6C0E2', 'plain', [0.31, 0.29, 0], [0, 0, 0], [1, 1, 1], true); }), loose, 1);
  const hero = new Hero(CLOAKS.student);
  hero.drawnAs(0, true);
  scene.add(sheets, pens, mug, hero.root);

  /** From where it lay, up, round and in. */
  const into = (from: V3, at: number, seed: number, t: number): { p: V3; r: V3; s: number } => {
    const q = clamp((t - at) / 0.62), a = q * q * (3 + rnd(seed, 1) * 3), up = Math.sin(clamp(q * 1.25) * Math.PI) * (0.7 + rnd(seed, 2) * 0.9);
    const rest = new THREE.Vector3(...from).sub(P), n = rest.dot(N), flat = rest.addScaledVector(N, -n).applyAxisAngle(N, a).multiplyScalar(1 - inCubic(clamp(q * 1.15)) * 0.86);
    const d = q < 0.62 ? mix(n, 0.2, smooth(q / 0.62)) + up * (1 - q / 0.62) : -((q - 0.62) / 0.38) * 9 + 0.2;
    const w = P.clone().add(flat).addScaledVector(N, d);
    return { p: [w.x, w.y, w.z], r: [q * 7 * rnd(seed, 3), q * 9 * rnd(seed, 4), q * 6], s: q >= 1 ? 0.001 : 1 };
  };

  const update = (t: number) => {
    setMood(NIGHT);
    const open = Math.max(0, openAt(t)), wide = open * WIDE, gone = pulled(t);
    const spark = [CUE.bang, CUE.crack].reduce((s, b) => s + (t > b ? Math.exp(-(t - b) * 3.2) : 0), 0);
    day.uHole.value.set(P.x, P.y, P.z, wide);
    day.uHoleN.value.copy(N);
    lamp.uMistK.value = 0;
    setLamp(0, [2.6, 3.7, -1.0], '#C9C2EE', 0.95);
    setLamp(1, [0, 2.6, -0.5], '#CFC8F4', 0.55 * (1 - open));
    setLamp(2, [P.x, P.y + 0.7, P.z + 0.3], '#FF5FAE', open * 2.3 + spark * 0.9);
    hole.visible = wide > 0.01;
    hole.scale.set(wide || 0.001, wide || 0.001, Math.max(0.001, open));
    (hole.material as THREE.ShaderMaterial).uniforms.uR!.value = wide;
    edge.rotation.z = t * 0.7;
    // The screen jumps at each knock.
    const flick = t > CUE.bang && t < CUE.bang + 0.5 ? step(Math.sin(t * 60)) * 0.4 : 0;
    screen.uniforms.uEmit!.value.setScalar(-flick);
    cracks.visible = t > CUE.crack;
    const c = ramp(t, CUE.crack, CUE.crack + 0.1);
    cracks.scale.set(1, 1, Math.max(0.01, c));

    const l = lean(t), hang = window01(t, CUE.tear, CUE.pull + 0.2, 0.05, 0.2);
    // Hanging on: feet off the floor and kicking. Then over, head first, longer than he was.
    const over = smooth(ramp(t, CUE.pull - 0.12, CUE.pull + 0.26)), tip = mix(l + hang * Math.sin(t * 21) * 0.05, Math.PI - TILT * 0.98, over);
    const hop: V3 = [Math.sin(t * 17) * 0.05 * hang, SEAT[1] + hang * (0.3 + Math.abs(Math.sin(t * 13)) * 0.1), SEAT[2] - hang * 0.22];
    const along = P.clone().addScaledVector(N, mix(2.1, -14, gone));
    const at = new THREE.Vector3(...hop).lerp(along, over);
    hero.wear({ eyes: 'wide', pack: false });
    const grab = ramp(t, CUE.tear - 0.06, CUE.tear + 0.1), kick = hang * (1 - over);
    hero.pose({
      at: [at.x, at.y, at.z], turn: Math.PI, scale: 1.36, lean: tip, nod: (t < CUE.bang - 0.3 ? 0.3 : 0.1) * (1 - over), squash: Math.sin(t * 2.1) * 0.012 - over * 0.34 * (1 - gone * 0.3),
      roll: over * (t - CUE.pull) * 2.4,
      left: [mix(mix(0.75, 1.3, grab), 2.7, over), mix(mix(0.15, 1.05, grab), 0.35, over)], right: [mix(mix(0.75, 1.3, grab), 2.7, over), mix(mix(0.15, 1.05, grab), 0.35, over)],
      stride: kick > 0.05 ? t * 2.6 : 0,
    });
    if (gone >= 1) hero.hide();
    const fell = outCubic(ramp(t, CUE.tear + 0.02, CUE.tear + 0.5));
    stool.position.set(0.35 * fell, 0.12 * Math.sin(fell * Math.PI), SEAT[2] + 0.75 * fell);
    stool.rotation.set(1.35 * fell, 0.5 * fell, 0);

    for (let i = 0; i < 34; i += 1) {
      let x = (rnd(i, 61) - 0.5) * 7, z = -1.7 + rnd(i, 62) * 2.3;
      // Not under the laptop.
      if (i < 24 && Math.abs(x) < 1.6) x += Math.sign(x || 1) * 1.6;
      if (i >= 24) z = 1.6 + rnd(i, 62) * 2.6;
      const from: V3 = [x, i < 24 ? 1.455 + i * 0.004 : 0.05, z];
      const s = into(from, CUE.tear + 0.15 + rnd(i, 63) * 1.05, i, t);
      place(sheets, i, s.p, [Math.PI / 2 + s.r[0], s.r[1], (rnd(i, 64) - 0.5) * 2.4 + s.r[2]], [s.s, s.s, s.s]);
    }
    for (let i = 0; i < 7; i += 1) { const s = into([2.0 + rnd(i, 65) * 0.9, 1.5, 0.1 + rnd(i, 66) * 0.5], CUE.tear + 0.3 + i * 0.09, i + 50, t); place(pens, i, s.p, [s.r[0], rnd(i, 67) * 3 + s.r[1], s.r[2]], [s.s, s.s, s.s]); }
    { const s = into([-1.95 - 0.6, 1.45, -0.55], CUE.pull - 0.25, 77, t); place(mug, 0, s.p, s.r, [s.s, s.s, s.s]); }
    for (const m of [sheets, pens, mug]) m.instanceMatrix.needsUpdate = true;
  };
  return { scene, update };
}

const step = (x: number) => (x > 0 ? 1 : 0);
