/**
 * Tock, the guild courier: the whole figure as one SVG string.
 *
 * A typed port of design/mascots/tock/courier.js (the drawing's source; see
 * its notes.md). One pure function: the same options give the same markup,
 * and the markup is only ever what this file writes (no input text reaches
 * it), so rendering it with innerHTML is safe.
 *
 * About 68 kB of markup per figure, so the app loads this file only when a
 * page shows the full figure (Tock.tsx imports it dynamically). The small
 * head mark in the top bar is tockMark.ts.
 *
 * What the app adds to the drawing, none of it visible at rest:
 *   - class "tock-bob" on the groups that bob together (body, halo, glows,
 *     face), each a wrapper with no transform of its own so CSS can move it;
 *   - class "tock-blink" on the face marks, for the blink;
 *   - data-ring on every ring arc and leading dot, so setRingValues() can
 *     ease the rings without drawing the figure again;
 *   - with allFaces, every face's marks, each in a group with
 *     data-face-mark="<face>": the page shows one by a data-face attribute
 *     and CSS (tock.css), so a new face never draws the figure again (R4.3).
 *
 * The rings start at their back centre and run clockwise as seen from
 * above, so a half ring lights the right half (R4.7).
 */

import { C, C as Palette, R, rad, rot, DOME, EAR_L, EAR_R, EAR_RF, EAR_Li, EAR_Ri, COLLAR, faceMarks, TOCK_FACES, type Point, type TockFace, type TockPose } from './tockShapes';

export interface CourierOptions {
  /** Prefix for every id in the markup: unique per figure on a page. Empty for none. */
  pid?: string;
  face?: TockFace;
  pose?: TockPose;
  /** The three day rings, each 0 to 1: quests sealed, focus minutes, routines. */
  rings?: readonly [number, number, number];
  /** The silhouette build (class "sil"; the page's CSS paints it). */
  sil?: boolean;
  /** For a pale ground: no wide blur, normal blending. */
  light?: boolean;
  /** Only the head. */
  headOnly?: boolean;
  /** With headOnly: the stripped mark for 48 px and below. */
  simple?: boolean;
  /** Only the three rings. */
  ringsOnly?: boolean;
  /**
   * The neon ears (default on). Off, the mounts carry a small sensor stud each
   * instead: the owner found the ears too loud for the main page ("it looks
   * like a catgirl ... it's good just not for the main page", 2026-12-05).
   */
  ears?: boolean;
  /** A viewBox in place of the build's own. */
  vb?: string;
  /**
   * Every face's marks, each in its own group (data-face-mark), instead of
   * only `face`'s. The page picks one with CSS (tock.css, data-face).
   */
  allFaces?: boolean;
}

/** Faces whose eyes are open, so a blink reads as one. */
const BLINKS: ReadonlySet<TockFace> = new Set(['idle', 'focused', 'worried', 'wink']);

/**
 * The whole figure (or its head, or its rings) as an SVG string, viewBox
 * 0 0 512 512 for the figure.
 */
