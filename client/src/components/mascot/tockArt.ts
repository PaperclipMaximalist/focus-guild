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
    body: { src: heroBody, at: [9.85, 5.33, 71.21, 82.17] },
    far: { src: heroFar, at: [9.28, 48.67, 18.56, 26.0] },
    near: { src: heroNear, at: [64.96, 60.5, 27.46, 29.67] },
    face: { src: heroFace, at: [34.85, 24.33, 33.52, 24.5] },
  },
  wave: {
    body: { src: waveBody, at: [10.8, 5.33, 70.27, 82.17] },
    far: { src: waveFar, at: [9.28, 48.0, 14.58, 17.33] },
    near: { src: waveNear, at: [64.96, 60.5, 27.46, 29.67] },
    face: { src: waveFace, at: [38.45, 23.67, 32.95, 24.83] },
  },
  windup: {
    body: { src: windupBody, at: [8.14, 3.17, 67.23, 81.67] },
    far: { src: windupFar, at: [16.67, 65.17, 12.12, 12.17] },
    near: { src: windupNear, at: [65.72, 34.5, 27.08, 28.67] },
    face: { src: windupFace, at: [26.14, 17.83, 32.39, 25.33] },
  },
  stamp: {
    body: { src: stampBody, at: [16.1, 14.0, 72.92, 72.67] },
    far: { src: stampFar, at: [7.39, 48.67, 17.23, 16.0] },
    near: { src: stampNear, at: [71.59, 65.33, 27.46, 29.67] },
    face: { src: stampFace, at: [47.73, 30.67, 33.33, 24.0] },
  },
  cheer: {
    body: { src: cheerBody, at: [9.28, 0.83, 69.51, 84.17] },
    far: { src: cheerFar, at: [10.23, 42.5, 14.77, 17.5] },
    near: { src: cheerNear, at: [67.99, 35.5, 25.95, 29.0] },
    face: { src: cheerFace, at: [34.09, 18.5, 33.14, 24.5] },
  },
};

/** The small head mark's frame, and its face's box in it. */
export const MARK = { w: 168, h: 144, face: [24.4, 32.64, 54.76, 47.92] as const } as const;
