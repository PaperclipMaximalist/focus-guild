/** Inside the Adventurers' Guild: one tall timber room, a counter, a wall of quests. */

import * as THREE from 'three';
import { rnd, TAU } from './ease';
import { Kit } from './toon';

type V3 = readonly [number, number, number];
const WOOD = '#8A5238', DARK = '#5E3630', PALE = '#C98F5E', GOLD = '#F2B84B', PANE = '#FFD79A';

export const HALL = { counter: [0, 0, -7.4] as V3, engine: [0, 0, -14.8] as V3, ball: [0, 1.18, -7.3] as V3, board: [-11.2, 0, -7] as V3, high: 17 };

function shelf(k: Kit, w: number, rows: number, seed: number) {
  k.box(w + 0.3, rows * 1.15 + 0.4, 0.2, DARK, 'wood', [0, (rows * 1.15) / 2, -0.35]);
  for (let r = 0; r <= rows; r += 1) k.box(w + 0.3, 0.12, 0.8, WOOD, 'wood', [0, r * 1.15, 0]);
  for (const s of [-1, 1]) k.box(0.16, rows * 1.15 + 0.3, 0.8, WOOD, 'wood', [s * (w / 2 + 0.1), (rows * 1.15) / 2, 0]);
  for (let r = 0; r < rows; r += 1) {
    let x = -w / 2 + 0.15;
    for (let i = 0; x < w / 2 - 0.2; i += 1) {
      const q = rnd(seed + r, i);
      if (q > 0.8) {
        const c = ['#FF7DB4', '#62D6E8', '#B79BFF', '#FFC45E'][Math.floor(rnd(seed, i + r) * 4)];
        k.add(new THREE.SphereGeometry(0.17, 14, 10), c, 'glow', [x + 0.16, r * 1.15 + 0.24, 0.05], [0, 0, 0], [1, 1, 1], true);
        k.post(0.05, 0.06, 0.22, 8, '#EADFD0', 'plain', [x + 0.16, r * 1.15 + 0.36, 0.05]);
        x += 0.42;
      } else {
        const t = 0.1 + q * 0.12, h = 0.6 + rnd(seed + 9, i + r * 7) * 0.32;
        k.box(t, h, 0.5, ['#B8433F', '#3F7F86', '#4C57A8', '#D9893F', '#6E4A8E', '#EADFC8'][Math.floor(rnd(seed + 4, i + r * 5) * 6)], 'cloth', [x + t / 2, r * 1.15 + h / 2 + 0.06, 0.05], [0, 0, q < 0.1 ? 0.16 : 0]);
        x += t + 0.02;
      }
    }
  }
}

function table(k: Kit, seed: number) {
  k.box(4.6, 0.16, 1.7, PALE, 'wood', [0, 1.0, 0]);
  for (const s of [-1, 1]) { k.box(0.24, 1.0, 1.3, WOOD, 'wood', [s * 1.7, 0.5, 0]); k.box(4.2, 0.12, 0.5, WOOD, 'wood', [0, 0.52, s * 1.35]); for (const e of [-1, 1]) k.box(0.16, 0.5, 0.4, DARK, 'wood', [e * 1.7, 0.25, s * 1.35]); }
  for (let i = 0; i < 4; i += 1) { const x = -1.6 + i * 1.05, z = (rnd(seed, i) - 0.5) * 0.9; if (rnd(seed, i + 4) > 0.4) { k.post(0.14, 0.12, 0.3, 12, '#C98A4A', 'wood', [x, 1.08, z]); k.post(0.13, 0.13, 0.05, 12, '#FFF6E0', 'plain', [x, 1.37, z]); } else { k.post(0.3, 0.24, 0.05, 16, '#EDE3EE', 'plain', [x, 1.08, z]); k.add(new THREE.SphereGeometry(0.17, 12, 8), ['#E0764A', '#8CC84B', '#D9893F'][i % 3], 'plain', [x, 1.2, z], [0, 0, 0], [1.1, 0.8, 1.1], true); } }
}

