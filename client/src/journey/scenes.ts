/**
 * The postcards' pictures: sixteen places on the line, drawn as railway
 * travel posters (a big sky, a few layers of land, one landmark, strong
 * light). Every one hides the same small train somewhere.
 *
 * Plain functions that return SVG markup from fixed numbers: no assets to
 * load, sharp at any size, and the same card every time. Nothing a member
 * typed ever reaches this file.
 */

export const CARD_W = 600;
export const CARD_H = 400;

type Draw = (p: string) => string;

// ─── Pieces ──────────────────────────────────────────────────────────────────

/** A small repeatable random source, so a scene never changes between renders. */
function seeded(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}
const f = (n: number) => n.toFixed(1);

/** A top-to-bottom gradient: `stops` are [offset 0..1, colour, opacity?]. */
function grad(id: string, stops: Array<[number, string, number?]>, horizontal = false): string {
  return (
    `<linearGradient id="${id}" x1="0" y1="0" x2="${horizontal ? 1 : 0}" y2="${horizontal ? 0 : 1}">` +
    stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('') +
    '</linearGradient>'
  );
}
/** Light falling off from a point. */
function halo(id: string, color: string, strength = 0.9): string {
  return `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${strength}"/><stop offset="0.35" stop-color="${color}" stop-opacity="${strength * 0.38}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
}
const defs = (...d: string[]) => `<defs>${d.join('')}</defs>`;
const sky = (id: string) => `<rect width="${CARD_W}" height="${CARD_H}" fill="url(#${id})"/>`;
const rect = (x: number, y: number, w: number, h: number, fill: string, extra = '') =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}" ${extra}/>`;
const circle = (x: number, y: number, r: number, fill: string, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}" ${extra}/>`;
const path = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d: string, stroke: string, w: number, extra = '') =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

function stars(seed: number, n: number, maxY: number, color = '#fff'): string {
  const r = seeded(seed);
  let out = '';
  for (let i = 0; i < n; i += 1) {
    const y = r() * r() * maxY;
    out += circle(r() * CARD_W, y, 0.4 + r() * 1.1, color, `opacity="${f(0.35 + r() * 0.65)}"`);
  }
  return out;
}

/** Rolling land from the left edge to the right, filled to the bottom. `rough` adds smaller bumps. */
function ridge(seed: number, y: number, amp: number, fill: string, rough = 0.3, wave = 1): string {
  const r = seeded(seed);
  const [a, b, c] = [r() * 6.28, r() * 6.28, r() * 6.28];
  let d = `M0 ${CARD_H}`;
  for (let x = 0; x <= CARD_W; x += 10) {
    const t = (x / CARD_W) * 6.28 * wave;
    const h = Math.sin(t + a) * 0.6 + Math.sin(t * 2.3 + b) * 0.4 + (Math.sin(t * 7.1 + c) + r() - 0.5) * rough * 0.4;
    d += `L${x} ${f(y - h * amp)}`;
  }
  return path(`${d}L${CARD_W} ${CARD_H}Z`, fill);
}

/** Straight-edged mountains, with the lit side drawn over them. */
function peaks(seed: number, y: number, n: number, height: number, fill: string, lit: string, fromRight = false): string {
  const r = seeded(seed);
  let dark = '';
  let light = '';
  const step = CARD_W / (n - 1);
  for (let i = 0; i < n; i += 1) {
    const x = i * step + (r() - 0.5) * step * 0.6;
    const h = height * (0.55 + r() * 0.45);
    const w = step * (0.9 + r() * 0.5);
    dark += `M${f(x - w)} ${y}L${f(x)} ${f(y - h)}L${f(x + w)} ${y}Z`;
    const s = fromRight ? 1 : -1;
    light += `M${f(x)} ${f(y - h)}L${f(x + s * w)} ${y}L${f(x + s * w * 0.35)} ${y}L${f(x + s * w * 0.16)} ${f(y - h * 0.45)}L${f(x + s * w * 0.2)} ${f(y - h * 0.62)}Z`;
  }
  return path(dark, fill) + path(light, lit) + rect(0, y - 0.5, CARD_W, CARD_H - y + 1, fill);
}

function pine(x: number, y: number, h: number): string {
  const w = h * 0.24;
  return (
    `M${f(x)} ${f(y - h)}L${f(x + w * 0.55)} ${f(y - h * 0.62)}L${f(x + w * 0.3)} ${f(y - h * 0.62)}L${f(x + w * 0.8)} ${f(y - h * 0.34)}L${f(x + w * 0.45)} ${f(y - h * 0.34)}L${f(x + w)} ${f(y)}` +
    `L${f(x - w)} ${f(y)}L${f(x - w * 0.45)} ${f(y - h * 0.34)}L${f(x - w * 0.8)} ${f(y - h * 0.34)}L${f(x - w * 0.3)} ${f(y - h * 0.62)}L${f(x - w * 0.55)} ${f(y - h * 0.62)}Z`
  );
}
function pines(seed: number, n: number, y: number, h: number, fill: string, x0 = 0, x1 = CARD_W): string {
  const r = seeded(seed);
  let d = '';
  for (let i = 0; i < n; i += 1) d += pine(x0 + r() * (x1 - x0), y + r() * h * 0.25, h * (0.6 + r() * 0.5));
  return path(d, fill);
}

/** The light a bright thing lays on water: short bars that spread as they come nearer. */
function glitter(seed: number, x: number, y0: number, y1: number, w: number, color: string, opacity = 0.8): string {
  const r = seeded(seed);
  let out = '';
  for (let y = y0; y < y1; y += 5) {
    const t = (y - y0) / (y1 - y0);
    const half = w * (0.35 + t) * (0.45 + r() * 0.6);
    out += rect(x - half + (r() - 0.5) * w * 0.7, y, half * 2, 1.6 + t * 1.6, color, `rx="1.2" opacity="${f(opacity * (1 - t * 0.55) * (0.5 + r() * 0.5))}"`);
  }
  return out;
}

/** The train: an engine and three cars with lit windows, its front to the right. */
function train(x: number, y: number, s: number, body = '#141a30', lit = '#ffd98a', left = false): string {
  let out = '';
  for (let i = 0; i < 3; i += 1) {
    const cx = -i * 31 - 31;
    out += `<rect x="${cx}" y="-12" width="29" height="12" rx="2" fill="${body}"/>`;
    for (let w = 0; w < 4; w += 1) out += `<rect x="${cx + 3 + w * 6.3}" y="-9.4" width="4.2" height="4.6" rx="0.8" fill="${lit}"/>`;
  }
  out += `<path d="M0 0V-12H14Q26 -12 30 -3V0Z" fill="${body}"/><path d="M14 -9.6Q21 -9.4 24 -5H14Z" fill="${lit}"/><rect x="4" y="-9.4" width="6" height="4.6" rx="0.8" fill="${lit}"/>`;
  return `<g transform="translate(${x} ${y}) scale(${left ? -s : s} ${s})">${out}</g>`;
}

const glowAt = (id: string, x: number, y: number, r: number) => circle(x, y, r, `url(#${id})`);
function mist(id: string, y: number, h: number): string {
  return rect(0, y, CARD_W, h, `url(#${id})`);
}
const mistDef = (id: string, c: string, a: number) => grad(id, [[0, c, 0], [0.5, c, a], [1, c, 0]]);

// ─── The sixteen places ──────────────────────────────────────────────────────

