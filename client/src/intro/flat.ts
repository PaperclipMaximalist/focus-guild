/**
 * The first world: ink on dark paper, no depth and no colour. A student, a
 * list that will not stop growing, a day stacked up by hand and knocked over.
 * The only colour is the crystal at the end, because it is not from here.
 *
 * Drawn in a 1600 by 900 space with a camera, so a phone held upright sees a
 * narrower slice of the same drawing. Lines are redrawn a little differently
 * eight times a second, the way hand-drawn film boils.
 */

import { CUE, SAMPLE_QUEST } from './timeline';
import { clamp, inCubic, inOut, mix, outBack, outCubic, ramp, rnd, smooth, TAU } from './ease';

const PAPER = '#120E26';
const INK = '#D6CDF8';
const DIM = '#7A70AE';
const FILL = '#1B1636';
const HAND = '"Patrick Hand", "Atkinson Hyperlegible Next Variable", sans-serif';

type Ctx = CanvasRenderingContext2D;

const HOOD = new Path2D('M256,36 C300,38 372,92 382,176 C388,226 366,262 334,278 C300,292 212,292 178,278 C146,262 124,226 130,176 C136,112 176,70 214,58 C226,46 240,36 256,36 Z');
const FACE = new Path2D('M256,122 C312,122 344,160 342,202 C340,244 304,262 256,262 C208,262 172,244 170,202 C168,160 200,122 256,122 Z');
const BODY = new Path2D('M196,268 C158,300 140,360 136,440 L376,440 C372,360 354,300 316,268 Z');

/** How the flat world is framed: the centre of the view, and how much of the drawing is across it. */
interface View { x: number; y: number; wide: number; tall: number }

const mixView = (a: View, b: View, k: number): View => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), wide: mix(a.wide, b.wide, k), tall: mix(a.tall, b.tall, k) });

const DESK: View = { x: 800, y: 430, wide: 1240, tall: 860 };
const LIST_ROW = 58;
const LIST_ITEMS = [
  'Physics test (tomorrow!!)', 'Groceries', 'Group project slides', '', 'Library book', 'Laundry', 'English essay', 'Call the dentist', 'Chem lab write-up',
  'Practise guitar', 'CAS hours', 'Math problem set', 'Clean room', 'Find the other list', 'Birthday present', 'Email Ms. K back', 'French vocab', 'Return hoodie', 'Study plan', 'Plan to make a plan',
];

const DAY = [
  ['8:00', 'Math', 330], ['9:00', 'Chem lab', 300], ['10:15', 'Essay', 320], ['11:30', 'Physics', 300], ['12:30', 'Lunch (fast)', 280],
  ['1:00', 'Slides', 310], ['2:15', 'Groceries', 300], ['3:00', 'Laundry', 280], ['3:30', 'Everything else', 330],
] as const;
const FLOOR = 790;
const BLOCK_H = 62;
const TOWER_X = 960;
const HEAP = { x: 905, y: 700 };

/** Where the light breaks through, as a share of the frame (0 to 1, from the top left). */
export function tearPoint(W: number, H: number): [number, number] {
  const v = viewAt(CUE.tear);
  const s = scaleOf(v, W, H);
  return [0.5 + ((HEAP.x - v.x) * s) / W, 0.5 + ((HEAP.y - v.y) * s) / H];
}

function scaleOf(v: View, W: number, H: number): number {
  return W >= H ? Math.min(W / v.wide, H / (v.wide * 0.5625)) : W / v.tall;
}

function listLength(t: number): number {
  const slow = ramp(t, 1.9, 2.8) * 86;
  const k = ramp(t, CUE.list + 0.1, CUE.planner - 0.6);
  return slow + inCubic(k) * 3300 + k * 560;
}