/** A round chandelier of crystals and candles, hanging at the origin. */
function chandelier(k: Kit, gems: Kit, r: number) {
  k.add(new THREE.TorusGeometry(r, 0.1, 8, 36), DARK, 'wood', [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 1], true);
  k.add(new THREE.TorusGeometry(r * 0.55, 0.06, 8, 30), GOLD, 'metal', [0, -0.35, 0], [Math.PI / 2, 0, 0], [1, 1, 1], true);
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r;
    k.post(0.07, 0.07, 0.3, 8, '#FFF3DC', 'plain', [x, 0.08, z]);
    k.add(new THREE.SphereGeometry(0.1, 10, 8), '#FFE3A0', 'glow', [x, 0.5, z], [0, 0, 0], [0.8, 1.5, 0.8], true);
    if (i % 2 === 0) gems.add(new THREE.OctahedronGeometry(0.2), '#FFFFFF', 'glow', [x * 0.55, -0.75, z * 0.55], [0, a, 0], [0.8, 1.7, 0.8]);
  }
  gems.add(new THREE.OctahedronGeometry(0.42), '#FFFFFF', 'glow', [0, -1.0, 0], [0, 0.4, 0], [0.8, 1.6, 0.8]);
  for (let i = 0; i < 4; i += 1) { const a = (i / 4) * TAU; k.add(new THREE.CylinderGeometry(0.02, 0.02, 3.2, 5), DARK, 'plain', [Math.sin(a) * r * 0.5, 1.45, Math.cos(a) * r * 0.5], [Math.cos(a) * -0.42, 0, Math.sin(a) * 0.42]); }
  k.box(0.05, 6, 0.05, DARK, 'plain', [0, 5.6, 0]);
}

/** One paper on the board, `n` picks its look. */
export function noticeCloth(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 768;
  const x = c.getContext('2d')!;
  x.fillStyle = '#B07A4E'; x.fillRect(0, 0, 1024, 768);
  for (let i = 0; i < 2600; i += 1) { x.fillStyle = rnd(i, 1) > 0.5 ? 'rgba(80,40,20,.16)' : 'rgba(255,220,160,.14)'; x.fillRect(rnd(i, 2) * 1024, rnd(i, 3) * 768, 3 + rnd(i, 4) * 5, 3); }
  const papers = ['Slime count', 'Lost: one wand', 'Moon cheese run', 'Escort a cloud', 'Overdue books', 'Feed the owls', 'Find the map', 'Mop the moat', 'Sort the runes', 'Fix the bridge', 'Dragon: cake?', 'Renew licence', 'Wake the well', 'Paint the gate', 'Water mandrake', 'Read chapter 9', 'Herd the fog', 'Buy socks'];
  papers.forEach((name, i) => {
    const w = 150, h = 176 + rnd(i, 5) * 26, px = 90 + (i % 6) * 168 + (rnd(i, 6) - 0.5) * 26, py = 132 + Math.floor(i / 6) * 246 + (rnd(i, 7) - 0.5) * 30;
    x.save(); x.translate(px, py); x.rotate((rnd(i, 8) - 0.5) * 0.2);
    x.fillStyle = 'rgba(50,20,20,.32)'; x.fillRect(-w / 2 + 7, -h / 2 + 9, w, h);
    x.fillStyle = ['#FFF4DC', '#FBE8C6', '#F1E6FA'][i % 3]; x.fillRect(-w / 2, -h / 2, w, h);
    x.fillStyle = ['#C22F74', '#3B2C86', '#1F7F80'][i % 3]; x.fillRect(-w / 2, -h / 2, w, 34);
    x.fillStyle = '#4A2A34'; x.font = '600 20px "Patrick Hand", sans-serif'; x.textAlign = 'center'; x.fillText(name, 0, -h / 2 + 62, w - 14);
    x.fillStyle = 'rgba(74,42,52,.4)'; for (let j = 0; j < 3; j += 1) x.fillRect(-w / 2 + 18, -h / 2 + 82 + j * 18, (w - 36) * (0.6 + rnd(i, j) * 0.4), 5);
    x.fillStyle = '#E0A23C'; for (let j = 0; j < 1 + Math.floor(rnd(i, 9) * 5); j += 1) { x.beginPath(); for (let q = 0; q < 10; q += 1) { const r = q % 2 ? 4 : 10, a = (q / 10) * TAU - TAU / 4; x.lineTo(-44 + j * 22 + Math.cos(a) * r, h / 2 - 22 + Math.sin(a) * r); } x.fill(); }
    x.fillStyle = '#E8467F'; x.beginPath(); x.arc(0, -h / 2 + 8, 8, 0, TAU); x.fill();
    x.restore();
  });
  return new THREE.CanvasTexture(c);
}

