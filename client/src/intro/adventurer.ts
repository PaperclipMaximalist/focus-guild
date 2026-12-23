/**
 * The adventurer: a small figure in a teal cloak, drawn to stand beside Tock
 * (ink outline, two hard tones, one rim light). Never speaks, so the eyes do
 * the acting. Fixed shapes only; the same options give the same SVG string.
 *
 * viewBox 0 0 512 512, feet at y = 470. The pack is its own drawing so it can
 * sway behind the body and be put down.
 */

export type AdventurerEyes = 'open' | 'wide' | 'worried' | 'happy' | 'set';
export type AdventurerView = 'front' | 'back';

const K = {
  ink: '#0B0722', cloak: '#1F8F8E', lit: '#4FD9C9', shade: '#11566A', deep: '#0C3450', lining: '#FF5FA8',
  gold: '#E9B24F', goldLit: '#FFE7A8', goldShade: '#A86F2A', skin: '#1A1240', boot: '#6B3A4E', bootLit: '#96566A',
  sole: '#2A1430', glove: '#EFEBFD', gloveShade: '#B7ABE0', eye: '#D8FFF6', tan: '#C79A62', tanLit: '#E8C48C', tanShade: '#855A38',
  paper: '#F6EEDC', paperShade: '#CDBE9E', shirt: '#3A2D82',
} as const;

const HOOD = 'M256,36 C300,38 372,92 382,176 C388,226 366,262 334,278 C300,292 212,292 178,278 C146,262 124,226 130,176 C136,112 176,70 214,58 C226,46 240,36 256,36 Z';
const FACE = 'M256,122 C312,122 344,160 342,202 C340,244 304,262 256,262 C208,262 172,244 170,202 C168,160 200,122 256,122 Z';
const CLOAK = 'M196,262 C160,300 128,372 118,430 C150,448 178,436 196,444 C222,456 238,440 256,444 C278,440 292,456 318,444 C338,436 362,448 394,430 C384,372 352,300 316,262 Z';

function eyes(kind: AdventurerEyes): string {
  const at = (x: number, d: string) => `<g transform="translate(${x},196)">${d}</g>`;
  const pill = (rx: number, ry: number) => `<ellipse rx="${rx}" ry="${ry}" fill="${K.eye}"/><circle cx="${-rx * 0.25}" cy="${-ry * 0.4}" r="${rx * 0.32}" fill="#fff"/>`;
  const line = (d: string) => `<path d="${d}" fill="none" stroke="${K.eye}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`;
  switch (kind) {
    case 'wide': return at(218, pill(17, 24)) + at(294, pill(17, 24));
    case 'worried': return at(220, pill(11, 15) + line('M-18,-24 Q-4,-34 12,-36')) + at(292, pill(11, 15) + line('M18,-24 Q4,-34 -12,-36'));
    case 'happy': return at(218, line('M-17,7 Q0,-17 17,7')) + at(294, line('M-17,7 Q0,-17 17,7'));
    case 'set': return at(218, pill(13, 16) + line('M-18,-28 L14,-19')) + at(294, pill(13, 16) + line('M18,-28 L-14,-19'));
    default: return at(218, pill(13, 20)) + at(294, pill(13, 20));
  }
}