/** 1. A marsh at blue dusk; lamps on stilts, and their light in the water. */
const lanternfen: Draw = (p) => {
  const lamps: Array<[number, number, number]> = [[96, 262, 0.7], [176, 246, 0.5], [286, 276, 0.9], [402, 252, 0.6], [470, 292, 1.15], [545, 258, 0.7], [232, 330, 1.6]];
  return (
    defs(
      grad(`${p}s`, [[0, '#141c4a'], [0.4, '#3a3f86'], [0.62, '#c9718f'], [0.7, '#ffb584']]),
      grad(`${p}w`, [[0, '#e08d86'], [0.12, '#7a5590'], [0.5, '#2a2c66'], [1, '#0d1130']]),
      halo(`${p}h`, '#ffc766'), mistDef(`${p}m`, '#ffc9a8', 0.4),
    ) +
    sky(`${p}s`) + stars(3, 60, 160) + path('M474 54A25 25 0 1 0 490 92A21 21 0 0 1 474 54Z', '#fff0d8') +
    ridge(5, 262, 14, '#6a4a86', 0.2) + ridge(9, 268, 9, '#43346f', 0.6) +
    rect(0, 270, 600, 130, `url(#${p}w)`) + mist(`${p}m`, 242, 50) +
    line('M0 263H600', '#231f4d', 3) + Array.from({ length: 31 }, (_, i) => rect(i * 20, 263, 2, 9, '#231f4d')).join('') +
    train(352, 262, 0.72, '#1b1840') +
    lamps.map(([x, y, s], i) =>
      glitter(20 + i, x, y + 42 * s, Math.min(398, y + 42 * s + 74 * s), 9 * s, '#ffc766', 0.75) +
      line(`M${x} ${y - 34 * s}V${y + 40 * s}`, '#120f30', 3 * s) + line(`M${x - 7 * s} ${y + 42 * s}L${x} ${y + 16 * s}L${x + 7 * s} ${y + 42 * s}`, '#120f30', 2 * s) +
      glowAt(`${p}h`, x, y - 42 * s, 52 * s) + path(`M${x - 7 * s} ${y - 34 * s}L${x - 9 * s} ${y - 50 * s}L${x} ${y - 59 * s}L${x + 9 * s} ${y - 50 * s}L${x + 7 * s} ${y - 34 * s}Z`, '#120f30') +
      rect(x - 5.4 * s, y - 49 * s, 10.8 * s, 13 * s, '#ffe2a0', 'rx="1"'),
    ).join('') +
    reeds(7, 46, 400, 74, '#0a0c26')
  );
};
function reeds(seed: number, n: number, y: number, h: number, color: string): string {
  const r = seeded(seed);
  let d = '';
  let heads = '';
  for (let i = 0; i < n; i += 1) {
    const edge = r() < 0.5 ? r() * 0.34 : 1 - r() * 0.34;
    const x = edge * CARD_W;
    const tall = h * (0.4 + r() * 0.7);
    const lean = (r() - 0.5) * 22;
    d += `M${f(x)} ${y}Q${f(x)} ${f(y - tall * 0.6)} ${f(x + lean)} ${f(y - tall)}`;
    if (r() < 0.4) heads += `<ellipse cx="${f(x + lean)}" cy="${f(y - tall + 5)}" rx="2.4" ry="8" fill="${color}" transform="rotate(${f(lean)} ${f(x + lean)} ${f(y - tall)})"/>`;
  }
  return line(d, color, 1.8) + heads;
}

/** 2. A pale lighthouse and a long pier over a green sea at sunrise. */
const saltglass: Draw = (p) =>
  defs(
    grad(`${p}s`, [[0, '#2f7f95'], [0.38, '#8fd0c2'], [0.6, '#ffe9b8'], [0.66, '#ffd08a']]),
    grad(`${p}w`, [[0, '#ffe2a6'], [0.08, '#8ccdbb'], [0.45, '#2c8791'], [1, '#0c3a52']]),
    halo(`${p}h`, '#fff6d8'), grad(`${p}b`, [[0, '#fffbe6', 0], [1, '#fffbe6', 0.85]], true), grad(`${p}t`, [[0, '#fff7e4'], [0.6, '#f3d9c0'], [1, '#c99c93']], true),
  ) +
  sky(`${p}s`) + glowAt(`${p}h`, 210, 258, 190) + circle(210, 252, 34, '#fffdf0') +
  cloud(420, 90, 1.2, '#ffffff', 0.7) + cloud(90, 120, 0.8, '#ffffff', 0.55) + cloud(540, 150, 0.7, '#ffffff', 0.5) +
  rect(0, 262, 600, 138, `url(#${p}w)`) + glitter(4, 210, 266, 396, 44, '#fff8dc', 0.95) +
  path('M392 268Q420 236 470 232T600 214V290H392Z', '#2b5d66') + path('M392 268Q440 250 600 246V300H380Z', '#1c4654') +
  path('M478 236L486 106H510L518 236Z', `url(#${p}t)`) + path('M483 164L484.6 138H511.4L513 164Z', '#d8574f') + path('M480 214L481.6 188H514.4L516 214Z', '#d8574f') +
  rect(480, 100, 36, 6, '#1c3c4a') + rect(487, 80, 22, 20, '#fff3bf') + rect(496.5, 80, 3, 20, '#1c3c4a') + path('M483 81L498 64L513 81Z', '#1c3c4a') +
  `<path d="M487 90L230 34V128Z" fill="url(#${p}b)"/>` +
  Array.from({ length: 13 }, (_, i) => rect(20 + i * 30, 292 - i * 1.9, 4, 44 - i * 2, '#123645')).join('') + path('M0 288L398 262V268L0 298Z', '#123645') +
  train(262, 271, 0.8, '#0f2c3b', '#ffe7a6') +
  birds(330, 150, '#1c4654') + path('M0 372Q90 352 190 376T420 384T600 368V400H0Z', '#082a40', 'opacity="0.75"');
function cloud(x: number, y: number, s: number, c: string, o: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}" opacity="${o}"><rect x="-60" y="-6" width="120" height="12" rx="6"/><rect x="-34" y="-16" width="74" height="14" rx="7"/><rect x="-90" y="4" width="88" height="8" rx="4"/><rect x="6" y="5" width="92" height="7" rx="3.5"/></g>`;
}
function birds(x: number, y: number, c: string): string {
  return line([[0, 0], [26, -14], [48, 4], [70, -20]].map(([a, b]) => `M${x + a!} ${y + b!}q5 -6 9 0q4 -6 9 0`).join(''), c, 1.8);
}

/** 3. Radio dishes on green hills, all turned to the same star. */
const listeningHills: Draw = (p) =>
  defs(
    grad(`${p}s`, [[0, '#0b1f3f'], [0.45, '#1f5a74'], [0.72, '#8cc7a0'], [0.8, '#f2e6a4']]),
    halo(`${p}h`, '#eafff0'), grad(`${p}g`, [[0, '#3f8a63'], [1, '#143c3a']]), grad(`${p}f`, [[0, '#1d5a4a'], [1, '#08201f']]), grad(`${p}d`, [[0, '#f4fbf0'], [1, '#86b3a6']], true),
  ) +
  sky(`${p}s`) + stars(12, 90, 230) + glowAt(`${p}h`, 470, 74, 74) + star4(470, 74, 17, '#ffffff') +
  [30, 52, 74].map((r, i) => `<path d="M${470 - r} ${74 + r * 0.9}A${r * 1.35} ${r * 1.35} 0 0 0 ${470 - r * 0.1} ${74 + r * 1.34}" fill="none" stroke="#eafff0" stroke-width="1.4" opacity="${0.5 - i * 0.14}"/>`).join('') +
  ridge(31, 292, 26, '#2f7a72', 0.15) + dish(388, 272, 0.55, p) + dish(300, 268, 0.42, p) + dish(520, 282, 0.5, p) +
  ridge(44, 326, 24, `url(#${p}g)`, 0.12, 0.8) + train(436, 318, 0.6, '#0b2a2c', '#fff0ac') + line('M300 319H470', '#0b2a2c', 1.6) +
  dish(142, 316, 1.55, p) + ridge(58, 372, 16, `url(#${p}f)`, 0.2) + pines(6, 9, 378, 42, '#061a1b', 330, 600) + sheep(236, 366) + sheep(262, 370) + sheep(216, 374);
