/** The cast, turned from drawings into pictures the film can place. */

import type { TockFace, TockPose } from '../components/mascot/tockShapes';
import { adventurerSvg, packSvg, type AdventurerEyes } from './adventurer';
import conductor from './art/conductor.webp';
import engineer from './art/engineer.webp';
import knight from './art/knight.webp';
import screen from './art/plan-screen.webp';
import { dragonSvg, type DragonMood } from './dragon';
import { student } from './flat';

export type Picture = HTMLCanvasElement;
export type TockLook = 'idle' | 'happy' | 'wink' | 'proud' | 'focused' | 'worried' | 'cheer' | 'stamp';

export interface Cast {
  tock: Record<TockLook, Picture>;
  hero: Record<AdventurerEyes, Picture>;
  /** After joining: the guild's planet on the cloak, no pack. */
  member: Record<AdventurerEyes, Picture>;
  back: Picture;
  backLight: Picture;
  ink: Picture;
  conductor: Picture;
  engineer: Picture;
  knight: Picture;
  dragon: Record<DragonMood, Picture>;
  screen: Picture;
}

function canvas(w: number, h: number): [Picture, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('No 2D canvas');
  return [c, ctx];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => no(new Error('A picture for the film did not load'));
    img.src = src;
  });
}

async function svgImage(svg: string): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = await loadImage(url);
    // Decoded before the address is let go, or some browsers draw nothing.
    await img.decode().catch(() => undefined);
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

/** An SVG string as a picture `size` pixels square. */
async function draw(svg: string, size: number, under?: [HTMLImageElement, number, number, number], over?: [HTMLImageElement, number, number, number]): Promise<Picture> {
  const sized = svg.replace(/<svg ([^>]*?)>/, (_all, attrs: string) => `<svg ${attrs.replace(/\s(width|height)="[^"]*"/g, '')} width="${size}" height="${size}">`);
  const img = await svgImage(sized.includes('xmlns=') ? sized : sized.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
  const [c, ctx] = canvas(size, size);
  const extra = (e?: [HTMLImageElement, number, number, number]) => e && ctx.drawImage(e[0], e[1] * size, e[2] * size, e[3] * size, e[3] * size);
  extra(under);
  ctx.drawImage(img, 0, 0, size, size);
  extra(over);
  return c;
}

async function photo(src: string, w: number, h: number): Promise<Picture> {
  const img = await loadImage(src);
  const [c, ctx] = canvas(w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return c;
}

export async function loadCast(size = 900): Promise<Cast> {
  const { courier } = await import('../components/mascot/courier');
  const t = (pose: TockPose, face: TockFace, rings: readonly [number, number, number]) => draw(courier({ pid: `film-${pose}-${face}`, pose, face, rings, ears: false }), size);
  const pack = await svgImage(packSvg().replace('width="512" height="512"', `width="${size}" height="${size}"`));
  const front = (look: AdventurerEyes) => draw(adventurerSvg({ look }), size, [pack, 0, -0.02, 1]);
  const member = (look: AdventurerEyes) => draw(adventurerSvg({ look, badge: true }), size);
  const looks: AdventurerEyes[] = ['open', 'wide', 'worried', 'happy', 'set'];
  const [ink, inkCtx] = canvas(size, size);
  inkCtx.scale(size / 512, size / 512);
  student(inkCtx, 256, 440, 1, 1, 'wide');
  const [idle, happy, wink, proud, focused, worried, cheer, stamp, heroes, members, back, backLight, c, e, k, s, peek, inhale, sneeze] = await Promise.all([
    t('hero', 'idle', [0.2, 0.1, 0.1]), t('hero', 'happy', [0.5, 0.3, 0.3]), t('hero', 'wink', [0.7, 0.5, 0.5]), t('hero', 'proud', [0.8, 0.7, 0.6]), t('hero', 'focused', [0.6, 0.5, 0.4]), t('hero', 'worried', [0.4, 0.3, 0.3]),
    t('cheer', 'delighted', [1, 1, 1]), t('stamp', 'focused', [0.7, 0.4, 0.4]),
    Promise.all(looks.map(front)), Promise.all(looks.map(member)),
    draw(adventurerSvg({ view: 'back' }), size, undefined, [pack, 0.1, 0.09, 0.8]), draw(adventurerSvg({ view: 'back' }), size),
    photo(conductor, size, size), photo(engineer, size, size), photo(knight, size, size), photo(screen, 1600, 1000),
    draw(dragonSvg('peek'), size), draw(dragonSvg('inhale'), size), draw(dragonSvg('sneeze'), size),
  ]);
  const named = (all: Picture[]) => Object.fromEntries(looks.map((l, i) => [l, all[i]])) as Record<AdventurerEyes, Picture>;
  return { tock: { idle, happy, wink, proud, focused, worried, cheer, stamp }, hero: named(heroes), member: named(members), back, backLight, ink, conductor: c, engineer: e, knight: k, dragon: { peek, inhale, sneeze }, screen: s };
}
