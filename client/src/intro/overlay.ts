/**
 * Everything drawn over the second world: thought bubbles, what people say,
 * the labels, the plan being put together, stamps, the real app, the title.
 * And the words for the first world. Every spoken line is written here too, so the film can be
 * followed with the sound off.
 *
 * Sizes are in "u": one u is a pixel on a 1920 by 1080 frame, and on a tall
 * frame a pixel of a 1080-wide one, so a phone gets larger words, not smaller.
 */

import { CUE, line, lineAt, SAMPLE_QUEST, type Line, type Speaker } from './timeline';
import { clamp, inCubic, inOut, mix, outBack, outCubic, ramp, rnd, smooth, TAU, window01 } from './ease';
import { litAt, NODES } from './graph';
import { BALL, carrierAt } from './set-room';
import { walkerAt } from './set-vista';
import { icon, inkColour, type IconName } from './icons';
import { orbitAt } from './orbit';
import type { Cast } from './sprites';

type Ctx = CanvasRenderingContext2D;

/** Where a piece of text landed, for the check that nothing is cut off or covered. */
export interface TextBox { text: string; x: number; y: number; w: number; h: number; pile: boolean }

export interface Stage {
  cast: Cast;
  quest: string;
  project: (at: readonly [number, number, number]) => [number, number];
  log?: (box: TextBox) => void;
}

const BODY = '"Atkinson Hyperlegible Next Variable", system-ui, sans-serif';
const SIGN = '"Oxanium Variable", "Atkinson Hyperlegible Next Variable", sans-serif';
const HAND = `"Patrick Hand", ${BODY}`;

const T = {
  text: '#F1ECFF', muted: '#B9B2EA', ink: '#1A0B38', surface: '#1C1850', surface2: '#2A2470', edge: '#7268D0',
  pink: '#FF85B8', peach: '#FFB27A', teal: '#57D9C7', green: '#5EE6A8', cream: '#F6F1FF',
} as const;

interface Frame { ctx: Ctx; W: number; H: number; u: number; tall: boolean; t: number; s: Stage; pile: boolean }

// ── Text ──────────────────────────────────────────────────────────────────

function wrap(ctx: Ctx, text: string, max: number): string[] {
  const out: string[] = [];
  let row = '';
  for (const word of text.split(' ')) {
    const next = row ? `${row} ${word}` : word;
    if (row && ctx.measureText(next).width > max) {
      out.push(row);
      row = word;
    } else row = next;
    // A word longer than the row is cut into pieces that fit.
    while (ctx.measureText(row).width > max && Array.from(row).length > 4) {
      const chars = Array.from(row);
      let n = chars.length - 1;
      while (n > 3 && ctx.measureText(chars.slice(0, n).join('')).width > max) n -= 1;
      out.push(chars.slice(0, n).join(''));
      row = chars.slice(n).join('');
    }
  }
  if (row) out.push(row);
  return out;
}

/** The same number of rows, near enough the same length: no single word left on the last one. */
function balanced(ctx: Ctx, text: string, max: number): string[] {
  const rows = wrap(ctx, text, max);
  if (rows.length < 2) return rows;
  for (let w = max * 0.5; w < max; w += max * 0.04) {
    const next = wrap(ctx, text, w);
    if (next.length === rows.length) return next;
  }
  return rows;
}

function put(f: Frame, text: string, x: number, y: number, size: number, { color = T.text as string | CanvasGradient, weight = 600, font = BODY, align = 'left' as CanvasTextAlign, max = 0, least = 0.72, spacing = 0, log = true } = {}): number {
  const { ctx } = f;
  let px = size;
  const set = () => {
    ctx.font = `${weight} ${px}px ${font}`;
    ctx.letterSpacing = `${spacing * px}px`;
  };
  set();
  let w = ctx.measureText(text).width;
  if (max && w > max) {
    px *= Math.max(least, (max / w) * 0.985); // small type is hinted, and comes out a hair wide
    set();
    w = ctx.measureText(text).width;
    if (w > max) {
      const chars = Array.from(text);
      while (chars.length > 2 && ctx.measureText(`${chars.join('')}…`).width > max) chars.pop();
      text = `${chars.join('').trimEnd()}…`;
      w = ctx.measureText(text).width;
    }
  }
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.letterSpacing = '0px';
  if (log && f.s.log && ctx.globalAlpha > 0.5) {
    const m = ctx.getTransform();
    const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    const pts = [[left, y - px * 0.4], [left + w, y - px * 0.4], [left, y + px * 0.4], [left + w, y + px * 0.4]].map(([a, b]) => [m.a * a + m.c * b + m.e, m.b * a + m.d * b + m.f]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    f.s.log({ text, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), pile: f.pile });
  }
  return w;
}

function round(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
}

function warm(ctx: Ctx, x: number, w: number): CanvasGradient {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, T.pink);
  g.addColorStop(1, T.peach);
  return g;
}

/** The Star line's moulded panel: indigo, a lit edge, brackets in the corners. */
function panel(f: Frame, x: number, y: number, w: number, h: number, { alpha = 0.95, r = 18 } = {}) {
  const { ctx, u } = f;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#2B2478');
  g.addColorStop(1, '#17133F');
  round(ctx, x, y, w, h, r * u);
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(8,4,30,0.6)';
  ctx.shadowBlur = 40 * u;
  ctx.shadowOffsetY = 14 * u;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 3 * u;
  ctx.strokeStyle = T.edge;
  ctx.stroke();
  ctx.lineWidth = 4 * u;
  ctx.strokeStyle = '#C9C2FF';
  const c = 26 * u, m = 12 * u;
  ctx.beginPath();
  for (const [cx, cy, sx, sy] of [[x + m, y + m, 1, 1], [x + w - m, y + m, -1, 1], [x + m, y + h - m, 1, -1], [x + w - m, y + h - m, -1, -1]]) {
    ctx.moveTo(cx + sx * c, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * c);
  }
  ctx.stroke();
  ctx.restore();
}

// ── People talk ───────────────────────────────────────────────────────────

const NAMES: Record<Exclude<Speaker, 'me'>, string> = { tock: 'TOCK', guild: 'RECEPTION' };

function dialogBox(f: Frame): { x: number; y: number; w: number; h: number } {
  const { W, H, u, tall } = f;
  const w = tall ? W - 64 * u : 1240 * u;
  const h = (tall ? 262 : 178) * u;
  return { x: tall ? 32 * u : W / 2 - w / 2 + 60 * u, y: H - h - (tall ? 160 : 52) * u, w, h };
}

function dialog(f: Frame, l: Line) {
  const { ctx, u, t, tall } = f;
  const k = Math.min(outBack(ramp(t, l.at - 0.12, l.at + 0.16), 1.2), 1.04) * (1 - ramp(t, l.at + l.dur + 0.5, l.at + l.dur + 0.68));
  if (k <= 0.01 || l.who === 'me') return;
  const b = dialogBox(f);
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h);
  ctx.scale(mix(0.94, 1, k), k);
  ctx.translate(-b.x - b.w / 2, -b.y - b.h);
  ctx.globalAlpha = clamp(k);
  panel(f, b.x, b.y, b.w, b.h, { alpha: 1 });
  const name = NAMES[l.who];
  ctx.font = `700 ${28 * u}px ${SIGN}`;
  ctx.letterSpacing = `${2.8 * u}px`;
  const nw = ctx.measureText(name).width + 48 * u;
  ctx.letterSpacing = '0px';
  round(ctx, b.x + 34 * u, b.y - 25 * u, nw, 50 * u, 25 * u);
  ctx.fillStyle = warm(ctx, b.x + 34 * u, nw);
  ctx.fill();
  put(f, name, b.x + 58 * u, b.y + 1 * u, 28 * u, { color: T.ink, weight: 700, font: SIGN, spacing: 0.1 });
  const size = (tall ? 47 : 43) * u;
  ctx.font = `600 ${size}px ${BODY}`;
  const rows = wrap(ctx, l.text, b.w - 84 * u);
  // Letters arrive with the voice, a little ahead of it.
  const shown = Math.ceil(l.text.length * clamp((t - l.at + 0.15) / (l.dur * 0.86)));
  let used = 0;
  const lh = size * 1.26;
  const top = b.y + b.h / 2 + 10 * u - ((rows.length - 1) * lh) / 2;
  rows.forEach((row, i) => {
    const part = row.slice(0, Math.max(0, shown - used));
    used += row.length + 1;
    if (part) put(f, part, b.x + 42 * u, top + i * lh, size, { weight: 600 });
  });
  ctx.restore();
}

// ── Thought bubbles ───────────────────────────────────────────────────────

interface Bubble { at: number; text: string; small?: string; icon: IconName; x: number; y: number; w: number; tx: number; ty: number; tw: number }

/** [x, y, width] on a wide frame and on a tall one, all as shares of the frame's width and height. */
function bubbles(quest: string): Bubble[] {
  const b = (at: number, i: IconName, text: string, small: string | undefined, x: number, y: number, w: number, tx: number, ty: number, tw: number): Bubble => ({ at, icon: i, text, small, x, y, w, tx, ty, tw });
  return [
    b(line('b2').at, 'groceries', 'Groceries.', 'Moon cheese, two phoenix eggs, normal bread.', 0.2, 0.22, 0.33, 0.37, 0.12, 0.68),
    b(line('b3').at, 'exam', 'Levitation exam. Tomorrow.', 'I have not left the ground.', 0.8, 0.22, 0.34, 0.63, 0.25, 0.68),
    b(line('b4').at, 'slime', 'Group project: the slime farm.', 'The slimes are multiplying.', 0.195, 0.52, 0.34, 0.37, 0.375, 0.68),
    b(line('b5').at, 'book', 'Library book. Due tomorrow.', 'It bites now.', 0.815, 0.52, 0.31, 0.64, 0.88, 0.66),
    b(line('c1').at, 'sock', 'Laundry, before the socks organize.', undefined, 0.5, 0.12, 0.3, 0.4, 0.78, 0.7),
    b(line('c2').at, 'gift', 'Dragon’s birthday.', 'What do you even get a dragon?', 0.2, 0.8, 0.32, 0.6, 0.49, 0.72),
    b(line('c3').at, 'wand', 'Fix the wand.', 'Don’t point the wand.', 0.81, 0.79, 0.29, 0.34, 0.63, 0.62),
    b(line('c4').at, 'plant', 'Water the mandrake.', 'Wear earplugs.', 0.35, 0.37, 0.28, 0.68, 0.7, 0.6),
    b(line('c5').at, 'letter', `${quest}.`.replace(/([.…!?])\.$/, '$1'), 'That thing I’ve been putting off.', 0.56, 0.58, 0.36, 0.5, 0.56, 0.8),
    b(line('c6').at, 'question', 'Was there a fifth thing?', 'There was a fifth thing.', 0.42, 0.82, 0.31, 0.45, 0.42, 0.74),
  ];
}

