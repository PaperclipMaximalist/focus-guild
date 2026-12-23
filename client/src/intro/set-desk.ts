/** His own desk again, the same view as the first drawing, only now it is solid: night at the window, one lamp on, and the laptop open. */

import * as THREE from 'three';
import { inOut, mix, outBack, ramp, rnd, TAU, window01 } from './ease';
import { setLamp, setMood, shadowLight, type Mood } from './light';
import { lamp, light } from './materials';
import { many, place, Slimes } from './parts';
import { CLOAKS, Hero } from './people';
import { CUE } from './timeline';
import { Kit, toon } from './toon';

const NIGHT: Mood = { sun: [-0.62, 0.66, 0.5], sunCol: '#FFD9A0', shade: '#5A5F9E', sky: '#6C7BD0', haze: '#1A1E44', hazeK: 0 };

function nightView(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 560;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 560);
  g.addColorStop(0, '#0E1238'); g.addColorStop(0.7, '#2A2F6E'); g.addColorStop(1, '#4A3F86');
  x.fillStyle = g; x.fillRect(0, 0, 512, 560);
  x.fillStyle = '#F6EBC8'; x.beginPath(); x.arc(360, 130, 46, 0, TAU); x.fill();
  x.fillStyle = 'rgba(246,235,200,0.14)'; x.beginPath(); x.arc(360, 130, 84, 0, TAU); x.fill();
  for (let i = 0; i < 60; i += 1) { x.fillStyle = `rgba(230,235,255,${0.3 + rnd(i, 1) * 0.6})`; x.fillRect(rnd(i, 2) * 512, rnd(i, 3) * 330, 3, 3); }
  for (let i = 0; i < 12; i += 1) {
    const w = 40 + rnd(i, 4) * 50, h = 90 + rnd(i, 5) * 170, bx = i * 46 - 20;
    x.fillStyle = i % 2 ? '#141740' : '#1B1F4E'; x.fillRect(bx, 560 - h, w, h);
    for (let j = 0; j < 14; j += 1) if (rnd(i * 20 + j, 6) > 0.62) { x.fillStyle = '#FFCF5C'; x.fillRect(bx + 8 + (j % 3) * 15, 560 - h + 14 + Math.floor(j / 3) * 26, 7, 11); }
  }
  return new THREE.CanvasTexture(c);
}

/** The middle of the laptop's lid, for the camera to come out of. */
export const LID: readonly [number, number, number] = [0, 1.9, 0.62];