export function courier(opts: CourierOptions = {}): string {
  const o = {
    pid: 'c', face: 'idle' as TockFace, pose: 'hero' as TockPose, rings: [0.72, 0.45, 0.2] as readonly [number, number, number],
    sil: false, light: false, headOnly: false, simple: false, ringsOnly: false, ears: true, vb: '', allFaces: false,
    ...opts,
  };
  const P: PoseSpec = POSES[o.pose] || POSES.hero;
  const id = (s: string) => (o.pid ? `${o.pid}-${s}` : s);
  const url = (s: string) => `url(#${id(s)})`;
  const LT = o.light;
  const blinkClass = !o.allFaces && BLINKS.has(o.face) ? ' class="tock-blink"' : '';
  // The face marks: this face's, or (allFaces) every face's in its own group,
  // each blinking if its eyes are open.
  const marks = (core: boolean, blink: boolean): string => !o.allFaces ? faceMarks(o.face, core) :
    TOCK_FACES.map((f) => `<g data-face-mark="${f}"${blink && BLINKS.has(f) ? ' class="tock-blink"' : ''}>${faceMarks(f, core)}</g>`).join('');
  let defs = '';
  let n = 0;

  // two-tone cel: shade fill, then base fill shifted toward the key light (upper left), clipped to the shape
  function cel(d: string, base: string, shade: string, dx: number, dy: number, sw?: number, extra?: string, line?: string): string {
    const cid = id('k' + n++);
    defs += `<clipPath id="${cid}"><path d="${d}"/></clipPath>`;
    // tapered line: a heavy stroke pushed to the shadow side under the fill, a thin one on top
    const m = Math.hypot(dx, dy) || 1, sx = R(-dx / m * 1.5), sy = R(-dy / m * 1.5);
    return `<g ${extra || ''}>` +
      (sw ? `<path d="${d}" fill="none" stroke="${line || C.ink}" stroke-width="${R(sw * 1.35)}" stroke-linejoin="round" transform="translate(${sx},${sy})"/>` : '') +
      `<path d="${d}" fill="${shade}"/>` +
      `<path d="${d}" fill="${base}" transform="translate(${dx},${dy})" clip-path="url(#${cid})"/>` +
      (sw ? `<path d="${d}" fill="none" stroke="${line || C.ink}" stroke-width="${R(Math.max(1.1, sw * 0.55))}" stroke-linejoin="round"/>` : '') + `</g>`;
  }
  // a stroked limb with a hard shade band on its lower-right side
  function limb(pts: Point[], w: number, base: string, shade: string, extra?: string): string {
    const d = 'M' + pts.map((p) => R(p[0]) + ',' + R(p[1])).join(' L');
    const mid = id('m' + n++);
    defs += `<mask id="${mid}" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512"><path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/></mask>`;
    const s = `fill="none" stroke-linecap="round" stroke-linejoin="round"`;
    return `<g ${extra || ''}><path d="${d}" ${s} stroke="${C.ink}" stroke-width="${w + 5}"/>` +
      `<path d="${d}" ${s} stroke="${shade}" stroke-width="${w}"/>` +
      `<g mask="url(#${mid})"><path d="${d}" ${s} stroke="${base}" stroke-width="${w}" transform="translate(-${R(w * 0.22)},-2)"/></g></g>`;
  }

  // ---------- defs ----------
  defs += `
  <filter id="${id('gL')}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="9"/></filter>
  <filter id="${id('gM')}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3.6"/></filter>
  <filter id="${id('gS')}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="1.4"/></filter>
  <filter id="${id('ol')}" x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="dilate" radius="2.4" result="d"/><feFlood flood-color="${C.ink}"/><feComposite in2="d" operator="in" result="o"/><feMerge><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <pattern id="${id('scan')}" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#3A0A40" opacity="0.2"/></pattern>
  <radialGradient id="${id('glass')}" cx="0.5" cy="0.42" r="0.62">
    <stop offset="0" stop-color="#3A2B8C"/><stop offset="0.5" stop-color="#1A1250"/><stop offset="1" stop-color="#05031A"/></radialGradient>
  <radialGradient id="${id('spill')}" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="${C.mag}" stop-opacity="0.42"/><stop offset="1" stop-color="${C.mag}" stop-opacity="0"/></radialGradient>
  <linearGradient id="${id('pane')}" x1="0" y1="0" x2="0.3" y2="1">
    <stop offset="0" stop-color="#F6F2FF" stop-opacity="0.8"/><stop offset="0.6" stop-color="#C9BBFF" stop-opacity="0.2"/><stop offset="1" stop-color="#B9A8FF" stop-opacity="0.02"/></linearGradient>
  <linearGradient id="${id('screen')}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#241A63"/><stop offset="1" stop-color="#120B3A"/></linearGradient>
  <linearGradient id="${id('wash')}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0.35" stop-color="${C.cy}" stop-opacity="0"/><stop offset="1" stop-color="${C.cy}" stop-opacity="0.75"/></linearGradient>
  <radialGradient id="${id('pool')}" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="${C.vi}" stop-opacity="0.5"/><stop offset="1" stop-color="${C.vi}" stop-opacity="0"/></radialGradient>
  <radialGradient id="${id('cheek')}" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="${C.mag}" stop-opacity="0.85"/><stop offset="1" stop-color="${C.mag}" stop-opacity="0"/></radialGradient>
  <radialGradient id="${id('core')}" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="${C.vi}" stop-opacity="0.9"/><stop offset="1" stop-color="${C.vi}" stop-opacity="0"/></radialGradient>
  `;

  const HOOD = 'M-122,10 Q-130,-14 -104,-12 L94,-6 Q106,-6 105,6 Q102,20 88,22 L-92,34 Q-118,34 -122,10 Z';
  const HOOD_GATHER = 'M-126,6 Q-134,-18 -110,-20 Q-92,-18 -88,-4 Q-96,14 -110,24 Q-124,20 -126,6 Z';
  // the crest: a low brass blade swept back along the crown
  const FIN = 'M-40,-104 Q-14,-121 30,-119 Q48,-117 56,-108 Q52,-104 46,-106 Q12,-112 -36,-100 Z';


  function headParts() {
    const dc = id('domeclip');
    defs += `<clipPath id="${dc}"><path d="${DOME}"/></clipPath>`;
    const ecL = id('ecl'), ecR = id('ecr'), ecF = id('ecf');
    if (o.ears) defs += `<clipPath id="${ecL}"><path d="${EAR_L}"/></clipPath><clipPath id="${ecR}"><path d="${EAR_R}"/></clipPath><clipPath id="${ecF}"><path d="${EAR_RF}"/></clipPath>`;
    // one ear: ink edge, dark shell with a shade side, the neon run just inside the edge, an inner neon tube
    const ear = (e: string, cid: string, inner: string, shadeD: string) =>
      `<path d="${e}" fill="${C.indD}" stroke="${C.ink}" stroke-width="5.5" stroke-linejoin="round"/>` +
      `<g clip-path="url(#${cid})"><path d="${e}" fill="#21165A"/><path d="${shadeD}" fill="#140D3C"/>` +
      `<path d="${e}" fill="none" stroke="${C.magS}" stroke-width="13" stroke-linejoin="round"/>` +
      `<path d="${e}" fill="none" stroke="${C.mag}" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="${e}" fill="none" stroke="${C.magC}" stroke-width="3.4" stroke-linejoin="round"/></g>` +
      (inner ? `<path d="${inner}" fill="none" stroke="${C.magS}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="${inner}" fill="none" stroke="${C.mag}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="${inner}" fill="none" stroke="${C.magC}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>` : '');
    // without the ears: a low sensor stud on each mount, dark, with one small cyan light
    const STUD = 'M-11,3 L-11,-11 Q-11,-21 0,-21 Q11,-21 11,-11 L11,3 Z';
    const stud = (x: number, y: number, a: number) => `<g transform="translate(${x},${y}) rotate(${a})">` +
      `<path d="${STUD}" fill="#21165A" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/>` +
      `<path d="M-6,-11 Q-6,-16 -1,-17" fill="none" stroke="${C.indH}" stroke-width="2" stroke-linecap="round"/>` +
      `<rect x="-5.5" y="-12" width="11" height="4.4" rx="2.2" fill="${C.cy}"/></g>`;
    const ears = !o.ears ? `<g id="${id('ears')}" data-ears="off">` + stud(-61, -84, -42) + stud(62, -84, 42) + `</g>` : `<g id="${id('ears')}">` +
      ear(EAR_L, ecL, EAR_Li, 'M-60,-120 Q-46,-110 -30,-104 L-50,-80 Z') +
      ear(EAR_R, ecR, EAR_Ri, 'M88,-112 Q90,-86 86,-56 L70,-70 Z') +
      // the folded tip: its own shadow on the ear, then the flap with the neon running round it
      `<path d="M76,-130 Q86,-127 89,-116 Q84,-121 78,-125 Z" fill="${C.ink}" opacity="0.8"/>` +
      `<path d="${EAR_RF}" fill="#2A1D6E" stroke="${C.ink}" stroke-width="4.5" stroke-linejoin="round"/>` +
      `<g clip-path="url(#${ecF})"><path d="M90,-136 Q97,-130 100,-121 Q101,-115 97,-113 L90,-126 Z" fill="#140D3C"/>` +
      `<path d="${EAR_RF}" fill="none" stroke="${C.mag}" stroke-width="3.6" stroke-linejoin="round"/><path d="${EAR_RF}" fill="none" stroke="${C.magC}" stroke-width="1.2" stroke-linejoin="round"/></g>` +
      // a brass clip ring through the left ear: the one asymmetric charm
      `<g transform="translate(-91,-116) rotate(-12)"><ellipse rx="5.5" ry="8" fill="none" stroke="${C.ink}" stroke-width="5"/><ellipse rx="5.5" ry="8" fill="none" stroke="${C.br}" stroke-width="2.6"/><path d="M-3.4,-5 q2,-2.4 4.4,-1.4" stroke="${C.brL}" stroke-width="1.4" fill="none"/></g>` +
      `</g>`;
    const hood = `<g id="${id('hood')}">` + cel(HOOD, C.ind, C.indS, -5, -6, 3) +
      cel(HOOD_GATHER, C.ind, C.indS, -5, -5, 2.6) +
      `<path d="M-118,-6 Q-108,2 -100,16 M-110,-14 Q-100,-6 -94,6" fill="none" stroke="${C.indD}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M-124,4 Q-120,-14 -108,-16" fill="none" stroke="${C.indH}" stroke-width="2.4" stroke-linecap="round"/>` +
      `<path d="M-120,14 Q-114,28 -96,30" fill="none" stroke="${C.mag}" stroke-width="3" stroke-linecap="round"/>` +
      `<path d="M86,-3 Q96,-4 101,0" fill="none" stroke="${C.indH}" stroke-width="2.2" stroke-linecap="round"/>` +
      `</g>`;
    const glassInside = `<g clip-path="url(#${dc})">` +
      // the LED screen sitting behind the glass
      `<path d="M-66,-96 Q-67,-106 -56,-106 L56,-107 Q67,-106 66,-96 L60,-34 Q58,-24 47,-24 L-47,-24 Q-58,-24 -60,-34 Z" fill="${url('screen')}" stroke="#3B2E9A" stroke-width="1.4"/>` +
      `<path d="M-60,-100 L58,-101" stroke="#4A3BB0" stroke-width="1" opacity="0.6"/>` +
      // the works below the screen: neck post, cable runs, a dim core
      `<rect x="-13" y="-22" width="26" height="24" rx="3" fill="#120B38" stroke="#2A2070" stroke-width="1.4"/>` +
      `<path d="M-13,-8 L-44,-8 L-50,0 M13,-8 L44,-8 L50,0" fill="none" stroke="#2E2478" stroke-width="3" stroke-linejoin="round"/>` +
      `<g fill="${C.mag}" opacity="0.7"><rect x="-40" y="-12" width="4" height="2"/><rect x="-33" y="-12" width="4" height="2"/><rect x="30" y="-12" width="4" height="2"/></g>` +
      `<circle cx="0" cy="-11" r="13" fill="${url('core')}" opacity="0.6"/>` +
      `<circle cx="0" cy="-11" r="4.2" fill="none" stroke="${C.viC}" stroke-width="1.6" opacity="0.85"/>` +
      // the face lights the inside: a magenta spill on the lower dome and the inner rim of the collar
      `<ellipse cx="0" cy="-14" rx="86" ry="30" fill="${url('spill')}" style="mix-blend-mode:screen"/>` +
      `<path d="M-88,0 A88,12 0 0 1 88,0" fill="none" stroke="${C.mag}" stroke-width="5" opacity="0.55" filter="${url('gS')}"/>` +
      `<path d="M-84,-1 A86,11 0 0 1 84,-1" fill="none" stroke="${C.magC}" stroke-width="1.2" opacity="0.6"/>` +
      // reflected hall lights: a ring of small warm lamps, far away
      `<g fill="${C.brL}">` + [0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const a = Math.PI * (0.05 + k * 0.13); const x = 36 + Math.cos(a) * 30, y = -80 - Math.sin(a) * 8; return `<circle cx="${R(x)}" cy="${R(y + (x - 36) * 0.3)}" r="${k % 3 ? 1 : 1.5}" opacity="${k % 3 ? 0.45 : 0.7}"/>`; }).join('') + `</g>` +
      // light on the glass: violet from the left, magenta from the ears on the right, cyan from the rings below
      `<path d="M-90,-4 C-90,-50 -72,-84 -46,-102" fill="none" stroke="#8F7BFF" stroke-width="9" opacity="0.4" filter="${url('gM')}"/>` +
      `<path d="M90,-2 C90,-56 70,-92 30,-110" fill="none" stroke="${C.mag}" stroke-width="12" opacity="0.45" filter="${url('gM')}"/>` +
      `<path d="M-86,4 Q0,24 86,4" fill="none" stroke="${C.cy}" stroke-width="7" opacity="0.4" filter="${url('gS')}"/>` +
      `</g>`;
    const glassTop = `<g>` +
      // a big window reflection in two panes, fading downward, then a fresnel edge
      `<g clip-path="url(#${dc})" fill="${url('pane')}">` +
      `<path d="M-84,-46 C-82,-78 -62,-101 -32,-110 L-20,-92 C-42,-84 -53,-67 -56,-44 Z"/>` +
      `<path d="M-85,-37 L-57,-35 C-57,-27 -56,-19 -54,-10 L-82,-10 C-85,-19 -86,-28 -85,-37 Z" opacity="0.65"/>` +
      `<path d="M-14,-112 L-4,-113 L4,-96 L-8,-94 Z" opacity="0.45"/>` +
      `</g>` +
      // two warm hall windows caught on the far curve of the glass
      `<g clip-path="url(#${dc})" fill="${C.brL}"><path d="M44,-99 L60,-94 L57,-83 L42,-88 Z" opacity="0.32"/><path d="M64,-91 L73,-86 L70,-76 L62,-80 Z" opacity="0.24"/></g>` +
      `<path d="M-84,-6 C-85,-60 -51,-104 0,-105 C51,-104 85,-60 84,-6" fill="none" stroke="#B9AEFF" stroke-width="1.2" opacity="0.3"/>` +
      `<path d="M-92,0 C-93,-64 -56,-112 0,-113 C56,-112 93,-64 92,0" fill="none" stroke="${C.ink}" stroke-width="2.6"/>` +
      `<path d="M-91,-2 C-92,-50 -74,-88 -40,-106" fill="none" stroke="#A796FF" stroke-width="2.2" stroke-linecap="round"/>` +
      `<path d="M91,-2 C92,-50 76,-88 44,-106" fill="none" stroke="${C.mag}" stroke-width="2.6" stroke-linecap="round" opacity="0.95"/>` +
      // panel seam over the crown
      `<path d="M10,-112 C46,-106 78,-66 82,-10" fill="none" stroke="#C9BEFF" stroke-width="1" opacity="0.25"/>` +
      // crisp highlights
      `<path d="M-78,-54 C-76,-80 -60,-97 -42,-104" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" opacity="0.95"/>` +
      `<ellipse cx="-80" cy="-30" rx="2.6" ry="5" transform="rotate(10,-80,-30)" fill="#fff" opacity="0.75"/>` +
      `<path d="M72,-22 Q78,-44 72,-64" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.3"/>` +
      `</g>`;
    // ear mounts: brass hinge plates on the glass where the ears meet the dome
    const mount = (x: number, y: number, a: number) => `<g transform="translate(${x},${y}) rotate(${a})">` +
      `<path d="M-15,-4 Q-15,-7 -12,-7 L12,-7 Q15,-7 15,-4 L15,4 Q15,7 12,7 L-12,7 Q-15,7 -15,4 Z" fill="${C.brS}" stroke="${C.ink}" stroke-width="2"/>` +
      `<path d="M-13,-3 Q-13,-5 -11,-5 L11,-5 Q13,-5 13,-3 L13,1 L-13,1 Z" fill="${C.br}"/>` +
      `<path d="M-11,-4 L10,-4" stroke="${C.brL}" stroke-width="1.4" stroke-linecap="round"/>` +
      `<circle cx="-8" cy="1.5" r="1.7" fill="${C.brD}"/><circle cx="8" cy="1.5" r="1.7" fill="${C.brD}"/>` +
      `<path d="M-3,7 L-3,10 L3,10 L3,7" fill="${C.indD}" stroke="${C.ink}" stroke-width="1.2"/></g>`;
    const sockets = mount(-61, -84, -42) + mount(62, -84, 42);
    // the crest fin was cut in refinement pass 2 (notes.md, C11); kept here for the record
    const fin = SHOW_FIN ? cel(FIN, C.br, C.brS, -2, -2.5, 2.4) +
      `<path d="M-32,-104 Q-8,-116 30,-115" fill="none" stroke="${C.brL}" stroke-width="1.6" stroke-linecap="round"/>` +
      `<path d="M44,-112 L50,-110" stroke="${C.brD}" stroke-width="1.2"/>` +
      `<g transform="translate(12,-111) rotate(-4)"><circle cx="-3" r="3" fill="none" stroke="${C.indD}" stroke-width="1.5"/><circle cx="3" r="3" fill="none" stroke="${C.magS}" stroke-width="1.5"/></g>` : '';
    // the collar: thicker at the front, a clasp off-centre, vents on the right, bolts; the face lights its top
    const collar = cel(COLLAR, C.br, C.brS, -3, -4, 2.8) +
      `<path d="M-90,4 A93,13 0 0 0 90,4" fill="none" stroke="${C.brL}" stroke-width="1.8"/>` +
      `<path d="M-74,8 A92,14 0 0 0 74,8" fill="none" stroke="${C.mag}" stroke-width="2.4" opacity="0.75"/>` +
      `<path d="M-80,17 C-50,28 -20,31 4,31" fill="none" stroke="${C.brD}" stroke-width="1.4" opacity="0.7"/>` +
      `<path d="M-60,22 C-40,28 -20,30 -6,30" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/>` +
      `<g stroke="${C.brD}" stroke-width="2" stroke-linecap="round"><path d="M50,22 l3,-7 M58,19 l3,-7 M66,16 l3,-7"/></g>` +
      `<g fill="${C.brD}"><circle cx="-70" cy="17" r="1.8"/><circle cx="-40" cy="25" r="1.8"/><circle cx="78" cy="12" r="1.8"/></g>` +
      `<g transform="translate(14,26) rotate(-2)"><path d="M-14,-6 L-9,-10 L9,-10 L14,-6 L14,6 L9,10 L-9,10 L-14,6 Z" fill="${C.ind}" stroke="${C.ink}" stroke-width="2" stroke-linejoin="round"/>` +
      `<rect x="-8" y="-3" width="16" height="6" rx="2" fill="${C.mag}"/><path d="M-5,0 h10" stroke="${C.magC}" stroke-width="1.6" stroke-linecap="round"/>` +
      `<path d="M-11,-7 L9,-7" stroke="${C.indH}" stroke-width="1.4"/></g>` +
      // the guild glyph stamped into the collar front, left of the clasp
      `<g transform="translate(-22,27) rotate(3)"><circle cx="-4" r="4.6" fill="none" stroke="${C.brD}" stroke-width="2"/><circle cx="4" r="4.6" fill="none" stroke="${C.brD}" stroke-width="2"/>` +
      `<path d="M-7,-3 A4.6,4.6 0 0 1 -1,-4" fill="none" stroke="${C.brL}" stroke-width="1.2"/></g>`;
    // headset mic boom on the near side: a brass hub at the ear mount, a thin arm down past the cheek, a lit tip
    const boom = `<g id="${id('boom')}">` +
      `<path d="M86,-54 Q92,-24 66,-14" fill="none" stroke="${C.ink}" stroke-width="7" stroke-linecap="round"/>` +
      `<path d="M86,-54 Q92,-24 66,-14" fill="none" stroke="${C.brS}" stroke-width="3.6" stroke-linecap="round"/>` +
      `<path d="M85,-52 Q90,-28 70,-17" fill="none" stroke="${C.brL}" stroke-width="1.2" stroke-linecap="round"/>` +
      `<g transform="translate(62,-13) rotate(-20)"><rect x="-9" y="-4.5" width="14" height="9" rx="4.5" fill="${C.indD}" stroke="${C.ink}" stroke-width="2"/>` +
      `<rect x="-7" y="-2" width="7" height="4" rx="2" fill="${C.mag}"/><circle cx="-5.5" cy="-1" r="0.9" fill="#fff"/></g>` +
      `<g transform="translate(88,-58)"><circle r="9.5" fill="${C.ink}"/><circle r="7.6" fill="${C.brS}"/><circle cx="-1" cy="-1.2" r="6" fill="${C.br}"/>` +
      `<path d="M-5,-1.5 A5,5 0 0 1 -1.5,-5" fill="none" stroke="${C.brL}" stroke-width="1.6" stroke-linecap="round"/><circle r="2.6" fill="${C.indD}"/><circle r="1.2" fill="${C.mag}"/></g>` +
      `</g>`;
    return { ears, hood, glassInside, glassTop, sockets, fin, collar, boom };
  }

  // ================= pieces =================
  // the light comes from the upper left; a shape rotated by a degrees needs its cel shift rotated back
  const lsh = (a: number, k: number): [number, number] => { const v = rot([-k, -k], -a, [0, 0]); return [R(v[0]), R(v[1])]; };
  // ribbed brass hose (upper arm): a dark reflected edge, ribs, one hard specular band
  function hose(S: Point, H: Point, bend: number, w = 13): string {
    const mx = (S[0] + H[0]) / 2, my = (S[1] + H[1]) / 2;
    const dx = H[0] - S[0], dy = H[1] - S[1], L = Math.hypot(dx, dy) || 1;
    const cx = mx + (-dy / L) * bend, cy = my + (dx / L) * bend;
    const d = `M${R(S[0])},${R(S[1])} Q${R(cx)},${R(cy)} ${R(H[0])},${R(H[1])}`;
      const nx = -dy / L, ny = dx / L; // normal; the lit side is the one facing up-left
    const lit = (nx * -1 + ny * -1) > 0 ? 1 : -1;
    const off = (k: number) => `translate(${R(nx * lit * k)},${R(ny * lit * k)})`;
    return `<path d="${d}" fill="none" stroke="${C.ink}" stroke-width="${w + 4}" stroke-linecap="round"/>` +
      `<path d="${d}" fill="none" stroke="${C.brD}" stroke-width="${w}" stroke-linecap="round"/>` +
      `<path d="${d}" fill="none" stroke="${C.br}" stroke-width="${w - 5}" stroke-linecap="round" transform="${off(1.6)}"/>` +
      `<path d="${d}" fill="none" stroke="${C.brS}" stroke-width="${w}" stroke-dasharray="1.6 2.6" opacity="0.9"/>` +
      `<path d="${d}" fill="none" stroke="${C.brL}" stroke-width="2.2" stroke-linecap="round" transform="${off(w * 0.26)}"/>` +
      `<path d="${d}" fill="none" stroke="#fff" stroke-width="1" stroke-dasharray="1.6 2.6" transform="${off(w * 0.26)}" opacity="0.8"/>`;
  }
  // an elbow: a brass cap with a dark hub and a bolt
  function elbow(E: Point, r = 9): string {
    return `<g transform="translate(${R(E[0])},${R(E[1])})">` +
      `<circle r="${r + 1.6}" fill="${C.ink}"/><circle r="${r}" fill="${C.brS}"/>` +
      `<circle cx="-1.3" cy="-1.6" r="${r - 1.8}" fill="${C.br}"/>` +
      `<path d="M${-r + 2.6},-1 A${r - 2.6},${r - 2.6} 0 0 1 -1,${-r + 2.6}" fill="none" stroke="${C.brL}" stroke-width="1.8" stroke-linecap="round"/>` +
      `<circle r="${R(r * 0.42)}" fill="${C.indD}" stroke="${C.brD}" stroke-width="1.2"/>` +
      `<path d="M-1.6,-1.6 L1.6,1.6 M-1.6,1.6 L1.6,-1.6" stroke="${C.lavD}" stroke-width="1" />` +
      `</g>`;
  }
  // forearm gauntlet from the elbow E to the wrist W: chunky, wider at the wrist, an indigo band and a magenta light strip
  function forearm(E: Point, W: Point, magSide?: number): string {
    const a = Math.atan2(W[1] - E[1], W[0] - E[0]) * 180 / Math.PI - 90;
    const L = Math.hypot(W[0] - E[0], W[1] - E[1]);
    const sh = lsh(a, 3);
    const m = magSide == null ? 1 : magSide;
    const d = `M-9,2 Q-9.5,-8 0,-8 Q9.5,-8 9,2 L12.5,${R(L - 5)} Q13,${R(L + 2)} 6,${R(L + 2)} L-6,${R(L + 2)} Q-13,${R(L + 2)} -12.5,${R(L - 5)} Z`;
    return `<g transform="translate(${R(E[0])},${R(E[1])}) rotate(${R(a)})">` +
      cel(d, C.gl, C.glS, sh[0], sh[1], 2.6) +
      `<path d="M-9.6,${R(L * 0.5)} L9.6,${R(L * 0.5)} L10,${R(L * 0.5 + 5)} L-10,${R(L * 0.5 + 5)} Z" fill="${C.ind}" stroke="${C.ink}" stroke-width="1.2"/>` +
      `<path d="M${R(m * 6.5)},${R(L * 0.5 + 9)} L${R(m * 8.4)},${R(L - 4)}" stroke="${C.mag}" stroke-width="2.4" stroke-linecap="round"/>` +
      `<path d="M${R(-m * 4.5)},-2 L${R(-m * 6)},${R(L * 0.45)}" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity="0.85"/>` +
      `</g>`;
  }
  // mitten glove: cuff toward the arm (+y local), fingers along -y. grip=true curls the fingers round a handle.
  function glove(H: Point, ang: number, flip: boolean, grip?: boolean): string {
    const fl = flip ? -1 : 1;
    const body = grip ? 'M-16,-4 Q-18,-20 -4,-21 L10,-20 Q22,-18 20,-4 L18,8 Q16,17 4,17 L-8,16 Q-18,14 -17,4 Z'
      : 'M-16,-6 Q-18,-25 -3,-26 L9,-25 Q22,-23 21,-8 L19,8 Q17,18 4,18 L-9,17 Q-19,15 -18,4 Z';
    const thumb = grip ? 'M-13,-6 Q-27,-12 -26,2 Q-24,10 -11,6 Z' : 'M-14,-2 Q-29,-7 -28,6 Q-26,15 -12,10 Z';
    const sh = lsh(ang, 3.5);
    return `<g transform="translate(${R(H[0])},${R(H[1])}) rotate(${R(ang)}) scale(${fl * 0.8},0.8)">` +
      `<path d="M-12,10 L12,10 L12,21 Q12,23 10,23 L-10,23 Q-12,23 -12,21 Z" fill="${C.indD}" stroke="${C.ink}" stroke-width="2"/>` +
      `<path d="M-12,13 h24" stroke="${C.br}" stroke-width="2.2"/>` +
      cel(thumb, C.gl, C.glS, sh[0] * fl, sh[1], 2.4) +
      cel(body, C.gl, C.glS, sh[0] * fl, sh[1], 2.6) +
      (grip ? `<path d="M-13,-9 Q2,-13 17,-9 M-13,-1 Q2,-5 17,-1 M-12,7 Q2,4 16,7" fill="none" stroke="${C.glD}" stroke-width="1.5" stroke-linecap="round"/>`
        : `<path d="M-2,-25 L-2,-15 M8,-24 L8,-14" stroke="${C.glD}" stroke-width="1.4" stroke-linecap="round"/>`) +
      `<path d="M-6,1 L6,1 L6,8 L-6,8 Z" fill="${C.ind}" stroke="${C.ink}" stroke-width="1"/><path d="M-3,4.5 h6" stroke="${C.mag}" stroke-width="2" stroke-linecap="round"/>` +
      `<path d="M-13,${grip ? -14 : -19} Q-11,${grip ? -18 : -23} -5,${grip ? -18 : -23}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.95"/>` +
      `</g>`;
  }
  function slip(x: number, y: number, r: number, s = 1): string {
    return `<g transform="translate(${x},${y}) rotate(${r}) scale(${s})">` +
      `<path d="M-18,-27 L11,-27 L19,-19 L19,25 L-18,25 Z" fill="${C.gl}" stroke="${C.ink}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M19,-12 L19,25 L-18,25 L-18,18 Q4,16 19,-12 Z" fill="${C.glS}" opacity="0.7"/>` +
      `<path d="M11,-27 L11,-19 L19,-19" fill="${C.glS}" stroke="${C.ink}" stroke-width="1.8" stroke-linejoin="round"/>` +
      `<rect x="-13" y="-23" width="13" height="4" fill="${C.ind}"/>` +
      `<path d="M-13,-13 L8,-13 M-13,-7 L13,-7 M-13,-1 L6,-1" stroke="${C.glD}" stroke-width="2" stroke-linecap="round"/>` +
      `<path d="M-1,13 l-6,13 l6,-4 l6,4 z" fill="${C.magS}" stroke="${C.ink}" stroke-width="1.4"/>` +
      `<circle cx="-1" cy="11" r="8" fill="${C.mag}" stroke="${C.ink}" stroke-width="1.8"/>` +
      `<circle cx="-1" cy="11" r="4.2" fill="none" stroke="${C.magC}" stroke-width="1.5"/>` +
      `</g>`;
  }
  // the guild seal: a squat rubber-stamp shape seen from the side.
  // local origin at the grip; the knob along -y, the seal face along +y.
  // glowOnly draws the glowing face and its spill for the glow passes.
  function stamp(x: number, y: number, r: number, s?: number, glowOnly?: boolean, faceTilt?: number): string {
    const T = `translate(${R(x)},${R(y)}) rotate(${R(r)}) scale(${s || 1})`;
    const ft = faceTilt == null ? 4 : faceTilt;
    const F = 58; // face plane
    if (glowOnly) return `<g transform="${T}"><ellipse cx="0" cy="${F + 1}" rx="27" ry="${ft + 2}"/><rect x="-24" y="${F - 6}" width="48" height="6"/></g>`;
    const sh = lsh(r, 3);
    return `<g id="${id('gear')}" transform="${T}">` +
      // knob: a lacquered maroon ball on a short neck with a brass cap ring
      cel('M-4,-12 L4,-12 L5,-6 L-5,-6 Z', C.wd, C.wdS, sh[0], sh[1], 2) +
      `<ellipse cx="0" cy="-13" rx="8" ry="2.6" fill="${C.br}" stroke="${C.ink}" stroke-width="1.6"/>` +
      cel('M0,-35 C8,-35 12,-29 12,-23 C12,-17 7,-14 0,-14 C-7,-14 -12,-17 -12,-23 C-12,-29 -8,-35 0,-35 Z', C.wd, C.wdS, sh[0], sh[1], 2.6) +
      `<path d="M-7,-28 Q-5,-32 0,-32.5" fill="none" stroke="${C.wdL}" stroke-width="2.6" stroke-linecap="round"/><circle cx="4" cy="-31" r="1.2" fill="#fff" opacity="0.8"/>` +
      // the handle below the fist
      cel('M-5.5,6 L5.5,6 L7,18 L-7,18 Z', C.wd, C.wdS, sh[0], sh[1], 2.2) +
      `<path d="M-6,12 h12" stroke="${C.wdL}" stroke-width="1" opacity="0.6"/>` +
      // brass ferrule with a hard specular band
      cel('M-12,17 L12,17 L13,26 L-13,26 Z', C.br, C.brS, sh[0], sh[1], 2.4) +
      `<path d="M-11,19.5 L11,19.5" stroke="${C.brL}" stroke-width="2"/><path d="M-12.5,24 L12.5,24" stroke="${C.brD}" stroke-width="1.2"/>` +
      // the block: squat, flared, indigo with a guild-ring plate
      cel('M-19,26 L19,26 Q22,26 23,30 L26,47 L-26,47 L-23,30 Q-22,26 -19,26 Z', C.ind, C.indS, sh[0], sh[1], 2.8) +
      `<path d="M-20,29 L-24,45" stroke="${C.indH}" stroke-width="2.2" stroke-linecap="round"/>` +
      `<g transform="translate(3,37)"><rect x="-10" y="-6" width="20" height="12" rx="3" fill="${C.indD}" stroke="${C.brD}" stroke-width="1.2"/>` +
      `<circle cx="-3" r="3.6" fill="none" stroke="${C.cy}" stroke-width="1.6"/><circle cx="3" r="3.6" fill="none" stroke="${C.mag}" stroke-width="1.6"/></g>` +
      // a guild ribbon knotted round the ferrule, two tails over the block's side
      `<g stroke="${C.ink}" stroke-width="1.5" stroke-linejoin="round"><path d="M13,21 Q21,27 20,40 L16.5,37 L13.5,41 Q15,30 10,24 Z" fill="${C.magS}"/>` +
      `<path d="M14,22 Q27,24 30,33 L25.5,32.5 L24.5,37 Q21,28 12,24 Z" fill="${C.mag}"/><circle cx="12.5" cy="22" r="3" fill="${C.mag}"/></g>` +
      `<circle cx="-15" cy="36" r="1.4" fill="${C.brL}"/><circle cx="19" cy="36" r="1.4" fill="${C.brD}"/>` +
      // brass base rim and the glowing seal face beneath it
      cel('M-28,46 L28,46 L28,53 Q28,56 25,56 L-25,56 Q-28,56 -28,53 Z', C.br, C.brS, sh[0], sh[1], 2.4) +
      `<path d="M-26,48.5 L26,48.5" stroke="${C.brL}" stroke-width="1.6"/>` +
      `<path d="M-24,56 L24,56 L23,${F} L-23,${F} Z" fill="${C.magS}" stroke="${C.ink}" stroke-width="1.4"/>` +
      `<ellipse cx="0" cy="${F + 0.5}" rx="24" ry="${ft}" fill="${C.mag}" stroke="${C.ink}" stroke-width="1.2"/>` +
      `<ellipse cx="0" cy="${F + 0.5}" rx="17" ry="${R(ft * 0.6)}" fill="none" stroke="${C.magC}" stroke-width="1.3"/>` +
      `</g>`;
  }
  // chunky high-top: local origin at the ankle, toe toward -x
  const BOOT = 'M-15,-9 Q-16,-14 -9,-14 L12,-14 Q19,-14 18,-7 L19,12 Q23,14 23,20 L23,24 L-32,24 Q-40,24 -40,16 Q-40,7 -28,5 L-16,3 Z';
  const TOE = 'M-40,16 Q-40,7 -28,5 L-15,4 Q-9,12 -11,24 L-32,24 Q-40,24 -40,16 Z';
  function boot(x: number, y: number, r: number, flip: boolean, glowOnly?: boolean): string {
    const T = `translate(${R(x)},${R(y)}) rotate(${r}) scale(${flip ? -1 : 1},1)`;
    if (glowOnly) return `<g transform="${T}"><rect x="-38" y="29" width="58" height="5" rx="2.5"/></g>`;
    return `<g transform="${T}">` +
      cel(BOOT, C.lav, C.lavS, -4, -4, 3) +
      cel(TOE, C.ind, C.indS, -3, -3, 2.6) +
      `<path d="M-36,13 Q-33,8 -25,8" fill="none" stroke="${C.indH}" stroke-width="2" stroke-linecap="round"/>` +
      // strap with a buckle
      `<path d="M-15,-2 L18,-4 L18,4 L-14,6 Z" fill="${C.ind}" stroke="${C.ink}" stroke-width="1.8" stroke-linejoin="round"/>` +
      `<rect x="1" y="-5.5" width="10" height="12" rx="2" fill="${C.br}" stroke="${C.ink}" stroke-width="1.8"/><rect x="4" y="-2" width="4" height="5" fill="${C.brD}"/>` +
      // cuff roll and a magenta pull tab
      `<rect x="-17" y="-17" width="37" height="9" rx="4" fill="${C.lavS}" stroke="${C.ink}" stroke-width="2.2"/>` +
      `<path d="M-13,-14 L14,-14" stroke="#fff" stroke-width="1.6" opacity="0.8"/>` +
      `<path d="M19,-15 q7,-1 6,7" fill="none" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/><path d="M19,-15 q7,-1 6,7" fill="none" stroke="${C.mag}" stroke-width="2.4" stroke-linecap="round"/>` +
      // sole slab and glowing strip
      `<path d="M-41,22 L24,22 L24,30 Q24,33 21,33 L-37,33 Q-41,33 -41,29 Z" fill="${C.indD}" stroke="${C.ink}" stroke-width="2.2"/>` +
      `<path d="M-41,26.5 L24,26.5" stroke="${C.ink}" stroke-width="1.2"/><g fill="${C.indL}"><path d="M-36,28 h7 l-1.5,3 h-7 Z M-24,28 h7 l-1.5,3 h-7 Z M-12,28 h7 l-1.5,3 h-7 Z M0,28 h7 l-1.5,3 h-7 Z M12,28 h7 l-1.5,3 h-7 Z"/></g><path d="M-38,24 L-20,24" stroke="${C.indL}" stroke-width="1.4" stroke-linecap="round"/>` +
      `<rect x="-37" y="31" width="58" height="3" rx="1.5" fill="${C.cyC}"/>` +
      `<path d="M-11,-11 L-2,-11" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.85"/>` +
      `</g>`;
  }

  // ================= rings =================
  // From the back centre, clockwise as seen from above: right, front, left, back.
  function ringPath(cx: number, cy: number, rx: number, ry: number): string {
    const top = R(cy - ry), bottom = R(cy + ry), a = `A${R(rx)},${R(ry)} 0 0 1`;
    return `M${R(cx)},${top} ${a} ${R(cx)},${bottom} ${a} ${R(cx)},${top}`;
  }
  const RG = P.rings || { cy: 0, s: 1 };
  const ringDefs = [
    { n: 1, cx: 256, cy: 460, rx: 118, ry: 21, col: C.cy, core: C.cyC },
    { n: 2, cx: 256, cy: 446, rx: 96, ry: 16, col: C.vi, core: C.viC },
    { n: 3, cx: 256, cy: 433, rx: 74, ry: 12, col: C.mag, core: C.magC },
  ].map((r) => Object.assign({}, r, { cy: r.cy + RG.cy, rx: r.rx * RG.s, ry: r.ry * RG.s }));
  // Every arc carries data-ring and data-part="arc", and every ring has its
  // leading dot (hidden when empty or full), so setRingValues() can move them.
  function ringsCore() {
    return ringDefs.map((r, i) => {
      const v = clamp01(o.rings[i]);
      const d = ringPath(r.cx, r.cy, r.rx, r.ry);
      const arc = `data-ring="${r.n}" data-part="arc" stroke-dasharray="${R(v * 100)} 200" opacity="${v === 0 ? 0 : 1}"`;
      let ticks = '';
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        const x = r.cx + r.rx * Math.sin(a), y = r.cy - r.ry * Math.cos(a);
        ticks += `<circle cx="${R(x)}" cy="${R(y)}" r="${k % 6 === 0 ? 1.6 : 0.9}"/>`;
      }
      const dot = ringDot(r, v);
      // The unfilled track is faint, so the lit part reads as the fill (R4.7);
      // a small cap marks where the ring starts.
      const top = R(r.cy - r.ry);
      return `<g id="${id('ring-' + r.n)}">` +
        `<path d="${d}" fill="none" stroke="${r.col}" stroke-width="3.4" opacity="0.12"/>` +
        `<g fill="${r.core}" opacity="0.3">${ticks}</g>` +
        `<path d="M${R(r.cx)},${R(top - 4.5)} L${R(r.cx)},${R(top + 4.5)}" stroke="${r.core}" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>` +
        `<path d="${d}" pathLength="100" fill="none" stroke="${r.col}" stroke-width="5.5" stroke-linecap="round" ${arc}/>` +
        `<path d="${d}" pathLength="100" fill="none" stroke="${r.core}" stroke-width="2" stroke-linecap="round" ${arc}/>` +
        `<circle data-ring="${r.n}" data-part="dot" data-cx="${R(r.cx)}" data-cy="${R(r.cy)}" data-rx="${R(r.rx)}" data-ry="${R(r.ry)}" ` +
        `cx="${dot.cx}" cy="${dot.cy}" opacity="${dot.shown ? 1 : 0}" r="4.4" fill="${r.core}" stroke="${r.col}" stroke-width="2"/>` +
        `</g>`;
    }).join('');
  }
  function ringsGlow(w?: number): string {
    return ringDefs.map((r, i) => {
      const v = clamp01(o.rings[i]);
      return `<path d="${ringPath(r.cx, r.cy, r.rx, r.ry)}" pathLength="100" fill="none" stroke="${r.col}" stroke-width="${w || 10}" data-ring="${r.n}" data-part="arc" stroke-dasharray="${R(v * 100)} 200" opacity="${v === 0 ? 0 : 1}"/>`;
    }).join('');
  }

  // ================= halo: the clock ring behind the head =================
  function halo(glow: boolean): string {
    const H = P.head, cx = H.x - 4, cy = H.y - 70, rx = 128, ry = 118, tilt = H.tilt * 0.6;
    const pt = (a: number, k: number) => { const x = Math.sin(a) * rx * k, y = -Math.cos(a) * ry * k; return rot([cx + x, cy + y], tilt, [cx, cy]); };
    const seg = (a0: number, a1: number, k: number) => { const p0 = pt(a0, k), p1 = pt(a1, k); return `M${R(p0[0])},${R(p0[1])} A${rx * k},${ry * k} ${tilt} ${a1 - a0 > Math.PI ? 1 : 0} 1 ${R(p1[0])},${R(p1[1])}`; };
    const main = seg(rad(-150), rad(118), 1) + seg(rad(132), rad(196), 1);
    if (glow) return `<path d="${main}" fill="none" stroke="${C.cy}" stroke-width="6"/>`;
    let ticks = '';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      if (i === 4) continue;
      const l = i % 3 === 0 ? 0.9 : 0.94;
      const p0 = pt(a, 0.97), p1 = pt(a, l);
      ticks += `<path d="M${R(p0[0])},${R(p0[1])} L${R(p1[0])},${R(p1[1])}"/>`;
    }
    const hand = pt(rad(52), 1);
    const node = pt(rad(125), 1);
    return `<g class="nosil" id="${id('halo')}">` +
      `<path d="${seg(rad(-140), rad(100), 1.07)}" fill="none" stroke="${C.cy}" stroke-width="1" opacity="0.45" stroke-dasharray="2 5"/>` +
      `<path d="${main}" fill="none" stroke="${C.cy}" stroke-width="2.6"/>` +
      `<path d="${main}" fill="none" stroke="${C.cyC}" stroke-width="1"/>` +
      `<g stroke="${C.cy}" stroke-width="2.4" stroke-linecap="round" opacity="0.85">${ticks}</g>` +
      `<circle cx="${R(hand[0])}" cy="${R(hand[1])}" r="5" fill="${C.cyC}" stroke="${C.cy}" stroke-width="2"/>` +
      `<g transform="translate(${R(node[0])},${R(node[1])}) rotate(${tilt})"><rect x="-6" y="-6" width="12" height="12" rx="2" transform="rotate(45)" fill="${C.indD}" stroke="${C.cy}" stroke-width="2"/><circle r="2" fill="${C.cyC}"/></g>` +
      `</g>`;
  }

  // ================= assemble the body for the pose =================
  const HD = P.head;
  const HT = `translate(${HD.x},${HD.y}) rotate(${HD.tilt})`;
  const TP = P.torso || { r: 0, x: 0, y: 0 };
  const pivot: Point = [262, 330];
  const tp = (p: Point): Point => { const q = rot(p, TP.r, pivot); return [q[0] + TP.x, q[1] + TP.y]; };
  const TT = `translate(${TP.x},${TP.y}) rotate(${TP.r},${pivot[0]},${pivot[1]})`;
  const lift = (P.lift || 0) - 8;

  const TORSO = 'M206,256 L318,234 Q328,244 323,262 L307,312 Q303,323 290,323 L236,325 Q223,325 219,314 L203,276 Q199,262 206,256 Z';
  const CHEST = 'M228,260 L298,248 Q307,248 306,258 L299,292 Q296,303 284,304 L241,306 Q230,306 228,296 L222,272 Q220,261 228,260 Z';
  const BELT = 'M218,311 L308,306 L305,321 L222,326 Z';
  const PAUL = 'M296,240 Q314,226 334,234 Q346,244 340,262 Q330,272 314,270 Q300,266 296,254 Z';
  const SATCHEL = 'M180,312 L224,306 Q232,305 233,313 L236,342 Q237,351 228,352 L188,356 Q179,357 178,348 L175,321 Q174,313 180,312 Z';
  const SATFLAP = 'M178,313 L226,306 Q233,306 233,314 L234,327 Q206,334 178,334 Z';
  const SHORTS = 'M219,316 L308,310 Q314,326 312,342 L278,348 Q270,338 263,338 Q257,340 255,350 L222,352 Q214,334 219,316 Z';
  const POUCH = 'M296,318 L318,315 Q323,315 323,320 L324,338 Q324,343 319,343 L300,344 Q295,344 295,339 Z';
  const TV = P.torsoView || 0; // + shows more chest (cheer), - shows more back (stamp)

  const torso = `<g id="${id('torso')}">` +
    cel(TORSO, C.suit, C.suitS, -6, -4, 3) +
    `<g transform="translate(${R(263 + TV * 4)},280) scale(${R(1 + TV * 0.06)},1) translate(-263,-280)">` +
    cel(CHEST, C.gl, C.glS, -5, -4, 2.6) +
    `<path d="M229,266 Q230,282 226,298" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity="0.9"/>` +
    `<path d="M292,256 L286,300" stroke="${C.glD}" stroke-width="1.2" opacity="0.7"/>` +
    // the guild emblem on the chest: two linked rings, lit
    `<g transform="translate(285,284) rotate(-8)"><rect x="-13" y="-9" width="26" height="18" rx="5" fill="${C.ind}" stroke="${C.ink}" stroke-width="1.6"/>` +
    `<circle cx="-4" r="5" fill="none" stroke="${C.cy}" stroke-width="2"/><circle cx="4" r="5" fill="none" stroke="${C.mag}" stroke-width="2"/></g>` +
    `<text x="236" y="301" transform="rotate(-4,236,301)" font-family="Arial Black,Arial" font-weight="900" font-size="8" fill="${C.ind}">07</text>` +
    `</g>` +
    cel(SHORTS, C.leg, C.legS, -5, -3, 2.8) +
    // one fold where the shorts gather under the belt, and a lit side step on the near leg
    `<path d="M262,324 Q258,334 263,338 Q262,330 268,324 Z" fill="${C.legS}"/>` +
    `<path d="M286,324 Q292,334 290,346" fill="none" stroke="${C.legS}" stroke-width="2.2" stroke-linecap="round"/>` +
    `<path d="M225,328 Q223,338 225,346" fill="none" stroke="${C.legL}" stroke-width="2.4" stroke-linecap="round"/>` +
    `<path d="M223,348 L254,346 M279,344 L310,339" stroke="${C.glS}" stroke-width="3.4" stroke-linecap="round"/>` +
    cel(BELT, C.indD, C.ink, -2, -2, 2.5) +
    `<path d="M221,313 L306,308" stroke="${C.indL}" stroke-width="1.2" opacity="0.8"/>` +
    `<rect x="252" y="308" width="18" height="16" rx="3" transform="rotate(-3,261,316)" fill="${C.br}" stroke="${C.ink}" stroke-width="2"/>` +
    `<rect x="256" y="312" width="10" height="8" rx="1.5" transform="rotate(-3,261,316)" fill="${C.brD}"/>` +
    `<path d="M255,310 h8" stroke="${C.brL}" stroke-width="1.6"/>` +
    // two tags hanging off the belt: a brass one and a cloth one
    `<g transform="translate(280,322) rotate(8)"><path d="M0,0 L0,6" stroke="${C.brD}" stroke-width="1.4"/><rect x="-4" y="6" width="8" height="11" rx="2" fill="${C.br}" stroke="${C.ink}" stroke-width="1.4"/><path d="M-2,10 h4" stroke="${C.brD}" stroke-width="1.2"/></g>` +
    `</g>`;
  const harness = `<g id="${id('harness')}">` +
    `<path d="M316,244 Q276,272 212,318" fill="none" stroke="${C.ink}" stroke-width="12.5" stroke-linecap="round"/>` +
    `<path d="M316,244 Q276,272 212,318" fill="none" stroke="${C.indD}" stroke-width="8.5" stroke-linecap="round"/>` +
    `<path d="M313,241.5 Q273,269.5 209,315.5" fill="none" stroke="${C.indL}" stroke-width="1.6" stroke-linecap="round"/>` +
    `<g transform="translate(266,278) rotate(-36)"><rect x="-8" y="-7" width="16" height="14" rx="2.5" fill="${C.indD}" stroke="${C.ink}" stroke-width="4.5"/>` +
    `<rect x="-8" y="-7" width="16" height="14" rx="2.5" fill="none" stroke="${C.br}" stroke-width="2.4"/><path d="M-4,0 h8" stroke="${C.br}" stroke-width="2.4"/><path d="M-6,-5 h6" stroke="${C.brL}" stroke-width="1.2"/></g>` +
    `</g>`;
  const satchel = `<g id="${id('satchel')}">` +
    cel(SATCHEL, C.ind, C.indS, -4, -3, 2.8) +
    cel(SATFLAP, C.indL, C.ind, -3, -3, 2.4) +
    `<path d="M182,330 Q206,331 231,324" fill="none" stroke="${C.indD}" stroke-width="1.6"/>` +
    `<path d="M181,316 L224,310" stroke="${C.indH}" stroke-width="2" stroke-linecap="round"/>` +
    `<g transform="translate(206,333)"><rect x="-6" y="-5" width="12" height="11" rx="2" fill="${C.br}" stroke="${C.ink}" stroke-width="1.6"/><circle cy="0.5" r="2" fill="${C.mag}"/></g>` +
    // a quest slip sticking out of the side
    `<g transform="translate(176,332) rotate(-24)"><path d="M-4,-10 L6,-10 L6,8 L-4,8 Z" fill="${C.gl}" stroke="${C.ink}" stroke-width="1.6"/><path d="M-2,-6 h6 M-2,-3 h5" stroke="${C.glD}" stroke-width="1.2"/></g>` +
    `</g>`;
  const pouch = `<g id="${id('pouch')}">` + cel(POUCH, C.ind, C.indS, -3, -3, 2.5) +
    `<path d="M295,318 L323,315 L323,326 Q309,330 295,329 Z" fill="${C.indL}" stroke="${C.ink}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<circle cx="309" cy="327" r="2.6" fill="${C.br}" stroke="${C.ink}" stroke-width="1.2"/></g>`;
  const pauldron = `<g id="${id('pauldron')}">` + cel(PAUL, C.gl, C.glS, -4, -5, 3) +
    `<path d="M300,252 Q314,240 334,244" fill="none" stroke="${C.glD}" stroke-width="1.3"/>` +
    `<g transform="translate(322,258) rotate(-24)"><rect x="-13" y="-4" width="24" height="8" fill="${C.br}" stroke="${C.ink}" stroke-width="1.4"/>` +
    `<path d="M-9,-4 l-4,8 M-3,-4 l-4,8 M3,-4 l-4,8 M9,-4 l-4,8 M15,-4 l-4,8" stroke="${C.ink}" stroke-width="2.4"/></g>` +
    `<path d="M304,240 Q312,232 324,232" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.95"/>` +
    // the seal's magenta spill on the plate's lower edge
    `<path d="M316,269 Q332,268 340,258" fill="none" stroke="${C.mag}" stroke-width="2.2" stroke-linecap="round" opacity="${P.sealSpill == null ? 0.9 : P.sealSpill}"/>` +
    `</g>`;

  // ---------- the poncho: one cloth mass over the far shoulder (torso coords) ----------
  const PO = PONCHOS[P.cape || 'trail'];
  const ponchoBack = PO.back ? `<g id="${id('cape')}">` +
    cel(PO.back, C.ind, C.indS, -6, -5, 3) +
    (PO.backFolds || []).map((f: string) => `<path d="${f}" fill="${C.indD}" opacity="0.85"/>`).join('') +
    (PO.backTurn ? `<path d="${PO.backTurn}" fill="${C.mag}" stroke="${C.ink}" stroke-width="2" stroke-linejoin="round"/><path d="${PO.backTurnHi}" fill="none" stroke="${C.magC}" stroke-width="1.4" stroke-linecap="round" opacity="0.9"/>` : '') +
    `</g>` : `<g id="${id('cape')}"></g>`;
  const ponchoFront = `<g id="${id('cape-front')}">` +
    cel(PO.front, C.ind, C.indS, -7, -6, 3.2) +
    // fold core shadows, each with a lit ridge beside it
    PO.folds.map((f: string) => `<path d="${f}" fill="${C.indD}" opacity="0.9"/>`).join('') +
    PO.ridges.map((f: string) => `<path d="${f}" fill="none" stroke="${C.indH}" stroke-width="2.4" stroke-linecap="round"/>`).join('') +
    // the bright lining turning over along the front opening, and at the lifted corner
    `<path d="${PO.edge}" fill="none" stroke="${C.ink}" stroke-width="7" stroke-linecap="round"/>` +
    `<path d="${PO.edge}" fill="none" stroke="${C.mag}" stroke-width="4.4" stroke-linecap="round"/>` +
    `<path d="${PO.edge}" fill="none" stroke="${C.magC}" stroke-width="1.2" stroke-linecap="round" transform="translate(-1,0)"/>` +
    `<path d="${PO.hem}" fill="none" stroke="${C.gl}" stroke-width="3.4" stroke-linecap="round"/>` +
    `<path d="${PO.hem}" fill="none" stroke="${C.glD}" stroke-width="1" stroke-linecap="round" transform="translate(0,2)"/>` +
    `<path d="${PO.turn}" fill="${C.mag}" stroke="${C.ink}" stroke-width="2.2" stroke-linejoin="round"/>` +
    `<path d="${PO.turnShade}" fill="${C.magS}"/>` +
    `<path d="${PO.turnHi}" fill="none" stroke="${C.magC}" stroke-width="1.5" stroke-linecap="round"/>` +
    `<path d="${PO.lit}" fill="none" stroke="${C.indH}" stroke-width="3" stroke-linecap="round"/>` +
    // the guild patch, sewn on with a few stitches
    `<g transform="translate(${PO.patch[0]},${PO.patch[1]}) rotate(${PO.patch[2]})"><path d="M-12,-9 L12,-9 L12,6 L0,12 L-12,6 Z" fill="${C.gl}" stroke="${C.ink}" stroke-width="1.8" stroke-linejoin="round"/>` +
    `<path d="M-9,-6 L9,-6 L9,4.5 L0,9 L-9,4.5 Z" fill="none" stroke="${C.glD}" stroke-width="0.9" stroke-dasharray="1.6 1.4"/>` +
    `<circle cx="-3" cy="-0.5" r="4" fill="none" stroke="${C.ind}" stroke-width="2"/><circle cx="3" cy="-0.5" r="4" fill="none" stroke="${C.mag}" stroke-width="2"/></g>` +
    (PO.print ? `<text x="${PO.print[0]}" y="${PO.print[1]}" transform="rotate(${PO.print[2]},${PO.print[0]},${PO.print[1]})" font-family="Arial" font-weight="700" font-size="5.5" fill="${C.indH}" letter-spacing="0.8">GUILD·RUN 07</text>` : '') +
    `</g>`;

  // legs: suit indigo with a lit side, a knee wrap on the standing leg, a clean rim from the rings on the back of the shin
  const LG = P.legs;
  const wrap = (K: Point, A: Point) => {
    const a = Math.atan2(A[1] - K[1], A[0] - K[0]) * 180 / Math.PI - 90;
    return `<g transform="translate(${R(K[0])},${R(K[1])}) rotate(${R(a)})">` +
      `<path d="M-13,-9 L13,-5 L13,1 L-13,-3 Z" fill="${C.glS}" stroke="${C.ink}" stroke-width="1.6" stroke-linejoin="round"/>` +
      `<path d="M-13,-1 L13,3 L13,9 L-13,5 Z" fill="${C.gl}" stroke="${C.ink}" stroke-width="1.6" stroke-linejoin="round"/>` +
      `<path d="M-12,1 L12,5" stroke="#fff" stroke-width="1" opacity="0.7"/>` +
      `<path d="M10,4 L16,14 L12,15 Z" fill="${C.gl}" stroke="${C.ink}" stroke-width="1.3" stroke-linejoin="round"/>` +
      `</g>`;
  };
  const legs = `<g id="${id('legs')}">` +
    limb([LG.b.hip, LG.b.knee, LG.b.ankle], 22, C.leg, C.legS) +
    boot(LG.b.ankle[0], LG.b.ankle[1] + 8, LG.b.foot, LG.b.flip) +
    limb([LG.f.hip, LG.f.knee, LG.f.ankle], 23, C.leg, C.legS) +
    // magenta piping down the outer seam of the front leg
    `<path d="M${R(LG.f.hip[0] + (LG.f.knee[0] - LG.f.hip[0]) * 0.72 - 9)},${R(LG.f.hip[1] + (LG.f.knee[1] - LG.f.hip[1]) * 0.72)} L${R(LG.f.knee[0] - 9)},${R(LG.f.knee[1])} L${R(LG.f.ankle[0] - 8)},${R(LG.f.ankle[1] - 4)}" fill="none" stroke="${C.mag}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` +
    wrap(LG.f.knee, LG.f.ankle) +
    boot(LG.f.ankle[0], LG.f.ankle[1] + 8, LG.f.foot, LG.f.flip) +
    `</g>`;
  const bootGlow = boot(LG.b.ankle[0], LG.b.ankle[1] + 8, LG.b.foot, LG.b.flip, true) + boot(LG.f.ankle[0], LG.f.ankle[1] + 8, LG.f.foot, LG.f.flip, true);

  // arms: ribbed brass upper arm, elbow cap, gauntlet forearm, glove
  const AF = P.far, AN = P.near;
  const dirOf = (E: Point, W: Point): Point => { const L = Math.hypot(W[0] - E[0], W[1] - E[1]) || 1; return [(W[0] - E[0]) / L, (W[1] - E[1]) / L]; };
  const handAt = (E: Point, W: Point, k: number): Point => { const v = dirOf(E, W); return [W[0] + v[0] * k, W[1] + v[1] * k]; };
  const angOf = (E: Point, W: Point) => Math.atan2(W[1] - E[1], W[0] - E[0]) * 180 / Math.PI + 90;
  const fS = tp(AF.S), fE = tp(AF.E), fW = tp(AF.W), nS = tp(AN.S), nE = tp(AN.E), nW = tp(AN.W);
  const fH = AF.H || handAt(fE, fW, 13), nH = AN.H || handAt(nE, nW, 12);
  const farArm = `<g id="${id('arm-far')}">` +
    hose(fS, fE, AF.bend || 0, 12) +
    (AF.slip ? slip(AF.slip[0], AF.slip[1], AF.slip[2], AF.slip[3] || 0.8) : '') +
    forearm(fE, fW, -1) + elbow(fE, 8.5) +
    glove(fH, AF.ang != null ? AF.ang : angOf(fE, fW), true, AF.grip) + `</g>`;
  const ST = P.stamp;
  const nearUpper = `<g id="${id('arm-near-upper')}">` + hose(nS, nE, AN.bend || 0, 12) + `</g>`;
  const nearArm = `<g id="${id('arm-near')}">` +
    forearm(nE, nW, 1) + elbow(nE, 8.5) +
    (ST && !ST.front ? stamp(ST.x != null ? ST.x : nH[0] + (ST.dx || 0), ST.y != null ? ST.y : nH[1] + (ST.dy || 0), ST.r, ST.s, false, ST.ft) : '') +
    glove(nH, AN.ang != null ? AN.ang : angOf(nE, nW), false, AN.grip) +
    (ST && ST.front ? stamp(ST.x != null ? ST.x : nH[0] + (ST.dx || 0), ST.y != null ? ST.y : nH[1] + (ST.dy || 0), ST.r, ST.s, false, ST.ft) : '') + `</g>`;
  const stampGlow = ST ? stamp(ST.x != null ? ST.x : nH[0] + (ST.dx || 0), ST.y != null ? ST.y : nH[1] + (ST.dy || 0), ST.r, ST.s, true, ST.ft) : '';
  const bootRim = (L: LegSpec, flip: boolean) => `<g transform="translate(${R(L.ankle[0])},${R(L.ankle[1] + 8)}) rotate(${L.foot}) scale(${flip ? -1 : 1},1)">` +
    `<path d="M-40,18 Q-40,24 -34,24" fill="none" stroke="${C.cy}" stroke-width="2" stroke-linecap="round"/><path d="M-38,35 L20,35" stroke="${C.cy}" stroke-width="1.4" opacity="0.8"/></g>`;
  const shinRim = (L: LegSpec) => `<path d="M${R(L.knee[0] + 7)},${R(L.knee[1] + 8)} L${R(L.ankle[0] + 7)},${R(L.ankle[1] - 15)}" stroke="${C.cy}" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>`;
  const rims = `<g class="nosil">${bootRim(LG.b, LG.b.flip)}${bootRim(LG.f, LG.f.flip)}${shinRim(LG.f)}</g>`;

  // head
  const hp = headParts();
  const headCrisp = `<g id="${id('head')}" transform="${HT}">` +
    hp.hood + hp.ears +
    `<path d="${DOME}" fill="${url('glass')}"/>` + hp.glassInside +
    hp.sockets + hp.fin +
    `<g id="${id('face')}"${blinkClass} fill="${C.led}" stroke="${C.led}">${marks(true, true)}</g>` +
    hp.glassTop + hp.collar + hp.boom + `</g>`;

  // light the rings and the face throw onto the body: a cyan wash clipped to the lower body
  const washMask = id('washm');
  defs += `<mask id="${washMask}" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512"><g fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M${LG.b.knee.join(',')} L${LG.b.knee.join(',')} L${LG.b.ankle.join(',')}" fill="none" stroke-width="22"/>` +
    `<path d="M${R(LG.f.hip[0]*0.25+LG.f.knee[0]*0.75)},${R(LG.f.hip[1]*0.25+LG.f.knee[1]*0.75)} L${LG.f.knee.join(',')} L${LG.f.ankle.join(',')}" fill="none" stroke-width="22"/>` +
    `<g transform="translate(${LG.b.ankle[0]},${LG.b.ankle[1] + 8}) rotate(${LG.b.foot}) scale(${LG.b.flip ? -1 : 1},1)"><path d="${BOOT}" stroke="none"/><rect x="-41" y="22" width="65" height="11" stroke="none"/></g>` +
    `<g transform="translate(${LG.f.ankle[0]},${LG.f.ankle[1] + 8}) rotate(${LG.f.foot}) scale(${LG.f.flip ? -1 : 1},1)"><path d="${BOOT}" stroke="none"/><rect x="-41" y="22" width="65" height="11" stroke="none"/></g>` +
    `<g transform="${TT}"><path d="${PO.front}" stroke="none"/><path d="${SATCHEL}" transform="translate(-30,4)" stroke="none"/><path d="${POUCH}" stroke="none"/></g>` +
    `</g></mask>`;
  const wash = `<g mask="url(#${washMask})" style="mix-blend-mode:screen"><rect x="60" y="300" width="400" height="130" fill="${url('wash')}" opacity="${LT ? 0.2 : 0.72}"/></g>`;

  const extras = P.extras ? P.extras(C, url, { slip, R, spark }) : { back: '', front: '' };
  // The pose's effects (the stamp's flash and rays, the cheer's burst) in their
  // own groups, so tock.css can fire them on the impact frame.
  const fx = (part: 'back' | 'front') => (extras[part] ? `<g class="nosil" id="${id('fx-' + part)}">${extras[part]}</g>` : '');

  const headGlowShapes = (w: number) => `<g transform="${HT}">` +
    (o.ears ? `<g stroke="${C.mag}" fill="none" stroke-width="${w}" stroke-linejoin="round"><path d="${EAR_L}"/><path d="${EAR_R}"/></g><path d="${EAR_RF}" stroke="${C.mag}" fill="none" stroke-width="${R(w * 0.35)}"/>` : '') +
    `<g fill="${C.mag}" stroke="${C.mag}">${marks(false, false)}</g>` +
    `<rect x="6" y="23" width="16" height="6" fill="${C.mag}"/>` +
    `</g>`;
  const CHEEK_FACES: readonly TockFace[] = ['idle', 'happy', 'delighted', 'proud', 'wink'];
  const cheekMarks = `<ellipse cx="-54" cy="-44" rx="13" ry="8" fill="${url('cheek')}" opacity="0.7"/><ellipse cx="52" cy="-47" rx="13" ry="8" fill="${url('cheek')}" opacity="0.7"/>`;
  const cheeks = o.allFaces ? `<g transform="${HT}" data-face-mark="${CHEEK_FACES.join(' ')}">${cheekMarks}</g>` :
    CHEEK_FACES.includes(o.face) ? `<g transform="${HT}">${cheekMarks}</g>` : '';
  const faceTop = `<g transform="${HT}"><g${blinkClass}><g id="${id('face-core')}" fill="${C.led}" stroke="${C.led}">${marks(true, true)}</g>` +
    `<g fill="${url('scan')}" stroke="none">${marks(false, true)}</g></g></g>`;
  // emissive accents on the body for the glow pass
  const accentGlow = `<g fill="none" stroke="${C.mag}" stroke-width="4" stroke-linecap="round">` +
    `<path d="M${R(LG.f.hip[0] + (LG.f.knee[0] - LG.f.hip[0]) * 0.72 - 9)},${R(LG.f.hip[1] + (LG.f.knee[1] - LG.f.hip[1]) * 0.72)} L${R(LG.f.knee[0] - 9)},${R(LG.f.knee[1])} L${R(LG.f.ankle[0] - 8)},${R(LG.f.ankle[1] - 4)}"/>` +
    `<g transform="${TT}"><path d="${PO.edge}" stroke-width="3"/><path d="${PO.turn}" stroke-width="2" fill="${C.mag}" opacity="0.6"/></g></g>` +
    `<g transform="${TT}" fill="none" stroke-width="3"><circle cx="281" cy="285" r="5" stroke="${C.cy}"/><circle cx="289" cy="283" r="5" stroke="${C.mag}"/></g>`;

  if (o.ringsOnly) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o.vb || '124 404 264 80'}" class="courier rings"><defs>${defs}</defs>` +
      `<g filter="${url('gL')}" opacity="0.95">${ringsGlow()}</g><g filter="${url('gM')}" opacity="0.9">${ringsGlow()}</g>${ringsCore()}</svg>`;
  }
  const glowFilterL = LT ? '' : `filter="${url('gL')}"`;
  if (o.headOnly && o.simple) {
    // the small mark (48 px and below): fat neon ears, big plain eyes, no fin, mounts, bolts or blush
    const ST2 = 'translate(0,-58) scale(1.28) translate(0,58)';
    const earS = [EAR_L, EAR_R, EAR_RF].map((e) => `<path d="${e}" fill="#22175C" stroke="${C.ink}" stroke-width="17" stroke-linejoin="round"/>` +
      `<path d="${e}" fill="#22175C" stroke="${C.mag}" stroke-width="10" stroke-linejoin="round"/><path d="${e}" fill="none" stroke="${C.magC}" stroke-width="3.6" stroke-linejoin="round"/>`).join('');
    const dcs = id('dcs');
    defs += `<clipPath id="${dcs}"><path d="${DOME}"/></clipPath>`;
    const g = (w: number) => `<g stroke="${C.mag}" fill="none" stroke-width="${w}" stroke-linejoin="round"><path d="${EAR_L}"/><path d="${EAR_R}"/><path d="${EAR_RF}"/></g><g transform="${ST2}" fill="${C.mag}" stroke="${C.mag}">${faceMarks(o.face, false, true)}</g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o.vb || '-128 -168 256 216'}" class="courier headonly simple"><defs>${defs}</defs>` +
      earS + `<path d="${DOME}" fill="${url('glass')}" stroke="${C.ink}" stroke-width="7"/>` +
      `<g clip-path="url(#${dcs})"><ellipse cx="0" cy="-12" rx="86" ry="32" fill="${url('spill')}"/>` +
      `<path d="M-84,-46 C-82,-78 -62,-101 -32,-110 L-20,-92 C-42,-84 -53,-67 -56,-44 Z" fill="${url('pane')}"/></g>` +
      `<path d="M-78,-54 C-76,-80 -60,-97 -42,-104" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>` +
      `<path d="${COLLAR}" fill="${C.br}" stroke="${C.ink}" stroke-width="6" stroke-linejoin="round"/><path d="M-80,8 A92,14 0 0 0 80,8" fill="none" stroke="${C.mag}" stroke-width="4"/>` +
      `<rect x="0" y="16" width="28" height="14" rx="4" fill="${C.mag}" stroke="${C.ink}" stroke-width="4"/>` +
      `<g style="mix-blend-mode:screen"><g filter="${url('gL')}" opacity="0.7">${g(14)}</g><g filter="${url('gM')}" opacity="0.8">${g(7)}</g></g>` +
      `<g transform="${ST2}" fill="${C.led}" stroke="${C.led}">${faceMarks(o.face, true, true)}</g></svg>`;
  }
  if (o.headOnly) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o.vb || '-134 -172 268 226'}" class="courier headonly${o.sil ? ' sil' : ''}"><defs>${defs}</defs>` +
      `<g transform="${'rotate(' + (-HD.tilt * 0.5) + ') translate(' + (-HD.x) + ',' + (-HD.y) + ')'}">` +
      `<g transform="${HT}">${hp.ears}<path d="${DOME}" fill="${url('glass')}"/>${hp.glassInside}${hp.sockets}${hp.fin}${hp.glassTop}${hp.collar}${hp.boom}</g>` +
      `<g class="nosil" style="mix-blend-mode:screen"><g filter="${url('gL')}" opacity="0.8">${headGlowShapes(12)}</g>` +
      `<g filter="${url('gM')}" opacity="0.85">${headGlowShapes(6)}</g>${cheeks}</g>` +
      faceTop + `</g></svg>`;
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o.vb || '0 0 512 512'}" class="courier${o.sil ? ' sil' : ''}">` +
    `<defs>${defs}</defs>` +
    `<ellipse class="nosil" cx="256" cy="${448 + RG.cy}" rx="${170 * RG.s}" ry="${46 * RG.s}" fill="${url('pool')}" opacity="${LT ? 0.4 : 1}"/>` +
    `<g class="tock-bob"><g transform="translate(0,${lift})">` +
      `<g class="nosil" id="${id('glow-back')}" ${glowFilterL} opacity="${LT ? 0 : 0.85}">${halo(true)}</g>` + halo(false) +
    `</g></g>` +
    fx('back') +
    `<g class="nosil" id="${id('rings')}"><g id="${id('glow-rings')}" ${glowFilterL} opacity="${LT ? 0 : 0.95}">${ringsGlow()}</g>` +
    `<g filter="${url('gM')}" opacity="${LT ? 0.6 : 0.9}">${ringsGlow(LT ? 6 : 10)}</g>${ringsCore()}</g>` +
    `<g class="tock-bob"><g id="${id('body')}" transform="translate(0,${lift})" filter="${url('ol')}">` +
      `<g transform="${TT}">${ponchoBack}</g>` +
      legs +
      `<g transform="${TT}">${torso}${harness}${pouch}</g>` +
      nearUpper +
      `<g transform="${TT}"><g transform="translate(6,10)">${pauldron}</g></g>` +
      `<g transform="${TT} translate(-30,4)">${satchel}</g>` +
      farArm +
      `<g transform="${TT}">${ponchoFront}</g>` +
      wash +
      headCrisp +
      nearArm + rims +
    `</g></g>` +
    `<g class="tock-bob"><g class="nosil" id="${id('glow-front')}" transform="translate(0,${lift})" style="mix-blend-mode:${LT ? 'normal' : 'screen'}">` +
      `<g ${glowFilterL} opacity="${LT ? 0 : 0.8}">${headGlowShapes(12)}<g fill="${C.mag}">${stampGlow}</g><g fill="${C.cy}">${bootGlow}</g></g>` +
      `<g filter="${url('gM')}" opacity="${LT ? 0.5 : 0.85}">${headGlowShapes(6)}${accentGlow}<g fill="${C.mag}">${stampGlow}</g></g>` +
      cheeks +
    `</g></g>` +
    `<g class="tock-bob"><g transform="translate(0,${lift})">${faceTop}</g></g>` +
    fx('front') +
    `</svg>`;
  return svg;
}

