/**
 * Everything drawn over the second world: thought bubbles, the robots and what
 * they say, the plan's rows, stamps, the dragon, the title. And the words for
 * the first world. Every spoken line is written here too, so the film can be
 * followed with the sound off.
 *
 * Sizes are in "u": one u is a pixel on a 1920 by 1080 frame, and on a tall
 * frame a pixel of a 1080-wide one, so a phone gets larger words, not smaller.
 */

import { CUE, line, lineAt, type Line, type Speaker } from './timeline';
import { clamp, inCubic, inOut, mix, outBack, outCubic, ramp, rnd, smooth, TAU, window01 } from './ease';
import { icon, type IconName } from './icons';
import type { Cast, Picture } from './sprites';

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

function put(f: Frame, text: string, x: number, y: number, size: number, { color = T.text as string | CanvasGradient, weight = 600, font = BODY, align = 'left' as CanvasTextAlign, max = 0, spacing = 0, log = true } = {}): number {
  const { ctx } = f;
  let px = size;
  const set = () => {
    ctx.font = `${weight} ${px}px ${font}`;
    ctx.letterSpacing = `${spacing * px}px`;
  };
  set();
  let w = ctx.measureText(text).width;
  if (max && w > max) {
    px *= Math.max(0.72, max / w);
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

function sprite(ctx: Ctx, p: Picture, x: number, feet: number, height: number, { squash = 0, tilt = 0, flip = false, alpha = 1 } = {}) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, feet);
  ctx.rotate(tilt);
  ctx.scale((1 + squash) * (flip ? -1 : 1), 1 - squash);
  ctx.drawImage(p, -height / 2, -height * (470 / 512), height, height);
  ctx.restore();
}

// ── The robots talk ───────────────────────────────────────────────────────

const NAMES: Record<Exclude<Speaker, 'me'>, string> = { tock: 'TOCK', conductor: 'CONDUCTOR', knight: 'KNIGHT', engineer: 'ENGINEER' };

/** How loud the voice is right now, near enough to move a body to. */
function talking(l: Line, t: number): number {
  const s = t - l.at;
  if (s < 0 || s > l.dur) return 0;
  return Math.abs(Math.sin(s * 11.3)) * (0.6 + 0.4 * Math.sin(s * 4.1));
}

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

interface Seat { x: number; feet: number; size: number }

function speakerSeat(f: Frame): Seat {
  const { W, H, u, tall } = f;
  return tall ? { x: W * 0.5, feet: H - 440 * u, size: 600 * u } : { x: 300 * u, feet: H - 70 * u, size: 860 * u };
}

function speakers(f: Frame) {
  const { ctx, t, s, u, W } = f;
  const seat = speakerSeat(f);
  const cast: [string, Picture, boolean][] = [
    ['d1', s.cast.conductor, false], ['k1', s.cast.knight, true], ['e1', s.cast.engineer, false], ['d2', s.cast.conductor, false], ['t3', t < 100.6 ? s.cast.tock.happy : s.cast.tock.wink, false],
  ];
  for (const [id, p, flip] of cast) {
    const l = line(id);
    const inK = outBack(ramp(t, l.at - 0.42, l.at + 0.02), 1.3);
    const outK = inCubic(ramp(t, l.at + l.dur + 0.36, l.at + l.dur + 0.62));
    if (t < l.at - 0.42 || outK >= 1) continue;
    const v = talking(l, t);
    sprite(ctx, p, mix(-W * 0.35, seat.x, inK) - outK * W * 0.5, seat.feet + Math.sin(t * 2.3) * 8 * u, seat.size, { squash: -v * 0.028, tilt: Math.sin(t * 3.1) * 0.012 + v * 0.012, flip });
  }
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
    b(line('b5').at, 'book', 'Library book. Overdue.', 'It bites now.', 0.815, 0.52, 0.31, 0.64, 0.88, 0.66),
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
  if (t >= CUE.face && t < CUE.door + 1.1) {
    const gone = t >= CUE.door ? outCubic(ramp(t, CUE.door, CUE.door + 1.0)) : 0;
    const press = ramp(t, CUE.pile, CUE.buried);
    f.pile = t > line('c1').at;
    const [hx, hy] = s.project([0, 1.2, 0]);
    const head: [number, number] = [hx * W, hy * H];
    const show = (x: number, y: number, seed: number, draw: (x: number, y: number, tilt: number) => void) => {
      // Crowding in, trembling; then flung away by the light.
      const dx = x - W / 2, dy = y - H / 2, d = Math.hypot(dx, dy) || 1;
      const jit = press * 5 * u;
      const fly = gone * Math.max(W, H) * 0.95;
      ctx.globalAlpha = 1 - ramp(gone, 0.55, 1);
      draw(x + Math.sin(t * 13 + seed * 5) * jit + (dx / d) * fly + Math.sin(t * 0.9 + seed) * 4 * u, y + Math.cos(t * 11 + seed * 3) * jit + (dy / d) * fly - gone * 120 * u + Math.cos(t * 0.8 + seed * 2) * 5 * u, (rnd(seed, 3) - 0.5) * 0.09 + gone * (rnd(seed, 4) - 0.5) * 2.4);
      ctx.globalAlpha = 1;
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
      ctx.fillStyle = `rgba(9,4,32,${0.74 * hush})`;
      ctx.fillRect(0, 0, W, H);
    }
    const k = outBack(ramp(t, b6.at - 0.1, b6.at + 0.3), 1.4) * (1 - ramp(t, CUE.door - 0.05, CUE.door + 0.2));
    bubble(f, W / 2, H * 0.47, (tall ? 900 : 900) * u, k, Math.sin(t * 1.4) * 0.008, 'Where do I even start?', undefined, 'question', tall ? 1.45 : 1.75, null, clamp((t - b6.at + 0.1) / (b6.dur * 0.9)));
  }
  // They follow, smaller now, like balloons on strings.
  if (t >= CUE.door + 0.6 && t < CUE.sort + 0.6) {
    const at: readonly [number, number, number] = t < CUE.hall ? [-1.1 + inOut(ramp(t, 70.7, CUE.hall)) * 0.8, 2.1 + inOut(ramp(t, 70.7, CUE.hall)) * 0.9, 4.4 - inOut(ramp(t, 70.7, CUE.hall)) * 8.4] : [-0.4, 2.0, mix(10.8, 6.8, outCubic(ramp(t, CUE.hall, CUE.hall + 2.2)))];
    const [hx, hy] = s.project(at);
    const far = clamp(1 - ramp(t, 71.2, CUE.hall - 0.1)) * (t < CUE.hall ? 1 : 0) + (t >= CUE.hall ? 0.86 * ramp(t, CUE.hall + 0.4, CUE.hall + 1.2) : 0);
    const rise = inCubic(ramp(t, CUE.sort - 0.9, CUE.sort + 0.1));
    const names: IconName[] = ['groceries', 'exam', 'slime', 'book', 'letter'];
    names.forEach((n, i) => {
      const k = far * outBack(ramp(t, CUE.door + 0.6 + i * 0.09, CUE.door + 1 + i * 0.09)) * (1 - ramp(t, CUE.sort + 0.1, CUE.sort + 0.4));
      if (k <= 0.01) return;
      const a = -Math.PI / 2 + (i - 2) * 0.42;
      const r = (150 + (i % 2) * 34) * u;
      const x = hx * W + Math.cos(a) * r + Math.sin(t * 1.3 + i) * 8 * u, y = hy * H + Math.sin(a) * r * 0.8 + Math.cos(t * 1.1 + i * 2) * 7 * u - rise * H * 0.5;
      ctx.strokeStyle = 'rgba(241,236,255,0.6)';
      ctx.lineWidth = 2.5 * u;
      ctx.globalAlpha = k * (1 - rise);
      ctx.beginPath();
      ctx.moveTo(hx * W, hy * H);
      ctx.quadraticCurveTo(hx * W, (hy * H + y) / 2, x, y + 34 * u);
      ctx.stroke();
      ctx.globalAlpha = clamp(k * 1.3);
      ctx.fillStyle = T.ink;
      ctx.beginPath(); ctx.arc(x, y, 43 * u * k, 0, TAU); ctx.fill();
      ctx.fillStyle = T.cream;
      ctx.beginPath(); ctx.arc(x, y, 38 * u * k, 0, TAU); ctx.fill();
      icon(ctx, n, x, y, 50 * u * k);
      ctx.globalAlpha = 1;
    });
  }
}

