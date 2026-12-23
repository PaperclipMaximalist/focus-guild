/**
 * Written by design/mascots/tock3d/bake.py: where each of Tock's pictures sits in
 * his frame. Do not edit; change the model and bake again.
 */

import heroBody from './art/hero-body.webp?no-inline';
import heroFar from './art/hero-far.webp?no-inline';
import heroNear from './art/hero-near.webp?no-inline';
import heroFace from './art/hero-face.webp?no-inline';
import waveBody from './art/wave-body.webp?no-inline';
import waveFar from './art/wave-far.webp?no-inline';
import waveNear from './art/wave-near.webp?no-inline';
import waveFace from './art/wave-face.webp?no-inline';
import windupBody from './art/windup-body.webp?no-inline';
import windupFar from './art/windup-far.webp?no-inline';
import windupNear from './art/windup-near.webp?no-inline';
import windupFace from './art/windup-face.webp?no-inline';
import stampBody from './art/stamp-body.webp?no-inline';
import stampFar from './art/stamp-far.webp?no-inline';
import stampNear from './art/stamp-near.webp?no-inline';
import stampFace from './art/stamp-face.webp?no-inline';
import cheerBody from './art/cheer-body.webp?no-inline';
import cheerFar from './art/cheer-far.webp?no-inline';
import cheerNear from './art/cheer-near.webp?no-inline';
import cheerFace from './art/cheer-face.webp?no-inline';

/** A picture and its box: left, top, width, height, in percent of the frame. */
export interface ArtPiece {
  src: string;
  at: readonly [number, number, number, number];
}
export type ArtPart = 'body' | 'far' | 'near' | 'face';

/** The frame every pose is drawn in, in the pictures' own pixels. */
export const FRAME = { w: 528, h: 600 } as const;

/** The day's three rings under him: centre x, centre y, radius x, radius y. */
export const RING_AT = [[264.0, 560.1, 164.5, 48.2], [264.0, 541.1, 131.1, 37.4], [264.0, 522.4, 97.6, 27.2]] as const;

/** `face` is a strip of every face, in the order of TOCK_FACES. */
export const ART: Record<'hero' | 'wave' | 'windup' | 'stamp' | 'cheer', Record<ArtPart, ArtPiece>> = {
  hero: {
    body: { src: heroBody, at: [9.66, 2.67, 68.94, 85.33] },
    far: { src: heroFar, at: [14.39, 43.67, 18.18, 27.0] },
    near: { src: heroNear, at: [64.39, 60.83, 26.33, 26.5] },
    face: { src: heroFace, at: [44.51, 30.83, 32.58, 23.0] },
  },
  wave: {
    body: { src: waveBody, at: [10.8, 3.33, 70.27, 84.67] },
    far: { src: waveFar, at: [11.93, 45.67, 14.2, 15.67] },
    near: { src: waveNear, at: [64.39, 60.83, 26.33, 26.5] },
    face: { src: waveFace, at: [46.78, 30.33, 32.39, 22.83] },
  },
  windup: {
    body: { src: windupBody, at: [7.95, 0.67, 62.31, 84.67] },
    far: { src: windupFar, at: [17.05, 62.67, 15.15, 13.33] },
    near: { src: windupNear, at: [63.07, 33.17, 27.27, 27.17] },
    face: { src: windupFace, at: [35.8, 19.83, 31.63, 23.83] },
  },
  stamp: {
    body: { src: stampBody, at: [17.05, 15.67, 74.43, 72.33] },
    far: { src: stampFar, at: [12.12, 47.0, 16.1, 15.5] },
    near: { src: stampNear, at: [70.45, 64.33, 28.79, 29.33] },
    face: { src: stampFace, at: [54.92, 46.5, 32.2, 21.33] },
  },
  cheer: {
    body: { src: cheerBody, at: [9.28, 0.0, 67.99, 84.83] },
    far: { src: cheerFar, at: [14.58, 42.67, 14.58, 15.5] },
    near: { src: cheerNear, at: [68.75, 31.0, 24.05, 26.33] },
    face: { src: cheerFace, at: [42.61, 20.33, 32.95, 22.5] },
  },
};

/** The small head mark's frame, and its face's box in it. */
export const MARK = { w: 168, h: 144, face: [26.79, 39.58, 59.52, 45.14] as const } as const;
