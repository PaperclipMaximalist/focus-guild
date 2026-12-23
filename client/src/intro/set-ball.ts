/** Inside the crystal ball: a room with no walls, one great crystal turning in it, and everything he has to do going round it. */

import * as THREE from 'three';
import { clamp, inOut, mix, outBack, ramp, rnd, smooth, TAU, window01 } from './ease';
import { Graph } from './graph';
import { MIDDLE, Orbit, RINGS, ringTurn } from './orbit';
import { setLamp, setMood, type Mood } from './light';
import { beam, lamp, light } from './materials';
import { crystalRoom, gem, metal, rays } from './metal';
import { gear } from './gears';
import { lake } from './lake';
import { clusters, crystalGeometry, many, motes, PINKS, place } from './parts';
import { Hero } from './people';
import { CUE } from './timeline';
import type { Tock } from './tock3d';
import { Kit, mirror } from './toon';

export const INSIDE: Mood = { sun: [0.5, 0.6, 0.62], sunCol: '#FFE3F0', shade: '#8C7AD8', sky: '#C78AFF', haze: '#5A2F9A', hazeK: 0.004 };
const C = new THREE.Color(), P = new THREE.Vector3();

/** A flat hoop with fine teeth round the outside. */
function hoop(R: number, wide: number, teeth: number): THREE.BufferGeometry {
  return gear(teeth, (R * 2) / teeth, 0.1, 0, R - wide);
}