// ── The plan ──────────────────────────────────────────────────────────────

interface Row { icon: IconName; title: string; note: string; time: string; len: string; status: string; /** When it drops into its place. */ in: number; /** Its time after the plan is made again. */ again?: string; done?: number; rest?: boolean }

function plan(quest: string): Row[] {
  return [
    { icon: 'letter', title: quest, note: 'You keep putting this one off', time: '2:00', len: '10m', status: 'NOW', in: 101.9, done: 104 },
    { icon: 'exam', title: 'Practise levitating', note: 'Exam tomorrow', time: '2:15', len: '50m', status: 'NEXT', in: 86.6, done: 107 },
    { icon: 'break', title: 'Break', note: 'Not optional', time: '3:05', len: '30m', status: 'REST', in: 95.0, rest: true, done: 107.6 },
    { icon: 'slime', title: 'Count the slimes', note: 'Slime farm, step 1', time: '3:35', len: '30m', status: 'ON TIME', in: 90.5, done: 109.6 },
    { icon: 'slime', title: 'Feed the slimes', note: 'Slime farm, step 2', time: '4:10', len: '40m', status: 'ON TIME', in: 90.75, again: '4:25' },
    { icon: 'groceries', title: 'Groceries', note: 'Moon cheese, phoenix eggs', time: '5:00', len: '45m', status: 'ON TIME', in: 93.5, again: '5:10' },
  ];
}

interface Board { x: number; y: number; w: number; head: number; row: number; gap: number }

function boardAt(f: Frame, center: boolean): Board {
  const { W, H, u, tall } = f;
  if (tall) {
    const w = W - 72 * u;
    const row = Math.min(118 * u, (H * 0.5 - 190 * u) / 6.6);
    return { x: 36 * u, y: Math.max(56 * u, H * 0.045), w, head: 96 * u, row, gap: 8 * u };
  }
  const w = 1090 * u;
  return { x: center ? Math.min(W - w - 60 * u, W / 2 - 330 * u) : Math.min(W - w - 60 * u, W * 0.5 - 170 * u), y: 54 * u, w, head: 88 * u, row: 96 * u, gap: 8 * u };
}

function drawRow(f: Frame, r: Row, x: number, y: number, w: number, h: number, { time = r.time, lit = false, done = false, statusText = r.status } = {}) {
  const { ctx, u, tall } = f;
  round(ctx, x, y, w, h, 12 * u);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  if (r.rest) { g.addColorStop(0, '#1E4C55'); g.addColorStop(1, '#163A46'); } else if (lit) { g.addColorStop(0, '#4A3CB8'); g.addColorStop(1, '#33298C'); } else { g.addColorStop(0, '#2A2470'); g.addColorStop(1, '#1E1A56'); }
  ctx.fillStyle = g;
  ctx.fill();
  if (r.rest) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(87,217,199,0.16)';
    ctx.lineWidth = 18 * u;
    for (let i = -h; i < w; i += 46 * u) { ctx.beginPath(); ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + h, y); ctx.stroke(); }
    ctx.restore();
    round(ctx, x, y, w, h, 12 * u);
  }
  ctx.lineWidth = (lit ? 4 : 2.5) * u;
  ctx.strokeStyle = lit ? T.pink : r.rest ? T.teal : T.edge;
  ctx.stroke();
  const mid = y + h / 2;
  const big = Math.min((tall ? 40 : 36) * u, h * 0.4), sml = Math.min((tall ? 28 : 25) * u, h * 0.28);
  ctx.save();
  if (done) ctx.globalAlpha *= 0.72;
  put(f, time, x + 26 * u, mid - sml * 0.62, big * 0.92, { font: SIGN, weight: 700, color: lit ? T.pink : T.text });
  put(f, r.len, x + 26 * u, mid + big * 0.62, sml, { font: SIGN, weight: 500, color: T.muted });
  const ix = x + (tall ? 170 : 160) * u;
  icon(ctx, r.icon, ix, mid, Math.min(60 * u, h * 0.66));
  const tx = ix + 50 * u, stat = (tall ? 170 : 190) * u;
  put(f, r.title, tx, mid - sml * 0.62, big, { weight: 700, max: w - (tx - x) - stat });
  put(f, r.note, tx, mid + big * 0.62, sml, { weight: 500, color: T.muted, max: w - (tx - x) - stat });
  ctx.restore();
  if (done) {
    seal(f, x + w - 66 * u, mid, Math.min(34 * u, h * 0.38), 1);
  } else put(f, statusText, x + w - 28 * u, mid, Math.min(27 * u, h * 0.32), { font: SIGN, weight: 700, align: 'right', color: r.rest ? T.teal : lit ? T.pink : statusText === 'NEXT' ? T.peach : T.green, spacing: 0.04 });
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