const spark = (x: number, y: number, r: number, col: string): string => `<path d="M${x},${y - r} Q${x + r * 0.18},${y - r * 0.18} ${x + r},${y} Q${x + r * 0.18},${y + r * 0.18} ${x},${y + r} Q${x - r * 0.18},${y + r * 0.18} ${x - r},${y} Q${x - r * 0.18},${y - r * 0.18} ${x},${y - r} Z" fill="${col}"/>`;

// the poncho per pose, in torso coords. One cloth mass from the collar over the far shoulder;
// the outer corner lifts and turns over to show the magenta lining.
const HEM_R = 'Q164,333 180,325 Q194,337 212,328 Q228,337 246,323';
const OPEN = 'Q256,300 262,276 Q268,256 278,240 Z';
const PONCHOS: Record<PoseSpec['cape'], PonchoSpec> = {
  trail: {
    front: `M278,240 L170,247 Q150,251 147,272 Q144,290 138,302 Q130,312 118,321 Q136,328 152,324 ${HEM_R} ${OPEN}`,
    turn: 'M170,247 Q150,251 147,272 Q144,290 138,302 Q130,312 118,321 Q133,319 143,309 Q153,297 156,276 Q158,259 174,253 Z',
    turnShade: 'M118,321 Q133,319 143,309 Q153,297 156,276 Q158,259 174,253 L176,257 Q163,262 161,280 Q158,302 146,313 Q134,322 118,321 Z',
    turnHi: 'M151,262 Q148,282 142,296',
    folds: ['M190,262 Q181,296 180,325 Q187,300 199,268 Z', 'M230,268 Q217,300 212,328 Q223,304 238,274 Z'],
    ridges: ['M166,286 Q163,306 165,326', 'M203,282 Q198,306 197,331'],
    edge: 'M246,323 Q256,300 262,276 Q268,256 278,240',
    hem: `M118,321 Q136,328 152,324 ${HEM_R}`,
    lit: 'M166,253 Q153,259 150,280',
    patch: [200, 290, -6],
    print: [233, 313, -70],
  },
  billow: {
    front: `M278,240 L170,247 Q150,251 145,268 Q138,284 124,292 Q112,298 98,297 Q120,318 150,321 ${HEM_R} ${OPEN}`,
    turn: 'M170,247 Q150,251 145,268 Q138,284 124,292 Q112,298 98,297 Q114,292 127,285 Q145,276 153,264 Q159,256 174,253 Z',
    turnShade: 'M98,297 Q114,292 127,285 Q145,276 153,264 Q159,256 174,253 L176,257 Q164,262 158,270 Q148,284 130,291 Q114,297 98,297 Z',
    turnHi: 'M148,262 Q140,278 126,288',
    folds: ['M190,262 Q181,296 180,325 Q187,300 199,268 Z', 'M230,268 Q217,300 212,328 Q223,304 238,274 Z'],
    ridges: ['M166,288 Q163,306 165,324', 'M203,282 Q198,306 197,331'],
    edge: 'M246,323 Q256,300 262,276 Q268,256 278,240',
    hem: `M98,297 Q120,318 150,321 ${HEM_R}`,
    lit: 'M166,253 Q153,259 148,276',
    patch: [200, 290, -6],
    print: [233, 313, -70],
  },
  fly: {
    front: `M278,240 L170,247 Q150,251 146,272 Q142,294 130,312 Q118,332 96,352 Q126,350 150,328 ${HEM_R} ${OPEN}`,
    turn: 'M170,247 Q150,251 146,272 Q142,294 130,312 Q118,332 96,352 Q116,339 129,322 Q147,299 155,276 Q159,259 174,253 Z',
    turnShade: 'M96,352 Q116,339 129,322 Q147,299 155,276 Q159,259 174,253 L176,257 Q164,262 160,278 Q152,304 134,326 Q118,344 96,352 Z',
    turnHi: 'M150,264 Q146,290 134,310',
    folds: ['M190,262 Q181,296 180,325 Q187,300 199,268 Z', 'M230,268 Q217,300 212,328 Q223,304 238,274 Z', 'M160,280 Q146,306 128,330 Q148,312 168,286 Z'],
    ridges: ['M203,282 Q198,306 197,331'],
    edge: 'M246,323 Q256,300 262,276 Q268,256 278,240',
    hem: `M96,352 Q126,350 150,328 ${HEM_R}`,
    lit: 'M166,253 Q153,259 150,280',
    patch: [200, 290, -6],
    print: [233, 313, -70],
  },
};