function viewAt(t: number): View {
  if (t < CUE.planner) {
    const push = mixView({ ...DESK, wide: 1500, tall: 980 }, DESK, smooth(ramp(t, 0, 4.6)));
    const len = listLength(t);
    const follow = smooth(ramp(t, CUE.list + 0.4, CUE.list + 1.8));
    return mixView(push, { x: 800, y: Math.max(430, 560 + len - 260), wide: 980, tall: 620 }, follow);
  }
  const wide: View = { x: 830, y: 470, wide: 1330, tall: 960 };
  if (t < CUE.rubble) {
    const lean = smooth(ramp(t, CUE.topple - 1.8, CUE.topple));
    const shake = t > CUE.topple ? Math.exp(-((t - CUE.topple - 0.5) ** 2) * 5) * 9 : 0;
    const v = mixView(wide, { x: 850, y: 474, wide: 1250, tall: 960 }, lean);
    return { ...v, x: v.x + Math.sin(t * 71) * shake, y: v.y + Math.cos(t * 59) * shake };
  }
  const far: View = { x: 800, y: 560, wide: 1650, tall: 900 };
  const near: View = { x: HEAP.x - 40, y: 640, wide: 760, tall: 560 };
  return mixView(far, near, inOut(ramp(t, CUE.rubble + 0.6, CUE.tear)));
}

function pen(ctx: Ctx, w: number, color = INK) {
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

/** A hand-drawn line through points; `k` draws only the first part of it. */
function ink(ctx: Ctx, pts: readonly (readonly [number, number])[], boil: number, seed: number, k = 1) {
  if (k <= 0) return;
  const last = (pts.length - 1) * k;
  ctx.beginPath();
  for (let i = 0; i <= Math.ceil(last); i += 1) {
    const a = pts[Math.min(i, pts.length - 1)];
    const j = (n: number) => (rnd(seed + i * 3.7 + n, boil) - 0.5) * 3.2;
    let x = a[0], y = a[1];
    if (i > last) {
      const b = pts[i - 1];
      x = mix(b[0], a[0], last - (i - 1));
      y = mix(b[1], a[1], last - (i - 1));
    }
    if (i === 0) ctx.moveTo(x + j(0), y + j(1));
    else {
      const p = pts[i - 1];
      ctx.quadraticCurveTo((p[0] + x) / 2 + j(2) * 1.6, (p[1] + y) / 2 + j(3) * 1.6, x + j(0), y + j(1));
    }
  }
  ctx.stroke();
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, boil: number, seed: number, k = 1, fill: string | null = FILL) {
  if (fill && k > 0.55) {
    ctx.globalAlpha *= ramp(k, 0.55, 1);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
  }
  ink(ctx, [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y - 2]], boil, seed, k);
}

export type Mood = 'open' | 'down' | 'wide' | 'worried';

/** The student: the same hood the adventurer will wear, in ink. */
export function student(ctx: Ctx, x: number, y: number, s: number, boil: number, mood: Mood, k = 1, light = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rnd(4, boil) - 0.5) * 0.008 + (mood === 'down' ? 0.09 : 0));
  ctx.scale(s, s);
  ctx.translate(-256, -440);
  ctx.globalAlpha = k;
  pen(ctx, 6 / s ** 0.5);
  ctx.fillStyle = FILL;
  ctx.fill(BODY);
  ctx.stroke(BODY);
  // The hoodie's strings and pocket.
  ink(ctx, [[232, 292], [228, 340]], boil, 31);
  ink(ctx, [[282, 292], [288, 336]], boil, 32);
  ink(ctx, [[196, 440], [206, 384], [306, 384], [318, 440]], boil, 33);
  ctx.translate(0, mood === 'down' ? 26 : 0);
  ctx.fill(HOOD);
  ctx.stroke(HOOD);
  ctx.fillStyle = '#0B0819';
  ctx.fill(FACE);
  ctx.lineWidth = 4;
  ctx.stroke(FACE);
  // Hatching on the far side of the hood.
  pen(ctx, 3, DIM);
  for (let i = 0; i < 6; i += 1) ink(ctx, [[352 + i * 4, 118 + i * 24], [366 + i * 2, 150 + i * 22]], boil, 40 + i);
  ctx.fillStyle = light > 0 ? '#FFD3EA' : INK;
  pen(ctx, 7, light > 0 ? '#FFD3EA' : INK);
  const dy = 196;
  if (mood === 'down') {
    ink(ctx, [[204, dy + 14], [220, dy + 20], [236, dy + 14]], boil, 50);
    ink(ctx, [[276, dy + 14], [292, dy + 20], [308, dy + 14]], boil, 51);
  } else {
    const [rx, ry] = mood === 'wide' ? [16, 23] : mood === 'worried' ? [10, 13] : [12, 18];
    for (const ex of [220, 292]) {
      ctx.beginPath();
      ctx.ellipse(ex, dy, rx, ry, 0, 0, TAU);
      ctx.fill();
    }
    if (mood === 'worried') {
      ink(ctx, [[202, dy - 24], [220, dy - 33], [236, dy - 35]], boil, 52);
      ink(ctx, [[310, dy - 24], [292, dy - 33], [276, dy - 35]], boil, 53);
    }
  }
  ctx.restore();
}