function boardHead(f: Frame, b: Board, filled: number, right: string) {
  const { ctx, u } = f;
  round(ctx, b.x, b.y, b.w, b.head, 14 * u);
  ctx.fillStyle = '#2A2470';
  ctx.fill();
  if (filled > 0) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = warm(ctx, b.x, b.w);
    ctx.fillRect(b.x, b.y, b.w * filled, b.head);
    ctx.fillStyle = 'rgba(42,6,24,0.10)';
    for (let i = 0; i < 40; i += 1) ctx.fillRect(b.x + i * 34 * u, b.y, 12 * u, b.head);
    ctx.restore();
  }
  round(ctx, b.x, b.y, b.w, b.head, 14 * u);
  ctx.lineWidth = 3 * u;
  ctx.strokeStyle = '#FFC2DA';
  ctx.stroke();
  const dark = filled > 0.3;
  put(f, 'TODAY', b.x + 30 * u, b.y + b.head / 2 + 2 * u, 44 * u, { font: SIGN, weight: 700, color: dark ? T.ink : T.text, spacing: 0.06 });
  put(f, right, b.x + b.w - 30 * u, b.y + b.head / 2 + 2 * u, 34 * u, { font: SIGN, weight: 700, align: 'right', color: filled > 0.97 ? T.ink : T.text });
}