const POSES: Record<TockPose, PoseSpec> = {
  hero: {
    head: { x: 250, y: 226, tilt: -12 },
    cape: 'trail',
    legs: {
      b: { hip: [282, 322], knee: [302, 352], ankle: [298, 376], foot: 34, flip: true },
      f: { hip: [242, 324], knee: [238, 358], ankle: [232, 388], foot: 2, flip: false },
    },
    far: { S: [164, 272], E: [112, 286], W: [98, 252], bend: 6, slip: [88, 220, -10, 0.66] },
    near: { S: [330, 270], E: [342, 312], W: [372, 318], bend: -6, grip: true },
    stamp: { r: 4, s: 1.14, ft: 4 },
  },
  cheer: {
    head: { x: 254, y: 214, tilt: 8 },
    lift: -20, rings: { cy: -2, s: 1.12 },
    cape: 'billow', torsoView: 1,
    torso: { r: -4, x: 0, y: -10 },
    legs: {
      b: { hip: [284, 312], knee: [306, 336], ankle: [318, 352], foot: 58, flip: true },
      f: { hip: [242, 314], knee: [224, 340], ankle: [228, 366], foot: -18, flip: false },
    },
    far: { S: [176, 262], E: [146, 244], W: [144, 212], bend: -4, slip: [132, 176, -16, 0.72] },
    near: { S: [328, 252], E: [362, 238], W: [388, 218], bend: 4, grip: true },
    stamp: { r: 150, s: 1, ft: 6, front: true },
    extras: (C, url, h): PoseExtras => {
      let rays = '';
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const r1 = 150, r2 = i % 2 ? 178 : 198;
        rays += `<path d="M${h.R(256 + Math.cos(a) * r1)},${h.R(440 + Math.sin(a) * r1 * 0.26)} L${h.R(256 + Math.cos(a) * r2)},${h.R(440 + Math.sin(a) * r2 * 0.26)}"/>`;
      }
      const glowy = `<g stroke="${C.cy}" stroke-width="3" stroke-linecap="round">${rays}</g>` +
        h.spark(98, 380, 10, C.cyC) + h.spark(414, 372, 12, C.magC) + h.spark(70, 300, 7, C.viC) + h.spark(446, 290, 8, C.cyC) + h.spark(430, 110, 9, C.magC) + h.spark(84, 110, 7, C.cyC);
      return {
        back: `<g class="nosil"><g filter="${url('gM')}" opacity="0.9">${glowy}</g>${glowy}</g>`,
        front: `<g class="nosil">${h.slip(432, 300, 24, 0.55)}${h.slip(70, 236, -12, 0.5)}</g>`,
      };
    },
  },
  stamp: {
    head: { x: 262, y: 236, tilt: 15 },
    cape: 'fly', torsoView: -1, sealSpill: 0.4,
    torso: { r: 10, x: 6, y: 4 },
    legs: {
      b: { hip: [244, 326], knee: [220, 352], ankle: [198, 344], foot: 36, flip: false },
      f: { hip: [282, 326], knee: [298, 360], ankle: [294, 390], foot: -6, flip: true },
    },
    far: { S: [174, 268], E: [142, 280], W: [116, 268], bend: 4, grip: false },
    near: { S: [326, 262], E: [348, 290], W: [360, 314], bend: -4, grip: true },
    stamp: { r: -4, s: 1.14, ft: 3, dy: 30, dx: 2 },
    extras: (C, url, h): PoseExtras => {
      let rays = '';
      const cx = 378, cy = 414;
      for (let i = 0; i < 11; i++) {
        const a = Math.PI + (i / 10) * Math.PI;
        rays += `<path d="M${h.R(cx + Math.cos(a) * 46)},${h.R(cy + Math.sin(a) * 20)} L${h.R(cx + Math.cos(a) * (i % 2 ? 66 : 82))},${h.R(cy + Math.sin(a) * (i % 2 ? 34 : 44))}"/>`;
      }
      const flash = `<ellipse cx="${cx}" cy="${cy + 2}" rx="50" ry="11" fill="${C.mag}"/>`;
      // a round magenta bloom at the point of impact (tock.css flashes it once)
      const bloomRef = url('fx-bloom-g');
      const bloomId = bloomRef.slice(5, -1);
      const bloom = `<defs><radialGradient id="${bloomId}"><stop offset="0" stop-color="${C.magC}" stop-opacity="0.95"/>` +
        `<stop offset="0.35" stop-color="${C.mag}" stop-opacity="0.7"/><stop offset="1" stop-color="${C.mag}" stop-opacity="0"/></radialGradient></defs>` +
        `<ellipse id="${bloomId.replace(/-g$/, '')}" cx="${cx}" cy="${cy - 6}" rx="92" ry="64" fill="${bloomRef}"/>`;
      const slipFlat = `<g transform="translate(${cx},${cy + 4})"><path d="M-46,-6 L40,-8 L50,6 L-38,9 Z" fill="${C.gl}" stroke="${C.ink}" stroke-width="2.4" stroke-linejoin="round"/>` +
        `<path d="M-34,0 L-10,-1 M-36,4 L-14,3" stroke="${C.glD}" stroke-width="2" stroke-linecap="round"/></g>`;
      return {
        back: `<g class="nosil">${slipFlat}<g filter="${url('gL')}" opacity="0.9">${flash}</g></g>`,
        front: `<g class="nosil"><g filter="${url('gM')}"><g stroke="${C.mag}" stroke-width="5" stroke-linecap="round">${rays}</g></g>` +
          `<g stroke="${C.magC}" stroke-width="2.6" stroke-linecap="round">${rays}</g>` +
          h.spark(cx - 76, cy - 52, 9, C.magC) + h.spark(cx + 58, cy - 62, 7, C.magC) +
          `<g filter="${url('gM')}" opacity="0.9">${flash}</g>${bloom}</g>`,
      };
    },
  },
};