/** The figure, without its pack. `badge` pins the guild's planet to the cloak. */
export function adventurerSvg({ view = 'front', look = 'open', badge = false }: { view?: AdventurerView; look?: AdventurerEyes; badge?: boolean } = {}): string {
  const front = view === 'front';
  const boots = (x: number, flip: number) => `<g transform="translate(${x},0) scale(${flip},1)">
    <path d="M-22,424 L-22,456 Q-24,474 -4,474 L30,474 Q40,474 36,460 Q30,446 16,442 L14,424 Z" fill="${K.boot}" stroke="${K.ink}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M-16,428 L-16,444 Q0,450 10,444 L10,428 Z" fill="${K.bootLit}"/>
    <path d="M-23,464 L36,464 Q38,475 30,475 L-8,475 Q-22,475 -23,464 Z" fill="${K.sole}"/>
    <path d="M-20,440 L12,440" stroke="${K.gold}" stroke-width="5"/></g>`;
  const hand = (x: number, y: number) => `<g transform="translate(${x},${y})">
    <path d="M-20,-14 Q-24,16 -4,20 Q20,22 22,2 Q22,-18 2,-20 Q-14,-22 -20,-14 Z" fill="${K.glove}" stroke="${K.ink}" stroke-width="6"/>
    <path d="M-16,4 Q-10,16 2,16 Q16,14 18,2 Q4,10 -16,4 Z" fill="${K.gloveShade}"/><path d="M-19,-10 Q0,-20 18,-12" stroke="${K.gold}" stroke-width="6" fill="none"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <clipPath id="h"><path d="${HOOD}"/></clipPath><clipPath id="c"><path d="${CLOAK}"/></clipPath><clipPath id="f"><path d="${FACE}"/></clipPath>
    <filter id="g" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="9"/></filter>
    <radialGradient id="v" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#2A1F66"/><stop offset="1" stop-color="#0D0828"/></radialGradient>
  </defs>
  ${boots(218, front ? -1 : 1)}${boots(294, front ? 1 : -1)}
  <path d="${CLOAK}" fill="${K.cloak}" stroke="${K.ink}" stroke-width="13" stroke-linejoin="round"/>
  <g clip-path="url(#c)">
    <path d="M100,440 C150,360 170,320 190,262 L160,250 L90,420 Z" fill="${K.lit}" opacity=".55"/>
    <path d="M330,250 C338,320 350,390 410,452 L300,470 C318,400 312,330 296,262 Z" fill="${K.shade}"/>
    <path d="M214,290 C206,350 196,400 176,452 L206,456 C218,400 226,350 226,290 Z" fill="${K.shade}" opacity=".75"/>
    ${front ? `<path d="M244,268 C236,340 226,400 214,460 L300,460 C288,400 278,340 270,268 Z" fill="${K.deep}"/>
      <path d="M244,268 C236,340 226,400 214,460" stroke="${K.lining}" stroke-width="7" fill="none"/><path d="M270,268 C278,340 288,400 300,460" stroke="${K.lining}" stroke-width="7" fill="none"/>
      <path d="M236,372 L280,372" stroke="${K.gold}" stroke-width="12"/><rect x="248" y="361" width="20" height="22" rx="3" fill="${K.goldLit}" stroke="${K.goldShade}" stroke-width="4"/>` : `<path d="M256,270 C252,340 250,400 246,456" stroke="${K.deep}" stroke-width="7" fill="none"/>`}
    <path d="M112,428 C150,446 178,434 196,442 C222,454 238,438 256,442 C278,438 292,454 318,442 C338,434 362,446 400,428" stroke="${K.gold}" stroke-width="13" fill="none"/>
    <path d="M112,419 C150,437 178,425 196,433 C222,445 238,429 256,433 C278,429 292,445 318,433 C338,425 362,437 400,419" stroke="${K.deep}" stroke-width="4" fill="none"/>
  </g>
  ${front ? hand(170, 366) + `<g transform="translate(512,0) scale(-1,1)">${hand(170, 366)}</g>` : ''}
  <path d="${HOOD}" fill="${K.cloak}" stroke="${K.ink}" stroke-width="13" stroke-linejoin="round"/>
  <g clip-path="url(#h)">
    <path d="M120,220 C120,120 180,62 262,30 L200,30 L100,120 Z" fill="${K.lit}" opacity=".7"/>
    <path d="M300,40 C376,100 372,220 300,292 L400,292 L400,60 Z" fill="${K.shade}"/>
    ${front ? '' : `<path d="M256,40 C246,120 246,200 256,288" stroke="${K.deep}" stroke-width="6" fill="none"/><path d="M150,226 Q256,296 362,226" stroke="${K.deep}" stroke-width="6" fill="none"/><path d="M176,250 Q256,300 336,250" stroke="${K.gold}" stroke-width="6" stroke-dasharray="12 9" fill="none"/>`}
  </g>
  ${front ? `<path d="${FACE}" fill="url(#v)" stroke="${K.gold}" stroke-width="16"/><path d="${FACE}" fill="none" stroke="${K.ink}" stroke-width="4"/>
    <path d="M182,176 Q200,132 256,130" stroke="${K.goldLit}" stroke-width="5" fill="none" stroke-linecap="round" transform="translate(-6,-6)"/>
    <g clip-path="url(#f)"><path d="M160,236 Q256,284 352,236 L352,280 L160,280 Z" fill="${K.lining}" opacity=".18"/><g filter="url(#g)" opacity=".75">${eyes(look)}</g>${eyes(look)}</g>
    <g transform="translate(256,284)"><path d="M0,-17 L15,0 L0,19 L-15,0 Z" fill="${K.lining}" stroke="${K.ink}" stroke-width="5"/><path d="M0,-12 L8,0 L0,3 L-8,0 Z" fill="#FFC2E0"/></g>` : ''}
  <path d="M372,130 C384,170 384,214 362,250" stroke="${K.lining}" stroke-width="6" fill="none" stroke-linecap="round" opacity=".9"/>
  <path d="M340,300 C362,344 376,384 384,418" stroke="${K.lining}" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>
  ${badge && front ? `<g transform="translate(196,318) rotate(-14)"><circle r="21" fill="#1C1850" stroke="${K.goldLit}" stroke-width="5"/><circle r="8" fill="#FF85B8"/><ellipse rx="16" ry="5" fill="none" stroke="#fff" stroke-width="3.4" transform="rotate(-24)"/></g>` : ''}
  </svg>`;
}