function star4(x: number, y: number, r: number, c: string): string {
  const k = r * 0.13;
  return path(`M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}Z`, c);
}
function dish(x: number, y: number, s: number, p: string): string {
  return (
    `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-16 6L-3 -34H5L18 6Z" fill="#12383a"/><path d="M-10 -14L12 -4M9 -16L-13 -2" stroke="#2c6a66" stroke-width="2"/>` +
    `<g transform="translate(2 -42) rotate(40)"><path d="M-44 -4Q0 46 44 -4Z" fill="#2d6764"/><ellipse cx="0" cy="-4" rx="44" ry="13" fill="url(#${p}d)"/><ellipse cx="0" cy="-3" rx="34" ry="8.5" fill="#6d9d93" opacity="0.55"/><path d="M-26 -4L0 -42L26 -4M0 -42V-4" fill="none" stroke="#e8f6ec" stroke-width="2"/><circle cx="0" cy="-43" r="4.5" fill="#ffdf7a"/></g></g>`
  );
}
const sheep = (x: number, y: number) => `<g transform="translate(${x} ${y})"><ellipse rx="7" ry="4.6" fill="#e9f3e2"/><circle cx="7" cy="-2" r="2.6" fill="#12302f"/><path d="M-3 4V8M3 4V8" stroke="#12302f" stroke-width="1.4"/></g>`;

/** 4. A forest of enormous amber trees, with a door and a letter slot in one. */
const umberwood: Draw = (p) => {
  const trunk = (x: number, w: number, c: string) => path(`M${x - w} 400Q${x - w * 0.5} 320 ${x - w * 0.46} 0H${x + w * 0.46}Q${x + w * 0.5} 320 ${x + w} 400Z`, c);
  const r = seeded(77);
  let leaves = '';
  const tint = ['#ffb84a', '#f28a35', '#ffd77a', '#d9552b'];
  for (let i = 0; i < 150; i += 1) leaves += `<ellipse cx="${f(r() * 600)}" cy="${f(r() * r() * 170)}" rx="${f(9 + r() * 20)}" ry="${f(5 + r() * 9)}" fill="${tint[Math.floor(r() * 4)]}" opacity="${f(0.5 + r() * 0.5)}"/>`;
  let fall = '';
  for (let i = 0; i < 26; i += 1) fall += `<ellipse cx="${f(r() * 600)}" cy="${f(150 + r() * 230)}" rx="4" ry="2" fill="${tint[Math.floor(r() * 3)]}" transform="rotate(${f(r() * 180)} ${300} ${270})"/>`;
  return (
    defs(grad(`${p}s`, [[0, '#ffdf8e'], [0.5, '#ffb25e'], [1, '#8a3b2a']]), halo(`${p}h`, '#fff4c4'), halo(`${p}l`, '#ffd777'), grad(`${p}t`, [[0, '#5b2620'], [0.4, '#7d3a28'], [1, '#2c1218']], true), grad(`${p}r`, [[0, '#fff3c0', 0.6], [1, '#fff3c0', 0]])) +
    sky(`${p}s`) + glowAt(`${p}h`, 392, 160, 230) +
    [60, 150, 236, 332, 452, 520, 585].map((x, i) => trunk(x, 11 + (i % 3) * 4, '#d9803f')).join('') +
    [20, 196, 300, 420, 556].map((x, i) => trunk(x, 18 + (i % 2) * 7, '#a34e2e')).join('') +
    `<path d="M330 0L210 400H320L400 0ZM470 0L420 400H520L520 0Z" fill="url(#${p}r)"/>` +
    path('M0 336Q150 314 300 326T600 318V400H0Z', '#7a3323') + train(412, 324, 0.85, '#3a1519', '#fff0b0') +
    trunk(486, 50, '#4a1d1c') + trunk(130, 86, `url(#${p}t)`) +
    line('M96 0Q104 180 84 330M150 0Q142 200 168 360M122 60Q128 160 118 240', '#2c1218', 3, 'opacity="0.55"') +
    glowAt(`${p}l`, 130, 318, 92) + path('M104 372V318A26 26 0 0 1 156 318V372Z', '#2a0f14') + path('M108 372V319A22 22 0 0 1 152 319V372Z', '#b8432f') + rect(118, 330, 24, 5, '#2a0f14', 'rx="2"') + circle(145, 348, 2.4, '#ffd777') +
    `<circle cx="130" cy="311" r="7" fill="#ffe6a0"/><path d="M130 304V318M123 311H137" stroke="#2a0f14" stroke-width="1.6"/>` +
    path('M0 372Q120 356 260 374T600 362V400H0Z', '#351419') + leaves + fall
  );
};

/** 5. A lake at midnight with the top of a clock tower standing out of it. */
const clockmere: Draw = (p) => {
  const face = (x: number, y: number, r: number, h: number, m: number) =>
    circle(x, y, r, '#fff3cf') + `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#1b2b52" stroke-width="${r * 0.12}"/>` +
    Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return line(`M${f(x + Math.sin(a) * r * 0.74)} ${f(y - Math.cos(a) * r * 0.74)}L${f(x + Math.sin(a) * r * 0.86)} ${f(y - Math.cos(a) * r * 0.86)}`, '#1b2b52', r * 0.06); }).join('') +
    line(`M${x} ${y}L${f(x + Math.sin(h) * r * 0.45)} ${f(y - Math.cos(h) * r * 0.45)}M${x} ${y}L${f(x + Math.sin(m) * r * 0.7)} ${f(y - Math.cos(m) * r * 0.7)}`, '#1b2b52', r * 0.09);
  const tower =
    path('M252 282V150H348V282Z', `url(#${p}t)`) + path('M242 152L300 62L358 152Z', '#16264a') + path('M300 62L358 152H318Z', '#2c4a7d') + line('M300 62V38', '#16264a', 3) + circle(300, 36, 4, '#ffd98a') +
    rect(244, 148, 112, 8, '#0f1c3b') + rect(246, 238, 108, 6, '#0f1c3b') + face(300, 196, 34, 5.1, 1.2) + [264, 300, 336].map((x) => path(`M${x - 6} 276V258A6 6 0 0 1 ${x + 6} 258V276Z`, '#ffd98a')).join('');
  return (
    defs(grad(`${p}s`, [[0, '#050c26'], [0.5, '#143066'], [0.72, '#3f74a8']]), grad(`${p}w`, [[0, '#3a6fa4'], [0.4, '#12305f'], [1, '#040a20']]), halo(`${p}h`, '#cfe6ff'), halo(`${p}y`, '#ffd98a', 0.7), grad(`${p}t`, [[0, '#1d3463'], [0.55, '#33568c'], [1, '#5d86ba']], true)) +
    sky(`${p}s`) + stars(21, 120, 250) + glowAt(`${p}h`, 452, 92, 170) + circle(452, 92, 42, '#eef7ff') + circle(440, 82, 7, '#d3e4f6') + circle(464, 102, 10, '#d3e4f6') + circle(458, 78, 4, '#d3e4f6') +
    peaks(8, 282, 7, 92, '#1a3a6c', '#27508a', true) + pines(13, 34, 284, 20, '#0b1c40') + rect(0, 282, 600, 118, `url(#${p}w)`) +
    glitter(31, 452, 286, 396, 34, '#e4f2ff', 0.85) + glowAt(`${p}y`, 300, 196, 110) + tower +
    `<g transform="translate(0 566) scale(1 -1)" opacity="0.28">${tower}</g>` + glitter(33, 300, 288, 372, 44, '#ffd98a', 0.4) +
    face(118, 326, 19, 2, 4.4) + rect(94, 330, 48, 20, '#0c2149') + line('M88 331Q118 325 150 331', '#7fb0dc', 1.6) +
    face(476, 352, 25, 0.7, 3.3) + rect(444, 358, 64, 26, '#081737') + line('M436 359Q476 351 518 359', '#7fb0dc', 1.8) +
    line('M0 280H252M348 280H600', '#081737', 4) + train(208, 278, 0.8, '#081737')
  );
};