// ─── Types of the drawing's data ─────────────────────────────────────────────

type Triple = [number, number, number];

interface PonchoSpec {
  front: string; turn: string; turnShade: string; turnHi: string;
  folds: string[]; ridges: string[];
  edge: string; hem: string; lit: string;
  patch: Triple; print?: Triple;
  back?: string; backFolds?: string[]; backTurn?: string; backTurnHi?: string;
}

interface LegSpec { hip: Point; knee: Point; ankle: Point; foot: number; flip: boolean }

interface ArmSpec {
  /** Shoulder, elbow and wrist. */
  S: Point; E: Point; W: Point;
  bend?: number;
  /** A quest slip held up: x, y, rotation, scale. */
  slip?: [number, number, number, number?];
  grip?: boolean;
  H?: Point;
  ang?: number;
}

interface StampSpec { r: number; s: number; ft: number; front?: boolean; dx?: number; dy?: number; x?: number; y?: number }

interface PoseExtras { back: string; front: string }

interface ExtraHelpers {
  slip: (x: number, y: number, r: number, s?: number) => string;
  R: (n: number) => number;
  spark: (x: number, y: number, r: number, col: string) => string;
}

interface PoseSpec {
  head: { x: number; y: number; tilt: number };
  lift?: number;
  rings?: { cy: number; s: number };
  cape: 'trail' | 'billow' | 'fly';
  /** + shows more chest (cheer), - shows more back (stamp). */
  torsoView?: number;
  torso?: { r: number; x: number; y: number };
  sealSpill?: number;
  legs: { b: LegSpec; f: LegSpec };
  far: ArmSpec;
  near: ArmSpec;
  stamp?: StampSpec;
  extras?: (C: typeof Palette, url: (s: string) => string, h: ExtraHelpers) => PoseExtras;
}

