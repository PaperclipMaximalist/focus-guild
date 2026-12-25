/** The landing: a ledge among crystals, islands adrift, and, when there is nowhere left to stand, a small door. */

import * as THREE from 'three';
import { clamp, inOut, mix, outBack, outCubic, ramp, rnd, window01 } from './ease';
import { setLamp, setMood, shadowLight, type Mood } from './light';
import { crystalMaterial, lamp, light, planet, solid } from './materials';
import { clusters, crystalGeometry, many, motes, place, rock, Slimes, stone, type V3 } from './parts';
import { Hero } from './people';
import { CUE } from './timeline';
import { ivy, shape } from './dressing';
import { gear } from './gears';
import { Kit, toon } from './toon';

const DUSK: Mood = { sun: [-0.6, 0.5, 0.62], sunCol: '#FFC9D6', shade: '#6A60BE', sky: '#9A6AE0', haze: '#6A3AA0', hazeK: 0.0030 };
/** Where the door stands. */
export const DOOR: V3 = [0.9, -0.52, -3.4];

/** Where he is on his way to the door. */
export function walkerAt(t: number): V3 {
  const go = inOut(ramp(t, CUE.open + 0.9, CUE.room - 0.35));
  return [mix(-1.7, DOOR[0], go), -0.55, mix(2.4, DOOR[2] + 0.1, go)];
}