function sorting(f: Frame) {
  const { ctx, t, u, s, W, H, tall } = f;
  if (t < CUE.sort || t >= CUE.start) return;
  const b = boardAt(f, false);
  const come = outBack(ramp(t, CUE.sort, CUE.sort + 0.5), 1.1);
  const rows = plan(s.quest);
  ctx.save();
  ctx.translate((1 - come) * W * 0.6, 0);
  const filled = inOut(ramp(t, 81.3, 83.4));
  const mins = Math.round((filled * 240) / 15) * 15;
  const amount = `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ''}`;
  boardHead(f, b, filled, filled <= 0 ? 'How long?' : filled > 0.97 ? '4h · until 6:00' : amount);
  const rowY = (i: number) => b.y + b.head + b.gap + i * (b.row + b.gap);
  // The empty places waiting for their quests.
  rows.forEach((r, i) => {
    if (t > r.in + 0.3) return;
    ctx.save();
    ctx.setLineDash([12 * u, 10 * u]);
    ctx.lineWidth = 2.5 * u;
    ctx.strokeStyle = 'rgba(160,150,240,0.45)';
    ctx.fillStyle = 'rgba(16,12,52,0.55)';
    round(ctx, b.x, rowY(i), b.w, b.row, 12 * u);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
  // Tomorrow's tray, for what does not have to be today.
  const trayY = rowY(6) + 6 * u;
  const tray = ramp(t, 90.9, 91.3);
  if (tray > 0) {
    ctx.globalAlpha = tray;
    const items: [IconName, string, number][] = tall ? [['slime', 'Name the slimes', 90.95], ['book', 'Library book (asleep)', 95.6]] : [['slime', 'Name the slimes', 90.95], ['slime', 'Slime slides', 91.1], ['book', 'Library book (asleep)', 95.6]];
    round(ctx, b.x, trayY - 5 * u, b.w, 62 * u, 31 * u);
    ctx.fillStyle = 'rgba(14,10,48,0.82)';
    ctx.fill();
    const lab = put(f, 'TOMORROW', b.x + 26 * u, trayY + 26 * u, 26 * u, { font: SIGN, weight: 700, color: T.muted, spacing: 0.08 });
    let x = b.x + lab + 46 * u;
    for (const [ic, name, at] of items) {
      const k = outBack(ramp(t, at, at + 0.35));
      const z = (tall ? 27 : 24) * u;
      ctx.font = `600 ${z}px ${BODY}`;
      const w = ctx.measureText(name).width + 78 * u;
      if (k > 0.01) {
        ctx.save();
        ctx.translate(x + w / 2, trayY + 26 * u);
        ctx.scale(k, k);
        round(ctx, -w / 2, -26 * u, w, 52 * u, 26 * u);
        ctx.fillStyle = '#1E1A56';
        ctx.fill();
        ctx.lineWidth = 2.5 * u;
        ctx.strokeStyle = T.edge;
        ctx.stroke();
        icon(ctx, ic, -w / 2 + 34 * u, 0, 36 * u);
        put(f, name, -w / 2 + 60 * u, 1 * u, z, { weight: 600 });
        ctx.restore();
      }
      x += w + 14 * u;
    }
    ctx.globalAlpha = 1;
  }
  // The loose quests: adrift over the board until somebody deals with them.
  const loose: { icon: IconName; title: string; until: number; to: number; x: number; y: number; x2?: number; y2?: number }[] = [
    { icon: 'exam', title: 'Levitation exam', until: 86.1, to: 1, x: 0.27, y: 0.25 },
    { icon: 'slime', title: 'The entire slime farm', until: 90.0, to: 3, x: 0.7, y: 0.45 },
    { icon: 'groceries', title: 'Groceries', until: 93.0, to: 5, x: 0.28, y: 0.63, x2: 0.36, y2: 0.927 },
    { icon: 'book', title: 'Library book', until: 94.7, to: 6, x: 0.73, y: 0.78, x2: 0.72, y2: 0.454 },
    { icon: 'letter', title: s.quest, until: CUE.first - 0.1, to: 0, x: 0.37, y: 0.93, x2: 0.42, y2: 0.138 },
  ];
  const full = b.head + 6 * (b.row + b.gap);
  loose.forEach((q, i) => {
    const born = CUE.sort + 0.25 + i * 0.12;
    if (t < born || t > q.until + 0.5) return;
    if (q.to === 0 && t > q.until) return;
    const go = inOut(ramp(t, q.until, q.until + 0.5));
    const swell = 1 + 0.16 * window01(t, q.until - 1.2, q.until + 0.2, 0.4, 0.3);
    // When the slime farm needs three rows, the ones still waiting make room.
    const shift = inOut(ramp(t, 89.8, 90.4));
    const qx = mix(q.x, q.x2 ?? q.x, shift), qy = mix(q.y, q.y2 ?? q.y, shift);
    const ox = b.x + b.w * qx + Math.sin(t * 1.2 + i * 2) * 10 * u, oy = b.y + b.head * 0.6 + (full - b.head * 0.6) * qy + Math.cos(t * 1.4 + i) * 9 * u;
    const x = mix(ox, b.x + b.w / 2, go), y = mix(oy, q.to === 6 ? trayY + 20 * u : rowY(q.to) + b.row / 2, go);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rnd(i, 5) - 0.5) * 0.22 * (1 - go) + Math.sin(t * 1.7 + i) * 0.02);
    const k = outBack(ramp(t, born, born + 0.35)) * swell * (1 - 0.75 * ramp(go, 0.6, 1));
    ctx.scale(k, k);
    ctx.globalAlpha = 1 - ramp(go, 0.7, 1);
    ctx.font = `700 ${34 * u}px ${BODY}`;
    const max = b.w * 0.62;
    const tw = Math.min(ctx.measureText(q.title).width, max);
    const w = tw + 116 * u, h = 78 * u;
    // Cut crystal, not paper: a six-sided tile.
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0); ctx.lineTo(-w / 2 + 26 * u, -h / 2); ctx.lineTo(w / 2 - 26 * u, -h / 2); ctx.lineTo(w / 2, 0); ctx.lineTo(w / 2 - 26 * u, h / 2); ctx.lineTo(-w / 2 + 26 * u, h / 2); ctx.closePath();
    const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    g.addColorStop(0, '#FF9CCB'); g.addColorStop(0.5, '#D9479C'); g.addColorStop(0.5, '#C23A92'); g.addColorStop(1, '#8A2F9A');
    ctx.fillStyle = g;
    ctx.shadowColor = 'rgba(255,79,168,0.7)';
    ctx.shadowBlur = 26 * u;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 3.5 * u;
    ctx.strokeStyle = '#FFD9EC';
    ctx.stroke();
    icon(ctx, q.icon, -w / 2 + 54 * u, 0, 50 * u);
    f.pile = go > 0;
    put(f, q.title, -w / 2 + 88 * u, 1 * u, 34 * u, { weight: 700, color: '#FFFFFF', max });
    f.pile = false;
    // The engineer's cut.
    if (q.icon === 'slime') {
      const cut = window01(t, 89.45, 90.1, 0.12, 0.2);
      if (cut > 0) {
        ctx.strokeStyle = `rgba(255,240,190,${cut})`;
        ctx.lineWidth = 7 * u;
        for (const c of [-0.25, 0, 0.25]) { ctx.beginPath(); ctx.moveTo(w * c + 14 * u, -h * 0.85 * cut); ctx.lineTo(w * c - 14 * u, h * 0.85 * cut); ctx.stroke(); }
      }
    }
    ctx.restore();
  });
  // Behind the card, and dimmed: not there to be read.
  f.pile = t > CUE.first - 0.1 && t < 101.9;
  rows.forEach((r, i) => {
    if (t < r.in) return;
    const k = outBack(ramp(t, r.in, r.in + 0.36), 1.5);
    const y = rowY(i);
    ctx.save();
    ctx.translate(b.x + b.w / 2, y + b.row / 2);
    ctx.scale(mix(0.8, 1, k), mix(0.5, 1, k));
    ctx.translate(-b.x - b.w / 2, -y - b.row / 2);
    ctx.globalAlpha = ramp(t, r.in, r.in + 0.12);
    drawRow(f, r, b.x, y, b.w, b.row, { lit: i === 0, statusText: i === 1 && t < 101.9 ? 'EARLY' : r.status });
    const shine = 1 - ramp(t, r.in, r.in + 0.6);
    if (shine > 0) {
      round(ctx, b.x, y, b.w, b.row, 12 * u);
      ctx.fillStyle = `rgba(255,220,238,${shine * 0.6})`;
      ctx.fill();
    }
    ctx.restore();
  });
  ctx.restore();

  f.pile = false;

  // The one that has been waiting longest.
  const held = window01(t, CUE.first - 0.1, 101.9, 0.4, 0.25);
  if (held > 0) {
    ctx.fillStyle = `rgba(10,5,36,${0.66 * held})`;
    ctx.fillRect(0, 0, W, H);
    const cx = b.x + b.w / 2, cy = b.y + full * 0.47;
    const toRow = inOut(ramp(t, 101.45, 101.9));
    focusCard(f, cx, mix(cy, rowY(0) + b.row / 2, toRow), Math.min(b.w * 0.92, 940 * u), outBack(ramp(t, CUE.first - 0.1, CUE.first + 0.4)) * mix(1, 0.6, toRow), s.quest, 0, 1 - ramp(toRow, 0.5, 1));
  }
  if (t > 102.2) {
    // Pressed on the beat: Start.
    const k = outBack(ramp(t, 102.2, 102.5));
    const y = tall ? H * 0.66 : H * 0.86;
    startButton(f, tall ? W / 2 : b.x + b.w / 2, y, k, ramp(t, 102.95, CUE.start), 'START');
  }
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