/** The crest fin was cut in refinement pass 2 (notes.md, C11). */
const SHOW_FIN = false;

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

interface RingGeometry { cx: number; cy: number; rx: number; ry: number }

/**
 * Where a ring's leading dot sits for a fill, and whether it shows (not on an
 * empty or a full ring). The ring starts at its back centre and runs
 * clockwise as seen from above: a quarter is the right end, a half the front.
 */
export function ringDot(r: RingGeometry, value: number): { cx: number; cy: number; shown: boolean } {
  const v = clamp01(value);
  return {
    cx: R(r.cx + r.rx * Math.sin(2 * Math.PI * v)),
    cy: R(r.cy - r.ry * Math.cos(2 * Math.PI * v)),
    shown: v > 0 && v < 1,
  };
}

/**
 * Set the rings of a figure already on the page to new fills, without
 * drawing it again: the arcs' dash lengths and each leading dot. Cheap
 * enough to call on every animation frame.
 */
export function setRingValues(root: ParentNode, values: readonly number[]): void {
  root.querySelectorAll<SVGElement>('[data-ring]').forEach((el) => {
    const n = Number(el.getAttribute('data-ring'));
    const v = clamp01(values[n - 1] ?? 0);
    if (el.getAttribute('data-part') === 'dot') {
      const num = (k: string) => Number(el.getAttribute(k));
      const dot = ringDot({ cx: num('data-cx'), cy: num('data-cy'), rx: num('data-rx'), ry: num('data-ry') }, v);
      el.setAttribute('cx', String(dot.cx));
      el.setAttribute('cy', String(dot.cy));
      el.setAttribute('opacity', dot.shown ? '1' : '0');
    } else {
      el.setAttribute('stroke-dasharray', `${R(v * 100)} 200`);
      el.setAttribute('opacity', v === 0 ? '0' : '1');
    }
  });
}