export function buildDesk(quality: 'high' | 'low') {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#141736');
  const paint = toon();
  const k = new Kit();
  k.box(26, 14, 0.4, '#3E4580', 'plaster', [0, 5, -3.4]);
  k.box(26, 0.3, 12, '#5A4038', 'wood', [0, -0.15, 1]);
  k.box(26, 0.7, 0.2, '#2C3163', 'wood', [0, 0.3, -3.15]);
  // The window: frame, sill, a cross of bars.
  const WX = 3.7, WY = 4.1;
  for (const s of [-1, 1]) { k.box(0.2, 3.5, 0.3, '#C9B48E', 'wood', [WX + s * 1.6, WY, -3.05]); k.box(3.4, 0.2, 0.3, '#C9B48E', 'wood', [WX, WY + s * 1.7, -3.05]); }
  k.box(0.1, 3.4, 0.16, '#C9B48E', 'wood', [WX, WY, -3.05]); k.box(3.2, 0.1, 0.16, '#C9B48E', 'wood', [WX, WY, -3.05]); k.box(3.9, 0.16, 0.6, '#C9B48E', 'wood', [WX, WY - 1.86, -2.9]);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i += 1) k.box(0.2, 4.1, 0.14, i % 2 ? '#7D3557' : '#943F66', 'cloth', [WX + s * (1.86 + i * 0.17), WY - 0.1, -2.92 + (i % 2) * 0.09]);
  // A shelf and a few things he likes.
  k.box(3.6, 0.14, 0.7, '#8A5B40', 'wood', [-3.9, 4.6, -2.9]);
  for (let i = 0; i < 9; i += 1) { const h = 0.7 + rnd(i, 1) * 0.5; k.box(0.2 + rnd(i, 2) * 0.12, h, 0.5, ['#B8433F', '#3F7F86', '#FFCF5C', '#6E4A8E', '#EADFC8'][i % 5]!, 'cloth', [-5.3 + i * 0.29, 4.67 + h / 2, -2.85], [0, 0, i === 8 ? -0.24 : 0]); }
  k.box(0.9, 0.66, 0.05, '#EADFC8', 'plain', [-1.9, 4.3, -3.15], [0, 0, 0.05]); k.box(0.7, 0.9, 0.05, '#FFCF5C', 'plain', [0.9, 4.9, -3.15], [0, 0, -0.04]); k.box(0.7, 0.5, 0.05, '#C9D2FF', 'plain', [-0.7, 4.9, -3.15], [0, 0, 0.03]);
  // The desk.
  k.box(8.8, 0.26, 2.9, '#A56C46', 'wood', [0, 1.3, 0.4]); k.box(8.6, 0.5, 0.12, '#8A5638', 'wood', [0, 0.95, 1.7]);
  for (const s of [-1, 1]) { k.box(0.3, 1.2, 0.3, '#8A5638', 'wood', [s * 4.1, 0.6, 1.5]); k.box(0.3, 1.2, 0.3, '#8A5638', 'wood', [s * 4.1, 0.6, -0.7]); }
  // Books, a mug, a pencil pot, the old list, screwed up.
  for (let i = 0; i < 3; i += 1) k.box(1.3 - i * 0.12, 0.24, 0.9, ['#3F7F86', '#B8433F', '#6E4A8E'][i]!, 'cloth', [-2.0 - i * 0.05, 1.56 + i * 0.25, 0.1], [0, 0.1 - i * 0.12, 0]);
  k.add(new THREE.CylinderGeometry(0.27, 0.24, 0.56, 20), '#FFCF5C', 'plain', [2.75, 1.71, 0.7], [0, 0, 0], [1, 1, 1], true); k.add(new THREE.TorusGeometry(0.17, 0.05, 8, 18), '#FFCF5C', 'plain', [3.06, 1.72, 0.7], [0, 0, 0], [1, 1, 1], true); k.add(new THREE.CylinderGeometry(0.235, 0.235, 0.02, 20), '#4A2A24', 'plain', [2.75, 1.97, 0.7]);
  for (const [x, z, s] of [[1.75, 1.1, 0.2], [-1.35, 1.25, 0.16]] as const) k.add(new THREE.IcosahedronGeometry(s, 1), '#EADFC8', 'plain', [x, 1.43 + s * 0.7, z]);
  // The lamp.
  k.add(new THREE.CylinderGeometry(0.45, 0.5, 0.12, 24), '#3B437E', 'metal', [-3.4, 1.49, 0.2], [0, 0, 0], [1, 1, 1], true);
  k.box(0.09, 1.7, 0.09, '#3B437E', 'metal', [-3.62, 2.3, 0.2], [0, 0, 0.26]); k.box(0.09, 1.5, 0.09, '#3B437E', 'metal', [-3.42, 3.6, 0.2], [0, 0, -0.62]);
  k.add(new THREE.ConeGeometry(0.62, 0.74, 24, 1, true), '#FFCF5C', 'metal', [-2.86, 4.12, 0.2], [0, 0, 0.42], [1, 1, 1], true);
  scene.add(k.mesh(toon({ side: THREE.DoubleSide })));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), light('#FFF0C0', 1.9));
  bulb.position.set(-2.78, 3.88, 0.2);
  const view = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.4), new THREE.MeshBasicMaterial({ map: nightView() }));
  view.position.set(WX, WY, -3.12);
  const rain = many(new THREE.PlaneGeometry(0.012, 0.3), light('#BFD0FF', 1.0), 60);
  scene.add(bulb, view, rain);
  // The laptop, its back to us.
  const lap = new Kit();
  lap.box(2.5, 0.1, 1.5, '#8D93B8', 'metal', [0, 1.48, -0.1]);
  scene.add(lap.mesh(paint));
  const lid = new THREE.Group();
  const lk = new Kit();
  lk.box(2.5, 1.5, 0.08, '#A6ACD0', 'metal', [0, 0.75, 0]);
  lk.box(2.3, 1.32, 0.02, '#11143A', 'plain', [0, 0.76, -0.05]);
  lid.add(lk.mesh(paint));
  const spark = new THREE.Mesh(new THREE.CircleGeometry(0.17, 6), light('#FFCF5C', 1.5));
  spark.position.set(0, 0.78, 0.05);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2), light('#C9D6FF', 1.5));
  glow.position.set(0, 0.76, -0.07);
  glow.rotation.y = Math.PI;
  lid.add(spark, glow);
  lid.position.set(0, 1.5, 0.66);
  lid.rotation.x = 0.16;
  scene.add(lid);
  shadowLight(scene, NIGHT, [0, 2, 0], 8, quality === 'high' ? 2048 : 1024);
  const hero = new Hero(CLOAKS.student);
  const slime = new Slimes(1);
  scene.add(hero.root, slime.group);

  const update = (t: number) => {
    setMood(NIGHT);
    const typing = t > CUE.screen - 1.6 && t < CUE.route + 0.4;
    setLamp(0, [-2.5, 3.4, 0.9], '#FFC46A', 1.0);
    setLamp(1, [0, 2.4, -0.3], '#9DB4FF', 0.9 + (t > CUE.title ? 0.5 : 0));
    lamp.uMistK.value = 0;
    for (let i = 0; i < 60; i += 1) { const q = (t * (0.9 + rnd(i, 1) * 0.5) + rnd(i, 2)) % 1; place(rain, i, [WX - 1.5 + rnd(i, 3) * 3, WY + 1.6 - q * 3.2, -3.0], [0, 0, 0.08], [1, 1, 1]); }
    rain.instanceMatrix.needsUpdate = true;
    // Face down on the keys; then up, blinking; then to work.
    const up = outBack(ramp(t, CUE.desk + 0.7, CUE.desk + 1.2), 1.4);
    const done = window01(t, CUE.route + 0.5, 999, 0.4, 1);
    hero.wear({ pack: false, eyes: up < 0.4 ? 'shut' : t < CUE.desk + 2.2 ? 'wide' : done > 0.5 ? 'happy' : 'set' });
    const look = window01(t, CUE.desk + 1.3, CUE.desk + 2.7, 0.3, 0.3) * Math.sin((t - CUE.desk) * 4.4) * 0.5;
    hero.pose({
      at: [0, 0.95 - (1 - up) * 0.28, -1.15], scale: 1.36, turn: 0, lean: (1 - up) * 0.75 + (typing ? 0.06 : 0), nod: (1 - up) * 0.35 + (typing ? 0.1 + Math.sin(t * 9) * 0.02 : 0) - done * 0.05, look,
      squash: Math.sin(t * 2.1) * 0.012, tilt: done * Math.sin(t * 1.4) * 0.05, left: [1.0 + (typing ? Math.sin(t * 17) * 0.09 : 0), 0.1], right: [1.0 + (typing ? Math.cos(t * 15) * 0.09 : 0), 0.1],
    });
    // Somebody came back with him.
    const peep = inOut(ramp(t, CUE.title + 1.6, CUE.title + 2.2));
    slime.group.visible = peep > 0;
    slime.set(() => ({ at: [2.75, mix(1.3, 1.97, peep), 0.7], size: 0.5, hop: 0, face: -0.3 + Math.sin(t * 1.3) * 0.2 }));
  };
  return { scene, update };
}
