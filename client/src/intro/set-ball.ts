/** Inside the crystal ball: a room with no walls, one great crystal turning in it, and everything he has to do going round it. */

import * as THREE from 'three';
import { clamp, inOut, mix, outBack, ramp, rnd, smooth, TAU, window01 } from './ease';
import { Graph } from './graph';
import { MIDDLE, Orbit, RINGS, ringTurn } from './orbit';
import { setLamp, setMood, type Mood } from './light';
import { beam, crystalMaterial, floorMaterial, lamp, light } from './materials';
import { clusters, crystalGeometry, many, motes, PINKS, place } from './parts';
import { Hero } from './people';
import { CUE } from './timeline';
import type { Tock } from './tock3d';

export const INSIDE: Mood = { sun: [0.5, 0.6, 0.62], sunCol: '#FFE3F0', shade: '#8C7AD8', sky: '#C78AFF', haze: '#5A2F9A', hazeK: 0.004 };
const C = new THREE.Color(), P = new THREE.Vector3();

export function buildBall(dome: THREE.Mesh, tock: Tock, quality: 'high' | 'low') {
  const scene = new THREE.Scene();
  scene.add(dome);
  const floorMat = floorMaterial();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 72), floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const geo = crystalGeometry();
  const spots = Array.from({ length: 12 }, (_, i): [number, number, number, number] => { const a = ((i + 0.5) / 12) * TAU; return [Math.sin(a) * 15.4, -0.2, Math.cos(a) * 15.4, 1.2 + rnd(i, 1) * 1.6]; });
  // Behind them more, and behind those more again, until it is only a glitter on the edge of things.
  for (let i = 0; i < 74; i += 1) { const a = rnd(i, 11) * TAU, r = 17 + rnd(i, 12) * 26; spots.push([Math.sin(a) * r, -0.6 - rnd(i, 13) * 1.4, Math.cos(a) * r, 0.7 + rnd(i, 14) * (r > 28 ? 4.2 : 2)]); }
  scene.add(clusters(geo, crystalMaterial(1.05), spots));
  const heart = many(geo, crystalMaterial(1.2), 1);
  const shards = many(geo, crystalMaterial(1.35), 110);
  for (let i = 0; i < 110; i += 1) shards.setColorAt(i, C.set(PINKS[i % PINKS.length]!));
  const orbit = ['#79E4FF', '#FF6FB1', '#A68DFF', '#FFB27A'].map((c, i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(RINGS[i]!, 0.045 + (i === 1 ? 0.03 : 0), 6, 110), light(c, 1.9));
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
  const dust = motes(quality === 'high' ? 130 : 70, [26, 15, 26], '#FFD0E8');
  const graph = new Graph(), quests = new Orbit();
  const hero = new Hero();
  scene.add(heart, shards, beads, dust.mesh, graph.group, quests.group, hero.root);

  const update = (t: number, cam: THREE.PerspectiveCamera) => {
    setMood(INSIDE);
    setLamp(0, [0, 5, 0], '#FF6FC0', 0.9);
    scene.add(tock.root);
    const life = 0.5 + 0.5 * smooth(ramp(t, CUE.ball, CUE.graph));
    lamp.uMist.value.set('#3A2284');
    lamp.uMistK.value = 0.009;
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
      m.rotation.copy(ringTurn(i, t));
      m.position.y = MIDDLE;
      m.scale.setScalar(Math.max(0.001, on));
    });
    for (let i = 0; i < 24; i += 1) {
      const o = orbit[i % 4]!, r = RINGS[i % 4]!, a = (i / 24) * TAU * 4 + t * (0.3 + (i % 4) * 0.08);
      P.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyEuler(o.rotation).multiplyScalar(o.scale.x);
      place(beads, i, [P.x, P.y + o.position.y, P.z], [t + i, t, 0], [1, 1.5, 1]);
    }
    beads.instanceMatrix.needsUpdate = true;
    column.forEach((m) => { (m.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 0.14 + life * 0.4; });
    dust.drift(t, [0, 0, 0]);
    graph.set(t);
    quests.set(t, cam, cam.aspect < 1);

    if (t < CUE.labels) {
      // He drifts down out of the light.
      const down = clamp((t - CUE.ball) / 1.7), y = mix(4.4, 0, inOut(down));
      hero.wear({ eyes: 'wide', pack: false });
      hero.pose({ at: cam.aspect < 1 ? [-1.9, y, 9] : [-6.4, y, 6.2], turn: 1.0 + down * 0.5 + Math.sin(t * 0.7) * 0.2, scale: 1.1, left: [0.4, 1.5 * (1 - down)], right: [0.4, 1.5 * (1 - down)], look: Math.sin(t * 0.9) * 0.4, nod: -0.25 });
    } else hero.hide();
  };
  return { scene, update, setQuest: (q: string) => quests.setQuest(q) };
}