const NOISE = ['Sharpen the sword (which sword?)', 'Potion homework', 'Renew spell licence', 'Feed the familiar', 'Find the map', 'Also the OTHER map', 'Clean the cauldron', 'Moon cheese!!', 'Practise lute', 'Mop the moat', 'Sort the runes', 'Slimes: 64', 'Text the wizard', 'Fix sleep', 'Read chapter 9', 'Buy socks', 'Slimes: 128', 'Return the cloak', 'Dentist (teeth: bat)', 'Is it Tuesday?', 'Eat something', 'Start the essay', 'START THE ESSAY', 'Plan the plan', 'Drink water', 'Slimes: 256', 'Reply. Just reply.', 'What was I doing?'];
const NOISE_ICON: readonly IconName[] = ['wand', 'plant', 'star', 'slime', 'letter', 'letter', 'question', 'groceries', 'star', 'sock'];

/** On paper, a bubble is a drawing too: its edge gone over again, and a little shade under it. */
function scribble(ctx: Ctx, w: number, h: number, z: number, t: number, seed: number) {
  const boil = Math.floor(t * 8), r = Math.min(h / 2, 46 * z);
  ctx.save();
  ctx.strokeStyle = T.ink;
  ctx.lineWidth = 2.4 * z;
  ctx.globalAlpha *= 0.55;
  const j = (n: number) => (rnd(seed + n, boil) - 0.5) * 11 * z;
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 5 * z + j(1), -h / 2 - 4 * z + j(2), w + 10 * z + j(3), h + 8 * z + j(4), r);
  ctx.stroke();
  ctx.globalAlpha *= 0.6;
  ctx.beginPath();
  for (let i = 0; i < 7; i += 1) { const x = w / 2 - r * 0.5 - i * 13 * z; ctx.moveTo(x + j(10 + i) * 0.3, h / 2 - 7 * z); ctx.lineTo(x + 17 * z, h / 2 - 25 * z + j(20 + i) * 0.4); }
  ctx.stroke();
  ctx.restore();
}

function bubble(f: Frame, cx: number, cy: number, w: number, k: number, wobble: number, text: string, small: string | undefined, ic: IconName, scale = 1, tail: readonly [number, number] | null = null, reveal = 1) {
  const { ctx, u } = f;
  if (k <= 0.01) return;
  const size = 38 * u * scale, sub = 31 * u * scale;
  const pad = 26 * u * scale, art = 70 * u * scale;
  const inner = w - pad * 2 - art - 14 * u * scale;
  ctx.font = `700 ${size}px ${BODY}`;
  const rows = wrap(ctx, text, inner);
  ctx.font = `500 ${sub}px ${BODY}`;
  const subs = small ? wrap(ctx, small, inner) : [];
  const h = pad * 1.7 + rows.length * size * 1.16 + subs.length * sub * 1.2 + (subs.length ? 6 * u * scale : 0);
  const wide = Math.max(...rows.map((r) => { ctx.font = `700 ${size}px ${BODY}`; return ctx.measureText(r).width; }), ...subs.map((r) => { ctx.font = `500 ${sub}px ${BODY}`; return ctx.measureText(r).width; }));
  const bw = pad * 2 + art + 14 * u * scale + wide;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(wobble);
  ctx.scale(k, k);
  const cloud = (grow: number) => {
    ctx.beginPath();
    ctx.roundRect(-bw / 2 - grow, -h / 2 - grow, bw + grow * 2, h + grow * 2, Math.min(h / 2, 46 * u * scale) + grow);
    if (tail) {
      const dx = tail[0] - cx, dy = tail[1] - cy, d = Math.hypot(dx, dy) || 1;
      // Two puffs on the way to the head.
      const edge = Math.min(Math.abs(bw / 2 / (dx / d || 1e-6)), Math.abs(h / 2 / (dy / d || 1e-6)));
      for (const [out, r] of [[22, 15], [56, 9]]) {
        const px = (dx / d) * (edge + out * u * scale), py = (dy / d) * (edge + out * u * scale), rr = r * u * scale + grow;
        ctx.moveTo(px + rr, py);
        ctx.arc(px, py, rr, 0, TAU);
      }
    }
  };
  ctx.fillStyle = 'rgba(12,5,38,0.42)';
  ctx.translate(7 * u * scale, 10 * u * scale);
  cloud(6 * u * scale);
  ctx.fill();
  ctx.translate(-7 * u * scale, -10 * u * scale);
  ctx.fillStyle = T.ink;
  cloud(6 * u * scale);
  ctx.fill();
  ctx.fillStyle = T.cream;
  cloud(0);
  ctx.fill();
  if (f.t < CUE.room) scribble(ctx, bw, h, u * scale, f.t, text.length);
  icon(ctx, ic, -bw / 2 + pad + art / 2 - 4 * u * scale, 0, art);
  const x = -bw / 2 + pad + art + 14 * u * scale;
  let y = -h / 2 + pad * 0.85 + size * 0.58;
  const total = text.length + (small ? small.length : 0);
  let left = Math.ceil(total * reveal);
  for (const r of rows) {
    if (left > 0) put(f, r.slice(0, left), x, y, size, { color: T.ink, weight: 700 });
    left -= r.length;
    y += size * 1.16;
  }
  y += 2 * u * scale - (size - sub) * 0.4;
  for (const r of subs) {
    if (left > 0) put(f, r.slice(0, left), x, y, sub, { color: '#5A4A86', weight: 500 });
    left -= r.length;
    y += sub * 1.2;
  }
  ctx.restore();
}

