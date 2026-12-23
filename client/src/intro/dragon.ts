/**
 * The dragon with a cold: a head and neck that lean in from the right. Three
 * moments of one sneeze. Same ink and two tones as the rest of the cast.
 * viewBox 0 0 640 640; the snout is on the left, at about (120, 330).
 */

export type DragonMood = 'peek' | 'inhale' | 'sneeze';

const INK = '#0B0722';
const SKIN = '#E8604C', LIT = '#FF9670', SHADE = '#A8344A', BELLY = '#FFD9A0', HORN = '#F6EEDC', FIN = '#FF9F45';

export function dragonSvg(mood: DragonMood): string {
  const open = mood === 'sneeze';
  const tilt = mood === 'inhale' ? 13 : open ? -9 : 0;
  const jaw = open ? 24 : mood === 'inhale' ? 7 : 0;
  const eye = mood === 'peek'
    ? '<ellipse cx="338" cy="214" rx="33" ry="38" fill="#FFF7DC"/><ellipse cx="326" cy="220" rx="13" ry="25" fill="#1A0B38"/><circle cx="321" cy="208" r="6" fill="#fff"/><path d="M300,190 Q338,164 376,196 L376,176 Q336,150 300,176 Z" fill="' + SHADE + '"/>'
    : `<path d="${open ? 'M306,196 L344,216 L306,238' : 'M304,220 Q338,196 372,222'}" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`;
  const spike = (x: number, y: number, a: number, s: number) => `<path transform="translate(${x},${y}) rotate(${a}) scale(${s})" d="M-34,10 Q-8,-64 10,-78 Q22,-34 36,10 Z" fill="${FIN}" stroke="${INK}" stroke-width="11" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="640" height="640">
  <defs><clipPath id="n"><path d="M400,300 C520,330 560,460 660,470 L660,660 L330,660 C360,560 350,470 330,400 Z"/></clipPath>
  <clipPath id="k"><path d="M110,300 C130,262 214,262 262,212 C292,140 382,116 450,166 C520,216 520,330 452,384 C400,420 300,416 240,404 C180,398 120,390 104,352 Q98,322 110,300 Z"/></clipPath></defs>
  ${spike(520, 330, 48, 1)}${spike(588, 420, 40, 0.95)}
  <path d="M400,300 C520,330 560,460 660,470 L660,660 L330,660 C360,560 350,470 330,400 Z" fill="${SKIN}" stroke="${INK}" stroke-width="15"/>
  <g clip-path="url(#n)"><path d="M300,380 C370,470 380,560 350,670 L440,670 C450,560 420,470 384,390 Z" fill="${BELLY}"/><path d="M330,470 L420,458 M340,520 L432,512 M346,574 L438,568 M346,626 L438,622" stroke="#E0A878" stroke-width="8"/><path d="M470,330 C540,400 580,500 680,520 L680,440 Z" fill="${SHADE}"/></g>
  <g transform="rotate(${tilt},440,330)">
    ${spike(462, 170, 32, 1.05)}
    <path d="M396,146 Q412,54 500,34 Q474,92 462,172 Z" fill="${HORN}" stroke="${INK}" stroke-width="13" stroke-linejoin="round"/><path d="M424,120 L462,132 M440,90 L478,96" stroke="#CDBE9E" stroke-width="8"/>
    <path d="M456,262 Q560,226 590,262 Q560,280 580,312 Q540,308 540,340 Q500,326 458,330 Z" fill="${FIN}" stroke="${INK}" stroke-width="12" stroke-linejoin="round"/>
    <g transform="rotate(${-jaw},400,372)"><path d="M150,372 C150,420 210,444 290,446 C360,450 430,430 446,380 L300,350 Z" fill="${SHADE}" stroke="${INK}" stroke-width="13" stroke-linejoin="round"/>${open ? `<path d="M176,384 C230,424 330,430 420,392 L300,360 Z" fill="#5B1030"/><path d="M220,404 Q290,396 340,412 Q290,430 236,420 Z" fill="#FF7DA0"/>` : ''}</g>
    <path d="M110,300 C130,262 214,262 262,212 C292,140 382,116 450,166 C520,216 520,330 452,384 C400,420 300,416 240,404 C180,398 120,390 104,352 Q98,322 110,300 Z" fill="${SKIN}" stroke="${INK}" stroke-width="15" stroke-linejoin="round"/>
    <g clip-path="url(#k)"><path d="M100,300 C130,250 214,252 262,200 C292,130 382,100 450,150 L440,186 C380,150 310,170 284,232 C230,290 150,280 96,330 Z" fill="${LIT}"/><path d="M96,372 C180,382 330,404 470,340 L470,430 L96,430 Z" fill="${SHADE}" opacity=".75"/></g>
    <path d="M122,366 C200,384 300,392 372,366" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
    ${open ? '' : `<path d="M196,380 l12,20 l14,-17 Z M296,386 l12,19 l14,-20 Z" fill="${HORN}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`}
    <ellipse cx="146" cy="312" rx="${mood === 'inhale' ? 19 : 13}" ry="${mood === 'inhale' ? 16 : 10}" fill="${INK}" transform="rotate(-24,146,312)"/>
    ${eye}
    <ellipse cx="284" cy="310" rx="30" ry="17" fill="#FF9FB4" opacity=".75"/>
    <path d="M400,250 q14,-10 26,2 M420,290 q14,-10 26,2 M388,320 q14,-10 26,2" stroke="${SHADE}" stroke-width="8" fill="none" stroke-linecap="round"/>
  </g></svg>`;
}