/** The pack: everything still to do, strapped on. Drawn behind a front view, over a back view. */
export function packSvg(): string {
  const scroll = (x: number, y: number, a: number, l: number, c: string = K.paper) => `<g transform="translate(${x},${y}) rotate(${a})">
    <rect x="${-l / 2}" y="-15" width="${l}" height="30" rx="6" fill="${c}" stroke="${K.ink}" stroke-width="6"/><rect x="${-l / 2 + 3}" y="3" width="${l - 6}" height="9" fill="${K.paperShade}"/>
    <ellipse cx="${l / 2}" cy="0" rx="8" ry="15" fill="${K.paperShade}" stroke="${K.ink}" stroke-width="5"/><rect x="-7" y="-16" width="14" height="32" fill="${K.lining}"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  ${scroll(196, 118, -62, 170)}${scroll(318, 108, 58, 180)}${scroll(258, 92, 88, 170, '#E6D8FF')}
  <g transform="translate(256,160)">${`<rect x="-96" y="-28" width="192" height="50" rx="24" fill="#7A5BD6" stroke="${K.ink}" stroke-width="10"/><path d="M-90,8 L90,8" stroke="#4A35A0" stroke-width="12"/><circle cx="-84" cy="-3" r="11" fill="#4A35A0"/>`}</g>
  <path d="M150,190 Q148,172 170,172 L342,172 Q364,172 362,190 L374,350 Q374,384 340,386 L172,386 Q138,384 138,350 Z" fill="${K.tan}" stroke="${K.ink}" stroke-width="13" stroke-linejoin="round"/>
  <path d="M150,200 L144,350 Q144,374 170,378 L188,378 L178,190 Z" fill="${K.tanLit}"/><path d="M322,186 L330,380 Q368,380 368,350 L356,200 Z" fill="${K.tanShade}"/>
  <path d="M146,190 L366,190 L370,248 Q256,284 142,248 Z" fill="${K.tanShade}" stroke="${K.ink}" stroke-width="8"/><path d="M152,196 L240,196 L236,262 Q190,258 149,244 Z" fill="${K.tan}"/>
  <path d="M206,186 L206,300 M306,186 L306,300" stroke="${K.boot}" stroke-width="16"/><rect x="195" y="270" width="22" height="26" rx="3" fill="${K.goldLit}" stroke="${K.goldShade}" stroke-width="5"/><rect x="295" y="270" width="22" height="26" rx="3" fill="${K.goldLit}" stroke="${K.goldShade}" stroke-width="5"/>
  <rect x="204" y="310" width="104" height="60" rx="8" fill="${K.tanLit}" stroke="${K.ink}" stroke-width="6"/><path d="M204,328 L308,328" stroke="${K.tanShade}" stroke-width="6"/>
  <g transform="translate(120,300)"><path d="M14,-50 L14,-22" stroke="${K.gold}" stroke-width="6"/><rect x="-10" y="-22" width="48" height="58" rx="8" fill="#FFB65C" stroke="${K.ink}" stroke-width="8"/><rect x="2" y="-12" width="14" height="38" rx="5" fill="#FFF3C8"/><path d="M-14,-22 L42,-22 M-14,36 L42,36" stroke="${K.gold}" stroke-width="9" stroke-linecap="round"/></g>
  <g transform="translate(384,296) rotate(8)"><path d="M0,-46 L0,-20" stroke="${K.gold}" stroke-width="6"/><circle r="27" cy="8" fill="#9AA0C8" stroke="${K.ink}" stroke-width="8"/><circle r="17" cy="8" fill="#5D6396"/><path d="M0,30 L0,66" stroke="${K.ink}" stroke-width="15" stroke-linecap="round"/><path d="M0,32 L0,64" stroke="${K.boot}" stroke-width="8" stroke-linecap="round"/></g>
  </svg>`;
}