export function buildHall(material: THREE.Material, crystal: THREE.Material): THREE.Group {
  const g = new THREE.Group(), shell = new Kit(), k = new Kit(shell), gems = new Kit(shell);
  const W = 13, Z0 = 9, Z1 = -16.5, LEN = Z0 - Z1, mid = (Z0 + Z1) / 2, H = HALL.high;
  // Floor: boards, with a long carpet to the ring.
  for (let i = 0; i < 26; i += 1) k.box(0.98, 0.3, LEN, i % 3 === 0 ? '#B9805A' : i % 3 === 1 ? '#C48B62' : '#AE7852', 'wood', [-12.5 + i, -0.15, mid]);
  k.box(4.4, 0.06, LEN - 6, '#C2386E', 'cloth', [0, 0.02, mid + 1]);
  for (const s of [-1, 1]) k.box(0.22, 0.07, LEN - 6, GOLD, 'cloth', [s * 1.95, 0.025, mid + 1]);
  // Walls: stone to the shoulder, plaster and timber above.
  for (const s of [-1, 1]) {
    shell.box(0.8, 4.4, LEN, '#C4AFA8', 'stone', [s * (W + 0.4), 2.2, mid]);
    shell.box(0.6, H - 4.4, LEN, '#FBE6C8', 'plaster', [s * (W + 0.4), 4.4 + (H - 4.4) / 2, mid]);
    k.box(0.5, 0.4, LEN, WOOD, 'wood', [s * (W - 0.05), 4.5, mid]);
    // The gallery, its rail, and what holds it up.
    shell.box(3.2, 0.3, LEN, PALE, 'wood', [s * (W - 1.6), 6.4, mid]);
    k.box(0.3, 0.5, LEN, WOOD, 'wood', [s * (W - 3.2), 6.35, mid]);
    k.box(0.16, 0.14, LEN, WOOD, 'wood', [s * (W - 3.2), 7.6, mid]);
    for (let z = Z0 - 0.5; z > Z1; z -= 0.75) k.box(0.1, 1.1, 0.1, WOOD, 'wood', [s * (W - 3.2), 7.05, z]);
    for (let i = 0; i < 5; i += 1) {
      const z = Z0 - 1.4 - i * 6.2;
      k.box(0.6, H + 1, 0.6, WOOD, 'wood', [s * (W - 3.2), H / 2, z]);
      k.box(0.95, 0.7, 0.95, '#B9A6A8', 'stone', [s * (W - 3.2), 0.35, z]);
      // Arched braces that meet over the middle.
      for (let j = 0; j < 8; j += 1) { const a0 = (j / 8) * (Math.PI / 2), a1 = ((j + 1) / 8) * (Math.PI / 2), r = W - 3.2; const x0 = Math.cos(a0) * r, y0 = H - 4 + Math.sin(a0) * 7, x1 = Math.cos(a1) * r, y1 = H - 4 + Math.sin(a1) * 7; k.box(Math.hypot(x1 - x0, y1 - y0) + 0.12, 0.5, 0.44, WOOD, 'wood', [(s * (x0 + x1)) / 2, (y0 + y1) / 2, z], [0, 0, Math.atan2(y1 - y0, s * (x1 - x0))]); }
      if (i < 4) {
        const wz = z - 3.1;
        for (const y of [10.4]) { k.box(0.3, 4, 2.4, DARK, 'wood', [s * (W + 0.1), y, wz]); k.box(0.36, 3.6, 2.0, PANE, 'glow', [s * (W + 0.06), y, wz]); k.box(0.44, 3.6, 0.12, DARK, 'wood', [s * (W + 0.04), y, wz]); for (const d of [-0.9, 0.5]) k.box(0.44, 0.12, 2.0, DARK, 'wood', [s * (W + 0.04), y + d, wz]); }
        if (!(s < 0 && i > 0 && i < 3)) shell.at([s * (W - 0.5), 0.25, wz], (-s * Math.PI) / 2, () => shelf(k, 4.4, 3, i * 5 + s));
      }
    }
    // The roof, sloping up to the ridge.
    shell.box(14.6, 0.4, LEN, '#9A6448', 'wood', [s * 6.6, H + 3.4, mid], [0, 0, -s * 0.5]);
  }
  for (let i = 0; i < 12; i += 1) for (const s of [-1, 1]) shell.box(14.6, 0.36, 0.3, DARK, 'wood', [s * 6.5, H + 3.1, Z0 - 1.4 - i * 3.1], [0, 0, -s * 0.5]);
  // The end wall, with the round window over the ring.
  shell.box(W * 2 + 1.6, H + 8, 0.8, '#FBE6C8', 'plaster', [0, (H + 8) / 2, Z1]);
  shell.box(W * 2, 3, 1.0, '#C4AFA8', 'stone', [0, 1.5, Z1]);
  // The counter.
  shell.at(HALL.counter, 0, () => {
    k.box(8.4, 1.05, 1.3, WOOD, 'wood', [0, 0.52, 0]);
    k.box(8.9, 0.16, 1.7, PALE, 'wood', [0, 1.1, 0]);
    k.box(8.6, 0.2, 1.4, DARK, 'wood', [0, 0.1, 0.04]);
    for (let i = 0; i < 6; i += 1) { k.box(1.1, 0.62, 0.08, PALE, 'wood', [-3.45 + i * 1.38, 0.58, 0.67]); k.box(0.84, 0.38, 0.06, WOOD, 'wood', [-3.45 + i * 1.38, 0.58, 0.72]); }
    // Bell, ledger, ink, a stack of papers.
    k.add(new THREE.SphereGeometry(0.17, 18, 10, 0, TAU, 0, Math.PI / 2), GOLD, 'metal', [1.7, 1.24, 0.35], [0, 0, 0], [1, 1, 1], true); k.post(0.2, 0.22, 0.07, 16, DARK, 'wood', [1.7, 1.18, 0.35]); k.post(0.03, 0.03, 0.08, 8, GOLD, 'metal', [1.7, 1.4, 0.35]);
    k.box(0.95, 0.08, 0.66, '#6E3A5E', 'cloth', [-1.6, 1.22, 0.1], [0, 0.2, 0]); for (const s of [-1, 1]) k.box(0.44, 0.07, 0.6, '#FFF4DC', 'plain', [-1.6 + s * 0.22, 1.28, 0.1 - s * 0.045], [0, 0.2, s * 0.08]);
    for (let i = 0; i < 9; i += 1) k.box(0.5, 0.03, 0.64, i % 2 ? '#FFF4DC' : '#F4E4C8', 'plain', [3.2, 1.2 + i * 0.032, 0], [0, (rnd(i, 3) - 0.5) * 0.4, 0]);
    k.post(0.1, 0.13, 0.18, 10, '#2C2A78', 'plain', [-0.7, 1.18, -0.2]); k.box(0.03, 0.62, 0.1, '#FFFFFF', 'plain', [-0.66, 1.6, -0.2], [0, 0, -0.3]);
    gems.add(new THREE.OctahedronGeometry(0.17), '#FFFFFF', 'glow', [3.95, 1.5, 0.2], [0, 0, 0], [0.8, 1.5, 0.8]); k.post(0.12, 0.17, 0.14, 8, GOLD, 'metal', [3.95, 1.18, 0.2]);
  });
  // The quest board's frame on the left wall.
  shell.at(HALL.board, Math.PI / 2, () => { k.box(9.0, 0.36, 0.4, WOOD, 'wood', [0, 5.45, -1.2]); k.box(9.0, 0.36, 0.4, WOOD, 'wood', [0, 0.95, -1.2]); for (const s of [-1, 1]) k.box(0.36, 5.2, 0.44, WOOD, 'wood', [s * 4.4, 2.9, -1.2]); });

  shell.at([7.2, 0, 1.6], 0.12, () => table(k, 1)); shell.at([-7.0, 0, 3.4], -0.1, () => table(k, 2)); shell.at([7.0, 0, -4.4], -0.06, () => table(k, 3)); 
  for (const x of [-6.4, 6.4]) shell.at([x, 9.0, -1.0], x, () => chandelier(k, gems, 1.9));

  const cut = gems.mesh(crystal);
  cut.castShadow = false;
  const walls = shell.mesh(material);
  walls.castShadow = false;
  g.add(k.mesh(material), walls, cut);
  return g;
}

