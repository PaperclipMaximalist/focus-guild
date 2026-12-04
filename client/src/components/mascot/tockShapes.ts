/**
 * The pieces of Tock (the guild courier) that both drawings share: the
 * palette, the head's outlines and the LED face. Kept apart from the full
 * figure (courier.ts, loaded only when a page shows it) so the small head
 * mark in the top bar (tockMark.ts) costs the first load almost nothing.
 *
 * Ported from design/mascots/tock/courier.js; the shapes are the drawing's own.
 * Head coordinates: the origin is the centre of the dome's rim.
 */

/** The LED faces Tock can show. */
export const TOCK_FACES = ['idle', 'happy', 'delighted', 'proud', 'focused', 'sleepy', 'worried', 'wink'] as const;
export type TockFace = (typeof TOCK_FACES)[number];

/** The full figure's poses: hero (waving a slip), cheer (all rings closed), stamp (a quest sealed). */
export const TOCK_POSES = ['hero', 'cheer', 'stamp'] as const;
export type TockPose = (typeof TOCK_POSES)[number];

export type Point = readonly [number, number];

export const C = {
  ink: '#0B0722', inkI: '#170F3D',
  ind: '#2F2479', indS: '#1C1552', indD: '#120D36', indL: '#5444B8', indH: '#7A68E0',
  suit: '#251C55', suitS: '#150F35', suitL: '#3A2E80',
  lav: '#EFEBFD', lavS: '#B9AEE6', lavD: '#8A7EC8',
  br: '#E9B24F', brS: '#A86F2A', brL: '#FFE7A8', brD: '#6A4316',
  mag: '#FF3DA8', magC: '#FFE6F4', magS: '#B51B76', led: '#FFC4E6',
  cy: '#79E4FF', cyC: '#F0FDFF', vi: '#A68DFF', viC: '#F2EDFF',
  glassA: '#3A2F96', glassB: '#17104A', glassC: '#07041A',
  gl: '#D9D1F7', glS: '#A396DB', glD: '#7568B8',          // lavender-white one value down, for gloves, gauntlets and plates
  wd: '#5B2340', wdS: '#36122A', wdL: '#A0507A',           // dark maroon lacquer: the seal's knob and handle
  leg: '#3A2D82', legS: '#211955', legL: '#5A4AB0',
} as const;
/** One decimal place: keeps the markup short. */
export const R = (n: number): number => Math.round(n * 10) / 10;
export const rad = (a: number): number => a * Math.PI / 180;
/** Point p turned by a degrees about c. */
export const rot = (p: Point, a: number, c: Point): [number, number] => { const s = Math.sin(rad(a)), k = Math.cos(rad(a)); const x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * k - y * s, c[1] + x * s + y * k]; };

// ================= HEAD (local coords: origin = centre of the dome's rim) =================
export const DOME = 'M-92,0 C-93,-64 -56,-112 0,-113 C56,-112 93,-64 92,0 A92,14 0 0 1 -92,0 Z';
// ears: a dark solid shell with the neon run just inside its edge; the right tip is folded over
export const EAR_L = 'M-86,-56 Q-98,-100 -91,-140 Q-88,-151 -78,-145 Q-54,-127 -30,-104 Z';
export const EAR_R = 'M30,-104 Q52,-122 72,-136 Q80,-140 86,-134 Q90,-126 88,-112 Q90,-86 86,-56 Z';
export const EAR_RF = 'M73,-134 Q80,-141 87,-138 Q95,-133 100,-121 Q101,-115 97,-113 Q93,-121 86,-125 Q79,-128 73,-134 Z';
export const EAR_Li = 'M-77,-72 Q-85,-104 -82,-128 Q-63,-114 -47,-101';
export const EAR_Ri = 'M45,-101 Q60,-112 74,-122 Q78,-104 77,-72';
export const COLLAR = 'M-95,0 A95,14 0 0 0 95,0 L91,9 C72,28 34,34 8,35 C-36,35 -74,29 -92,10 Z';

/**
 * The LED marks for a face. core: the crisp marks with their catch-lights;
 * otherwise plain silhouettes for a glow pass. plain: no blush (the small mark).
 */