/** 6. Seeds as big as balloons, each carrying somebody's parcel over a pink meadow. */
const thistledown: Draw = (p) => {
  const seed = (x: number, y: number, s: number, o = 1) => {
    let rays = '';
    for (let i = 0; i < 17; i += 1) {
      const a = -Math.PI + (i * Math.PI) / 16;
      rays += `M0 0Q${f(Math.cos(a) * 24)} ${f(Math.sin(a) * 34)} ${f(Math.cos(a) * 46)} ${f(Math.sin(a) * 42)}`;
    }
    return `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}"><circle cy="-10" r="44" fill="url(#${p}h)"/>${line(rays, '#fffaf4', 1.4)}${line('M0 0V46', '#fffaf4', 1.6)}<rect x="-9" y="44" width="18" height="13" rx="1.5" fill="#b3543f"/><path d="M-9 50H9M0 44V57" stroke="#ffe3b8" stroke-width="1.6"/></g>`;
  };
  return (
    defs(grad(`${p}s`, [[0, '#6a6fc4'], [0.4, '#d99ac8'], [0.68, '#ffd3b4'], [0.76, '#fff0cf']]), halo(`${p}h`, '#ffffff', 0.5), halo(`${p}u`, '#fff6da')) +
    sky(`${p}s`) + glowAt(`${p}u`, 120, 268, 210) + circle(120, 272, 30, '#fffdf2') + cloud(300, 96, 1.1, '#fff', 0.45) + cloud(520, 60, 0.9, '#fff', 0.4) +
    ridge(61, 290, 18, '#b97fb4', 0.1) + ridge(66, 312, 18, '#96609f', 0.1) + line('M0 318Q300 300 600 316', '#4b2c63', 2.5) + train(250, 308, 0.7, '#4b2c63', '#fff2c0') +
    ridge(71, 346, 14, '#7a4a8c', 0.15) + thistles(9, 40) + ridge(74, 392, 9, '#38204f', 0.3) +
    seed(420, 150, 1.55) + seed(210, 118, 1, 0.95) + seed(530, 232, 0.8, 0.95) + seed(318, 214, 0.62, 0.9) + seed(86, 176, 0.55, 0.85) + seed(276, 52, 0.42, 0.8) + seed(560, 82, 0.45, 0.8)
  );
};
function thistles(seed: number, n: number): string {
  const r = seeded(seed);
  let out = '';
  for (let i = 0; i < n; i += 1) {
    const x = r() * 600;
    const h = 26 + r() * 44;
    const y = 398 - h;
    out += line(`M${f(x)} 400Q${f(x + 3)} ${f(y + h / 2)} ${f(x)} ${f(y)}`, '#38204f', 2) + path(`M${f(x - 5)} ${f(y)}Q${f(x)} ${f(y + 9)} ${f(x + 5)} ${f(y)}Z`, '#38204f') + path(`M${f(x - 6)} ${f(y)}L${f(x - 7)} ${f(y - 9)}L${f(x - 3)} ${f(y - 4)}L${f(x)} ${f(y - 11)}L${f(x + 3)} ${f(y - 4)}L${f(x + 7)} ${f(y - 9)}L${f(x + 6)} ${f(y)}Z`, r() < 0.5 ? '#ff8fb8' : '#e06aa6');
  }
  return out;
}

/** 7. Bottle kilns along a canal, all of them alight. */
const kilnRow: Draw = (p) => {
  const kiln = (x: number, y: number, s: number, c: string, lit: string) =>
    `<g transform="translate(${x} ${y}) scale(${s})">` + path('M-40 0Q-46 -58 -16 -92L-12 -128H12L16 -92Q46 -58 40 0Z', c) + path('M12 -128L16 -92Q46 -58 40 0H18Q26 -52 6 -92V-128Z', lit) +
    rect(-15, -133, 30, 7, '#2b0f1e') + circle(0, -22, 40, `url(#${p}k)`) + path('M-13 0V-20A13 13 0 0 1 13 -20V0Z', '#ffe9a8') + path('M-7 0V-14A7 7 0 0 1 7 -14V0Z', '#fff9de') +
    [-26, 26].map((d) => `<circle cx="${d}" cy="-52" r="3" fill="#ffcf74"/>`).join('') + '</g>';
  const smoke = (x: number, y: number, s: number) => [[0, 0, 15], [10, -24, 21], [28, -52, 28], [54, -80, 35], [92, -104, 41]].map(([a, b, r], i) => circle(x + a! * s, y + b! * s, r! * s, '#ffc9a0', `opacity="${f(0.42 - i * 0.07)}"`)).join('');
  return (
    defs(grad(`${p}s`, [[0, '#2a1440'], [0.42, '#8a2f56'], [0.68, '#f0713f'], [0.78, '#ffbf62']]), grad(`${p}w`, [[0, '#ff9f55'], [0.3, '#a23c50'], [1, '#210d2c']]), halo(`${p}k`, '#ffb347')) +
    sky(`${p}s`) + stars(41, 40, 110, '#ffe6d0') + ridge(43, 286, 16, '#7a2a50', 0.3) +
    smoke(76, 142, 0.7) + smoke(258, 98, 0.95) + smoke(424, 130, 0.8) +
    kiln(168, 304, 0.8, '#5a1f38', '#8f3644') + kiln(346, 304, 0.86, '#5a1f38', '#8f3644') + kiln(520, 304, 0.8, '#5a1f38', '#8f3644') +
    kiln(76, 312, 1.25, '#6b2338', '#b14a45') + kiln(258, 312, 1.55, '#742639', '#c4544a') + kiln(424, 312, 1.32, '#6b2338', '#b14a45') +
    rect(0, 306, 600, 12, '#2b0f1e') + rect(0, 318, 600, 82, `url(#${p}w)`) + [76, 258, 424].map((x, i) => glitter(50 + i, x, 322, 398, 24, '#ffe2a0', 0.95)).join('') +
    [168, 346, 520].map((x, i) => glitter(60 + i, x, 322, 372, 12, '#ffcf80', 0.7)).join('') + train(560, 306, 0.78, '#1f0a18', '#ffe9a8') +
    path('M120 372Q128 386 168 386H232Q248 384 252 368Q190 376 120 372Z', '#16071a') + line('M184 372V344', '#16071a', 2.4) + circle(184, 340, 4, '#ffe9a8') + glowAt(`${p}k`, 184, 340, 26)
  );
};