function focusCard(f: Frame, cx: number, cy: number, w: number, k: number, quest: string, stamped: number, alpha = 1) {
  const { ctx, u, t } = f;
  if (k <= 0.01 || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  ctx.rotate(Math.sin(t * 1.3) * 0.006);
  const size = 62 * u;
  ctx.font = `700 ${size}px ${BODY}`;
  const rows = wrap(ctx, quest, w - 260 * u).slice(0, 3);
  const h = 210 * u + rows.length * size * 1.14;
  panel(f, -w / 2, -h / 2, w, h, { alpha: 1, r: 24 });
  round(ctx, -w / 2 + 5 * u, -h / 2 + 5 * u, w - 10 * u, h - 10 * u, 20 * u);
  ctx.strokeStyle = warm(ctx, -w / 2, w);
  ctx.lineWidth = 5 * u;
  ctx.stroke();
  put(f, '2:00', -w / 2 + 50 * u, -h / 2 + 62 * u, 40 * u, { font: SIGN, weight: 700, color: T.pink });
  put(f, '10 MINUTES', w / 2 - 50 * u, -h / 2 + 62 * u, 32 * u, { font: SIGN, weight: 700, color: T.peach, align: 'right', spacing: 0.06 });
  icon(ctx, 'letter', -w / 2 + 112 * u, 8 * u, 112 * u);
  rows.forEach((r, i) => put(f, r, -w / 2 + 196 * u, 10 * u + (i - (rows.length - 1) / 2) * size * 1.14, size, { weight: 700 }));
  put(f, 'The one you keep putting off', -w / 2 + 50 * u, h / 2 - 48 * u, 31 * u, { weight: 500, color: T.muted });
  if (stamped > 0) {
    const s = mix(2.6, 1, inCubic(clamp(stamped * 1.0)));
    ctx.globalAlpha = alpha * ramp(stamped, 0, 0.4);
    seal(f, w / 2 - 120 * u, h / 2 - 2 * u, 104 * u, s, -0.24);
  }
  ctx.restore();
}

// ── Doing it ──────────────────────────────────────────────────────────────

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

function doing(f: Frame) {
  const { ctx, t, u, W, H, s, tall } = f;
  if (t >= CUE.start && t < CUE.float) {
    const hit = 103.8;
    const k = t - hit;
    const jolt = k > 0 ? Math.exp(-k * 8) * 0.06 : 0;
    const cx = tall ? W / 2 : W * 0.57, cy = tall ? H * 0.34 : H * 0.44;
    focusCard(f, cx, cy + (k > 0 ? Math.exp(-k * 8) * 26 * u : 0), tall ? W - 90 * u : 980 * u, outBack(ramp(t, CUE.start, CUE.start + 0.25)) * (1 - jolt), s.quest, ramp(t, hit - 0.22, hit));
    const tx = tall ? W * 0.5 : W * 0.17, feet = tall ? H * 0.93 : H * 0.97;
    const wind = window01(t, CUE.start + 0.1, hit, 0.3, 0.1);
    sprite(ctx, k < 0 ? s.cast.tock.focused : k < 0.55 ? s.cast.tock.stamp : s.cast.tock.cheer, tx, feet - wind * 90 * u + (k > 0.55 ? -Math.abs(Math.sin((k - 0.55) * 7)) * 60 * u : 0), (tall ? 820 : 900) * u, { squash: -wind * 0.05 + (k > 0 ? Math.exp(-k * 9) * 0.16 : 0) });
    burst(f, cx + (tall ? 300 : 360) * u, cy + 90 * u, ramp(t, hit, hit + 0.9), 34, 700);
    xp(f, '+20 XP', cx, cy + (tall ? 330 : 300) * u, ramp(t, hit + 0.1, CUE.float));
  }
  const strip = (from: number, to: number, ic: IconName, title: string, sub: string, hit: number, gain: string) => {
    if (t < from || t >= to) return;
    const w = tall ? W - 80 * u : 900 * u, h = 150 * u;
    const x = tall ? 40 * u : 90 * u, y = H - h - (tall ? 200 : 80) * u;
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
    xp(f, gain, tall ? W * 0.5 : x + w + 230 * u, y + h * 0.4 - (tall ? 130 : 0) * u, ramp(t, hit + 0.05, to + 0.1));
  };
  strip(CUE.float, CUE.slimes, 'exam', 'Practise levitating', t > CUE.float + 1.0 ? 'Left the ground' : '50 minutes', 107.35, '+30 XP');
  const n = Math.min(28, Math.floor(ramp(t, CUE.slimes + 0.2, 109.6) * 28.99));
  strip(CUE.slimes, CUE.level, 'slime', 'Count the slimes', `${n} counted${n >= 28 ? ', none missing' : ''}`, 109.75, '+15 XP');

  if (t >= CUE.level && t < CUE.dragon + 0.2) {
    const k = outBack(ramp(t, CUE.level, CUE.level + 0.3), 1.4) * (1 - ramp(t, CUE.dragon - 0.1, CUE.dragon + 0.2));
    const w = tall ? W - 80 * u : 1080 * u, h = 262 * u, x = W / 2 - w / 2, y = tall ? H * 0.1 : 70 * u;
    ctx.save();
    ctx.translate(W / 2, y + h / 2);
    ctx.scale(k, k);
    ctx.translate(-W / 2, -y - h / 2);
    panel(f, x, y, w, h);
    put(f, 'LEVEL UP', W / 2, y + 74 * u, 76 * u, { font: SIGN, weight: 800, align: 'center', color: warm(ctx, W / 2 - 230 * u, 460 * u), spacing: 0.08 });
    put(f, 'Level 2 · Task Apprentice', W / 2, y + 146 * u, 38 * u, { font: SIGN, weight: 600, align: 'center' });
    const bx = x + 60 * u, bw = w - 120 * u, by = y + 194 * u;
    round(ctx, bx, by, bw, 26 * u, 13 * u);
    ctx.fillStyle = '#120E3A';
    ctx.fill();
    round(ctx, bx, by, bw * mix(0.62, 1, smooth(ramp(t, CUE.level + 0.05, CUE.level + 0.9))), 26 * u, 13 * u);
    ctx.fillStyle = warm(ctx, bx, bw);
    ctx.fill();
    ctx.restore();
    burst(f, W / 2, y + h / 2, ramp(t, CUE.level + 0.1, CUE.level + 1.2), 44, 1000);
  }
}

// ── The sneeze, and after ─────────────────────────────────────────────────

function slipped(f: Frame) {
  const { ctx, t, u, W, H, s, tall } = f;
  if (t < CUE.dragon || t >= CUE.screen) return;
  const b = boardAt(f, true);
  const rows = plan(s.quest);
  const come = outBack(ramp(t, CUE.dragon + 0.05, CUE.dragon + 0.5), 1.1);
  const back = t >= CUE.replan;
  const away = t > 121.7 ? inOut(ramp(t, 121.7, 122.2)) : 0;
  const lift = away * (b.head + 7 * (b.row + b.gap) + b.y + 60 * u);
  ctx.save();
  ctx.translate(0, (1 - come) * -H * 0.9 - (tall ? 0 : lift));
  const settle = outCubic(ramp(t, CUE.replan, CUE.replan + 0.7));
  /** Where a piece of the plan is: in place, thrown, or on its way home. */
  const piece = (i: number, y: number, h: number, draw: () => void) => {
    const fl = clamp(t - CUE.shatter, 0, 2.4);
    let x = 0, dy = 0, a = 0;
    if (fl > 0) {
      const vx = (rnd(i, 1) - 0.62) * 900, vy = -500 - rnd(i, 2) * 500;
      // It comes to rest in a heap at the foot of the frame, half on its side.
      const rest = H - (tall ? 460 : 250) * u - (y + h / 2) + rnd(i, 6) * 150 * u;
      x = vx * Math.min(fl, 1.1) * u;
      dy = Math.min(rest, (vy * fl + 1500 * fl * fl) * u);
      a = (rnd(i, 3) - 0.5) * 1.5 * Math.min(1, fl * 1.1);
      x *= 1 - settle; dy *= 1 - settle; a *= 1 - settle;
    }
    ctx.save();
    ctx.translate(b.x + b.w / 2 + x, y + h / 2 + dy);
    ctx.rotate(a);
    ctx.translate(-b.x - b.w / 2, -y - h / 2);
    f.pile = fl > 0 && settle < 1;
    draw();
    f.pile = false;
    ctx.restore();
  };
  if (away < 1) {
    if (tall) ctx.globalAlpha = 1 - away;
    rows.forEach((r, i) => {
      const y = b.y + b.head + b.gap + i * (b.row + b.gap);
      const done = r.done !== undefined;
      const next = i === 4;
      piece(i, y, b.row, () => drawRow(f, r, b.x, y, b.w, b.row, { done, lit: next && (!back || settle > 0.9), time: back && r.again ? r.again : r.time, statusText: next ? 'NOW' : back ? 'ON TIME' : r.status }));
      if (back && settle > 0.5) {
        const sh = 1 - ramp(t, CUE.replan + 0.4 + i * 0.05, CUE.replan + 1.1 + i * 0.05);
        if (sh > 0) { round(ctx, b.x, y, b.w, b.row, 12 * u); ctx.fillStyle = `rgba(255,220,238,${sh * 0.5})`; ctx.fill(); }
      }
    });
    piece(9, b.y, b.head, () => boardHead(f, b, 1, back ? 'Re-planned just now' : '3:50'));
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // The dragon.
  if (t < CUE.shatter + 2.2) {
    const inn = outCubic(ramp(t, CUE.dragon + 0.5, CUE.dragon + 1.2)), out = inCubic(ramp(t, CUE.shatter + 0.9, CUE.shatter + 1.7));
    const draw = smooth(ramp(t, 113.9, CUE.shatter - 0.08));
    const p = t < 113.9 ? s.cast.dragon.peek : t < CUE.shatter - 0.06 ? s.cast.dragon.inhale : t < CUE.shatter + 0.75 ? s.cast.dragon.sneeze : s.cast.dragon.peek;
    const size = (tall ? 880 : 1060) * u;
    const kick = t >= CUE.shatter ? Math.exp(-(t - CUE.shatter) * 5) : 0;
    ctx.save();
    ctx.translate(W + size * 0.62 - (inn - out) * size * (tall ? 0.72 : 0.78) + draw * 74 * u - kick * 150 * u, H - size * (tall ? 0.62 : 0.4) + Math.sin(t * 2) * 6 * u);
    ctx.scale(1 + draw * 0.07 * (1 - kick) , 1 + draw * 0.07 * (1 - kick));
    ctx.drawImage(p, -size / 2, -size / 2, size, size);
    ctx.restore();
    const sn = ramp(t, CUE.shatter - 0.03, CUE.shatter + 0.75);
    if (sn > 0 && sn < 1) {
      const ox = W - size * 0.55, oy = H - size * (tall ? 0.6 : 0.4);
      for (let i = 0; i < 70; i += 1) {
        const a = Math.PI + (rnd(i, 1) - 0.5) * 1.15 + 0.18, r = outCubic(sn) * (500 + rnd(i, 2) * 1500) * u;
        const sz = (14 + rnd(i, 3) * 50) * u * (1 - sn);
        ctx.fillStyle = ['#FFE27A', '#FFB27A', '#FF7566', '#FFF7DC', '#FF85B8'][i % 5];
        ctx.beginPath();
        ctx.arc(ox + Math.cos(a) * r, oy + Math.sin(a) * r, sz, 0, TAU);
        ctx.fill();
      }
    }
    if (t > 113.9 && t < CUE.shatter) {
      const x = tall ? W * 0.36 : W * 0.44, y = tall ? H * 0.6 : H * 0.84, z = 104 * u;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.06 + Math.sin(t * 30) * 0.01 * draw);
      ctx.lineJoin = 'round';
      ctx.lineWidth = 20 * u;
      ctx.strokeStyle = T.ink;
      ctx.font = `400 ${z}px ${HAND}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const say = t < 114.5 ? 'ah…' : 'ah… AH…';
      ctx.strokeText(say, 0, 0);
      put(f, say, 0, 0, z, { font: HAND, weight: 400, color: T.cream, align: 'center' });
      ctx.restore();
    }
    if (t >= CUE.shatter && t < CUE.shatter + 0.85) {
      const k = outBack(ramp(t, CUE.shatter, CUE.shatter + 0.16), 3);
      ctx.save();
      ctx.translate(W * (tall ? 0.42 : 0.36), H * (tall ? 0.45 : 0.42));
      ctx.rotate(-0.09);
      ctx.scale(k, k);
      ctx.lineWidth = 34 * u;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = T.ink;
      ctx.font = `800 ${(tall ? 220 : 280) * u}px ${SIGN}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText('CHOO!', 0, 0);
      f.pile = true;
      put(f, 'CHOO!', 0, 0, (tall ? 220 : 280) * u, { font: SIGN, weight: 800, color: '#FFE27A', align: 'center' });
      f.pile = false;
      ctx.restore();
    }
  }

  // Not again.
  const b7 = line('b7'), t4 = line('t4'), b8 = line('b8'), t5 = line('t5');
  const heroX = tall ? W * 0.27 : W * 0.15, heroFeet = H - (tall ? 420 : 60) * u, heroSize = (tall ? 520 : 760) * u;
  const heroIn = window01(t, b7.at - 0.35, t4.at - 0.15, 0.3, 0.2);
  if (heroIn > 0) {
    const y = heroFeet + (1 - outBack(heroIn, 1.2)) * heroSize;
    sprite(ctx, s.cast.member.worried, heroX, y, heroSize, { squash: 0.05 + Math.sin(t * 17) * 0.006 });
    bubble(f, tall ? W * 0.6 : W * 0.37, tall ? H * 0.52 : H * 0.36, 620 * u, outBack(ramp(t, b7.at - 0.05, b7.at + 0.25)) * (1 - ramp(t, t4.at - 0.3, t4.at - 0.12)), 0.02, 'Oh no. Not again.', undefined, 'question', tall ? 1.3 : 1.45, [heroX, heroFeet - heroSize * 0.6]);
  }
  const seat = speakerSeat(f);
  const tockIn = window01(t, t4.at - 0.35, 121.9, 0.3, 0.25);
  if (tockIn > 0) {
    const v = talking(t4, t);
    const snap = t > CUE.replan - 0.14 && t < CUE.replan + 0.4;
    sprite(ctx, snap ? s.cast.tock.stamp : t < 119.1 ? s.cast.tock.wink : s.cast.tock.proud, mix(-W * 0.3, tall ? seat.x : 270 * u, outBack(tockIn, 1.2)), seat.feet - window01(t, CUE.replan - 0.5, CUE.replan, 0.3, 0.1) * 80 * u, seat.size, { squash: -v * 0.028 + (t > CUE.replan ? Math.exp(-(t - CUE.replan) * 8) * 0.12 : 0) });
  }
  if (t > 119.0 && t < CUE.replan + 0.5) {
    ctx.globalAlpha = 1 - ramp(t, CUE.replan + 0.15, CUE.replan + 0.5);
    startButton(f, W * (tall ? 0.5 : 0.56), H * (tall ? 0.3 : 0.44), outBack(ramp(t, 119.0, 119.35)), ramp(t, CUE.replan - 0.2, CUE.replan + 0.15), 'RE-PLAN');
    ctx.globalAlpha = 1;
  }
  if (t > CUE.replan) burst(f, W * (tall ? 0.5 : 0.56), H * (tall ? 0.3 : 0.44), ramp(t, CUE.replan, CUE.replan + 1.1), 50, 1200);

  // That's it.
  if (t > 121.8) {
    const k = outBack(ramp(t, 121.85, 122.2), 1.1);
    const hx = tall ? W * 0.27 : W * 0.36, tx = tall ? W * 0.73 : W * 0.64;
    const feet = tall ? H - 430 * u : H - 236 * u, size = (tall ? 560 : 780) * u;
    sprite(ctx, t < t5.at + 0.9 ? s.cast.member.wide : s.cast.member.happy, hx, feet + (1 - k) * H, size, { squash: Math.sin(t * 2.2) * 0.01 });
    sprite(ctx, t < 123 ? s.cast.tock.proud : s.cast.tock.happy, tx, feet + (1 - k) * H * 1.1 + Math.sin(t * 2.3) * 7 * u, size * 1.02, { squash: -talking(t5, t) * 0.026 });
    bubble(f, hx, feet - size * 0.98 - 20 * u, 420 * u, outBack(ramp(t, b8.at - 0.05, b8.at + 0.22)) * (1 - ramp(t, 125.0, 125.3)), -0.02, 'That’s it?', undefined, 'question', 1.35, [hx, feet - size * 0.6]);
  }
}

// ── The end ───────────────────────────────────────────────────────────────

/** Where the first quest's name sits in the picture of the app, out of 1600 by 1000. */
const NAME_IN_SCREEN = { x: 697, y: 629, w: 400, h: 27 };

function appScreen(f: Frame) {
  const { ctx, t, u, W, H, s, tall } = f;
  if (t < CUE.screen || t >= CUE.title) return;
  const k = outBack(ramp(t, CUE.screen, CUE.screen + 0.55), 1.1);
  const push = smooth(ramp(t, CUE.screen + 0.6, CUE.title));
  const w = tall ? W * 1.72 : Math.min(W * 0.74, H * 1.2) * mix(1, 1.1, push);
  const h = w * 0.625;
  const x = tall ? W / 2 - w * 0.59 : W / 2 - w / 2, y = (tall ? H * 0.42 - h / 2 : H * 0.44 - h / 2) + (1 - k) * H;
  ctx.save();
  ctx.translate(W / 2, y + h / 2);
  ctx.rotate(mix(-0.035, 0, smooth(ramp(t, CUE.screen, CUE.screen + 1.2))));
  ctx.translate(-W / 2, -y - h / 2);
  const fx = tall ? 40 * u : x, fw = tall ? W - 80 * u : w;
  round(ctx, fx - 16 * u, y - 16 * u, fw + 32 * u, h + 32 * u, 34 * u);
  ctx.fillStyle = '#0D0930';
  ctx.shadowColor = 'rgba(255,111,177,0.55)';
  ctx.shadowBlur = 90 * u;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 4 * u;
  ctx.strokeStyle = '#8F86F0';
  ctx.stroke();
  round(ctx, fx, y, fw, h, 20 * u);
  ctx.clip();
  // Closer and closer to the first line of the plan.
  const near = tall ? 1 : mix(1, 1.62, push);
  const ax = x + w * 0.545, ay = y + h * 0.72;
  ctx.translate(ax, ay);
  ctx.scale(near, near);
  ctx.translate(-ax, -ay);
  ctx.drawImage(s.cast.screen, x, y, w, h);
  if (s.quest !== 'Reply to the wizard') {
    const q = w / 1600, n = NAME_IN_SCREEN;
    ctx.fillStyle = '#2B2473';
    ctx.fillRect(x + n.x * q, y + (n.y - n.h / 2) * q, n.w * q, n.h * q);
    put(f, s.quest, x + (n.x + 1) * q, y + n.y * q, 18.5 * q, { weight: 600, max: n.w * q, log: false });
  }
  ctx.restore();
}

function title(f: Frame) {
  const { ctx, t, u, W, H, s, tall } = f;
  if (t < CUE.title) return;
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(10,5,36,0.6)');
  shade.addColorStop(0.3, 'rgba(10,5,36,0.74)');
  shade.addColorStop(0.46, 'rgba(10,5,36,0.7)');
  shade.addColorStop(0.62, 'rgba(10,5,36,0.2)');
  shade.addColorStop(1, 'rgba(10,5,36,0.66)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  const lines = tall ? ['FOCUS', 'GUILD'] : ['FOCUS GUILD'];
  const size = (tall ? 262 : 236) * u;
  const top = tall ? H * 0.15 : H * 0.165;
  lines.forEach((word, row) => {
    const y = top + row * size * 0.96;
    ctx.font = `800 ${size}px ${SIGN}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const gap = size * 0.03;
    const letters = Array.from(word);
    const widths = letters.map((c) => ctx.measureText(c).width + gap);
    const total = widths.reduce((a, c) => a + c, 0) - gap;
    let x = W / 2 - total / 2;
    if (s.log) s.log({ text: word, x, y: y - size * 0.4, w: total, h: size * 0.8, pile: false });
    letters.forEach((c, i) => {
      const at = CUE.title + (i + row * 5) * 0.045;
      const k = outBack(ramp(t, at, at + 0.4), 1.8);
      ctx.save();
      ctx.translate(x + widths[i] / 2, y);
      ctx.scale(k, k);
      ctx.rotate((1 - k) * 0.5);
      const g = ctx.createLinearGradient(0, -size * 0.4, 0, size * 0.42);
      g.addColorStop(0, '#FFF4FA'); g.addColorStop(0.46, '#FFB0D2'); g.addColorStop(0.5, '#FF7FB6'); g.addColorStop(1, '#FFB27A');
      ctx.lineJoin = 'round';
      ctx.lineWidth = 30 * u;
      ctx.strokeStyle = T.ink;
      ctx.strokeText(c, -widths[i] / 2, 0);
      ctx.shadowColor = 'rgba(255,79,168,0.8)';
      ctx.shadowBlur = 50 * u;
      ctx.fillStyle = g;
      ctx.fillText(c, -widths[i] / 2, 0);
      ctx.restore();
      x += widths[i];
    });
  });
  burst(f, W / 2, top + (tall ? size * 0.5 : 0), ramp(t, CUE.title, CUE.title + 1.4), 60, 1500);
  const under = top + (tall ? size * 1.72 : size * 0.78);
  const f2 = line('f2');
  const a = ramp(t, f2.at + 0.75, f2.at + 1.2);
  ctx.globalAlpha = a;
  const say = tall ? ['tells you what to do now.'] : ['tells you what to do now.'];
  say.forEach((r, i) => put(f, r, W / 2, under + i * 74 * u + (1 - outCubic(a)) * 24 * u, (tall ? 66 : 68) * u, { weight: 600, align: 'center', max: W - 60 * u }));
  const c = ramp(t, CUE.credit, CUE.credit + 0.6);
  ctx.globalAlpha = c;
  put(f, 'Built by a student with ADHD. Free.', W / 2, under + 92 * u, (tall ? 44 : 42) * u, { weight: 500, align: 'center', color: '#DCD5FF', max: W - 60 * u });
  ctx.globalAlpha = 1;

  // The guild turns out to see you in.
  const t6 = line('t6');
  const feet = H - (tall ? 450 : 56) * u;
  const z = tall ? 390 * u : 520 * u;
  const cast: [Picture, number, number, number, boolean][] = tall
    ? [[s.cast.conductor, 0.17, 0.92, -190, false], [s.cast.engineer, 0.82, 0.95, -200, false], [s.cast.knight, 0.86, 0.92, 90, false], [s.cast.member.happy, 0.2, 0.98, 80, false], [t < t6.at - 0.1 ? s.cast.tock.cheer : s.cast.tock.wink, 0.52, 1.22, 70, false]]
    : [[s.cast.conductor, 0.11, 0.94, -10, false], [s.cast.knight, 0.89, 1, -10, false], [s.cast.engineer, 0.735, 1, -10, false], [s.cast.member.happy, 0.27, 1.0, 0, false], [t < t6.at - 0.1 ? s.cast.tock.cheer : s.cast.tock.wink, 0.5, 1.12, 10, false]];
  cast.forEach(([p, x, k, dy, flip], i) => {
    const at = CUE.title + 0.9 + i * 0.14;
    const up = outBack(ramp(t, at, at + 0.45), 1.5);
    if (t < at) return;
    const hop = t < 134.4 ? Math.abs(Math.sin((t - CUE.title) * 5.236 + i * 0.8)) * 26 * u : 0;
    sprite(ctx, p, W * x, feet + dy * u + (1 - up) * z * 1.3 - hop + Math.sin(t * 2 + i) * 5 * u, z * k, { flip, squash: i === 4 ? -talking(t6, t) * 0.03 : 0 });
  });
  const b = outBack(ramp(t, t6.at - 0.1, t6.at + 0.2), 1.3);
  if (b > 0.01 && t > t6.at - 0.1) {
    const bw = 470 * u, bh = 112 * u, bx = tall ? W * 0.5 - bw / 2 : W * 0.5 + 70 * u, by = tall ? feet - z * 1.42 : H * 0.462;
    ctx.save();
    ctx.translate(bx + 40 * u, by + bh);
    ctx.scale(b, b);
    ctx.translate(-bx - 40 * u, -by - bh);
    ctx.fillStyle = T.ink;
    round(ctx, bx - 6 * u, by - 6 * u, bw + 12 * u, bh + 12 * u, 60 * u);
    ctx.fill();
    ctx.beginPath(); ctx.moveTo(bx + 44 * u, by + bh); ctx.lineTo(bx + 20 * u, by + bh + 46 * u); ctx.lineTo(bx + 112 * u, by + bh); ctx.fill();
    ctx.fillStyle = T.cream;
    round(ctx, bx, by, bw, bh, 54 * u);
    ctx.fill();
    ctx.beginPath(); ctx.moveTo(bx + 54 * u, by + bh - 4 * u); ctx.lineTo(bx + 32 * u, by + bh + 32 * u); ctx.lineTo(bx + 98 * u, by + bh - 4 * u); ctx.fill();
    put(f, t6.text, bx + bw / 2, by + bh / 2 + 2 * u, 50 * u, { weight: 700, color: T.ink, align: 'center' });
    ctx.restore();
  }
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
  const g = ctx.createLinearGradient(0, base - 150 * u, 0, H);
  g.addColorStop(0, 'rgba(6,3,20,0)');
  g.addColorStop(0.44, `rgba(6,3,20,${0.95 * out * ramp(t, l.at - 0.2, l.at + 0.1)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, base - 150 * u, W, H);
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
        put(f, word, x, y + (1 - k) * 12 * u, size, { weight, font, color: '#F4EFFF' });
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
  thoughts(f);
  sorting(f);
  if (t > CUE.sort) speakers(f);
  doing(f);
  slipped(f);
  appScreen(f);
  title(f);
  captions(f);
  const l = lineAt(t);
  if (l && l.who !== 'me' && l.id !== 't6' && (l.id !== 't5' || t < CUE.screen)) dialog(f, l);
}