export function buildBall(renderer: THREE.WebGLRenderer, dome: THREE.Mesh, tock: Tock, quality: 'high' | 'low') {
  const scene = new THREE.Scene();
  scene.add(dome);
  const water = lake(renderer, quality === 'high'), floorMat = water.material, sees = crystalRoom();
  scene.add(water.mesh);
  const geo = crystalGeometry();
  const spots = Array.from({ length: 12 }, (_, i): [number, number, number, number] => { const a = ((i + 0.5) / 12) * TAU; return [Math.sin(a) * 15.4, -0.2, Math.cos(a) * 15.4, 1.2 + rnd(i, 1) * 1.6]; });
  // Behind them more, and behind those more again, until it is only a glitter on the edge of things.
  for (let i = 0; i < 74; i += 1) { const a = rnd(i, 11) * TAU, r = 17 + rnd(i, 12) * 26; spots.push([Math.sin(a) * r, -0.6 - rnd(i, 13) * 1.4, Math.cos(a) * r, 0.7 + rnd(i, 14) * (r > 28 ? 4.2 : 2)]); }
  scene.add(clusters(geo, gem(0.95), spots));
  // Cut like a real stone: a girdle, two crowns of facets, and a long point either way.
  const cut = new THREE.LatheGeometry([[0.001, -0.62], [0.16, -0.36], [0.31, -0.1], [0.36, 0.16], [0.33, 0.4], [0.2, 0.72], [0.001, 1.02]].map(([x, y]) => new THREE.Vector2(x!, y!)), 9).toNonIndexed();
  const stone = gem(1.55), heart = many(cut, stone, 1);
  heart.setColorAt(0, C.set('#FFFFFF'));
  const shards = many(geo, gem(1.3), 110);
  for (let i = 0; i < 110; i += 1) shards.setColorAt(i, C.set(PINKS[i % PINKS.length]!));
  // An armillary: four brass hoops with teeth and engraved degrees, a line of light let into each, turning round the stone.
  const brass = metal({ round: true });
  const orbit = (['#79E4FF', '#FF6FB1', '#A68DFF', '#FFB27A'] as const).map((c, i) => {
    const R = RINGS[i]!, k = new Kit(), n = Math.round(R * 22), wide = 0.24 + (i % 2) * 0.07;
    k.add(hoop(R, wide, n), ['#C9CBDA', '#F0BC5C', '#D98C66', '#E2AC52'][i]!, 'metal');
    for (let j = 0; j < 72; j += 1) { const a = (j / 72) * TAU, big = j % 6 === 0; k.box(wide * (big ? 1.3 : 0.7), 0.026, 0.02, '#3A2240', 'plain', [Math.cos(a) * R, Math.sin(a) * R, 0.055], [0, 0, a]); if (big) for (const z of [-0.07, 0.07]) k.add(new THREE.SphereGeometry(0.06, 10, 8), '#F6D088', 'metal', [Math.cos(a) * (R - wide * 0.1), Math.sin(a) * (R - wide * 0.1), z], [0, 0, 0], [1, 1, 0.6], true); }
    const hold = new THREE.Group(), turn = new THREE.Group();
    turn.add(k.mesh(brass), new THREE.Mesh(new THREE.TorusGeometry(R - wide - 0.02, 0.028, 8, 140), light(c, 2.1)));
    hold.add(turn);
    scene.add(hold);
    return { hold, turn };
  });
  // The stand it hangs in: one tall hoop, and a rod of brass above and below.
  const stand = new Kit(), tall = RINGS[3] + 1.15;
  stand.add(hoop(tall, 0.3, 190), '#E2AC52', 'metal'); stand.add(new THREE.TorusGeometry(tall - 0.33, 0.05, 8, 140), '#F6D088', 'metal', [0, 0, 0], [0, 0, 0], [1, 1, 1], true);
  for (const y of [-1, 1]) { stand.add(new THREE.CylinderGeometry(0.09, 0.09, 2.2, 14), '#C9CBDA', 'metal', [0, y * (tall - 1.1), 0], [0, 0, 0], [1, 1, 1], true); stand.add(new THREE.SphereGeometry(0.3, 20, 14), '#F6D088', 'metal', [0, y * tall, 0], [0, 0, 0], [1, 1, 1], true); }
  for (let j = 0; j < 5; j += 1) stand.add(new THREE.TorusGeometry(1.5 - j * 0.24, 0.12, 8, 60), '#C98A44', 'metal', [0, -MIDDLE + 0.1 + j * 0.16, 0], [Math.PI / 2, 0, 0], [1, 1, 1], true);
  const frame = new THREE.Group();
  frame.add(stand.mesh(brass));
  frame.position.y = MIDDLE;
  const halo = rays('#FF7CC6', 9), fan = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), halo);
  scene.add(frame, fan);
  const beads = many(new THREE.OctahedronGeometry(0.24), light('#FFFFFF', 1.8), 24);
  const column = [0, 1].map((i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 26), beam('#FF6FB1', 0.4));
    m.rotation.y = (i * Math.PI) / 2;
    m.position.y = 13;
    scene.add(m);
    return m;
  });
  const dust = motes(quality === 'high' ? 130 : 70, [26, 15, 26], '#FFD0E8');
  const graph = new Graph(), quests = new Orbit();
  const hero = new Hero();
  scene.add(heart, shards, beads, dust.mesh, graph.group, quests.group, hero.root);

  const update = (t: number, cam: THREE.PerspectiveCamera) => {
    setMood(INSIDE, 0, sees);
    setLamp(0, [0, 5, 0], '#FF6FC0', 0.9);
    setLamp(1, [6, 11, 12], '#FFE2C0', 1.6);
    setLamp(2, [-10, 6, 8], '#8FB8FF', 1.0);
    scene.add(tock.root);
    const life = 0.5 + 0.5 * smooth(ramp(t, CUE.ball, CUE.graph));
    lamp.uMist.value.set('#3A2284');
    lamp.uMistK.value = 0.0045;
    lamp.uGlowPos.value.set(0, 6, 0);
    lamp.uGlowCol.value.set('#FF4FA8');
    lamp.uGlowPow.value = 0.9 * life;
    lamp.uDim.value = window01(t, CUE.labels - 0.3, CUE.graph + 0.2, 0.6, 0.6) * 0.25;
    floorMat.uniforms.uFill!.value = 0.334 * ramp(t, CUE.ball + 1, CUE.labels);
    const pulse = [CUE.ball + 0.4, CUE.graph + 0.2].reduce((r, b) => (t >= b && t < b + 1.1 ? (t - b) * 17 : r), -1);
    floorMat.uniforms.uPulse!.value = pulse;
    // It draws the day into itself just before the way out opens.
    const pull = inOut(ramp(t, CUE.engine - 1.3, CUE.engine));
    place(heart, 0, [0, 5.0 + Math.sin(t * 0.9) * 0.22, 0], [0, t * 0.4 + pull * 5, 0], [3.1 + pull, 3.7 + pull * 1.4, 3.1 + pull]);
    heart.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 110; i += 1) {
      const big = i < 26, a = i * 2.4 + t * (big ? 0.22 + rnd(i, 1) * 0.2 : 0.06 + rnd(i, 1) * 0.12), r = big ? 2.6 + rnd(i, 2) * 2.2 : 5 + rnd(i, 2) * 9, s = big ? 0.25 + rnd(i, 5) * 0.4 : 0.07 + rnd(i, 5) * 0.16;
      place(shards, i, [Math.sin(a) * r, 4.2 + rnd(i, 3) * 5 + Math.sin(t + i) * 0.3, Math.cos(a) * r], [t * 0.5 + i, t * 0.7, 0], [s, s * 1.5, s]);
    }
    shards.instanceMatrix.needsUpdate = true;
    orbit.forEach((m, i) => {
      const on = outBack(ramp(t, CUE.ball + 0.4 + i * 0.3, CUE.ball + 1.2 + i * 0.3));
      m.hold.rotation.copy(ringTurn(i, t));
      m.hold.position.y = MIDDLE;
      m.hold.scale.setScalar(Math.max(0.001, on));
      m.turn.rotation.z = t * (i % 2 ? -0.16 : 0.22);
    });
    for (let i = 0; i < 24; i += 1) {
      const o = orbit[i % 4]!, r = RINGS[i % 4]!, a = (i / 24) * TAU * 4 + t * (0.3 + (i % 4) * 0.08);
      P.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyEuler(o.hold.rotation).multiplyScalar(o.hold.scale.x);
      place(beads, i, [P.x, P.y + o.hold.position.y, P.z], [t + i, t, 0], [1, 1.5, 1]);
    }
    beads.instanceMatrix.needsUpdate = true;
    column.forEach((m) => { (m.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 0.1 + life * 0.22; });
    frame.rotation.y = Math.atan2(cam.position.x, cam.position.z) * (t < CUE.graph ? 1 : 0.6) + 0.12;
    mirror.uEnvPow.value = 2.4;
    frame.scale.setScalar(Math.max(0.001, outBack(ramp(t, CUE.ball + 0.2, CUE.ball + 1.3), 1.1)));
    stone.uniforms.uFire!.value = 0.75 + life * 0.35 + pull * 1.5 + Math.sin(t * 2.1) * 0.06;
    fan.position.set(0, 5.6, 0); fan.quaternion.copy(cam.quaternion); fan.position.addScaledVector(P.set(0, 0, -1).applyQuaternion(cam.quaternion), 3);
    halo.uniforms.uTurn!.value = t * 0.06; halo.uniforms.uPower!.value = 0.12 + 0.2 * life + pull * 0.6;
    dust.drift(t, [0, 0, 0]);
    graph.set(t);
    quests.set(t, cam, cam.aspect < 1);

    if (t < CUE.labels) {
      // He drifts down out of the light.
      const down = clamp((t - CUE.ball) / 1.7), y = mix(4.4, 0, inOut(down));
      hero.wear({ eyes: 'wide', pack: false });
      hero.pose({ at: cam.aspect < 1 ? [-1.9, y, 9] : [-6.4, y, 6.2], turn: 1.0 + down * 0.5 + Math.sin(t * 0.7) * 0.2, scale: 1.1, left: [0.4, 1.5 * (1 - down)], right: [0.4, 1.5 * (1 - down)], look: Math.sin(t * 0.9) * 0.4, nod: -0.25 });
    } else hero.hide();
    water.reflect(scene, cam);
  };
  return { scene, update, setQuest: (q: string) => quests.setQuest(q) };
}