function thoughts(f: Frame) {
  const { ctx, W, H, u, t, s, tall } = f;
  // Alone on the ledge.
  const b1 = line('b1');
  if (t > b1.at - 0.1 && t < CUE.face) {
    const [hx, hy] = s.project([0, 1.1, 0]);
    const k = outBack(ramp(t, b1.at - 0.05, b1.at + 0.28)) * (1 - ramp(t, CUE.face - 0.2, CUE.face));
    bubble(f, W * (tall ? 0.5 : 0.36), H * (tall ? 0.3 : 0.4), (tall ? 860 : 640) * u, k, -0.02, 'Okay. New world.', 'Same to-do list.', 'question', 1.15, [hx * W, hy * H], clamp((t - b1.at + 0.1) / b1.dur));
  }
  if (t >= CUE.face && t < CUE.door + 0.9) {
    const gone = t >= CUE.door ? inOut(ramp(t, CUE.door, CUE.door + 0.85)) : 0;
    const press = ramp(t, CUE.pile, CUE.buried);
    f.pile = t > line('c1').at;
    const [hx, hy] = s.project([0, 1.2, 0]);
    const head: [number, number] = [hx * W, hy * H];
    const show = (x: number, y: number, seed: number, draw: (x: number, y: number, tilt: number) => void) => {
      // Crowding in, trembling; then all of it lands on him.
      const jit = press * 5 * u * (1 - gone);
      const [px, py] = gone > 0 ? s.project([walkerAt(t)[0], 2.7, walkerAt(t)[2]]) : [0.5, 0.5];
      ctx.save();
      ctx.globalAlpha = 1 - ramp(gone, 0.8, 1);
      const tx = mix(x, px * W, gone), ty = mix(y, py * H, gone), z = 1 - gone * 0.82;
      ctx.translate(tx, ty);
      ctx.scale(z, z);
      ctx.translate(-tx, -ty);
      draw(tx + Math.sin(t * 13 + seed * 5) * jit + Math.sin(t * 0.9 + seed) * 4 * u, ty + Math.cos(t * 11 + seed * 3) * jit + Math.cos(t * 0.8 + seed * 2) * 5 * u, (rnd(seed, 3) - 0.5) * 0.09);
      ctx.restore();
    };
    const main = bubbles(s.quest);
    // What lies over what: a thought stays on top long enough to be read, and then the noise may bury it.
    const heap: { over: number; draw: () => void }[] = [];
    main.forEach((b, i) => {
      if (t < b.at - 0.05) return;
      const words = b.text.length + (b.small?.length ?? 0);
      const l = line(['b2', 'b3', 'b4', 'b5', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'][i]);
      const k = outBack(ramp(t, b.at - 0.05, b.at + 0.25), 2);
      const said = clamp((t - b.at + 0.12) / (l.dur * 0.9));
      // The one being thought stands forward.
      const big = 1 + 0.09 * window01(t, b.at, b.at + l.dur + 0.2, 0.2, 0.4);
      heap.push({ over: b.at + Math.max(1.7, words / 19), draw: () => show(W * (tall ? b.tx : b.x), H * (tall ? b.ty : b.y), i, (x, y, a) => bubble(f, x, y, W * (tall ? b.tw : b.w), k * big, a * 0.5, b.text, b.small, b.icon, tall ? 1.06 : 1.16, i < 4 && t < CUE.pile ? head : null, i < 4 ? said : 1)) });
    });
    // The rest arrive faster and faster until there is no gap left.
    const n = tall ? 44 : 52;
    for (let i = 0; i < n; i += 1) {
      const born = CUE.pile + 0.9 + (CUE.buried - CUE.pile - 1.1) * (i / n) ** 0.55;
      if (t < born) break;
      const gx = (i * 0.754877 + 0.13) % 1, gy = (i * 0.569840 + 0.31) % 1;
      const text = NOISE[i % NOISE.length];
      heap.push({ over: born, draw: () => show(W * mix(0.06, 0.94, gx), H * mix(0.05, 0.95, gy), i + 20, (x, y, a) => bubble(f, x, y, (380 + rnd(i, 1) * 150) * u, outBack(ramp(t, born, born + 0.2), 2), a * 1.7, text, undefined, NOISE_ICON[i % NOISE_ICON.length], 0.86 + rnd(i, 2) * 0.35)) });
    }
    heap.sort((a, b) => a.over - b.over).forEach((h) => h.draw());
    f.pile = false;
    // Then everything goes quiet but one.
    const b6 = line('b6');
    const hush = window01(t, CUE.buried, CUE.door + 0.4, 0.7, 0.4);
    if (hush > 0) {
      ctx.fillStyle = `rgba(28,20,44,${0.8 * hush})`;
      ctx.fillRect(0, 0, W, H);
    }
    const k = outBack(ramp(t, b6.at - 0.1, b6.at + 0.3), 1.4) * (1 - ramp(t, CUE.door - 0.05, CUE.door + 0.2));
    bubble(f, W / 2, H * 0.47, (tall ? 900 : 900) * u, k, Math.sin(t * 1.4) * 0.008, 'Where do I even start?', undefined, 'question', tall ? 1.45 : 1.75, null, clamp((t - b6.at + 0.1) / (b6.dur * 0.9)));
  }
}

/** The whole heap of it, on his back: up to the door, through it, across the room, and into the crystal. */
function burden(f: Frame) {
  const { ctx, W, H, u, t, s, tall } = f;
  if (t < CUE.door + 0.45 || t > CUE.ball) return;
  const outside = t < CUE.room, at = outside ? walkerAt(t) : carrierAt(t), base = at[1] + (outside ? 2.45 : 2.3);
  const [hx, hy] = s.project([at[0], base, at[2]]), [, hy1] = s.project([at[0], base + 1, at[2]]);
  if (hx < -1 || hx > 2) return;
  const one = Math.min((hy - hy1) * H, (tall && !outside ? 0.13 : t > 80 ? 0.19 : 1) * H);
  const close = t > 80 ? 1 : 1 - ramp(one / H, 0.3, 0.42);
  if (close <= 0 || one <= 0) return;
  const [bx, by] = s.project(BALL);
  const names: readonly IconName[] = ['groceries', 'exam', 'slime', 'book', 'letter', 'sock', 'gift', 'wand', 'plant', 'question', 'slime', 'letter', 'book', 'groceries'];
  const rows = [4, 4, 3, 2, 1];
  // Squeezing through a doorway that was not made for this.
  const squeeze = outside ? inOut(ramp(t, CUE.room - 2.0, CUE.room - 1.2)) : 1 - outBack(ramp(t, CUE.room + 0.1, CUE.room + 0.9), 2.4);
  let n = 0;
  rows.forEach((count, row) => {
    for (let c = 0; c < count; c += 1, n += 1) {
      const born = outBack(ramp(t, CUE.door + 0.45 + n * 0.03, CUE.door + 0.8 + n * 0.03));
      const wob = Math.sin(t * 2.6 + row * 0.5) * 0.05 * row;
      const x = hx * W + ((c - (count - 1) / 2) * 0.62 * (1 - squeeze * 0.42) + wob + (row % 2) * 0.08) * one, y = hy * H - (0.12 + row * 0.5 * (1 + squeeze * 0.3) + Math.abs(Math.sin(t * 5 + n)) * 0.02) * one;
      const go = outside ? 0 : inCubic(ramp(t, CUE.touch - 0.5 + n * 0.09, CUE.touch + 0.35 + n * 0.09));
      if (go >= 1) continue;
      const swirl = Math.sin(go * Math.PI) * one * 0.7, a = n * 1.7 + t * 3;
      const r = 0.31 * one * Math.max(0, born) * (1 - go * 0.86);
      if (r < 0.5) continue;
      ctx.globalAlpha = close;
      const px = mix(x, bx * W, go) + Math.cos(a) * swirl, py = mix(y, by * H, go) + Math.sin(a) * swirl * 0.6;
      // Flat ink while it is only a worry; the nearer the crystal, the more colour it takes.
      ctx.fillStyle = T.ink;
      ctx.beginPath(); ctx.ellipse(px, py, r * 1.13, r * 1.08, 0, 0, TAU); ctx.fill();
      const pink = ramp(go, 0.15, 0.7);
      ctx.fillStyle = pink > 0 ? `rgb(${Math.round(246 + 9 * pink)},${Math.round(241 - 90 * pink)},${Math.round(255 - 45 * pink)})` : T.cream;
      ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.95, 0, 0, TAU); ctx.fill();
      icon(ctx, names[n]!, px, py, r * 1.35);
      if (go > 0.05) { ctx.strokeStyle = `rgba(255,170,220,${(1 - go) * 0.7})`; ctx.lineWidth = 5 * u; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(mix(px, x, 0.3), mix(py, y, 0.3)); ctx.stroke(); }
    }
  });
  ctx.globalAlpha = 1;
}

// ── The plan ──────────────────────────────────────────────────────────────

/**
 * Not made up: this is what the app's own planner answered (server/src/lib/scheduler)
 * for these quests, four hours from 2:00, and a meeting at 3:45; and again at 4:45,
 * after the meeting ran half an hour over. The notes are the reasons it gives.
 */
interface Row { id: string; icon: IconName; title: string; note: string; time: string; mins: number; fixed?: boolean; /** When it drops into its place. */ in: number; done?: boolean; again?: { time: string; to: number } }

const wizard = 'wizard';
const plan = (quest: string): Row[] => [
  { id: wizard, icon: 'letter', title: quest, note: 'Due today · high priority', time: '2:00', mins: 10, in: 136.9, done: true },
  { id: 'exam', icon: 'exam', title: 'Levitation exam', note: 'Due tomorrow · high priority', time: '2:15', mins: 60, in: 125.3, done: true },
  { id: 'library', icon: 'book', title: 'Library book', note: 'Due tomorrow', time: '3:20', mins: 20, in: 125.9, done: true },
  { id: 'council', icon: 'star', title: 'Guild council', note: 'From your calendar', time: '3:45', mins: 30, fixed: true, in: 124.3 },
  { id: 'groceries', icon: 'groceries', title: 'Groceries', note: 'Due tomorrow', time: '4:15', mins: 30, in: 126.5, again: { time: '5:15', to: 5 } },
  { id: 'count', icon: 'slime', title: 'Count the slimes', note: 'Slime farm · step 1', time: '4:50', mins: 25, in: 129.8, again: { time: '4:45', to: 4 } },
  { id: 'feed', icon: 'slime', title: 'Feed the slimes', note: 'Slime farm · step 2', time: '5:20', mins: 25, in: 130.1, again: { time: '9:00', to: 6 } },
];

interface Tag { due: string; heavy: number; time: string; first: 'HIGH' | 'MEDIUM' | 'LOW' }
interface Quest { id: string; icon: IconName; title: string; tag: Tag }
const quests = (quest: string): Quest[] => [
  { id: wizard, icon: 'letter', title: quest, tag: { due: 'Today', heavy: 3, time: '10 min', first: 'HIGH' } },
  { id: 'exam', icon: 'exam', title: 'Levitation exam', tag: { due: 'Tomorrow', heavy: 4, time: '1 h', first: 'HIGH' } },
  { id: 'slime', icon: 'slime', title: 'The entire slime farm', tag: { due: 'In 2 days', heavy: 3, time: '1 h 35', first: 'MEDIUM' } },
  { id: 'groceries', icon: 'groceries', title: 'Groceries', tag: { due: 'Tomorrow', heavy: 1, time: '30 min', first: 'MEDIUM' } },
  { id: 'library', icon: 'book', title: 'Library book', tag: { due: 'Tomorrow', heavy: 1, time: '20 min', first: 'LOW' } },
];
const PRIORITY = { HIGH: '#FF5C9E', MEDIUM: '#FFB257', LOW: '#7FC8D8' } as const;

/** When each label goes on: with the word that asks for it. */
const ASK = { due: line('t2').at + 0.35, heavy: line('t2').at + 1.35, time: line('t2').at + 2.6, first: line('t2').at + 3.6 };

/** A document about one quest: plain paper until the labels go on, then thicker, warmer, more solid with each. */
function paper(f: Frame, q: Quest, cx: number, cy: number, w: number, k: number, tags: { due: number; heavy: number; time: number; first: number }, { lit = 0, alpha = 1, tilt = 0 } = {}): number {
  const { ctx, u, t } = f;
  const z = w / (560 * u), h = 330 * u * z;
  if (k <= 0.01 || alpha <= 0) return h;
  const solid = (clamp(tags.due) + clamp(tags.heavy) + clamp(tags.time) + clamp(tags.first)) / 4;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.scale(k * z, k * z);
  const W = 560 * u, H = 330 * u, x = -W / 2, y = -H / 2, deep = solid * 16 * u;
  const tone = PRIORITY[q.tag.first], on = clamp(tags.first);
  // Its thickness, once it has some.
  ctx.fillStyle = `rgba(10,4,34,${0.2 + 0.3 * solid})`;
  round(ctx, x + deep * 1.5, y + deep * 2, W, H, 20 * u); ctx.fill();
  if (deep > 0.5) { ctx.fillStyle = on > 0.5 ? tone : '#B79A7C'; for (let i = Math.ceil(deep); i > 0; i -= Math.max(1, 2 * u)) { round(ctx, x + i * 0.5, y + i, W, H, 20 * u); ctx.fill(); } }
  round(ctx, x, y, W, H, 20 * u);
  const g = ctx.createLinearGradient(0, y, 0, y + H);
  g.addColorStop(0, '#FFFAF0'); g.addColorStop(1, mixHex('#F1E7D5', '#FFE3C4', solid));
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 5 * u; ctx.strokeStyle = T.ink; ctx.stroke();
  if (lit > 0) { ctx.lineWidth = 11 * u; ctx.strokeStyle = `rgba(255,92,158,${lit})`; round(ctx, x - 9 * u, y - 9 * u, W + 18 * u, H + 18 * u, 28 * u); ctx.stroke(); }
  icon(ctx, q.icon, x + 64 * u, y + 62 * u, 82 * u);
  ctx.font = `700 ${40 * u}px ${BODY}`;
  const rows = wrap(ctx, q.title, W - 150 * u).slice(0, 2);
  rows.forEach((r, i) => put(f, i === 1 && rows.length === 2 ? r : r, x + 122 * u, y + 62 * u + (i - (rows.length - 1) / 2) * 42 * u, (rows.length > 1 ? 36 : 42) * u, { color: T.ink, weight: 700, max: W - 146 * u, least: 0.6 }));
  const cell = (i: number, kk: number, name: string, draw: (cx: number, cy: number) => void) => {
    if (kk <= 0) return;
    const cw = (W - 64 * u) / 3, px = x + 20 * u + i * (cw + 12 * u), py = y + 124 * u, s = mix(1.7, 1, outCubic(clamp(kk)));
    ctx.save();
    ctx.globalAlpha *= ramp(kk, 0, 0.3);
    ctx.translate(px + cw / 2, py + 52 * u);
    ctx.scale(s, s);
    round(ctx, -cw / 2, -52 * u, cw, 104 * u, 12 * u);
    ctx.fillStyle = ['#E3D8FF', '#CDEFEA', '#FFE6B8'][i]!;
    ctx.fill(); ctx.lineWidth = 3.5 * u; ctx.strokeStyle = T.ink; ctx.stroke();
    put(f, name, 0, -28 * u, 21 * u, { color: '#5A4A86', weight: 700, font: SIGN, align: 'center', spacing: 0.08 });
    draw(0, 14 * u);
    ctx.restore();
  };
  cell(0, tags.due, 'DUE', (a, b) => put(f, q.tag.due, a, b, 33 * u, { color: T.ink, weight: 700, align: 'center', max: (W - 64 * u) / 3 - 14 * u, least: 0.6 }));
  cell(1, tags.heavy, 'HEAVY', (a, b) => { for (let i = 0; i < 5; i += 1) { ctx.beginPath(); ctx.arc(a + (i - 2) * 27 * u, b, 10 * u, 0, TAU); ctx.fillStyle = i < q.tag.heavy ? T.ink : 'rgba(26,11,56,0.16)'; ctx.fill(); } });
  cell(2, tags.time, 'TIME', (a, b) => put(f, q.tag.time, a, b, 33 * u, { color: T.ink, weight: 700, align: 'center', max: (W - 64 * u) / 3 - 14 * u, least: 0.6 }));
  if (tags.first > 0) {
    const s = mix(2, 1, inCubic(clamp(tags.first * 1.3)));
    ctx.save();
    ctx.globalAlpha *= ramp(tags.first, 0, 0.3);
    ctx.translate(0, y + H - 46 * u);
    ctx.scale(s, s);
    round(ctx, x + 20 * u, -28 * u, W - 40 * u, 56 * u, 28 * u);
    ctx.fillStyle = tone; ctx.fill(); ctx.lineWidth = 3.5 * u; ctx.strokeStyle = T.ink; ctx.stroke();
    put(f, `${q.tag.first} PRIORITY`, 0, 2 * u, 29 * u, { color: T.ink, weight: 700, font: SIGN, align: 'center', spacing: 0.08 });
    ctx.restore();
  }
  ctx.restore();
  void t;
  return h;
}

function mixHex(a: string, b: string, k: number): string {
  const n = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(mix(n(a, i), n(b, i), k))).join(',')})`;
}

/** Inside the ball: every quest is asked the same four things. */
function labels(f: Frame) {
  const { t, W, H, u, tall, s } = f;
  if (t < CUE.labels - 0.3 || t > CUE.graph + 0.9) return;
  const all = quests(s.quest);
  const w = tall ? (W - 96 * u) / 2 : 452 * u;
  const seat = (i: number): [number, number] => {
    if (tall) return i === 4 ? [W * 0.5, H * 0.09 + w * 0.3 + 2 * (w * 0.62)] : [W * 0.5 + (i % 2 ? 0.5 : -0.5) * (w + 24 * u), H * 0.09 + w * 0.3 + Math.floor(i / 2) * (w * 0.62)];
    return i < 3 ? [W * 0.36 + i * (w + 34 * u), H * 0.21] : [W * 0.36 + (i - 2.5) * (w + 34 * u), H * 0.53];
  };
  const fwd = inOut(ramp(t, CUE.forward - 0.1, CUE.forward + 0.55)), leave = ramp(t, CUE.graph - 0.35, CUE.graph + 0.5);
  const order = [1, 2, 3, 4, 0], from = ['wizard', 'exam', 'count', 'groceries', 'library'];
  for (const i of order) {
    const q = all[i]!, [sx, sy] = seat(i), [ox, oy] = s.project(orbitAt(from[i]!, t)), take = outCubic(ramp(t, CUE.labels - 0.25 + i * 0.1, CUE.labels + 0.3 + i * 0.1)), x0 = mix(ox * W, sx, take), y0 = mix(oy * H, sy, take), born = outBack(ramp(t, CUE.labels - 0.25 + i * 0.1, CUE.labels + 0.2 + i * 0.1), 1.4), first = i === 0;
    const tag = (at: number) => ramp(t, at + i * 0.09, at + i * 0.09 + 0.24);
    const cx = tall ? W / 2 : W * 0.6, cy = tall ? H * 0.3 : H * 0.36;
    // On the way out each one shrinks to the point of light it will be.
    const away = inCubic(clamp(leave * 1.25 - i * 0.05));
    const x = mix(first ? mix(x0, cx, fwd) : x0, W / 2, away), y = mix(first ? mix(y0, cy, fwd) : y0 + Math.sin(t * 1.3 + i) * 5 * u, H / 2, away);
    const says = line('t3'), pulse = first ? window01(t, says.at, says.at + says.dur + 0.5, 0.2, 0.3) : 0;
    f.pile = fwd > 0 && !first;
    paper(f, q, x, y, w * (first ? mix(1, tall ? 1.72 : 1.75, fwd) : 1), born * (1 - away * 0.94), { due: tag(ASK.due), heavy: tag(ASK.heavy), time: tag(ASK.time), first: tag(ASK.first) }, { lit: pulse * 0.9, alpha: (first ? 1 : 1 - fwd * 0.72) * (1 - ramp(away, 0.75, 1)), tilt: (rnd(i, 5) - 0.5) * 0.07 * (1 - (first ? fwd : 0)) + Math.sin(t * 1.1 + i) * 0.008 });
    f.pile = false;
  }
  const b7 = line('b7'), k = outBack(ramp(t, b7.at - 0.05, b7.at + 0.25)) * (1 - ramp(t, line('t3').at - 0.25, line('t3').at - 0.05));
  bubble(f, tall ? W * 0.5 : W * 0.6, tall ? H * 0.56 : H * 0.76, 760 * u, k, -0.01, 'That’s the one I keep putting off.', undefined, 'letter', tall ? 1.2 : 1.25);
}

/** Out among the quests: each says its name as the path reaches it, and the number it will be done in. */
function graphNames(f: Frame) {
  const { ctx, t, u, W, H, s, tall } = f;
  if (t < CUE.graph + 0.7 || t > CUE.engine - 0.15) return;
  const name: Record<string, [IconName, string, string]> = {
    wizard: ['letter', s.quest, 'Due today'], exam: ['exam', 'Levitation exam', 'Due tomorrow'], library: ['book', 'Library book', 'Due tomorrow'], groceries: ['groceries', 'Groceries', 'Due tomorrow'],
    count: ['slime', 'Count the slimes', 'Before feeding them'], feed: ['slime', 'Feed the slimes', 'Before the slides'], slides: ['slime', 'Slime slides', 'Last, so it can wait'],
  };
  NODES.forEach((n, i) => {
    const [x, y] = s.project([n.at[0], n.at[1] + 1.5, n.at[2]]), [, y1] = s.project([n.at[0], n.at[1] + 2.5, n.at[2]]);
    const lit = ramp(t, litAt(i) - 0.25, litAt(i) + 0.05) * (1 - ramp(t, CUE.engine - 0.4, CUE.engine - 0.15));
    if (lit <= 0 || x < -0.3 || x > 1.3 || y < 0.03) return;
    const [ic, title, why] = name[n.id]!;
    // Once the path has moved on, each keeps only its number and its name.
    const last = litAt(NODES.length - 1), mini = tall ? inOut(ramp(t, last + 0.1, last + 0.7)) : 0;
    const said = Math.max(mini, ramp(t, litAt(i) + 1.0, litAt(i) + 1.3)), z = clamp(((y - y1) * H) / (105 * u), 0.78, 1.15) * (tall ? 1.1 : 1);
    ctx.save();
    ctx.globalAlpha = lit;
    ctx.font = `700 ${40 * u * z}px ${BODY}`;
    const h = mix(118, 88, said) * u * z, tw = Math.min(ctx.measureText(title).width + 6 * u, 440 * u * z), w = mix(tw + h * mix(1.95, 1.4, said), h, mini);
    const cx = x * W, cy = y * H - h * 0.3, k = outBack(clamp(lit * 1.2));
    f.pile = x < w / W / 2 || x > 1 - w / W / 2;
    ctx.translate(cx, cy);
    ctx.scale(k, k);
    ctx.fillStyle = 'rgba(16,8,52,0.9)';
    round(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fill();
    ctx.lineWidth = 4 * u; ctx.strokeStyle = i === 0 ? T.pink : '#FFD98A'; ctx.stroke();
    ctx.fillStyle = warm(ctx, -w / 2, h);
    ctx.beginPath(); ctx.arc(-w / 2 + h / 2, 0, h * 0.38, 0, TAU); ctx.fill();
    put(f, String(i + 1), -w / 2 + h / 2, 3 * u, h * 0.43, { color: T.ink, font: SIGN, weight: 800, align: 'center' });
    ctx.globalAlpha = lit * (1 - ramp(mini, 0, 0.4));
    if (mini < 0.4) put(f, title, -w / 2 + h * 1.02, mix(-17, 1, said) * u * z, 40 * u * z, { weight: 700, max: tw });
    if (said < 1) {
      ctx.globalAlpha = lit * (1 - said);
      put(f, why, -w / 2 + h * 1.02, 28 * u * z, 28 * u * z, { weight: 500, color: T.muted, max: w - h * 1.1, log: false });
      icon(ctx, ic, w / 2 - h * 0.46, 0, 58 * u * z);
    }
    f.pile = false;
    ctx.restore();
  });
}

interface Board { x: number; y: number; w: number; head: number; gap: number; z: number }

function boardAt(f: Frame): Board {
  const { W, H, u, tall } = f;
  if (tall) return { x: 36 * u, y: Math.max(48 * u, H * 0.035), w: W - 72 * u, head: 96 * u, gap: 9 * u, z: Math.min(1.42, (H - 640 * u) / (790 * u)) };
  const w = 1180 * u;
  return { x: W - w - 70 * u, y: 40 * u, w, head: 78 * u, gap: 8 * u, z: 1 };
}

/** A row is as tall as the time it takes. */
const tallness = (f: Frame, b: Board, mins: number) => (50 + mins * 1.0) * f.u * b.z;

function drawRow(f: Frame, r: Row, b: Board, x: number, y: number, w: number, h: number, { time = r.time, note = r.note, lit = false, done = false, status = '', over = 0 } = {}) {
  const { ctx, u, tall } = f;
  // Solid: it has an edge you could pick it up by.
  round(ctx, x, y + 6 * u, w, h, 12 * u);
  ctx.fillStyle = r.fixed ? '#1B5560' : done ? '#241E58' : lit ? '#B0386F' : '#17123F';
  ctx.fill();
  round(ctx, x, y, w, h, 12 * u);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  if (r.fixed) { g.addColorStop(0, '#2C7C86'); g.addColorStop(1, '#22626E'); } else if (lit) { g.addColorStop(0, '#5B48CE'); g.addColorStop(1, '#4034A4'); } else { g.addColorStop(0, done ? '#332C74' : '#3A3290'); g.addColorStop(1, done ? '#2B2566' : '#2C266F'); }
  ctx.fillStyle = g;
  ctx.fill();
  if (r.fixed) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(190,255,246,0.12)';
    ctx.lineWidth = 16 * u;
    for (let i = -h; i < w; i += 44 * u) { ctx.beginPath(); ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + h, y); ctx.stroke(); }
    ctx.restore();
    round(ctx, x, y, w, h, 12 * u);
  }
  ctx.lineWidth = (lit ? 4 : 2.5) * u;
  ctx.strokeStyle = lit ? T.pink : r.fixed ? '#8FF0E4' : T.edge;
  ctx.stroke();
  const mid = y + Math.min(h, tallness(f, b, 60)) / 2, line1 = Math.min(h, 80 * u * b.z);
  const big = Math.min((tall ? 40 : 35) * u, line1 * 0.46), sml = Math.min((tall ? 28 : 25) * u, line1 * 0.34);
  ctx.save();
  if (done) ctx.globalAlpha *= 0.8;
  if (h < 64 * u * b.z) {
    const one = Math.min((tall ? 36 : 32) * u, h * 0.56);
    put(f, time, x + 26 * u, mid, one, { font: SIGN, weight: 700, color: lit ? '#FFB3D3' : T.text });
    const at = x + (tall ? 176 : 158) * u, room = w - (at - x) - 50 * u - (tall ? 178 : 190) * u;
    icon(ctx, r.icon, at, mid, h * 0.72);
    const used = put(f, r.title, at + 50 * u, mid, one, { weight: 700, max: room * (tall ? 1 : 0.6) });
    if (!tall) put(f, note, at + 50 * u + used + 24 * u, mid + 1 * u, one * 0.76, { weight: 500, color: '#CFC9F5', max: room - used - 24 * u });
  } else {
  put(f, time, x + 26 * u, mid - sml * 0.6, big, { font: SIGN, weight: 700, color: lit ? '#FFB3D3' : T.text });
  put(f, over > 0 ? `${r.mins + Math.round(over * 30)}m` : r.mins === 60 ? '1h' : `${r.mins}m`, x + 26 * u, mid + big * 0.6, sml, { font: SIGN, weight: 500, color: over > 0 ? T.peach : '#CFC9F5' });
  const ix = x + (tall ? 176 : 158) * u, tx = ix + 50 * u, stat = (tall ? 178 : 190) * u;
  icon(ctx, r.icon, ix, mid, Math.min(60 * u, line1 * 0.7));
  put(f, r.title, tx, mid - sml * 0.6, big, { weight: 700, max: w - (tx - x) - stat });
  put(f, note, tx, mid + big * 0.6, sml, { weight: 500, color: '#CFC9F5', max: w - (tx - x) - stat });
  }
  ctx.restore();
  if (done) seal(f, x + w - 62 * u, mid, Math.min(33 * u, line1 * 0.38), 1);
  else if (r.fixed && !status) lock(f, x + w - 54 * u, mid, 24 * u);
  else put(f, status, x + w - 28 * u, mid, Math.min(27 * u, line1 * 0.33), { font: SIGN, weight: 700, align: 'right', color: status.startsWith('+') || status.startsWith('WON') ? T.peach : lit ? '#FFB3D3' : T.green, spacing: 0.04 });
}

function lock(f: Frame, x: number, y: number, r: number) {
  const { ctx } = f;
  ctx.strokeStyle = '#D9FFFA'; ctx.lineWidth = r * 0.26;
  ctx.beginPath(); ctx.arc(x, y - r * 0.25, r * 0.48, Math.PI, 0); ctx.lineTo(x + r * 0.48, y); ctx.moveTo(x - r * 0.48, y - r * 0.25); ctx.lineTo(x - r * 0.48, y); ctx.stroke();
  round(ctx, x - r * 0.75, y - r * 0.02, r * 1.5, r * 1.02, r * 0.2); ctx.fillStyle = '#D9FFFA'; ctx.fill();
}

function boardHead(f: Frame, b: Board, filled: number, right: string) {
  const { ctx, u } = f;
  round(ctx, b.x, b.y + 6 * u, b.w, b.head, 14 * u); ctx.fillStyle = '#8A3F5E'; ctx.fill();
  round(ctx, b.x, b.y, b.w, b.head, 14 * u); ctx.fillStyle = '#2A2470'; ctx.fill();
  if (filled > 0) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = warm(ctx, b.x, b.w);
    ctx.fillRect(b.x, b.y, b.w * filled, b.head);
    // Four hours, a mark for each.
    ctx.fillStyle = 'rgba(42,6,24,0.28)';
    for (let i = 1; i < 4; i += 1) if (i / 4 < filled) ctx.fillRect(b.x + (b.w * i) / 4 - 1.5 * u, b.y + b.head * 0.62, 3 * u, b.head);
    ctx.restore();
  }
  round(ctx, b.x, b.y, b.w, b.head, 14 * u);
  ctx.lineWidth = 3 * u; ctx.strokeStyle = '#FFC2DA'; ctx.stroke();
  put(f, 'TODAY', b.x + 30 * u, b.y + b.head / 2 + 2 * u, 44 * u, { font: SIGN, weight: 700, color: filled > 0.3 ? T.ink : T.text, spacing: 0.06 });
  put(f, right, b.x + b.w - 30 * u, b.y + b.head / 2 + 2 * u, 34 * u, { font: SIGN, weight: 700, align: 'right', color: filled > 0.97 ? T.ink : T.text });
}

function tray(f: Frame, b: Board, y: number, k: number, items: readonly [string, string, number][]) {
  if (k <= 0) return;
  const { ctx, u, tall } = f, h = 58 * u * Math.min(1.25, b.z);
  ctx.save();
  ctx.globalAlpha *= k;
  round(ctx, b.x, y, b.w, h, h / 2);
  ctx.fillStyle = 'rgba(14,10,48,0.86)'; ctx.fill();
  ctx.lineWidth = 2.5 * u; ctx.strokeStyle = 'rgba(160,150,240,0.5)'; ctx.stroke();
  const lab = put(f, 'TOMORROW', b.x + 28 * u, y + h / 2 + 1 * u, 25 * u, { font: SIGN, weight: 700, color: T.muted, spacing: 0.08 });
  let x = b.x + lab + 50 * u;
  for (const [time, name, kk] of items) {
    const z = (tall ? 27 : 25) * u;
    ctx.font = `600 ${z}px ${BODY}`;
    const text = `${time}  ${name}`, w = ctx.measureText(text).width + 74 * u;
    if (kk > 0.01) {
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      ctx.scale(kk, kk);
      round(ctx, -w / 2, -h * 0.41, w, h * 0.82, h * 0.41); ctx.fillStyle = '#3A3290'; ctx.fill();
      icon(ctx, 'slime', -w / 2 + 30 * u, 0, 36 * u);
      put(f, text, -w / 2 + 54 * u, 1 * u, z, { weight: 600 });
      ctx.restore();
    }
    x += w + 14 * u;
  }
  ctx.restore();
}

/** Put together in front of you, out of the labels: what is fixed, what fits round it, what is cut, what waits, what goes first. */
function organizer(f: Frame) {
  const { ctx, t, u, s, W, H, tall } = f;
  if (t < CUE.board || t >= CUE.start) return;
  const b = boardAt(f), rows = plan(s.quest), all = quests(s.quest);
  const come = outBack(ramp(t, CUE.board, CUE.board + 0.5), 1.1);
  ctx.save();
  ctx.translate((1 - come) * W * 0.6, 0);
  const filled = inOut(ramp(t, line('t6').at + 1.0, line('t6').at + 2.5));
  boardHead(f, b, filled, filled < 0.02 ? 'How long have you got?' : filled < 0.98 ? `${Math.floor(filled * 4)}h ${String(Math.floor((filled * 4 % 1) * 4) * 15).padStart(2, '0')}m` : '4 hours · 2:00 to 6:00');
  const ys: number[] = [];
  let y = b.y + b.head + b.gap + 4 * u;
  for (const r of rows) { ys.push(y); y += tallness(f, b, r.mins) + b.gap; }
  const trayY = y + 4 * u;
  const toRow = inOut(ramp(t, rows[0]!.in - 0.5, rows[0]!.in));
  const held = window01(t, CUE.first, rows[0]!.in - 0.1, 0.4, 0.3);
  f.pile = held > 0.02;
  rows.forEach((r, i) => {
    if (t > r.in + 0.3) return;
    ctx.save();
    ctx.setLineDash([12 * u, 10 * u]);
    ctx.lineWidth = 2.5 * u;
    ctx.strokeStyle = 'rgba(170,160,250,0.42)';
    ctx.fillStyle = 'rgba(16,12,52,0.5)';
    round(ctx, b.x, ys[i]!, b.w, tallness(f, b, r.mins), 12 * u);
    ctx.globalAlpha = ramp(t, line('t6').at + 1.0 + i * 0.12, line('t6').at + 1.4 + i * 0.12);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  });
  const later = ramp(t, line('t8').at + 3.3, line('t8').at + 3.7), waits = line('t8').at + 4.3;
  tray(f, b, trayY, later, [['9:00', 'Slime slides', outBack(ramp(t, waits + 0.35, waits + 0.7))]]);
  rows.forEach((r, i) => {
    if (t < r.in) return;
    const k = outBack(ramp(t, r.in, r.in + 0.36), 1.5), h = tallness(f, b, r.mins), yy = ys[i]!;
    ctx.save();
    ctx.translate(b.x + b.w / 2, yy + h / 2);
    ctx.scale(mix(0.84, 1, k), mix(0.5, 1, k));
    ctx.translate(-b.x - b.w / 2, -yy - h / 2);
    ctx.globalAlpha = ramp(t, r.in, r.in + 0.12);
    drawRow(f, r, b, b.x, yy, b.w, h, { lit: i === 0, status: i === 0 ? 'NOW' : r.fixed ? '' : i === 1 && t > rows[0]!.in ? 'NEXT' : 'ON TIME' });
    const shine = 1 - ramp(t, r.in, r.in + 0.6);
    if (shine > 0) { round(ctx, b.x, yy, b.w, h, 12 * u); ctx.fillStyle = `rgba(255,220,238,${shine * 0.6})`; ctx.fill(); }
    ctx.restore();
  });
  f.pile = false;
  ctx.restore();

  // The documents wait their turn, stacked in the open place on the board; each flies to its row when its reason comes up.
  const body = trayY - b.y - b.head;
  const wait: { id: string; until: number; to: number; x: number; y: number }[] = [
    { id: 'exam', until: rows[1]!.in - 0.45, to: 1, x: 0.24, y: 0.22 }, { id: 'library', until: rows[2]!.in - 0.45, to: 2, x: 0.76, y: 0.24 },
    { id: 'groceries', until: rows[4]!.in - 0.45, to: 4, x: 0.25, y: 0.76 }, { id: 'slime', until: CUE.split + 2.0, to: -1, x: 0.75, y: 0.77 },
  ];
  const full = { due: 1, heavy: 1, time: 1, first: 1 };
  wait.forEach((q, i) => {
    const doc = all.find((a) => a.id === q.id)!, born = outBack(ramp(t, CUE.board + 0.35 + i * 0.12, CUE.board + 0.75 + i * 0.12));
    if (t > q.until + 0.5) return;
    const go = q.to < 0 ? 0 : inOut(ramp(t, q.until, q.until + 0.45)), swell = q.to < 0 ? inOut(ramp(t, CUE.split + 0.1, CUE.split + 0.6)) : 0;
    const w = Math.min(b.w * 0.4, 440 * u) * (1 + swell * 0.28);
    const ox = mix(b.x + b.w * q.x, b.x + b.w / 2, swell) + Math.sin(t * 1.2 + i * 2) * 5 * u, oy = mix(b.y + b.head + body * q.y, b.y + b.head + body * 0.74, swell) + Math.cos(t * 1.4 + i) * 5 * u;
    const cut = q.to < 0 ? ramp(t, CUE.split + 1.55, CUE.split + 1.7) : 0;
    const gap = q.to < 0 ? outCubic(ramp(t, CUE.split + 1.65, CUE.split + 2.4)) : 0;
    f.pile = true;
    if (q.to < 0 && gap > 0) return;
    paper(f, doc, mix(ox, b.x + b.w / 2, go), q.to < 0 ? oy : mix(oy, ys[q.to]! + tallness(f, b, rows[q.to]!.mins) / 2, go), w * (1 - go * 0.55), born, full, { alpha: 1 - ramp(go, 0.75, 1), tilt: (rnd(i, 5) - 0.5) * 0.12 * (1 - go) * (1 - swell) });
    if (cut > 0 && cut <= 1) {
      ctx.strokeStyle = '#FFF3C4'; ctx.lineWidth = 9 * u;
      for (const c of [-0.17, 0.17]) { ctx.beginPath(); ctx.moveTo(ox + w * c + 8 * u, oy - w * 0.36 * cut); ctx.lineTo(ox + w * c - 8 * u, oy + w * 0.36 * cut); ctx.stroke(); }
    }
    f.pile = false;
  });
  // Three steps where there was one mountain.
  const steps: [string, string, number, number][] = [['Count', '25 min', rows[5]!.in - 0.4, 5], ['Feed', '25 min', rows[6]!.in - 0.4, 6], ['Slides', '45 min', waits, 7]];
  const cutAt = CUE.split + 1.65;
  steps.forEach(([name, mins, leave, to], i) => {
    if (t < cutAt || t > leave + 0.45) return;
    const k = outBack(ramp(t, cutAt, cutAt + 0.35), 1.6), go = inOut(ramp(t, leave, leave + 0.42)), w = Math.min(300 * u, b.w * 0.29), h = 170 * u;
    const ox = b.x + b.w / 2 + (i - 1) * (w + 22 * u) * k, oy = b.y + b.head + body * (0.36 + 0.02 * i);
    const ty = to === 7 ? trayY + 28 * u : ys[to]! + tallness(f, b, 25) / 2;
    ctx.save();
    ctx.translate(mix(ox, b.x + b.w / 2, go), mix(oy, ty, go));
    ctx.scale(1 - go * 0.6, 1 - go * 0.6);
    ctx.globalAlpha = 1 - ramp(go, 0.75, 1);
    round(ctx, -w / 2 + 6 * u, -h / 2 + 12 * u, w, h, 18 * u); ctx.fillStyle = PRIORITY.MEDIUM; ctx.fill();
    round(ctx, -w / 2, -h / 2, w, h, 18 * u); ctx.fillStyle = '#FFF2DC'; ctx.fill(); ctx.lineWidth = 5 * u; ctx.strokeStyle = T.ink; ctx.stroke();
    icon(ctx, 'slime', -w / 2 + 58 * u, 0, 78 * u);
    f.pile = true;
    put(f, name, -w / 2 + 108 * u, -20 * u, 44 * u, { color: T.ink, weight: 700, max: w - 120 * u });
    put(f, mins, -w / 2 + 108 * u, 30 * u, 31 * u, { color: '#5A4A86', weight: 600 });
    f.pile = false;
    ctx.restore();
  });

  // The one that has been waiting longest, and the reason it goes first.
  if (held > 0 || (t > CUE.first && t < rows[0]!.in)) {
    ctx.fillStyle = `rgba(10,5,36,${0.62 * held})`;
    ctx.fillRect(0, 0, W, H);
    const w = Math.min(b.w * 0.86, 820 * u), k = outBack(ramp(t, CUE.first, CUE.first + 0.45)), cy = b.y + b.head + body * 0.4;
    const x = b.x + b.w / 2, yy = mix(cy, ys[0]! + tallness(f, b, 10) / 2, toRow);
    const h = paper(f, all[0]!, x, yy, w * (1 - toRow * 0.55), k, full, { lit: 0.9 * (1 - toRow), alpha: 1 - ramp(toRow, 0.75, 1) });
    const why = ramp(t, line('t9').at + 1.3, line('t9').at + 1.7) * (1 - ramp(toRow, 0, 0.25));
    if (why > 0) {
      ctx.save();
      ctx.globalAlpha = why;
      const text = 'Why first? Due today, high priority, and ten minutes finishes it.', size = (tall ? 34 : 32) * u;
      ctx.font = `600 ${size}px ${BODY}`;
      const lines = balanced(ctx, text, w - 70 * u), hh = lines.length * size * 1.3 + 36 * u, ty = cy + h / 2 + 48 * u + (1 - outCubic(why)) * 20 * u;
      round(ctx, x - w / 2, ty, w, hh, 22 * u); ctx.fillStyle = 'rgba(28,20,78,0.96)'; ctx.fill(); ctx.lineWidth = 3 * u; ctx.strokeStyle = T.pink; ctx.stroke();
      lines.forEach((r, i) => put(f, r, x, ty + 18 * u + size * 0.68 + i * size * 1.3, size, { weight: 600, align: 'center' }));
      ctx.restore();
    }
  }
  if (t > rows[0]!.in + 0.7) startButton(f, b.x + b.w / 2, tall ? H * 0.8 : H * 0.905, outBack(ramp(t, rows[0]!.in + 0.7, rows[0]!.in + 1.0)), ramp(t, CUE.start - 0.25, CUE.start), 'START');
}

// ── Doing it ──────────────────────────────────────────────────────────────

/** One quest after another, stamped. */
function doing(f: Frame) {
  const { ctx, t, u, W, H, s, tall } = f;
  const strip = (from: number, to: number, ic: IconName, title: string, sub: string, hit: number, gain: string, high = false) => {
    if (t < from || t >= to) return;
    const w = tall ? W - 80 * u : 960 * u, h = 150 * u, x = tall ? 40 * u : 90 * u, y = high ? (tall ? 90 : 70) * u : H - h - (tall ? 220 : 80) * u;
    const k = outBack(ramp(t, from, from + 0.3), 1.2);
    ctx.save();
    ctx.translate((k - 1) * (w + x), 0);
    panel(f, x, y, w, h, { alpha: 0.97 });
    icon(ctx, ic, x + 82 * u, y + h / 2, 92 * u);
    put(f, title, x + 150 * u, y + h * 0.36, 48 * u, { weight: 700, max: w - 330 * u });
    put(f, sub, x + 150 * u, y + h * 0.7, 32 * u, { weight: 500, color: T.muted, font: SIGN, max: w - 330 * u });
    if (t > hit - 0.2) {
      ctx.globalAlpha = ramp(t, hit - 0.2, hit - 0.05);
      seal(f, x + w - 96 * u, y + h / 2, 62 * u, mix(2.6, 1, inCubic(ramp(t, hit - 0.2, hit))));
    }
    ctx.restore();
    burst(f, x + w - 96 * u, y + h / 2, ramp(t, hit, hit + 0.8));
    xp(f, gain, tall ? W * 0.5 : x + w + 220 * u, y + h * 0.4 + (tall ? (high ? 210 : -130) : 0) * u, ramp(t, hit + 0.05, to + 0.1));
  };
  strip(CUE.start, CUE.exam, 'letter', s.quest, t > CUE.start + 1.9 ? 'Sent' : '2:00 · 10 minutes', CUE.start + 2.6, '+2 XP');
  strip(CUE.exam, CUE.book, 'exam', 'Levitation exam', t > CUE.exam + 1.2 ? 'Left the ground' : '2:15 · 1 hour', CUE.exam + 1.75, '+22 XP');
  strip(CUE.book, CUE.late, 'book', 'Library book', t > CUE.book + 1.45 ? 'Returned, and it let go' : '3:20 · 20 minutes', CUE.book + 1.75, '+1 XP', true);
}

// ── The meeting that runs over, and after ─────────────────────────────────

function slipped(f: Frame) {
  const { ctx, t, u, W, H, s, tall } = f;
  if (t < CUE.late || t >= CUE.desk) return;
  const b = boardAt(f), rows = plan(s.quest);
  const come = outBack(ramp(t, CUE.late, CUE.late + 0.4), 1.1), away = inOut(ramp(t, CUE.replan + 1.9, CUE.replan + 2.2));
  const over = smooth(ramp(t, CUE.late + 0.9, CUE.late + 2.5)), back = ramp(t, CUE.replan, CUE.replan + 0.75), home = inOut(back);
  if (away < 1) {
    ctx.save();
    ctx.translate((1 - come) * W * 0.6 + away * W * 0.8, 0);
    const late = over * tallness(f, b, 0) * 1.1 * (1 - home);
    // The same wobble as the day that fell over at the start.
    const fear = window01(t, CUE.late + 1.6, CUE.replan + 0.2, 1.2, 0.2);
    const now = 15 + Math.round(over * 30);
    boardHead(f, b, 1, t > CUE.replan + 0.4 ? 'Re-planned just now' : `It’s 4:${String(now).padStart(2, '0')}`);
    const ys: number[] = [];
    let y = b.y + b.head + b.gap + 4 * u;
    rows.forEach((r) => { ys.push(y); y += tallness(f, b, r.mins) + b.gap; });
    const trayY = y + 4 * u;
    // Where things go the second time: the slots under the meeting, filled again from the top.
    const slotY = [ys[4]!, ys[4]! + tallness(f, b, 25) + b.gap];
    const sent = ramp(t, CUE.replan + 0.5, CUE.replan + 0.85);
    tray(f, b, trayY, 1, t < CUE.replan ? [['9:00', 'Slime slides', 1]] : [['9:00', 'Feed the slimes', outBack(sent)], ['9:30', tall ? 'Slides' : 'Slime slides', 1]]);
    rows.forEach((r, i) => {
      const h = tallness(f, b, r.mins);
      let yy = ys[i]!, x = 0, a = 0, alpha = 1;
      if (i > 3) {
        yy += late;
        x = Math.sin(t * 19 + i) * fear * (i - 3) * 2.4 * u + fear * (i - 3) ** 2 * 9 * u;
        a = fear * (i - 3) * 0.011 + Math.sin(t * 17 + i * 2) * fear * 0.004;
        const to = r.again!.to === 6 ? trayY : slotY[r.again!.to - 4]!;
        yy = mix(yy, to, home); x *= 1 - home; a *= 1 - home;
        if (r.again!.to === 6) alpha = 1 - ramp(back, 0.55, 0.95);
      }
      if (alpha <= 0) return;
      const hh = i === 3 ? h + late : h;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(b.x + b.w / 2 + x, yy + hh / 2);
      ctx.rotate(a);
      ctx.translate(-b.x - b.w / 2, -yy - hh / 2);
      f.pile = fear > 0.02 || (back > 0 && back < 1);
      const next = i === 5 && back > 0.9, fell = i > 3 && over > 0.5 && back <= 0;
      drawRow(f, r, b, b.x, yy, b.w, hh, { done: r.done || (i === 3 && back > 0.6), lit: next, time: back > 0.5 && r.again ? r.again.time : r.time, over: i === 3 && back < 0.6 ? over : 0, status: i === 3 ? (over > 0 && back <= 0.6 ? `+${Math.round(over * 30)} MIN` : '') : next ? 'NOW' : fell ? 'WON’T FIT' : 'ON TIME' });
      f.pile = false;
      if (r.done) {
        // What's done stays done.
        const sh = window01(t, CUE.replan + 0.7 + i * 0.1, CUE.replan + 1.3 + i * 0.1, 0.15, 0.4);
        if (sh > 0) { round(ctx, b.x, yy, b.w, hh, 12 * u); ctx.lineWidth = 5 * u; ctx.strokeStyle = `rgba(255,125,190,${sh})`; ctx.stroke(); }
      }
      ctx.restore();
    });
    ctx.restore();
  }

  const b8 = line('b8'), t10 = line('t10'), b9 = line('b9');
  const no = outBack(ramp(t, b8.at - 0.05, b8.at + 0.25)) * (1 - ramp(t, t10.at - 0.7, t10.at - 0.5));
  bubble(f, tall ? W * 0.6 : 330 * u, tall ? H * 0.71 : H * 0.36, tall ? 620 * u : 560 * u, no, 0.02, 'Oh no. Not again.', undefined, 'question', tall ? 1.35 : 1.35, tall ? [W * 0.3, H * 0.8] : [300 * u, H * 0.62]);
  if (t > CUE.replan - 1.1 && t < CUE.replan + 0.5) {
    ctx.save();
    ctx.globalAlpha = 1 - ramp(t, CUE.replan + 0.15, CUE.replan + 0.5);
    startButton(f, b.x + b.w / 2, tall ? H * 0.42 : H * 0.6, outBack(ramp(t, CUE.replan - 1.1, CUE.replan - 0.75)), ramp(t, CUE.replan - 0.25, CUE.replan + 0.15), 'RE-PLAN');
    ctx.restore();
  }
  if (t > CUE.replan) burst(f, b.x + b.w / 2, tall ? H * 0.42 : H * 0.6, ramp(t, CUE.replan, CUE.replan + 1.1), 44, 1100);

  if (t >= CUE.replan + 2.2) {
    const [hx, hy] = s.project([-1.6, 2.3, -4.8]), k = outBack(ramp(t, b9.at - 0.05, b9.at + 0.22)) * (1 - ramp(t, CUE.desk - 1.6, CUE.desk - 1.4));
    bubble(f, hx * W + (tall ? 60 : -40) * u, Math.max(110 * u, hy * H - 250 * u), 420 * u, k, -0.02, 'That’s it?', undefined, 'question', 1.35, [hx * W, hy * H]);
  }
}

// ── The end ───────────────────────────────────────────────────────────────

/** Where his first quest's name sits in the pictures of the app, in the page's own pixels (720 by 860). */
const TYPED = { x: 37, y: 224, w: 610, h: 19 }, PREVIEW = { x: 75.5, y: 540, w: 560, h: 20 }, PLANNED = { x: 160, y: 544, w: 340, h: 20 };

/** The real app: his real list going in, and what comes out. */
function appScreen(f: Frame) {
  const { ctx, t, u, W, H, s, tall } = f;
  if (t < CUE.screen - 0.05 || t >= CUE.title) return;
  const k = outBack(ramp(t, CUE.screen, CUE.screen + 0.5), 1.1), swap = ramp(t, CUE.route - 0.12, CUE.route + 0.28), out = inCubic(ramp(t, CUE.title - 0.3, CUE.title));
  const w = tall ? W - 76 * u : 1120 * u, h = tall ? Math.min(H * 0.66, w * 1.15) : 830 * u, z = w / 720;
  const x = tall ? W / 2 - w / 2 : W - w - 64 * u, y = (tall ? H * 0.07 : 44 * u) + (1 - k + out) * H;
  const typed = clamp((t - CUE.screen - 0.35) / 2.6) * 4, n = Math.min(3, Math.floor(typed));
  const room = 860 - h / z;
  // The page scrolls along with what is being added to it, then to the plan.
  const top = clamp(mix(60, 205, inOut(ramp(t, CUE.screen + 1.2, CUE.screen + 2.8))), 0, room), top2 = clamp(mix(90, 330, inOut(ramp(t, CUE.route + 0.3, CUE.route + 1.4))), 0, room);
  ctx.save();
  round(ctx, x - 14 * u, y - 14 * u, w + 28 * u, h + 28 * u, 30 * u);
  ctx.fillStyle = '#A6ACD0'; ctx.shadowColor = 'rgba(4,6,26,0.7)'; ctx.shadowBlur = 80 * u; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 5 * u; ctx.strokeStyle = T.ink; ctx.stroke();
  round(ctx, x, y, w, h, 18 * u);
  ctx.clip();
  const own = s.quest !== SAMPLE_QUEST;
  let up = top;
  const over = (at: { x: number; y: number; w: number; h: number }, text: string, back: string, size: number, font: string, weight: number, color = '#F4F6FF') => {
    ctx.fillStyle = back;
    ctx.fillRect(x + at.x * z, y + (at.y - up - at.h / 2) * z, at.w * z, at.h * z);
    put(f, text, x + at.x * z, y + (at.y - up) * z, size * z, { font, weight, color, max: at.w * z, log: false });
  };
  ctx.drawImage(s.cast.list[n]!, x, y - up * z, w, 860 * z);
  // The line going in is typed a letter at a time.
  const part = clamp((typed - n) * 1.25), full = [`${own ? s.quest : 'Reply to that email'} 10m by today !high`, 'Study for the math test 45m by tomorrow !high', 'Groceries 30m by sun', 'Group project slides 40m by mon'];
  const MONO = '"Courier New", "Liberation Mono", monospace';
  if (own || n === 0) over(TYPED, n === 0 ? full[0]!.slice(0, Math.ceil(full[0]!.length * part)) : full[0]!, '#04051A', 14, MONO, 400);
  if (n > 0 && part < 1) over({ ...TYPED, y: TYPED.y + n * 21.2 }, full[n]!.slice(0, Math.ceil(full[n]!.length * part)), '#04051A', 14, MONO, 400);
  if (own) over(PREVIEW, s.quest, '#141A42', 14.5, BODY, 600);
  if (swap > 0) {
    ctx.globalAlpha = swap;
    up = top2;
    ctx.drawImage(s.cast.route, x, y - up * z, w, 860 * z);
    if (own) over(PLANNED, s.quest, '#1F2963', 14.5, BODY, 600);
    // The first line of the plan is the only thing to look at.
    const g = window01(t, CUE.route + 0.7, CUE.title, 0.4, 0.1);
    if (g > 0) { ctx.globalAlpha = g; ctx.lineWidth = 5 * u; ctx.strokeStyle = '#FFD23A'; round(ctx, x + 20 * z, y + (524 - up) * z, 680 * z, 62 * z, 8 * u); ctx.stroke(); }
  }
  ctx.restore();
}

function ownDesk(f: Frame) {
  const { t, u, W, H, s, tall } = f, l = line('b10');
  const k = outBack(ramp(t, l.at - 0.05, l.at + 0.25)) * (1 - ramp(t, CUE.screen - 0.15, CUE.screen + 0.05));
  if (k <= 0.01) return;
  const [hx, hy] = s.project([0, 4.2, -0.6]);
  bubble(f, W * (tall ? 0.5 : 0.27), H * (tall ? 0.22 : 0.27), 620 * u, k, -0.02, l.text, undefined, 'letter', tall ? 1.3 : 1.35, [hx * W, hy * H]);
}

function title(f: Frame) {
  const { ctx, t, u, W, H, s, tall } = f;
  if (t < CUE.title) return;
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(8,8,34,0.72)');
  shade.addColorStop(0.44, 'rgba(8,8,34,0.62)');
  shade.addColorStop(0.62, 'rgba(8,8,34,0.05)');
  shade.addColorStop(1, 'rgba(8,8,34,0.4)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  const lines = tall ? ['FOCUS', 'GUILD'] : ['FOCUS GUILD'];
  const size = (tall ? 262 : 228) * u, top = tall ? H * 0.13 : H * 0.165;
  lines.forEach((word, row) => {
    const y = top + row * size * 0.96;
    ctx.font = `800 ${size}px ${SIGN}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const gap = size * 0.03, letters = Array.from(word), widths = letters.map((c) => ctx.measureText(c).width + gap), total = widths.reduce((a, c) => a + c, 0) - gap;
    let x = W / 2 - total / 2;
    if (s.log) s.log({ text: word, x, y: y - size * 0.4, w: total, h: size * 0.8, pile: false });
    letters.forEach((c, i) => {
      const at = CUE.title + (i + row * 5) * 0.045, k = outBack(ramp(t, at, at + 0.4), 1.8);
      ctx.save();
      ctx.translate(x + widths[i]! / 2, y);
      ctx.scale(k, k);
      ctx.rotate((1 - k) * 0.5);
      const g = ctx.createLinearGradient(0, -size * 0.4, 0, size * 0.42);
      g.addColorStop(0, '#FFF6E0'); g.addColorStop(0.48, '#FFC9DC'); g.addColorStop(0.52, '#FF8FBE'); g.addColorStop(1, '#FFC05A');
      ctx.lineJoin = 'round';
      ctx.lineWidth = 28 * u; ctx.strokeStyle = T.ink; ctx.strokeText(c, -widths[i]! / 2, 0);
      ctx.shadowColor = 'rgba(255,120,180,0.55)'; ctx.shadowBlur = 44 * u;
      ctx.fillStyle = g; ctx.fillText(c, -widths[i]! / 2, 0);
      ctx.restore();
      x += widths[i]!;
    });
  });
  const under = top + (tall ? size * 1.72 : size * 0.78), f2 = line('f2'), a = ramp(t, f2.at + 0.75, f2.at + 1.2);
  ctx.globalAlpha = a;
  put(f, 'tells you what to do now.', W / 2, under + (1 - outCubic(a)) * 24 * u, (tall ? 66 : 68) * u, { weight: 600, align: 'center', max: W - 60 * u });
  ctx.globalAlpha = ramp(t, CUE.credit, CUE.credit + 0.6);
  put(f, 'Built by a student with ADHD. Free.', W / 2, under + 92 * u, (tall ? 44 : 42) * u, { weight: 500, align: 'center', color: '#DCD5FF', max: W - 60 * u });
  ctx.globalAlpha = 1;
}