export function buildVista(dome: THREE.Mesh, quality: 'high' | 'low') {
  const scene = new THREE.Scene();
  scene.add(dome);
  const geo = crystalGeometry();
  const crystals = crystalMaterial(1.0);
  const paint = toon();
  const far = planet(62);
  far.position.set(96, 96, -420);
  far.rotation.set(0.5, 0, -0.36);
  scene.add(far);

  const ledge = new THREE.Mesh(rock(4, 3, 0), solid({ shade: '#1A1244', base: '#2F2474', lit: '#5A4BB8' }));
  ledge.scale.set(12, 9, 11);
  ledge.position.set(0, -1.68, 5);
  scene.add(ledge);
  scene.add(clusters(geo, crystals, [[-4.6, -0.3, 1.4, 2.3], [5.4, -0.3, 0.6, 2.9], [-7.6, -0.3, 5, 3.4], [8.2, -0.4, 5.6, 3.6], [3.4, -0.3, -2.2, 0.8], [-2.8, -0.3, -2.4, 0.7], [-5.5, -0.3, 10.5, 3.2], [6.3, -0.3, 11, 3.4], [1.8, -0.3, 14, 2.4], [-1.8, -0.3, 14.6, 2.8]]));

  const drift: THREE.Group[] = [];
  const isle = [rock(1, 2), rock(2, 2), rock(3, 2)];
  const ground = stone();
  for (let i = 0; i < 13; i += 1) {
    const g = new THREE.Group();
    const s = 3 + rnd(i, 1) * 8, side = i % 2 ? 1 : -1;
    const m = new THREE.Mesh(isle[i % 3], ground);
    m.scale.set(s, s * 0.9, s);
    g.add(m, clusters(geo, crystals, [[0, s * 0.1, 0, s * 0.8], [s * 0.4, s * 0.08, s * 0.2, s * 0.4], [0, -s * 1.0, 0, s * 0.5, 1]]));
    g.position.set(side * (38 + rnd(i, 2) * 74), -6 + rnd(i, 3) * 34, -50 - rnd(i, 4) * 180);
    g.userData.y = g.position.y;
    drift.push(g);
    scene.add(g);
  }

  // What is left of a machine as big as the sky, sunk to its axles and still just turning. He meets the small one later.
  const wreck = ([[-74, -8, -150, 58, 34, 7, 0.32], [40, -26, -128, 44, 26, 6, -0.42], [128, 6, -215, 78, 40, 8, 0.2], [-6, -30, -205, 62, 30, 6, -0.3]] as const).map(([x, y, z, r, teeth, arms, turn], i) => {
    const hold = new THREE.Group(), wheel = new THREE.Mesh(gear(teeth, (r * 2) / teeth, 7, arms, 5), ground);
    hold.position.set(x, y, z);
    hold.rotation.set(-0.08, turn, 0.05 - i * 0.03);
    hold.add(wheel);
    scene.add(hold);
    return { wheel, pace: (i % 2 ? -4 : 4) / r };
  });

  // The way in: no castle, no town, one small door standing on the ledge by itself.
  const door = new THREE.Group();
  const frame = new Kit(), gems = new Kit(frame);
  const W2 = 1.02, H2 = 2.35;
  for (const sx of [-1, 1]) { frame.box(0.34, H2 + 0.1, 0.5, '#7A4A34', 'wood', [sx * (W2 + 0.17), H2 / 2, 0]); frame.box(0.5, 0.3, 0.66, '#9A92B8', 'stone', [sx * (W2 + 0.17), 0.15, 0]);
    // Stones stacked outside the timber, no two alike.
    for (let i = 0; i < 9; i += 1) frame.box(0.34 + rnd(i, sx + 3) * 0.22, 0.27, 0.5 + rnd(i, sx + 5) * 0.2, ['#8C82A8', '#9A92B8', '#7A7096', '#A79CBE'][Math.floor(rnd(i, sx + 7) * 4)]!, 'plain', [sx * (W2 + 0.52), 0.14 + i * 0.285, 0], [0, (rnd(i, sx + 9) - 0.5) * 0.16, (rnd(i, sx + 11) - 0.5) * 0.05]); }
  for (let i = 0; i < 15; i += 1) { const a = ((i + 0.5) / 15) * Math.PI, r = W2 + 0.5 + rnd(i, 15) * 0.06; frame.box(0.32 + rnd(i, 16) * 0.12, 0.35, 0.5 + rnd(i, 17) * 0.18, ['#8C82A8', '#9A92B8', '#7A7096', '#A79CBE'][Math.floor(rnd(i, 18) * 4)]!, 'plain', [Math.cos(a) * r, H2 + Math.sin(a) * r, 0], [0, 0, a]); }
  for (let i = 0; i < 9; i += 1) { const a = ((i + 0.5) / 9) * Math.PI; frame.box(0.4, 0.36, 0.54, i === 4 ? '#F2B84B' : i % 2 ? '#8A5640' : '#7A4A34', 'wood', [Math.cos(a) * (W2 + 0.17), H2 + Math.sin(a) * (W2 + 0.17), 0], [0, 0, a]); }
  frame.box(2.9, 0.16, 1.1, '#9A92B8', 'stone', [0, -0.03, 0.2]);
  // A path that comes from nowhere: flat stones, larger towards the step.
  for (let i = 0; i < 26; i += 1) { const q = i / 26, z = 0.95 + q * 6.4, x = Math.sin(q * 3.1) * -1.3 + ((i % 3) - 1) * 0.62 + (rnd(i, 21) - 0.5) * 0.3, r = 0.34 - q * 0.1 + rnd(i, 22) * 0.1; frame.add(new THREE.CylinderGeometry(r, r * 1.08, 0.09, 6 + (i % 3)), ['#8C82A8', '#A79CBE', '#7A7096'][i % 3]!, 'plain', [x, 0.0, z], [0, rnd(i, 23) * 3, 0], [1.15, 1, 0.85]); }
  // Pots by the step, a mat, a milk bottle: somebody lives here.
  for (const [x, z, s] of [[-1.75, 0.55, 1], [-2.15, 0.85, 0.7], [1.85, 0.5, 0.85]] as const) { frame.add(new THREE.CylinderGeometry(0.24 * s, 0.17 * s, 0.36 * s, 12), '#A8573E', 'plain', [x, 0.18 * s, z], [0, 0, 0], [1, 1, 1], true); frame.add(new THREE.TorusGeometry(0.24 * s, 0.035, 6, 16), '#BC6A4A', 'plain', [x, 0.36 * s, z], [Math.PI / 2, 0, 0], [1, 1, 1], true); }
  frame.box(1.3, 0.04, 0.62, '#8E2650', 'cloth', [0, 0.07, 0.95]); frame.box(1.1, 0.045, 0.42, '#C2773A', 'cloth', [0, 0.072, 0.95]);
  gems.add(new THREE.OctahedronGeometry(0.2), '#FFFFFF', 'glow', [0, H2 + W2 + 0.62, 0], [0, 0.4, 0], [0.8, 1.5, 0.8]);
  // A lantern on a bracket, and the guild's sign.
  frame.box(0.7, 0.08, 0.08, '#4A3A52', 'metal', [W2 + 0.65, 2.5, 0.1]); frame.box(0.26, 0.4, 0.26, '#FFDCA0', 'glow', [W2 + 0.95, 2.18, 0.1]); for (const lx of [-1, 1]) for (const lz of [-1, 1]) frame.box(0.035, 0.46, 0.035, '#4A3A52', 'metal', [W2 + 0.95 + lx * 0.15, 2.18, 0.1 + lz * 0.15]); frame.box(0.38, 0.05, 0.38, '#4A3A52', 'metal', [W2 + 0.95, 1.95, 0.1]); frame.add(new THREE.ConeGeometry(0.28, 0.22, 4), '#4A3A52', 'metal', [W2 + 0.95, 2.5, 0.1], [0, Math.PI / 4, 0]);
  const cut = gems.mesh(crystalMaterial(1.3));
  cut.castShadow = false;
  door.add(frame.mesh(paint), cut);
  const arch = new THREE.Shape();
  arch.moveTo(-W2, 0); arch.lineTo(W2, 0); arch.lineTo(W2, H2); arch.absarc(0, H2, W2, 0, Math.PI, false); arch.lineTo(-W2, 0);
  const beyond = new THREE.Mesh(new THREE.ShapeGeometry(arch, 20), new THREE.ShaderMaterial({
    uniforms: { uTime: lamp.uTime }, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 vP; uniform float uTime; void main(){ vec2 p=vP.xy-vec2(0.,1.35); float r=length(p*vec2(1.,.8)); float a=atan(p.y,p.x); float s=.5+.5*sin(a*3.+r*7.-uTime*2.2); vec3 c=mix(vec3(1.5,1.22,.82),vec3(1.25,.62,.52),smoothstep(.1,1.5,r)); c=mix(c,vec3(1.3,.52,.80),s*smoothstep(.3,1.3,r)*.55); gl_FragColor=vec4(c,1.); }',
  }));
  beyond.position.z = -0.05;
  const leaf = new THREE.Group();
  const lk = new Kit();
  const slab = new THREE.ExtrudeGeometry(arch, { depth: 0.12, bevelEnabled: false, curveSegments: 16 });
  lk.add(slab, '#B0683F', 'wood', [W2, 0, 0]);
  for (let i = -2; i <= 2; i += 1) lk.box(0.03, H2 + Math.sqrt(Math.max(0, 1 - (i * 0.36) ** 2)) * 0.9, 0.02, '#6E3E2C', 'plain', [W2 + i * 0.36, (H2 + 0.8) / 2, 0.13]);
  for (const y of [0.55, 2.2]) lk.box(1.5, 0.13, 0.05, '#4A3A52', 'metal', [0.75, y, 0.15]);
  lk.add(new THREE.TorusGeometry(0.14, 0.035, 8, 18), '#F2B84B', 'metal', [W2 * 1.72, 1.3, 0.2], [0, 0, 0], [1, 1, 1], true); lk.add(new THREE.CircleGeometry(0.24, 24), '#F2B84B', 'glow', [W2, 2.75, 0.135]); lk.add(new THREE.TorusGeometry(0.36, 0.03, 6, 26), '#F2B84B', 'metal', [W2, 2.75, 0.15], [1.2, 0.3, 0], [1, 1, 1], true);
  leaf.add(lk.mesh(paint));
  leaf.position.set(-W2, 0, 0.05);
  door.add(beyond, leaf);
  const leafy = toon({ sway: 1, side: THREE.DoubleSide });
  door.add(ivy(paint, leafy, [
    [[-1.62, 0.1, 0.32], [-1.7, 1.3, 0.36], [-1.55, 2.5, 0.34], [-0.9, 3.55, 0.34], [0.05, 3.95, 0.34]], [[-1.75, 0.1, 0.2], [-1.85, 1.0, 0.3], [-1.75, 1.9, 0.32]],
    [[0.05, 3.95, 0.34], [0.7, 3.8, 0.36], [1.2, 3.3, 0.38], [1.35, 2.75, 0.36]], [[-1.75, 0.35, 0.55], [-1.8, 0.75, 0.6], [-1.6, 1.0, 0.62]], [[1.85, 0.3, 0.5], [1.9, 0.7, 0.55], [1.75, 0.95, 0.5]],
  ], quality === 'high' ? 80 : 46, 0.95));
  // Grass comes up round it as the colour does.
  const bladeN = quality === 'high' ? 1500 : 700;
  const blade = many(shape(paint, (k) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.03, 0, 0, 0.03, 0, 0, 0.05, 0.42, 0.06]), 3)); k.add(b, '#FFFFFF', 'leaf'); }), leafy, bladeN);
  const roots: { at: V3; far: number; s: number; a: number }[] = [];
  for (let i = 0; roots.length < bladeN; i += 1) {
    const clump = Math.floor(rnd(i, 31) * 90), a = rnd(clump, 32) * 6.283, r = 1.2 + rnd(clump, 33) ** 0.7 * 7.5, x = Math.sin(a) * r + (rnd(i, 34) - 0.5) * 0.7, z = Math.cos(a) * r * 0.9 + 1.5 + (rnd(i, 35) - 0.5) * 0.7;
    // Not on the path, and not through the step.
    if (z > 0.3 && Math.abs(x - Math.sin(clamp((z - 0.95) / 6.4) * 3.1) * -1.3) < 1.05) { if (i > 40000) break; continue; }
    roots.push({ at: [x, -0.04, z], far: Math.hypot(x, z), s: 0.5 + rnd(i, 36) * 0.9, a: rnd(i, 37) * 6.283 });
  }
  roots.forEach((_r, i) => blade.setColorAt(i, new THREE.Color(['#5E4FA8', '#7A5AC0', '#A85AA8', '#4A6A9A', '#D070B0'][Math.floor(rnd(i, 38) * 5)]!)));
  const buds = many(new THREE.SphereGeometry(0.05, 8, 6), light('#FFC0DC', 1.7), 60);
  door.add(blade, buds);
  door.position.set(...(DOOR as [number, number, number]));
  door.rotation.y = -0.16;
  scene.add(door);
  shadowLight(scene, DUSK, [0, 0, 0], 14, quality === 'high' ? 2048 : 1024);
  // His own shadow, near the camera, is a soft pool: the big lamp is too far off to draw it.
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.95, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 vUv2; void main(){ vUv2=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vUv2; void main(){ float r=length(vUv2-.5)*2.; gl_FragColor=vec4(.05,.02,.16,smoothstep(1.,.35,r)*.55); }' }));
  pool.rotation.x = -Math.PI / 2;
  scene.add(pool);

  const ships = many(new THREE.OctahedronGeometry(1), light('#BFEFFF', 1.8), 9);
  const dust = motes(130, [34, 17, 40], '#FFC2E0');
  const slimes = new Slimes(32);
  const hero = new Hero();
  hero.drawnAs(0.6);
  scene.add(ships, dust.mesh, slimes.group, hero.root);

  const update = (t: number, cam: THREE.Camera) => {
    const walking = t >= CUE.door;
    setMood(DUSK);
    const open = inOut(ramp(t, CUE.open, CUE.open + 0.9));
    setLamp(0, [DOOR[0], DOOR[1] + 1.6, DOOR[2] + 1.2], '#FFB46A', open * 1.6);
    setLamp(1, [2.5, 3, 4], '#FF7ABF', 0.35);
    lamp.uMist.value.set('#5A3096');
    lamp.uMistK.value = 0.0042;
    lamp.uGlowPow.value = 0;
    drift.forEach((g, i) => {
      g.position.y = (g.userData.y as number) + Math.sin(t * 0.5 + i * 1.7) * 1.1;
      g.rotation.y = t * 0.03 * (i % 2 ? 1 : -1) + i;
    });
    far.rotation.y = t * 0.01;
    for (const w of wreck) w.wheel.rotation.z = t * w.pace;
    for (let i = 0; i < 9; i += 1) {
      const a = t * (0.05 + rnd(i, 1) * 0.07) * (i % 2 ? 1 : -1) + i * 2, r = 44 + rnd(i, 2) * 46;
      place(ships, i, [Math.sin(a) * r, 22 + rnd(i, 3) * 42, -90 + Math.cos(a) * r], [0, a + (i % 2 ? 0 : Math.PI), 0], [1.7, 0.32, 0.4]);
    }
    ships.instanceMatrix.needsUpdate = true;
    dust.drift(t, [cam.position.x, cam.position.y - 6, cam.position.z - 16]);

    // The slime farm, multiplying.
    const born = [0, 0.9, 1.7, 2.35, 2.8, 3.2];
    const since = t - 50.0;
    slimes.group.visible = t > CUE.face - 0.1 && t < CUE.door + 0.1;
    if (slimes.group.visible) {
      slimes.set((i) => {
        const gen = i === 0 ? 0 : Math.floor(Math.log2(i)) + 1;
        const b = born[Math.min(gen, 5)]! + rnd(i, 8) * 0.25;
        const size = since < b ? 0 : (0.8 + rnd(i, 4) * 0.45) * outBack(clamp((since - b) / 0.32), 2.4);
        const parent = i === 0 ? 0 : i - 2 ** (gen - 1);
        const spot = (j: number): V3 => [((j * 0.618 + 0.18) % 1) * 9 - 4.5 + (rnd(j, 5) - 0.5), -0.55, 2.0 + rnd(j, 6) * 5.6];
        const jump = clamp((since - b) / 0.45), home = spot(i), from = spot(parent), q = outCubic(jump);
        const beat = (t * 1.667 + rnd(i, 7) * 0.4) % 1;
        return { at: [mix(from[0], home[0], q), mix(from[1], home[1], q), mix(from[2], home[2], q)], size, hop: jump < 1 ? jump : beat < 0.62 ? beat / 0.62 : 0, face: Math.PI + (rnd(i, 9) - 0.5) * 0.9 };
      });
    }

    // The adventurer.
    door.visible = walking;
    if (walking) {
      const grown = (d: number) => outBack(clamp((t - CUE.open - 0.1 - d * 0.13) / 0.5), 1.6);
      if (t < CUE.open + 3.2) roots.forEach(({ at, far: d, s, a }, i) => { const g = Math.max(0.001, grown(d) * s); place(blade, i, at, [0, a, 0], [1.3, g, 1]); });
      blade.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 60; i += 1) { const { at, far: d } = roots[i * 11]!, s = Math.max(0.001, grown(d + 1)) * (0.6 + rnd(i, 41) * 0.8); place(buds, i, [at[0], 0.3 + rnd(i, 42) * 0.9 + Math.sin(t * 0.9 + i) * 0.15, at[2]], [0, 0, 0], [s, s, s]); }
      buds.instanceMatrix.needsUpdate = true;
      // It pops up out of the page, creaks open, and he shuffles in under the whole heap of it.
      const born = outBack(ramp(t, CUE.door + 0.25, CUE.door + 0.8), 1.6);
      door.scale.set(Math.max(0.001, born), Math.max(0.001, born), Math.max(0.001, born));
      leaf.rotation.y = -open * 1.95 - Math.sin(open * 9) * (1 - open) * 0.12;
      const go = inOut(ramp(t, CUE.open + 0.9, CUE.room - 0.35)), here = walkerAt(t);
      hero.wear({ eyes: 'worried' });
      hero.pose({ at: here, turn: Math.PI - 0.42 * (1 - go * 0.4), scale: mix(1.25, 1.12, go), stride: go > 0 && go < 1 ? go * 4 : 0, lean: 0.14, squash: Math.sin(t * 2.2) * 0.012 + 0.08, left: [1.4, 0.2], right: [1.4, 0.2], look: window01(t, CUE.door + 0.6, CUE.open + 0.8, 0.2, 0.3) * 0.3 });
      pool.position.set(here[0], -0.52, here[2]);
      return;
    }
    const breathe = Math.sin(t * 2.2) * 0.012;
    if (t < CUE.face) {
      // Down flat on his face; then up, dusting off; then he sees it.
      const fall = ramp(t, CUE.vista, CUE.vista + 0.42), up = inOut(ramp(t, CUE.vista + 1.7, CUE.vista + 2.7));
      const y = -0.55 + (1 - fall * fall) * 7, down = (1 - up) * (Math.PI / 2 - 0.12);
      hero.wear({ eyes: 'open' });
      hero.pose({
        at: [0, y + (1 - up) * 0.42, up * 0 + (1 - up) * 1.0], turn: Math.PI, scale: 1.25, flat: down,
        left: [mix(2.6, 0.05, up), 0.4], right: [mix(2.6, 0.05, up), 0.4],
        squash: breathe + window01(t, CUE.vista + 0.4, CUE.vista + 0.8, 0.06, 0.3) * 0.18, look: Math.sin((t - 35) * 1.6) * 0.22 * ramp(t, 34.4, 35),
      });
      pool.position.set(0, -0.52, (1 - up) * 0.4);
      return;
    }
    const jolt = [41.0, 45.2, 47.62, 48.42, 49.3, 53.9, 56.7, 58, 59.7, 60.8, 61.9, 62.6].reduce((s, b) => s + (t > b ? Math.exp(-(t - b) * 9) : 0), 0);
    const weight = ramp(t, CUE.pile, CUE.buried);
    // Practising for the exam. It does not go well.
    const hop = [47.2, 48.0].reduce((s, b) => s + (t > b && t < b + 0.42 ? Math.sin(((t - b) / 0.42) * Math.PI) * 0.34 : 0), 0);
    const flap = hop > 0 ? 1.4 + Math.sin(t * 40) * 0.5 : 0;
    const count = window01(t, 50.6, 53.6, 0.3, 0.3);
    hero.wear({ eyes: t < 45.2 ? 'open' : t < 53.9 ? 'wide' : 'worried' });
    hero.pose({
      at: [0, -0.55 + hop, 0], turn: Math.PI + Math.sin(t * 0.7) * 0.05, scale: 1.25,
      squash: breathe + jolt * 0.09 + weight * 0.12, tilt: Math.sin(t * 1.3) * 0.05 + weight * Math.sin(t * 9) * 0.02,
      nod: weight * 0.16 - (t > 45.2 && t < 49.2 ? 0.12 : 0), look: count * Math.sin(t * 3.4) * 0.6,
      left: [count * 0.9 + weight * 1.5, 0.18 + flap], right: [count * (0.9 + Math.sin(t * 9) * 0.3) + weight * 1.5, 0.18 + flap], lean: weight * 0.1,
    });
    pool.position.set(0, -0.52, 0);
    pool.scale.setScalar(1 - hop * 0.6);
  };
  return { scene, update, hero };
}

