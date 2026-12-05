/**
 * Tock's small mark: the head alone, for 64 px and below (the top bar, the
 * sidebar foot). The drawing's own "simple" head build (courier.js, headOnly
 * with simple) with one change: no SVG filters. The glow is a wide, faint
 * stroke under the neon instead of a blur, so the mark costs a phone nothing
 * to draw, however often its face changes. Small enough to ship with the
 * first load; the full figure (courier.ts) loads only where it shows.
 *
 * One pure function: the same options give the same markup, and nothing a
 * member typed ever reaches it.
 */

import { C, DOME, EAR_L, EAR_R, EAR_RF, COLLAR, faceMarks, type TockFace } from './tockShapes';

export interface TockMarkOptions {
  /** Prefix for the mark's ids: unique per mark on a page. */
  pid?: string;
  face?: TockFace;
  /** For a pale ground: the faint glow strokes are left out. */
  light?: boolean;
  /** The neon fins (default on). Off, a small dark stud sits on each side instead (the main page). */
  ears?: boolean;
}

/** Faces whose eyes are open, so a blink reads as one. */
const BLINKS: ReadonlySet<TockFace> = new Set(['idle', 'focused', 'worried', 'wink']);

/** The head mark as an SVG string, viewBox -128 -168 256 216. */
export function tockMark({ pid = 'm', face = 'idle', light = false, ears: withEars = true }: TockMarkOptions = {}): string {
  const id = (s: string) => (pid ? `${pid}-${s}` : s);
  const url = (s: string) => `url(#${id(s)})`;
  // the face is drawn a size up on the small mark, so the eyes read at 32 px
  const big = 'translate(0,-58) scale(1.28) translate(0,58)';
  const ears = [EAR_L, EAR_R, EAR_RF];
  // On the small mark the antennas are cut short and tipped outward, so they
  // read as a robot's fins rather than a cat's ears (R3.13, X3.10).
  const earT = (e: string) => (e === EAR_L ? 'translate(-64,-62) rotate(-26) scale(0.8,0.6) translate(64,62)' : 'translate(64,-62) rotate(26) scale(0.8,0.6) translate(-64,62)');
  const defs =
    `<radialGradient id="${id('glass')}" cx="0.5" cy="0.42" r="0.62">` +
    `<stop offset="0" stop-color="#3A2B8C"/><stop offset="0.55" stop-color="#1F1660"/><stop offset="1" stop-color="${C.indD}"/></radialGradient>` +
    // the glass's lit rim: violet up top to magenta at the sides, so the dome reads on a dark bar
    `<linearGradient id="${id('rim')}" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="${C.vi}"/><stop offset="0.55" stop-color="#C86BFF"/><stop offset="1" stop-color="${C.mag}"/></linearGradient>` +
    `<radialGradient id="${id('spill')}" cx="0.5" cy="0.5" r="0.5">` +
    `<stop offset="0" stop-color="${C.mag}" stop-opacity="0.42"/><stop offset="1" stop-color="${C.mag}" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="${id('pane')}" x1="0" y1="0" x2="0.3" y2="1">` +
    `<stop offset="0" stop-color="#F6F2FF" stop-opacity="0.8"/><stop offset="0.6" stop-color="#C9BBFF" stop-opacity="0.2"/><stop offset="1" stop-color="#B9A8FF" stop-opacity="0.02"/></linearGradient>` +
    `<clipPath id="${id('dome')}"><path d="${DOME}"/></clipPath>`;
  // a soft halo round the neon: two faint wide strokes, no blur
  const halo = light
    ? ''
    : `<g fill="none" stroke="${C.mag}" stroke-linejoin="round">` +
      (withEars ? ears.map((e) => `<g transform="${earT(e)}"><path d="${e}" stroke-width="30" opacity="0.12"/><path d="${e}" stroke-width="22" opacity="0.18"/></g>`).join('') : '') +
      // and a faint glow all round the dome
      `<path d="${DOME}" stroke="${C.vi}" stroke-width="22" opacity="0.16"/>` +
      `</g>`;
  // without the fins: one low dark stud a side, no neon
  const stud = (x: number, a: number) =>
    `<g transform="translate(${x},-84) rotate(${a})"><path d="M-13,3 L-13,-12 Q-13,-25 0,-25 Q13,-25 13,-12 L13,3 Z" fill="#22175C" stroke="${C.ink}" stroke-width="12" stroke-linejoin="round"/>` +
    `<rect x="-7" y="-15" width="14" height="7" rx="3.5" fill="${C.cy}"/></g>`;
  const earShapes = !withEars ? stud(-61, -42) + stud(62, 42) : ears
    .map(
      (e) =>
        `<g transform="${earT(e)}">` +
        `<path d="${e}" fill="#22175C" stroke="${C.ink}" stroke-width="17" stroke-linejoin="round"/>` +
        `<path d="${e}" fill="#22175C" stroke="${C.mag}" stroke-width="10" stroke-linejoin="round"/>` +
        `<path d="${e}" fill="none" stroke="${C.magC}" stroke-width="3.6" stroke-linejoin="round"/></g>`,
    )
    .join('');
  const faceGlow = light
    ? ''
    : `<g transform="${big}" fill="${C.mag}" stroke="${C.mag}" stroke-width="6" stroke-linejoin="round" opacity="0.35">${faceMarks(face, false, true)}</g>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-128 -168 256 216" class="courier headonly simple">` +
    `<defs>${defs}</defs>` +
    halo +
    earShapes +
    `<path d="${DOME}" fill="${url('glass')}" stroke="${C.ink}" stroke-width="12"/>` +
    `<g clip-path="${url('dome')}"><ellipse cx="0" cy="-12" rx="86" ry="32" fill="${url('spill')}"/>` +
    // the visor: a dark face plate behind the LEDs, with a thin lit edge
    `<rect x="-74" y="-104" width="148" height="80" rx="34" fill="${C.ink}" opacity="0.55"/>` +
    `<rect x="-74" y="-104" width="148" height="80" rx="34" fill="none" stroke="${C.cy}" stroke-width="3" opacity="0.55"/>` +
    `<path d="M-84,-46 C-82,-78 -62,-101 -32,-110 L-20,-92 C-42,-84 -53,-67 -56,-44 Z" fill="${url('pane')}"/></g>` +
    `<path d="${DOME}" fill="none" stroke="${url('rim')}" stroke-width="6"/>` +
    `<path d="M-78,-54 C-76,-80 -60,-97 -42,-104" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="${COLLAR}" fill="${C.br}" stroke="${C.ink}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M-80,8 A92,14 0 0 0 80,8" fill="none" stroke="${C.mag}" stroke-width="4"/>` +
    `<rect x="0" y="16" width="28" height="14" rx="4" fill="${C.mag}" stroke="${C.ink}" stroke-width="4"/>` +
    `<g${BLINKS.has(face) ? ' class="tock-blink"' : ''}>${faceGlow}` +
    `<g transform="${big}" fill="${C.led}" stroke="${C.led}">${faceMarks(face, true, true)}</g></g>` +
    `</svg>`
  );
}