/** 8. A viaduct on impossible legs, above the clouds. */
const longBridge: Draw = (p) => {
  const arches = Array.from({ length: 9 }, (_, i) => {
    const x = -20 + i * 80;
    return `M${x} 400V214H${x + 80}V400H${x + 64}V262A24 24 0 0 0 ${x + 16} 262V400Z`;
  }).join('');
  const puff = (seed: number, y: number, c: string, o: number, size: number) => {
    const r = seeded(seed);
    let out = '';
    for (let i = 0; i < 22; i += 1) out += circle(i * 30 - 10 + r() * 16, y + r() * 16, size * (0.65 + r() * 0.55), c);
    return `<g opacity="${o}">${out}${rect(0, y + 6, 600, 400 - y, c)}</g>`;
  };
  return (
    defs(grad(`${p}s`, [[0, '#24539c'], [0.45, '#7db6e6'], [0.75, '#fde7d2']]), grad(`${p}a`, [[0, '#a4523f'], [0.5, '#7c3a3c'], [1, '#5a3a5c']]), halo(`${p}h`, '#fffbe8')) +
    sky(`${p}s`) + glowAt(`${p}h`, 486, 108, 170) + circle(486, 108, 27, '#fffdf3') + cloud(140, 70, 1.3, '#fff', 0.6) + cloud(360, 46, 0.8, '#fff', 0.5) +
    peaks(17, 330, 6, 190, '#6f93c4', '#a9c4e4', true) + puff(3, 308, '#cfe0f2', 0.95, 24) +
    path(arches, `url(#${p}a)`) + Array.from({ length: 9 }, (_, i) => rect(-20 + i * 80, 214, 16, 186, '#c26d50', 'opacity="0.55"')).join('') + Array.from({ length: 9 }, (_, i) => `<path d="M${-4 + i * 80} 262A24 24 0 0 1 ${44 + i * 80} 262" fill="none" stroke="#d98a66" stroke-width="3" opacity="0.7"/>`).join('') +
    rect(0, 206, 600, 10, '#5b2830') + rect(0, 203, 600, 3, '#d98a66') + train(388, 203, 1.35, '#1d2747', '#ffe6a6') + birds(150, 168, '#24406f') +
    puff(5, 350, '#e9f1fa', 0.96, 27) + puff(7, 384, '#ffffff', 1, 26)
  );
};

/** 9. An observatory in the snow under the northern lights. */
const frostlight: Draw = (p) => {
  const band = (seed: number, y: number, h: number, id: string) => {
    const r = seeded(seed);
    const a = r() * 6;
    let top = '';
    let back = '';
    for (let x = 0; x <= 600; x += 20) {
      const yy = y + Math.sin(x / 90 + a) * 26 + Math.sin(x / 41 + a) * 9;
      top += `${x ? 'L' : 'M'}${x} ${f(yy - h * (0.75 + 0.25 * Math.sin(x / 23 + a)))}`;
      back = `L${x} ${f(yy)}${back}`;
    }
    return path(`${top}${back}Z`, `url(#${id})`);
  };
  return (
    defs(grad(`${p}s`, [[0, '#040b22'], [0.55, '#0d2c4e'], [0.8, '#2b6a7f']]), grad(`${p}a`, [[0, '#7bffcb', 0], [0.75, '#6bf5c0', 0.62], [1, '#d2ffe9', 0.85]]), grad(`${p}b`, [[0, '#b78bff', 0], [0.8, '#9a7bff', 0.55], [1, '#e2c9ff', 0.7]]), grad(`${p}n`, [[0, '#e9f8ff'], [1, '#6fa3c4']]), halo(`${p}h`, '#ffd98a')) +
    sky(`${p}s`) + stars(71, 130, 280) + band(5, 170, 130, `${p}b`) + band(11, 214, 150, `${p}a`) +
    peaks(23, 306, 8, 96, '#2a5674', '#8fc3d8') + pines(25, 46, 312, 26, '#0c2a40') + path('M0 318Q160 292 330 312T600 300V400H0Z', `url(#${p}n)`) +
    line('M60 327Q200 306 344 319', '#4c7c9c', 1.6) + train(268, 312.6, 0.66, '#0b2036') +
    `<g transform="translate(452 312)">${path('M-46 0V-46H46V0Z', '#123049')}${path('M-46 -46A46 46 0 0 1 46 -46Z', '#d9eef8')}${path('M10 -91A46 46 0 0 1 46 -46H20Q22 -72 4 -92Z', '#8fbcd2')}${path('M-14 -90L0 -94L-6 -48H-24Z', '#0a1c30')}<path d="M-14 -70L-52 -118L-42 -126L-4 -78Z" fill="#c98b4a"/><path d="M-52 -118L-42 -126L-47 -132L-57 -124Z" fill="#ffe2a0"/>${rect(-10, -24, 20, 24, '#ffd98a', 'rx="1"')}${rect(-34, -32, 12, 11, '#ffd98a')}${rect(22, -32, 12, 11, '#ffd98a')}${path('M-50 -44H50V-50H-50Z', '#f4fbff')}</g>` +
    glowAt(`${p}h`, 452, 300, 74) + path('M0 366Q180 330 380 356T600 344V400H0Z', '#c4e3f2') + path('M0 388Q220 356 600 382V400H0Z', '#f4fbff') + pines(27, 5, 392, 92, '#0a2136', 0, 130) + pines(29, 3, 396, 70, '#0a2136', 540, 600)
  );
};

/** 10. A night market on a hill of steps, strung with paper lanterns. */
const paperbark: Draw = (p) => {
  const r = seeded(91);
  const hues = ['#ff7a5c', '#ffc257', '#ff9ec2', '#7fe0d0', '#ffe39a'];
  let houses = '';
  const tiers: Array<[number, number, string, string]> = [[236, 11, '#352057', '#4a2d70'], [284, 9, '#2a1848', '#3e2460'], [336, 7, '#1f1138', '#33204f']];
  for (const [y, n, dark, roof] of tiers) {
    const w = 600 / n;
    houses += rect(0, y, 600, 400 - y, dark);
    for (let i = 0; i < n; i += 1) {
      const x = i * w + r() * 8 - 4;
      const h = 34 + r() * 26;
      houses += rect(x + 4, y - h, w - 8, h + 2, dark) + path(`M${f(x - 5)} ${f(y - h)}Q${f(x + w * 0.2)} ${f(y - h - 6)} ${f(x + w / 2)} ${f(y - h - 21)}Q${f(x + w * 0.8)} ${f(y - h - 6)} ${f(x + w + 5)} ${f(y - h)}Z`, roof);
      for (let k = 0; k < 3; k += 1) if (r() < 0.75) houses += rect(x + w * (0.2 + k * 0.24), y - h + 9, w * 0.14, 10 + r() * 7, r() < 0.75 ? '#ffcf74' : '#ff9a62', 'rx="1"');
      houses += path(`M${f(x + 6)} ${y - 12}H${f(x + w - 6)}L${f(x + w - 1)} ${y - 3}H${f(x + 1)}Z`, hues[Math.floor(r() * 5)]!, 'opacity="0.9"');
    }
  }
  const string = (x0: number, y0: number, x1: number, y1: number, sag: number, n: number, s: number) => {
    let out = line(`M${x0} ${y0}Q${(x0 + x1) / 2} ${(y0 + y1) / 2 + sag * 2} ${x1} ${y1}`, '#120a24', 1.4);
    for (let i = 1; i < n; i += 1) {
      const t = i / n;
      const x = (1 - t) ** 2 * x0 + 2 * t * (1 - t) * ((x0 + x1) / 2) + t * t * x1;
      const y = (1 - t) ** 2 * y0 + 2 * t * (1 - t) * ((y0 + y1) / 2 + sag * 2) + t * t * y1;
      const c = hues[i % 5]!;
      out += circle(x, y + 11 * s, 26 * s, `url(#${p}h)`) + `<ellipse cx="${f(x)}" cy="${f(y + 11 * s)}" rx="${f(8 * s)}" ry="${f(9.5 * s)}" fill="${c}"/><ellipse cx="${f(x)}" cy="${f(y + 12 * s)}" rx="${f(4 * s)}" ry="${f(6.5 * s)}" fill="#fff6d6" opacity="0.75"/>` + rect(x - 3 * s, y + 0.5 * s, 6 * s, 2 * s, '#120a24') + rect(x - 3 * s, y + 19.6 * s, 6 * s, 2 * s, '#120a24');
    }
    return out;
  };
  return (
    defs(grad(`${p}s`, [[0, '#0d0a2c'], [0.5, '#3a1f6b'], [0.66, '#a0487f']]), halo(`${p}h`, '#ffd08a', 0.6)) +
    sky(`${p}s`) + stars(93, 90, 200) + circle(500, 66, 28, '#ffe9c4') + houses.replace('<rect', `${line('M0 160H600', '#120a24', 3)}${train(330, 158.5, 0.8, '#120a24')}<rect`) +
    string(-10, 90, 330, 130, 34, 9, 1.05) + string(300, 120, 610, 70, 36, 8, 1.05) + string(-10, 210, 260, 250, 24, 7, 1.35) + string(330, 262, 610, 200, 26, 7, 1.4) +
    crowd(97, 34)
  );
};
function crowd(seed: number, n: number): string {
  const r = seeded(seed);
  let out = '';
  for (let i = 0; i < n; i += 1) {
    const x = r() * 600;
    const h = 24 + r() * 14;
    out += path(`M${f(x - 7)} 400Q${f(x - 8)} ${f(402 - h)} ${f(x)} ${f(401 - h)}Q${f(x + 8)} ${f(402 - h)} ${f(x + 7)} 400Z`, '#0c0619') + circle(x, 398 - h, 4.6, '#0c0619');
  }
  return out;
}