function words(ctx: Ctx, text: string, x: number, y: number, size: number, color = INK, align: CanvasTextAlign = 'left', max = 0) {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  let px = size;
  ctx.font = `${px}px ${HAND}`;
  if (max) {
    const w = ctx.measureText(text).width;
    if (w > max) {
      px *= max / w;
      ctx.font = `${px}px ${HAND}`;
    }
  }
  ctx.fillText(text, x, y);
}

function desk(ctx: Ctx, t: number, boil: number, quest: string) {
  const d = (a: number, b: number) => ramp(t, a, b);
  // Lamp light: a cone of hatching, the only shade in the room.
  ctx.save();
  ctx.globalAlpha = 0.09 * d(1.2, 2.2);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(420, 240); ctx.lineTo(500, 240); ctx.lineTo(1010, 522); ctx.lineTo(290, 522);
  ctx.fill();
  ctx.restore();
  // The window, with the night in it.
  pen(ctx, 4, DIM);
  box(ctx, 1080, 120, 230, 250, boil, 1, d(0.9, 1.9), null);
  ink(ctx, [[1195, 120], [1195, 370]], boil, 2, d(1.4, 2));
  ink(ctx, [[1080, 245], [1310, 245]], boil, 3, d(1.4, 2));
  const moon = d(1.7, 2.4);
  ink(ctx, Array.from({ length: 13 }, (_, i) => [1252 + Math.cos((i / 12) * TAU) * 24, 180 + Math.sin((i / 12) * TAU) * 24] as const), boil, 4, moon);
  student(ctx, 800, 612, 1.12, boil, t < 6.6 ? 'open' : 'worried', d(0.5, 1.3));
  // The desk hides the student below the chest.
  ctx.fillStyle = PAPER;
  if (t > 0.6) ctx.fillRect(300, 522, 1000, 500);
  pen(ctx, 6);
  ink(ctx, [[260, 522], [560, 520], [1040, 524], [1340, 522]], boil, 5, d(0.1, 0.9));
  ink(ctx, [[262, 546], [560, 548], [1040, 545], [1338, 546]], boil, 6, d(0.3, 1.1));
  ink(ctx, [[330, 546], [322, 800]], boil, 7, d(0.6, 1.2));
  ink(ctx, [[1270, 546], [1280, 800]], boil, 8, d(0.6, 1.2));
  // The lamp.
  ink(ctx, [[372, 520], [470, 520]], boil, 9, d(0.7, 1));
  ink(ctx, [[420, 518], [352, 380], [446, 262]], boil, 10, d(0.8, 1.3));
  ink(ctx, [[400, 244], [440, 196], [482, 210], [512, 250], [400, 244]], boil, 11, d(1, 1.5));
  // A mug, some books.
  ink(ctx, [[1090, 460], [1096, 520], [1148, 520], [1154, 460], [1090, 460]], boil, 12, d(0.8, 1.3));
  ink(ctx, [[1154, 474], [1180, 476], [1178, 502], [1150, 504]], boil, 13, d(1, 1.4));
  for (let i = 0; i < 3; i += 1) box(ctx, 540 - i * 8, 490 - i * 28, 130, 27, boil, 14 + i, d(0.9 + i * 0.1, 1.5));

  // The list, over the edge of the desk and away.
  const len = listLength(t);
  if (len < 4) return;
  const top = 500;
  const L = 632, R = 968;
  ctx.fillStyle = '#221C42';
  ctx.fillRect(L, top, R - L, len);
  pen(ctx, 5);
  ink(ctx, [[L, top + len], [L, top], [R, top], [R, top + len]], boil, 20);
  ink(ctx, [[L, top + len], [L + 80, top + len + 8], [L + 180, top + len - 6], [R, top + len + 3]], boil, 21);
  const forget = ramp(t, 7.9, 8.8);
  const from = Math.max(0, Math.floor((viewAt(t).y - 700 - top) / LIST_ROW));
  for (let i = from; i < from + 26; i += 1) {
    const y = top + 46 + i * LIST_ROW;
    if (y > top + len - 18) break;
    const item = i % LIST_ITEMS.length === 3 ? quest : LIST_ITEMS[i % LIST_ITEMS.length];
    pen(ctx, 3.4, INK);
    ctx.globalAlpha = i === 0 ? 1 : 1 - forget * 0.62;
    ink(ctx, [[L + 24, y - 11], [L + 46, y - 11], [L + 46, y + 11], [L + 24, y + 11], [L + 24, y - 13]], boil, 100 + i);
    words(ctx, item, L + 62, y, 33, INK, 'left', R - L - 80);
    if (i === 14) ink(ctx, [[L + 26, y], [L + 34, y + 9], [L + 54, y - 18]], boil, 90, ramp(t, 6.7, 7.1));
    ctx.globalAlpha = 1;
  }
}