/** The guild's stamp: a ringed planet pressed in magenta. */
function seal(f: Frame, x: number, y: number, r: number, k: number, rot = -0.2) {
  const { ctx } = f;
  if (k <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(k, k);
  ctx.strokeStyle = '#FF4FA8';
  ctx.fillStyle = 'rgba(255,61,168,0.2)';
  ctx.lineWidth = r * 0.13;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.lineWidth = r * 0.05;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#FF7DBE';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#FFD3EA';
  ctx.lineWidth = r * 0.1;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.62, r * 0.19, -0.35, 0, TAU); ctx.stroke();
  ctx.restore();
}

function startButton(f: Frame, x: number, y: number, k: number, press: number, label: string) {
  const { ctx, u } = f;
  const size = 58 * u;
  ctx.font = `700 ${size}px ${SIGN}`;
  ctx.letterSpacing = `${size * 0.08}px`;
  const w = ctx.measureText(label).width + 150 * u, h = 118 * u;
  ctx.letterSpacing = '0px';
  ctx.save();
  ctx.translate(x, y);
  const push = 1 - Math.sin(clamp(press * 1.0) * Math.PI) * 0.09;
  ctx.scale(k * push, k * push);
  round(ctx, -w / 2, -h / 2, w, h, h / 2);
  ctx.shadowColor = 'rgba(255,122,184,0.9)';
  ctx.shadowBlur = (40 + press * 60) * u;
  ctx.fillStyle = warm(ctx, -w / 2, w);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 4 * u;
  ctx.strokeStyle = '#FFE3EE';
  ctx.stroke();
  put(f, label, size * 0.04, 4 * u, size, { font: SIGN, weight: 700, color: T.ink, align: 'center', spacing: 0.08 });
  if (press > 0) {
    ctx.globalAlpha = 1 - press;
    ctx.lineWidth = 8 * u;
    round(ctx, -w / 2 - press * 70 * u, -h / 2 - press * 70 * u, w + press * 140 * u, h + press * 140 * u, h);
    ctx.strokeStyle = '#FFE3EE';
    ctx.stroke();
  }
  ctx.restore();
}

