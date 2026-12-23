/** Small ink pictures for bubbles and rows, each drawn in a 64 by 64 box centred on the origin. */

type Ctx = CanvasRenderingContext2D;
export type IconName = 'groceries' | 'exam' | 'slime' | 'book' | 'letter' | 'sock' | 'gift' | 'wand' | 'plant' | 'question' | 'break' | 'star';

const INK = '#1A0B38';

/** 1 is every colour as it is, 0 none: they are drawn in the world the film is in. */
let colour = 1;
export function inkColour(k: number) {
  colour = k;
}
const tint = (c: string): string => {
  if (colour >= 1 || c[0] !== '#') return c;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number], l = r * 0.3 + g * 0.55 + b * 0.15;
  return `rgb(${[r, g, b].map((v) => Math.round(l + (v - l) * colour)).join(',')})`;
};

function shape(ctx: Ctx, d: string, fill: string, w = 4) {
  const p = new Path2D(d);
  ctx.fillStyle = tint(fill);
  ctx.fill(p);
  if (w) {
    ctx.lineWidth = w;
    ctx.strokeStyle = INK;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke(p);
  }
}

const DRAW: Record<IconName, (c: Ctx) => void> = {
  groceries(c) {
    shape(c, 'M-26,14 L-18,-14 Q8,-26 28,-4 L26,14 Z', '#FFD36B');
    shape(c, 'M-26,14 L26,14 L26,24 L-26,24 Z', '#F2B33D');
    for (const [x, y, r] of [[-6, 2, 5], [12, 4, 6], [2, -10, 3.5]]) shape(c, `M${x - r},${y} a${r},${r} 0 1 0 ${r * 2},0 a${r},${r} 0 1 0 ${-r * 2},0`, '#E09A2C', 2.5);
  },
  exam(c) {
    shape(c, 'M-4,-28 Q22,-22 16,6 Q12,20 -4,26 Q-20,10 -16,-8 Q-14,-22 -4,-28 Z', '#8FE3FF');
    shape(c, 'M-4,-18 L-6,30 M-5,-4 L8,-12 M-5,8 L8,0 M-5,2 L-13,-4', 'transparent', 3.5);
  },
  slime(c) {
    shape(c, 'M-28,20 Q-30,-20 0,-22 Q30,-20 28,20 Q14,26 0,21 Q-14,26 -28,20 Z', '#5BE6A0');
    shape(c, 'M-11,-2 a3.4,5 0 1 0 .1,0 M11,-2 a3.4,5 0 1 0 .1,0', INK, 1);
    shape(c, 'M-18,-10 Q-14,-16 -8,-16', 'transparent', 3.5);
  },
  book(c) {
    shape(c, 'M-26,-24 L22,-24 L26,-18 L26,22 L-22,22 L-26,18 Z', '#B0527A');
    shape(c, 'M-22,2 L26,2 L26,12 L-22,12 Z', '#FFF3D8');
    shape(c, 'M-20,2 l5,8 l5,-8 l5,8 l5,-8 l5,8 l5,-8 l5,8 l5,-8 l5,8 l4,-8', '#FFFFFF', 3);
    shape(c, 'M-10,-11 a3,4 0 1 0 .1,0 M12,-11 a3,4 0 1 0 .1,0', '#FFE27A', 2.5);
  },
  letter(c) {
    shape(c, 'M-28,-18 L28,-18 L28,20 L-28,20 Z', '#FFF3D8');
    shape(c, 'M-28,-18 L0,6 L28,-18', '#EADFC4');
    shape(c, 'M-7,5 a7,7 0 1 0 14,0 a7,7 0 1 0 -14,0', '#FF5FA8', 3);
  },
  sock(c) {
    shape(c, 'M-12,-28 L12,-28 L12,4 Q26,8 24,20 Q14,28 -2,22 Q-14,16 -12,2 Z', '#A68DFF');
    shape(c, 'M-12,-28 L12,-28 L12,-18 L-12,-18 Z', '#FFF3D8');
  },
  gift(c) {
    shape(c, 'M-24,-6 L24,-6 L24,24 L-24,24 Z', '#FF8A6B');
    shape(c, 'M-28,-14 L28,-14 L28,-3 L-28,-3 Z', '#FFB27A');
    shape(c, 'M0,-14 L0,24 M0,-14 Q-20,-34 -14,-16 M0,-14 Q20,-34 14,-16', 'transparent', 5);
  },
  wand(c) {
    shape(c, 'M-26,22 L8,-12 L14,-6 L-20,28 Z', '#8C5A3C');
    shape(c, 'M16,-30 L20,-18 L32,-14 L20,-10 L16,2 L12,-10 L0,-14 L12,-18 Z', '#FFE27A', 3.5);
  },
  plant(c) {
    shape(c, 'M-16,6 L16,6 L11,28 L-11,28 Z', '#C2543A');
    shape(c, 'M0,6 Q-26,2 -24,-20 Q-4,-18 0,2 Q2,-24 24,-24 Q24,-2 0,6 Z', '#8FD05A');
  },
  question(c) {
    c.font = '800 62px "Atkinson Hyperlegible Next Variable", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = tint('#FF5FA8');
    c.strokeStyle = INK;
    c.lineWidth = 9;
    c.lineJoin = 'round';
    c.strokeText('?', 0, 3);
    c.fillText('?', 0, 3);
  },
  break(c) {
    shape(c, 'M-20,-8 L14,-8 L12,18 Q10,24 2,24 L-8,24 Q-16,24 -18,18 Z', '#57D9C7');
    shape(c, 'M14,-2 Q28,-2 25,8 Q22,14 13,13', 'transparent', 4);
    shape(c, 'M-10,-15 Q-15,-21 -9,-28 M3,-15 Q-2,-21 4,-28', 'transparent', 3.5);
  },
  star(c) {
    shape(c, 'M0,-28 L8,-9 L28,-8 L12,5 L18,25 L0,13 L-18,25 L-12,5 L-28,-8 L-8,-9 Z', '#FFD36B');
  },
};

export function icon(ctx: Ctx, name: IconName, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 64, size / 64);
  DRAW[name](ctx);
  ctx.restore();
}