/** One block of the hand-made day: where it is and how far it has fallen. */
function blockAt(i: number, t: number): { x: number; y: number; a: number; w: number } {
  const w = DAY[i][2];
  const late = i === 2 ? smooth(ramp(t, CUE.topple - 1.7, CUE.topple - 0.2)) * 170 : 0;
  const lean = inCubic(ramp(t, CUE.topple - 1.1, CUE.topple)) * Math.max(0, i - 2) * 11 + (t > CUE.topple - 1.7 && t < CUE.topple ? Math.sin(t * 19) * i * 0.7 : 0);
  const x0 = TOWER_X + (rnd(i, 7) - 0.5) * 22 + lean + late * 0.5;
  const y0 = FLOOR - BLOCK_H * (i + 0.5);
  const a0 = (lean / 11) * 0.02;
  const s = t - CUE.topple - (DAY.length - i) * 0.03;
  if (i < 1 || s <= 0) return { x: x0, y: y0, a: a0, w: w + late };
  const vx = 60 + i * 34 + (rnd(i, 2) - 0.72) * 330;
  const rest = FLOOR - 32 - rnd(i, 5) * 74;
  const spin = (rnd(i, 3) - 0.35) * 5.2;
  const g = 2100;
  const vy = -120 - rnd(i, 4) * 160;
  const land = (-vy + Math.sqrt(vy * vy + 2 * g * Math.max(1, rest - y0))) / g;
  const u = Math.min(s, land);
  const settle = s > land ? Math.exp(-(s - land) * 7) * Math.abs(Math.sin((s - land) * 16)) * 16 : 0;
  const slide = s > land ? (1 - Math.exp(-(s - land) * 6)) * vx * 0.07 : 0;
  return { x: x0 + vx * u + slide, y: Math.min(rest, y0 + vy * u + (g * u * u) / 2) - settle, a: a0 + spin * u, w: w + late };
}