/** Crystals thrown from a point. */
function burst(f: Frame, x: number, y: number, k: number, n = 26, reach = 520) {
  if (k <= 0 || k >= 1) return;
  const { ctx, u } = f;
  ctx.save();
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU + rnd(i, 1) * 0.5, r = outCubic(k) * reach * u * (0.4 + rnd(i, 2) * 0.8);
    const s = (12 + rnd(i, 3) * 22) * u * (1 - k * k);
    ctx.save();
    ctx.translate(x + Math.cos(a) * r, y + Math.sin(a) * r + k * k * 160 * u);
    ctx.rotate(a + k * 4 * (rnd(i, 4) - 0.5));
    ctx.fillStyle = ['#FF6FB1', '#FFC2E0', '#A68DFF', '#8FE3FF', '#FFB27A'][i % 5];
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.6); ctx.lineTo(s * 0.7, 0); ctx.lineTo(0, s * 1.6); ctx.lineTo(-s * 0.7, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function xp(f: Frame, text: string, x: number, y: number, k: number) {
  if (k <= 0 || k >= 1) return;
  const { ctx, u } = f;
  ctx.save();
  ctx.globalAlpha = 1 - ramp(k, 0.75, 1);
  const s = outBack(ramp(k, 0, 0.2), 2.2);
  ctx.translate(x, y - outCubic(k) * 70 * u);
  ctx.scale(s, s);
  ctx.lineWidth = 16 * u;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = T.ink;
  ctx.font = `800 ${86 * u}px ${SIGN}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(text, 0, 0);
  put(f, text, 0, 0, 86 * u, { font: SIGN, weight: 800, color: warm(ctx, -180 * u, 360 * u), align: 'center' });
  ctx.restore();
}

/** The first world's words, and the line before the title: written low on the frame, as the voice says them. */
function captions(f: Frame) {
  const { ctx, t, u, W, H, tall } = f;
  const l = lineAt(t);
  if (!l || l.who !== 'me' || !(t < CUE.tear + 0.4 || l.id === 'f1')) return;
  const hand = t < CUE.tear + 0.4;
  const size = (tall ? 66 : hand ? 60 : 56) * u;
  const weight = hand ? 400 : 700;
  const font = hand ? HAND : BODY;
  ctx.font = `${weight} ${size}px ${font}`;
  const rows = balanced(ctx, l.text, Math.min(W - 110 * u, 1300 * u));
  const out = 1 - ramp(t, l.at + l.dur + 0.45, l.at + l.dur + 0.68);
  const base = H - (tall ? 290 : 84) * u - (rows.length - 1) * size * 1.16;
  const come = out * ramp(t, l.at - 0.2, l.at + 0.1);
  if (hand) {
    // A strip of paper, cut by hand and laid over the drawing.
    const w = Math.max(...rows.map((r) => ctx.measureText(r).width)) + 110 * u, h = rows.length * size * 1.16 + 46 * u, n = l.at * 10;
    const j = (i: number) => (rnd(n, i) - 0.5) * 16 * u;
    ctx.save();
    ctx.globalAlpha = come;
    ctx.translate(W / 2, base + ((rows.length - 1) * size * 1.16) / 2 + (1 - come) * 14 * u);
    ctx.rotate((rnd(n, 9) - 0.5) * 0.016);
    const cut = (o: number) => { ctx.beginPath(); ctx.moveTo(-w / 2 + j(1) + o, -h / 2 + j(2) * 0.6 + o); ctx.lineTo(w / 2 + j(3) + o, -h / 2 + j(4) * 0.6 + o); ctx.lineTo(w / 2 + j(5) + o, h / 2 + j(6) * 0.6 + o); ctx.lineTo(-w / 2 + j(7) + o, h / 2 + j(8) * 0.6 + o); ctx.closePath(); };
    cut(7 * u); ctx.fillStyle = 'rgba(4,2,14,0.5)'; ctx.fill();
    cut(0); ctx.fillStyle = '#1F1940'; ctx.fill();
    ctx.lineWidth = 3 * u; ctx.lineJoin = 'round'; ctx.strokeStyle = '#B5AADF'; ctx.stroke();
    ctx.restore();
  } else {
    const g = ctx.createLinearGradient(0, base - 110 * u, 0, H);
    g.addColorStop(0, 'rgba(6,3,20,0)');
    g.addColorStop(0.44, `rgba(6,3,20,${0.95 * come})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, base - 110 * u, W, H);
  }
  // Word by word, just ahead of the voice.
  const total = l.text.length;
  let used = 0;
  rows.forEach((row, i) => {
    ctx.font = `${weight} ${size}px ${font}`;
    let x = W / 2 - ctx.measureText(row).width / 2;
    const y = base + i * size * 1.16;
    for (const word of row.split(' ')) {
      const at = l.at - 0.1 + (used / total) * l.dur * 0.92;
      const k = ramp(t, at, at + 0.16);
      if (k > 0) {
        ctx.globalAlpha = k * out;
        put(f, word, x, y + (1 - k) * 12 * u, size, { weight, font, color: hand ? '#EFEAFF' : '#F4EFFF' });
      }
      ctx.font = `${weight} ${size}px ${font}`;
      x += ctx.measureText(`${word} `).width;
      used += word.length + 1;
    }
  });
  ctx.globalAlpha = 1;
}

/** Paint the words and flat pictures for time `t`. */
export function paintOverlay(ctx: Ctx, W: number, H: number, t: number, s: Stage) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, W, H);
  const tall = H > W * 1.1;
  const u = tall ? Math.min(W / 1080, H / 1700) : Math.min(W / 1920, H / 1080);
  const f: Frame = { ctx, W, H, u, tall, t, s, pile: false };
  if (t < CUE.tear + 0.6) {
    captions(f);
    return;
  }
  // Worries have no colour either, until the door lets some in.
  inkColour(ramp(t, CUE.room - 1.7, CUE.room - 0.5));
  thoughts(f);
  burden(f);
  inkColour(1);
  labels(f);
  graphNames(f);
  organizer(f);
  doing(f);
  slipped(f);
  ownDesk(f);
  appScreen(f);
  title(f);
  captions(f);
  const l = lineAt(t);
  if (l && l.who !== 'me') dialog(f, l);
}