/** 11. A moon too close, the sea gone out, and a whale's bones for a station roof. */
const tidewell: Draw = (p) => {
  const ribs = Array.from({ length: 9 }, (_, i) => {
    const x = 176 + i * 34;
    const h = 96 - Math.abs(i - 3.6) * 9;
    return `M${x} ${f(314 - h * 0.98)}Q${f(x + 26)} ${f(314 - h * 0.6)} ${x + 6} 316`;
  }).join('');
  return (
    defs(grad(`${p}s`, [[0, '#0c1a3a'], [0.5, '#2b4f7c'], [0.78, '#a9b8c9']]), grad(`${p}n`, [[0, '#f8f4e6'], [1, '#c5cfd9']]), grad(`${p}f`, [[0, '#8a9cb4'], [0.35, '#4d6488'], [1, '#141f3e']]), halo(`${p}h`, '#f4f1e2', 0.6), halo(`${p}l`, '#ffd98a')) +
    sky(`${p}s`) + stars(101, 70, 170) + glowAt(`${p}h`, 330, 200, 300) + circle(330, 206, 128, `url(#${p}n)`) +
    [[290, 150, 22], [372, 176, 15], [320, 226, 28], [398, 232, 11], [252, 212, 13], [346, 128, 9]].map(([x, y, r]) => circle(x!, y!, r!, '#b4c1cf', 'opacity="0.55"')).join('') +
    rect(0, 288, 600, 112, `url(#${p}f)`) + glitter(103, 330, 290, 396, 92, '#f4f1e2', 0.7) +
    [[60, 330, 70], [470, 350, 96], [190, 372, 110], [560, 316, 50]].map(([x, y, w]) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${f(w! * 0.09)}" fill="#c9d6e4" opacity="0.6"/>`).join('') +
    line('M170 224Q300 196 470 262Q520 286 566 300', '#f3ead6', 9) + line(ribs, '#f3ead6', 5.5) + path('M168 214Q92 214 58 276Q100 296 150 280Q172 262 180 236Z', '#f3ead6') + circle(128, 252, 8, '#41587c') + line('M62 282Q104 312 162 296', '#f3ead6', 7) +
    glowAt(`${p}l`, 320, 292, 80) + rect(190, 312, 262, 5, '#17223f') + train(392, 312, 1, '#17223f') + [214, 424].map((x) => line(`M${x} 312V280`, '#17223f', 2.2) + circle(x, 277, 4, '#ffe2a0')).join('') +
    birds(446, 120, '#eef3f8') + path('M0 386Q140 366 300 384T600 376V400H0Z', '#0e1732')
  );
};

/** 12. A volcano being quite reasonable about it. */
const emberpeak: Draw = (p) => {
  const r = seeded(113);
  let sparks = '';
  for (let i = 0; i < 46; i += 1) {
    const a = -Math.PI / 2 + (r() - 0.5) * 1.7;
    const d = 20 + r() * 150;
    sparks += circle(318 + Math.cos(a) * d, 116 + Math.sin(a) * d * 0.8, 0.9 + r() * 1.9, r() < 0.5 ? '#ffe59a' : '#ff9a4d');
  }
  return (
    defs(grad(`${p}s`, [[0, '#180b22'], [0.5, '#5b1a34'], [0.8, '#d1492f']]), grad(`${p}m`, [[0, '#5a1c2a'], [0.5, '#2b1020'], [1, '#160814']]), grad(`${p}l`, [[0, '#fff2ac'], [0.3, '#ffae3d'], [1, '#e2402a']]), halo(`${p}h`, '#ff8a3c')) +
    sky(`${p}s`) + stars(111, 50, 120, '#ffd8c0') +
    [[300, 60, 46], [348, 44, 54], [262, 40, 40], [402, 30, 50], [220, 22, 44], [460, 16, 44]].map(([x, y, q]) => circle(x!, y!, q!, '#3c1530', 'opacity="0.85"')).join('') + [[312, 78, 26], [340, 62, 28]].map(([x, y, q]) => circle(x!, y!, q!, '#8a2f34', 'opacity="0.7"')).join('') +
    glowAt(`${p}h`, 318, 118, 190) + peaks(115, 330, 6, 90, '#4a1630', '#7a2536') +
    path('M60 350Q214 292 282 118Q300 128 318 122Q338 128 354 118Q420 290 566 350Z', `url(#${p}m)`) + path('M354 118Q420 290 566 350H470Q376 270 340 124Z', '#7a2a30', 'opacity="0.6"') +
    `<ellipse cx="318" cy="119" rx="36" ry="6" fill="#ffe59a"/>` + line('M318 122Q306 160 324 196T300 268T330 350', `url(#${p}l)`, 11) + line('M324 196Q354 232 366 276T420 348', `url(#${p}l)`, 6) + line('M306 236Q272 268 262 300T214 350', `url(#${p}l)`, 5) + sparks +
    path('M0 346Q150 328 300 344T600 336V400H0Z', '#1a0a18') + line('M0 351H600', '#ff8a3c', 1.4, 'opacity="0.7"') + train(176, 350, 0.95, '#0c040c', '#ffe59a') +
    path('M0 378Q80 366 170 380L220 400H0ZM600 366Q520 372 470 392L460 400H600Z', '#0c040c') + glitter(117, 326, 356, 398, 30, '#ff9a4d', 0.8)
  );
};

/** 13. A canyon whose walls are shelves. */
const quietStacks: Draw = (p) => {
  const r = seeded(131);
  const spines = ['#b8452f', '#d98a3d', '#2f6b6a', '#5b3a6e', '#c9b06a', '#7c2f3e', '#3f5d8a'];
  const wall = (side: 1 | -1, depth: number, shade: number) => {
    const inner = 40 + depth * 66;
    const w = 300 - inner;
    const x0 = side < 0 ? 0 : 300 + inner;
    let out = rect(x0, 0, w, 400, ['#2a1626', '#4a2a35', '#7d5148'][shade]!);
    const rowH = 30 - (2 - depth) * -3 - shade * 5;
    for (let y = 6; y < 400; y += rowH) {
      let x = x0 + 3;
      while (x < x0 + w - 5) {
        const bw = 3 + r() * (7 - shade * 1.6);
        const bh = rowH * (0.55 + r() * 0.3);
        if (r() < 0.93) out += rect(x, y + rowH - 4 - bh, Math.min(bw, x0 + w - 3 - x), bh, spines[Math.floor(r() * 7)]!, `opacity="${[1, 0.75, 0.42][shade]}"`);
        x += bw + 0.8;
      }
      out += rect(x0, y + rowH - 4, w, 3.4, ['#160a16', '#33202c', '#6b443f'][shade]!);
    }
    return out;
  };
  const lamp = (x: number, y: number, s: number) => glowAt(`${p}l`, x, y, 34 * s) + circle(x, y, 4.4 * s, '#fff1bf');
  return (
    defs(grad(`${p}s`, [[0, '#ffe7b0'], [0.6, '#f6b978'], [1, '#c7785c']]), halo(`${p}h`, '#fffbe6'), halo(`${p}l`, '#ffd98a'), grad(`${p}r`, [[0, '#fff6d0', 0.5], [1, '#fff6d0', 0]]), grad(`${p}f`, [[0, '#a96652'], [1, '#1c0c18']])) +
    sky(`${p}s`) + glowAt(`${p}h`, 300, 96, 180) + wall(-1, 0, 2) + wall(1, 0, 2) + path('M270 0H330L372 400H228Z', `url(#${p}r)`) +
    wall(-1, 1, 1) + wall(1, 1, 1) + path('M194 214H406V222H194Z', '#33202c') + Array.from({ length: 13 }, (_, i) => rect(196 + i * 17, 204, 1.6, 10, '#33202c')).join('') + rect(194, 203, 212, 2, '#33202c') + train(352, 214, 0.86, '#1c0c18') +
    path('M0 342L240 318H360L600 342V400H0Z', `url(#${p}f)`) + wall(-1, 2, 0) + wall(1, 2, 0) +
    line('M150 400L178 92M168 400L194 92' + Array.from({ length: 17 }, (_, i) => `M${f(152 + i * 1.65)} ${382 - i * 18}h${f(17 - i * 0.1)}`).join(''), '#e0a766', 3) +
    `<g transform="translate(176 214)">${path('M-7 26Q-9 4 0 2Q9 4 7 26Z', '#12303a')}<circle cy="-3" r="5" fill="#f2c79a"/><path d="M4 8L17 -2" stroke="#12303a" stroke-width="3.4"/><rect x="15" y="-12" width="6" height="13" fill="#d8574f"/></g>` +
    lamp(140, 150, 1.1) + lamp(462, 118, 1.1) + lamp(460, 282, 1.3) + lamp(136, 300, 1.2) + lamp(246, 262, 0.7) + lamp(354, 262, 0.7) +
    `<g fill="#fffaf0">${[[250, 128, -14], [322, 150, 16], [292, 92, 6], [346, 74, -20]].map(([x, y, a]) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M0 0Q-8 -7 -16 -2L-15 4Q-8 0 0 6Q8 0 15 4L16 -2Q8 -7 0 0Z"/>`).join('')}</g>`
  );
};

/** 14. Fruit trees at night whose fruit are moths, all of them lit. */
const mothOrchard: Draw = (p) => {
  const moth = (x: number, y: number, s: number, a: number, c: string) =>
    circle(x, y, 26 * s, `url(#${p}${c === '#c8ffd9' ? 'g' : 'b'})`) + `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(a)}) scale(${f(s)})" fill="${c}"><path d="M0 0Q-4 -12 -14 -11Q-16 -2 0 2Z"/><path d="M0 0Q4 -12 14 -11Q16 -2 0 2Z"/><path d="M0 1Q-9 2 -9 10Q-3 11 0 3Z"/><path d="M0 1Q9 2 9 10Q3 11 0 3Z"/><path d="M0 -4V7" stroke="#0b2a34" stroke-width="1.8"/></g>`;
  const tree = (x: number, y: number, s: number, c: string) =>
    `<g transform="translate(${x} ${y}) scale(${s})">${path('M-9 0Q-4 -34 -7 -60Q-30 -78 -44 -84L-41 -89Q-22 -82 -6 -72Q-6 -96 -18 -118L-13 -120Q0 -100 3 -76Q18 -92 40 -98L42 -93Q22 -84 9 -60Q5 -30 11 0Z', c)}<g fill="${c}"><ellipse cx="-42" cy="-100" rx="36" ry="24"/><ellipse cx="-8" cy="-128" rx="44" ry="30"/><ellipse cx="38" cy="-108" rx="38" ry="25"/><ellipse cx="4" cy="-104" rx="50" ry="22"/></g></g>`;
  const r = seeded(141);
  let near = '';
  for (const [tx, ty, s] of [[120, 372, 1.55], [470, 378, 1.7]] as const) for (let i = 0; i < 15; i += 1) near += moth(tx + (r() - 0.5) * 128 * s, ty - (82 + r() * 68) * s, 0.45 + r() * 0.5, r() * 90 - 45, r() < 0.62 ? '#c8ffd9' : '#cfe4ff');
  let free = '';
  for (let i = 0; i < 11; i += 1) free += moth(210 + r() * 190, 60 + r() * 220, 0.4 + r() * 0.75, r() * 100 - 50, r() < 0.5 ? '#c8ffd9' : '#cfe4ff');
  return (
    defs(grad(`${p}s`, [[0, '#04101f'], [0.55, '#0c3a4a'], [0.8, '#2d8077']]), halo(`${p}g`, '#8dffc0', 0.75), halo(`${p}b`, '#9cc6ff', 0.75), mistDef(`${p}m`, '#7fe3c4', 0.35)) +
    sky(`${p}s`) + stars(143, 90, 230) + ridge(145, 304, 13, '#13545a', 0.2) + tree(250, 312, 0.5, '#0f454d') + tree(330, 310, 0.45, '#0f454d') + tree(392, 312, 0.52, '#0f454d') + tree(200, 314, 0.42, '#0f454d') + mist(`${p}m`, 276, 66) +
    line('M0 326H600', '#062028', 2.4) + train(334, 325, 0.86, '#062028', '#fff0b8') + ridge(147, 356, 9, '#0a333a', 0.3) + tree(120, 374, 1.55, '#07262e') + tree(470, 380, 1.7, '#07262e') + near + free + ridge(149, 392, 8, '#041a20', 0.8)
  );
};

/** 15. One signal box in a desert, and the whole galaxy over it. */
const lastSignal: Draw = (p) => {
  const r = seeded(151);
  let way = '';
  for (let i = 0; i < 460; i += 1) {
    const t = r();
    const off = (r() + r() + r() - 1.5) * 74;
    way += circle(60 + t * 520 + off * 0.5, 300 - t * 300 + off * 0.86, 0.35 + r() * r() * 1.5, ['#ffffff', '#ffe0c2', '#cfe0ff'][Math.floor(r() * 3)]!, `opacity="${f(0.4 + r() * 0.6)}"`);
  }
  return (
    defs(grad(`${p}s`, [[0, '#070a24'], [0.55, '#23265e'], [0.74, '#7a4a7e'], [0.8, '#e08a70']]), halo(`${p}v`, '#a98be0', 0.5), halo(`${p}g`, '#7dffb0'), halo(`${p}l`, '#ffd98a'), grad(`${p}d`, [[0, '#8a4a5e'], [1, '#2a1636']])) +
    sky(`${p}s`) + `<g transform="rotate(-30 320 150)"><ellipse cx="320" cy="150" rx="360" ry="74" fill="url(#${p}v)"/><ellipse cx="380" cy="146" rx="220" ry="40" fill="url(#${p}v)"/></g>` + stars(153, 130, 290) + way +
    path('M0 312H70L82 280H150L160 312H420L436 262H452L458 246H520L528 270H560L570 312H600V400H0Z', '#5a2f58') + rect(0, 310, 600, 90, `url(#${p}d)`) +
    path('M286 400L330 312H338L378 400Z', '#1a0e28', 'opacity="0.55"') + line('M296 400L332 312M368 400L336 312', '#e0a08a', 2) + Array.from({ length: 9 }, (_, i) => { const t = (i / 9) ** 1.8; return rect(332 - 38 * t, 312 + 86 * t, 4 + 76 * t, 1 + 4 * t, '#1a0e28'); }).join('') +
    `<g transform="translate(180 344)">${path('M-34 0V-34H34V0Z', '#6b2f3c')}${path('M-42 -34V-76H42V-34Z', '#2a1636')}${path('M-50 -76L-36 -98H36L50 -76Z', '#160b22')}${rect(-37, -71, 74, 26, '#ffdf96')}${[-19, 0, 19].map((x) => rect(x - 1, -71, 2, 26, '#2a1636')).join('')}<path d="M4 -45V-58Q4 -63 9 -63Q14 -63 14 -58V-45Z" fill="#2a1636"/><circle cx="9" cy="-66" r="4" fill="#2a1636"/>${rect(-44, -36, 88, 4, '#160b22')}<path d="M42 -34L64 0M50 -34L72 0" stroke="#160b22" stroke-width="2.4"/>${rect(-8, -22, 16, 22, '#160b22')}</g>` + glowAt(`${p}l`, 180, 286, 90) +
    line('M420 356V212', '#0f0818', 5) + rect(408, 206, 24, 48, '#0f0818', 'rx="5"') + circle(420, 218, 6.4, '#4a1c2a') + glowAt(`${p}g`, 420, 241, 92) + circle(420, 241, 7.4, '#c9ffdc') + line('M412 270H428M412 290H428M412 310H428', '#0f0818', 2.4) +
    train(560, 316, 0.5, '#160b22', '#ffd98a', true) + path('M0 392Q160 372 290 392T600 380V400H0Z', '#150b20') + line('M520 384V352M520 366H532V356M520 372H509V360', '#150b20', 6)
  );
};

/** 16. A small town in snow, every window warm, and one lit door at the end of the line. */
const homeward: Draw = (p) => {
  const house = (x: number, y: number, s: number, wall: string, lit: number) =>
    `<g transform="translate(${x} ${y}) scale(${s})">${path('M-30 0V-38H30V0Z', wall)}${path('M-38 -36L0 -68L38 -36Z', '#e9f1fb')}${path('M0 -68L38 -36H20Z', '#b8cbe4')}${rect(14, -72, 9, 20, wall)}${rect(12.5, -75, 12, 4, '#f4f8fd')}${rect(-21, -28, 12, 13, lit > 0 ? '#ffd884' : '#223257')}${rect(9, -28, 12, 13, lit > 1 ? '#ffd884' : '#223257')}<path d="M-15 -28V-15M-21 -21.5H-9M15 -28V-15M9 -21.5H21" stroke="${wall}" stroke-width="1.4"/>${rect(-5, -18, 10, 18, '#1a2547')}</g>`;
  const r = seeded(161);
  let snow = '';
  for (let i = 0; i < 90; i += 1) snow += circle(r() * 600, r() * 400, 0.8 + r() * 1.8, '#fff', `opacity="${f(0.4 + r() * 0.5)}"`);
  return (
    defs(grad(`${p}s`, [[0, '#101a4a'], [0.45, '#3d4a94'], [0.7, '#d08aa4'], [0.78, '#ffd0a6']]), halo(`${p}h`, '#ffcf7a'), grad(`${p}n`, [[0, '#dfe9f7'], [1, '#8fa6cf']]), grad(`${p}f`, [[0, '#f8fbff'], [1, '#b9cae6']])) +
    sky(`${p}s`) + stars(163, 80, 190) + peaks(165, 296, 7, 118, '#5f68a8', '#dfe6f6') + pines(167, 50, 300, 24, '#2b3672') + path('M0 306Q160 280 320 298T600 286V400H0Z', `url(#${p}n)`) +
    house(92, 306, 0.72, '#5b3f6e', 2) + house(160, 300, 0.66, '#7a4358', 1) + house(224, 304, 0.78, '#46508a', 2) + house(300, 306, 0.7, '#7a4358', 2) + house(536, 296, 0.68, '#5b3f6e', 1) +
    `<g transform="translate(372 302)">${path('M-13 0V-64H13V0Z', '#46508a')}${path('M-18 -62L0 -104L18 -62Z', '#e9f1fb')}${path('M0 -104L18 -62H8Z', '#b8cbe4')}<circle cy="-46" r="8" fill="#ffe7ae"/><path d="M0 -46V-51M0 -46L4 -44" stroke="#223257" stroke-width="1.5"/></g>` +
    line('M0 330Q200 314 440 330', '#34406f', 2.4) + train(262, 321, 0.86, '#1a2547', '#ffe2a0') +
    path('M0 350Q220 318 600 344V400H0Z', `url(#${p}f)`) + glowAt(`${p}h`, 462, 330, 150) + house(462, 366, 1.75, '#8a4550', 2) + rect(453, 335, 18, 31, '#ffe9b0') + path('M453 366L430 400H500L471 366Z', '#ffdf9a', 'opacity="0.75"') +
    `<g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity="0.55"><path d="M494 246Q484 228 498 214T494 178"/></g>` +
    pines(169, 5, 392, 104, '#18234f', -10, 96) + pines(171, 3, 396, 84, '#18234f', 560, 610) +
    `<g transform="translate(404 366)"><path d="M0 14V-6" stroke="#1a2547" stroke-width="3"/><path d="M-12 -6V-14A6 6 0 0 1 -6 -20H6A6 6 0 0 1 12 -14V-6Z" fill="#c8413a"/><path d="M12 -14V-25H18V-20H12" fill="#ffd884"/></g>` + snow
  );
};

const SCENES: readonly Draw[] = [
  lanternfen, saltglass, listeningHills, umberwood, clockmere, thistledown, kilnRow, longBridge,
  frostlight, paperbark, tidewell, emberpeak, quietStacks, mothOrchard, lastSignal, homeward,
];
export const SCENE_COUNT = SCENES.length;

const drawn = new Map<number, string>();

/**
 * A scene as an image address. An image rather than markup in the page: a card
 * is a few hundred shapes, and an album of them would be thousands of nodes.
 */
export function sceneUrl(scene: number): string {
  const n = ((scene % SCENES.length) + SCENES.length) % SCENES.length;
  let url = drawn.get(n);
  if (!url) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD_W} ${CARD_H}" width="${CARD_W * 2}" height="${CARD_H * 2}">${SCENES[n]!('p')}</svg>`;
    url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    drawn.set(n, url);
  }
  return url;
}