function tower(ctx: Ctx, t: number, boil: number) {
  pen(ctx, 5);
  ink(ctx, [[-300, FLOOR], [520, FLOOR + 3], [1080, FLOOR - 2], [2000, FLOOR + 1]], boil, 60);
  if (t < CUE.rubble) {
    // The clock: thirty minutes go by while the day is stacked.
    const cx = 480, cy = 230, r = 98;
    const k = ramp(t, 10.4, 15.0);
    pen(ctx, 5);
    ink(ctx, Array.from({ length: 25 }, (_, i) => [cx + Math.cos((i / 24) * TAU) * r, cy + Math.sin((i / 24) * TAU) * r] as const), boil, 61, ramp(t, CUE.planner, CUE.planner + 0.5));
    ctx.fillStyle = 'rgba(214,205,248,0.2)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r - 8, -TAU / 4, -TAU / 4 + (TAU / 2) * k);
    ctx.fill();
    pen(ctx, 4, DIM);
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * TAU;
      ink(ctx, [[cx + Math.cos(a) * (r - 16), cy + Math.sin(a) * (r - 16)], [cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6)]], boil, 62 + i);
    }
    pen(ctx, 7);
    const m = -TAU / 4 + (TAU / 2) * k;
    ink(ctx, [[cx, cy], [cx + Math.cos(m) * 74, cy + Math.sin(m) * 74]], boil, 80);
    const h = TAU * (7 + k * 0.5) / 12 - TAU / 4;
    ink(ctx, [[cx, cy], [cx + Math.cos(h) * 46, cy + Math.sin(h) * 46]], boil, 81);
    words(ctx, `${Math.round(k * 30)} min`, cx, cy + r + 42, 46, INK, 'center');
  }
  const mood: Mood = t < CUE.topple - 1.4 ? 'open' : t < CUE.rubble ? 'worried' : t < CUE.glow ? 'down' : 'wide';
  const hop = t > 10.4 && t < 15 ? Math.abs(Math.sin(t * 6.4)) * 9 : 0;
  student(ctx, t < CUE.rubble ? 560 : 590, FLOOR + (t < CUE.rubble ? 6 : 14) - hop, t < CUE.rubble ? 0.82 : 0.78, boil, mood, 1, t > CUE.glow ? 1 : 0);
  DAY.forEach(([time, name], i) => {
    const born = 10.3 + 4.6 * (1 - (1 - i / DAY.length) ** 1.35);
    if (t < born) return;
    const drop = 1 - outBack(ramp(t, born, born + 0.28), 1.2);
    const b = blockAt(i, t);
    ctx.save();
    ctx.translate(b.x, b.y - drop * 150);
    ctx.rotate(b.a);
    ctx.globalAlpha = ramp(t, born, born + 0.1);
    pen(ctx, 5);
    box(ctx, -b.w / 2, -BLOCK_H / 2 + 2, b.w, BLOCK_H - 4, boil, 200 + i, 1, i === 2 && t > CUE.topple - 1.7 ? '#2C2354' : FILL);
    words(ctx, time, -b.w / 2 + 20, 2, 27, DIM);
    words(ctx, name, -b.w / 2 + 92, 2, 33);
    if (i === 2) {
      const over = ramp(t, CUE.topple - 1.5, CUE.topple - 0.3);
      if (over > 0) words(ctx, `+${Math.round(over * 40)} min`, b.w / 2 - 18, 2, 33, INK, 'right');
    }
    ctx.restore();
  });
  // Dust where it lands.
  const s = t - CUE.topple - 0.55;
  if (s > 0 && s < 0.7) {
    pen(ctx, 4, DIM);
    ctx.globalAlpha = 1 - s / 0.7;
    for (let i = 0; i < 12; i += 1) {
      const x = 820 + i * 66, r = 30 + outCubic(s / 0.7) * 60;
      ink(ctx, [[x - r * 0.4, FLOOR - 8], [x, FLOOR - r * 0.8], [x + r * 0.5, FLOOR - 10]], boil, 300 + i);
    }
    ctx.globalAlpha = 1;
  }
}

