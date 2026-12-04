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
}

/** Faces whose eyes are open, so a blink reads as one. */
const BLINKS: ReadonlySet<TockFace> = new Set(['idle', 'focused', 'worried', 'wink']);

/** The head mark as an SVG string, viewBox -128 -168 256 216. */
export function tockMark({ pid = 'm', face = 'idle', light = false }: TockMarkOptions = {}): string {
  const id = (s: string) => (pid ? `${pid}-${s}` : s);
  const url = (s: string) => `url(#${id(s)})`;
  // the face is drawn a size up on the small mark, so the eyes read at 32 px
  const big = 'translate(0,-58) scale(1.28) translate(0,58)';
  const ears = [EAR_L, EAR_R, EAR_RF];
  const defs =
    `<radialGradient id="${id('glass')}" cx="0.5" cy="0.42" r="0.62">` +
    `<stop offset="0" stop-color="#3A2B8C"/><stop offset="0.5" stop-color="#1A1250"/><stop offset="1" stop-color="#05031A"/></radialGradient>` +
    `<radialGradient id="${id('spill')}" cx="0.5" cy="0.5" r="0.5">` +
    `<stop offset="0" stop-color="${C.mag}" stop-opacity="0.42"/><stop offset="1" stop-color="${C.mag}" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="${id('pane')}" x1="0" y1="0" x2="0.3" y2="1">` +
    `<stop offset="0" stop-color="#F6F2FF" stop-opacity="0.8"/><stop offset="0.6" stop-color="#C9BBFF" stop-opacity="0.2"/><stop offset="1" stop-color="#B9A8FF" stop-opacity="0.02"/></linearGradient>` +
    `<clipPath id="${id('dome')}"><path d="${DOME}"/></clipPath>`;
  // a soft halo round the neon: two faint wide strokes, no blur
  const halo = light
    ? ''
    : `<g fill="none" stroke="${C.mag}" stroke-linejoin="round">` +
      ears.map((e) => `<path d="${e}" stroke-width="30" opacity="0.12"/><path d="${e}" stroke-width="22" opacity="0.18"/>`).join('') +
      `</g>`;
  const earShapes = ears
    .map(
      (e) =>
        `<path d="${e}" fill="#22175C" stroke="${C.ink}" stroke-width="17" stroke-linejoin="round"/>` +
        `<path d="${e}" fill="#22175C" stroke="${C.mag}" stroke-width="10" stroke-linejoin="round"/>` +
        `<path d="${e}" fill="none" stroke="${C.magC}" stroke-width="3.6" stroke-linejoin="round"/>`,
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
    `<path d="${DOME}" fill="${url('glass')}" stroke="${C.ink}" stroke-width="7"/>` +
    `<g clip-path="${url('dome')}"><ellipse cx="0" cy="-12" rx="86" ry="32" fill="${url('spill')}"/>` +
    `<path d="M-84,-46 C-82,-78 -62,-101 -32,-110 L-20,-92 C-42,-84 -53,-67 -56,-44 Z" fill="${url('pane')}"/></g>` +
    `<path d="M-78,-54 C-76,-80 -60,-97 -42,-104" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="${COLLAR}" fill="${C.br}" stroke="${C.ink}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M-80,8 A92,14 0 0 0 80,8" fill="none" stroke="${C.mag}" stroke-width="4"/>` +
    `<rect x="0" y="16" width="28" height="14" rx="4" fill="${C.mag}" stroke="${C.ink}" stroke-width="4"/>` +
    `<g${BLINKS.has(face) ? ' class="tock-blink"' : ''}>${faceGlow}` +
    `<g transform="${big}" fill="${C.led}" stroke="${C.led}">${faceMarks(face, true, true)}</g></g>` +
    `</svg>`
  );
}