export function faceMarks(f: TockFace, core: boolean, plain = false): string {
  // core = true -> crisp LED marks (+ catch-lights); false -> silhouettes for the glow passes
  const L = -30, Rr = 30, Y = -64;
  const bean = (cx: number, cy: number, s = 1) => { const w = 11 * s, t = 16 * s, b = 16 * s;
    return `<path d="M${R(cx - w)},${R(cy - t + 5)} Q${R(cx - w)},${R(cy - t)} ${R(cx - w + 6)},${R(cy - t)} L${R(cx + w - 5)},${R(cy - t - 1)} Q${R(cx + w)},${R(cy - t - 1)} ${R(cx + w)},${R(cy - t + 5)} L${R(cx + w)},${R(cy + 4)} Q${R(cx + w)},${R(cy + b)} ${R(cx)},${R(cy + b)} Q${R(cx - w)},${R(cy + b)} ${R(cx - w)},${R(cy + 4)} Z"/>`; };
  const catch_ = (cx: number, cy: number, s = 1) => {
    return core ? `<g fill="#fff" stroke="none"><rect x="${R(cx - 7 * s)}" y="${R(cy - 12 * s)}" width="${R(5 * s)}" height="${R(9 * s)}" rx="${R(2.5 * s)}"/><circle cx="${R(cx + 5 * s)}" cy="${R(cy + 8 * s)}" r="${R(1.8 * s)}"/></g>` : ''; };
  const cat = (w: number, y: number) => `<path d="M${-2 * w},${y} q${w / 2},${w * 0.9} ${w},0 q${w / 2},${w * 0.9} ${w},0" fill="none" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  const arcUp = (cx: number, cy: number, w: number) => `<path d="M${cx - w / 2},${cy + 5} Q${cx},${cy - 13} ${cx + w / 2},${cy + 5}" fill="none" stroke-width="7.5" stroke-linecap="round"/>`;
  const arcDn = (cx: number, cy: number, w: number) => `<path d="M${cx - w / 2},${cy - 4} Q${cx},${cy + 11} ${cx + w / 2},${cy - 4}" fill="none" stroke-width="7" stroke-linecap="round"/>`;
  const star = (cx: number, cy: number, r: number) => `<path d="M${cx},${cy - r} Q${cx + r * 0.2},${cy - r * 0.2} ${cx + r},${cy} Q${cx + r * 0.2},${cy + r * 0.2} ${cx},${cy + r} Q${cx - r * 0.2},${cy + r * 0.2} ${cx - r},${cy} Q${cx - r * 0.2},${cy - r * 0.2} ${cx},${cy - r} Z"/>`;
  const slash = (cx: number, cy: number) => `<path d="M${cx - 6},${cy + 3} l4,-6 M${cx},${cy + 3} l4,-6 M${cx + 6},${cy + 3} l4,-6" fill="none" stroke-width="2.2" stroke-linecap="round"/>`;
  const blush = core && !plain ? slash(-56, -42) + slash(52, -46) : '';
  switch (f) {
    case 'happy': return arcUp(L, Y + 2, 26) + arcUp(Rr, Y, 26) +
      `<path d="M-10,-44 L10,-45 Q9,-31 0,-31 Q-9,-31 -10,-44 Z" stroke-width="2" stroke-linejoin="round"/>` + blush;
    case 'delighted': return star(L, Y, 19) + star(Rr, Y - 2, 21) +
      `<path d="M-15,-46 L15,-47 Q14,-26 0,-26 Q-14,-26 -15,-46 Z" stroke-width="2" stroke-linejoin="round"/>` +
      (core ? `<path d="M-7,-33 Q0,-38 7,-33 Q6,-28 0,-28 Q-6,-28 -7,-33 Z" fill="${C.mag}" stroke="none"/>` : '') +
      star(-66, -92, 6) + star(64, -98, 5) + blush;
    case 'proud': return arcDn(L, Y + 2, 24) + arcDn(Rr, Y, 24) +
      `<path d="M-8,-42 Q4,-34 16,-46" fill="none" stroke-width="5" stroke-linecap="round"/>` + star(58, -92, 8) + blush;
    case 'focused': return `<path d="M${L - 13},${Y - 6} L${L + 12},${Y - 1} L${L + 12},${Y + 9} Q${L},${Y + 15} ${L - 13},${Y + 8} Z" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<path d="M${Rr + 13},${Y - 6} L${Rr - 12},${Y - 1} L${Rr - 12},${Y + 9} Q${Rr},${Y + 15} ${Rr + 13},${Y + 8} Z" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<rect x="-7" y="-42" width="14" height="5" rx="2.5"/>` + catch_(L + 2, Y + 8, 0.6) + catch_(Rr + 2, Y + 8, 0.6);
    case 'sleepy': return `<path d="M${L - 13},${Y + 6} Q${L},${Y + 12} ${L + 13},${Y + 6}" fill="none" stroke-width="6" stroke-linecap="round"/>` +
      `<path d="M${Rr - 13},${Y + 6} Q${Rr},${Y + 12} ${Rr + 13},${Y + 6}" fill="none" stroke-width="6" stroke-linecap="round"/>` +
      `<ellipse cx="0" cy="-38" rx="4" ry="5"/>` +
      `<path d="M50,-96 h11 l-11,12 h11 M66,-114 h8 l-8,9 h8" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'worried': return `<ellipse cx="${L}" cy="${Y + 3}" rx="10" ry="12"/><ellipse cx="${Rr}" cy="${Y + 3}" rx="10" ry="12"/>` +
      (core ? `<g fill="#fff" stroke="none"><circle cx="${L - 3}" cy="${Y - 2}" r="3"/><circle cx="${Rr - 3}" cy="${Y - 2}" r="3"/></g>` : '') +
      `<path d="M${L - 14},${Y - 18} L${L + 10},${Y - 26} M${Rr - 10},${Y - 26} L${Rr + 14},${Y - 18}" fill="none" stroke-width="4.5" stroke-linecap="round"/>` +
      `<path d="M-14,-38 q3.5,-5 7,0 q3.5,5 7,0 q3.5,-5 7,0 q3.5,5 7,0" fill="none" stroke-width="3.8" stroke-linecap="round"/>` +
      `<path d="M60,-82 q6,10 0,15 q-6,-5 0,-15 z" stroke-width="1"/>`;
    case 'wink': return bean(L, Y, 1) + catch_(L, Y, 1) +
      `<path d="M${Rr - 12},${Y - 10} L${Rr + 10},${Y} L${Rr - 12},${Y + 10}" fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M-12,-46 Q0,-32 13,-47" fill="none" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M3,-40 Q4,-30 10,-31 Q13,-36 11,-42 Z" stroke-width="1.5"/>` + blush;
    default: return bean(L - 1, Y, 1.14) + bean(Rr + 1, Y - 1, 1.2) + catch_(L - 1, Y, 1.14) + catch_(Rr + 1, Y - 1, 1.2) + cat(8, -40) + blush;
  }
}

/** The three day rings' colours, in ring order: quests (blue-white), focus (violet), routines (magenta). */
export const RING_COLORS = [C.cy, C.vi, C.mag] as const;