/** The one thing in this world with a colour. */
function crystal(ctx: Ctx, t: number) {
  const k = smooth(ramp(t, CUE.glow, CUE.glow + 1.1));
  if (k <= 0) return;
  const beat = 1 + Math.sin(t * 7) * 0.05;
  ctx.save();
  ctx.translate(HEAP.x, HEAP.y);
  ctx.globalCompositeOperation = 'lighter';
  const far = 90 + k * 460 * beat;
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, far);
  g.addColorStop(0, `rgba(255,150,205,${0.85 * k})`);
  g.addColorStop(0.22, `rgba(236,62,160,${0.42 * k})`);
  g.addColorStop(1, 'rgba(120,20,120,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-far, -far, far * 2, far * 2);
  // Light between the fallen blocks.
  for (let i = 0; i < 9; i += 1) {
    const a = -Math.PI + (i + 0.5) * (Math.PI / 9) + Math.sin(t * 0.7 + i) * 0.05;
    const l = far * (0.7 + rnd(i, 9) * 0.7);
    ctx.fillStyle = `rgba(255,120,190,${0.13 * k})`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a - 0.05) * l, Math.sin(a - 0.05) * l);
    ctx.lineTo(Math.cos(a + 0.05) * l, Math.sin(a + 0.05) * l);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  const s = 0.4 + k * 0.6;
  ctx.scale(s, s * beat);
  const facets: [string, number[]][] = [
    ['#FF6FB1', [0, -64, -30, -8, 0, 6]], ['#FFC2E0', [0, -64, 30, -8, 0, 6]],
    ['#C02A8C', [-30, -8, 0, 6, 0, 60]], ['#7A1458', [30, -8, 0, 6, 0, 60]],
  ];
  for (const [c, p] of facets) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); ctx.lineTo(p[4], p[5]);
    ctx.fill();
  }
  ctx.restore();
  // The paper starts to give.
  const c = ramp(t, CUE.tear - 1.15, CUE.tear);
  if (c > 0) {
    ctx.save();
    ctx.translate(HEAP.x, HEAP.y);
    ctx.shadowColor = '#FF5FB0';
    ctx.shadowBlur = 22;
    for (let i = 0; i < 11; i += 1) {
      const a = (i / 11) * TAU + rnd(i, 1) * 0.4;
      const reach = outCubic(clamp(c * 1.5 - rnd(i, 2) * 0.5)) * (170 + rnd(i, 3) * 330);
      if (reach < 8) continue;
      ctx.strokeStyle = '#FFE3F2';
      ctx.lineWidth = 2 + 5 * c;
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let j = 1; j <= 5; j += 1) {
        const r = (reach * j) / 5, b = a + (rnd(i * 9 + j, 4) - 0.5) * 0.34;
        ctx.lineTo(Math.cos(b) * r, Math.sin(b) * r);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Paint the flat world at time `t` over the whole canvas. */
export function paintFlat(ctx: Ctx, W: number, H: number, t: number, quest: string) {
  const boil = Math.floor(t * 8);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  const v = viewAt(t);
  const s = scaleOf(v, W, H);
  ctx.setTransform(s, 0, 0, s, W / 2 - v.x * s, H / 2 - v.y * s);
  // Ruled paper, so the page itself is seen to move.
  ctx.strokeStyle = 'rgba(140,125,210,0.07)';
  ctx.lineWidth = 2;
  const y0 = Math.floor((v.y - H / s / 2) / 58) * 58;
  for (let y = y0; y < v.y + H / s / 2 + 58; y += 58) {
    ctx.beginPath();
    ctx.moveTo(v.x - W / s, y); ctx.lineTo(v.x + W / s, y);
    ctx.stroke();
  }
  if (t < CUE.planner) desk(ctx, t, boil, quest === SAMPLE_QUEST ? 'Reply to that email' : quest);
  else tower(ctx, t, boil);
  crystal(ctx, t);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // The edges of the page fall into shadow, more so once the day has fallen over.
  const dark = 0.55 + 0.3 * ramp(t, CUE.rubble, CUE.rubble + 1);
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.56);
  g.addColorStop(0, 'rgba(5,3,14,0)');
  g.addColorStop(1, `rgba(5,3,14,${dark})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const black = Math.max(1 - ramp(t, 0, 0.7), ramp(t, CUE.planner - 0.18, CUE.planner) * (1 - ramp(t, CUE.planner, CUE.planner + 0.2)), ramp(t, CUE.rubble - 0.12, CUE.rubble) * (1 - ramp(t, CUE.rubble, CUE.rubble + 0.5)));
  if (black > 0) {
    ctx.fillStyle = `rgba(5,3,14,${black})`;
    ctx.fillRect(0, 0, W, H);
  }
}
