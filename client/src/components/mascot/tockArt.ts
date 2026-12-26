/**
 * Written by design/mascots/pairs/bake_app.py: Tock's and Latch's pictures, and where
 * each one sits. Do not edit; change the model and bake again.
 */

import ringBack from './art/ring-back.webp?no-inline';
import ringFront from './art/ring-front.webp?no-inline';
import body from './art/body.webp?no-inline';
import head from './art/head.webp?no-inline';
import farSlip from './art/far-slip.webp?no-inline';
import farOpen from './art/far-open.webp?no-inline';
import nearHold from './art/near-hold.webp?no-inline';
import nearUp from './art/near-up.webp?no-inline';
import nearDown from './art/near-down.webp?no-inline';
import legs from './art/legs.webp?no-inline';
import eyes from './art/eyes.webp?no-inline';
import mouth from './art/mouth.webp?no-inline';
import worlds from './art/worlds.webp?no-inline';
import mark from './art/mark.webp?no-inline';
import markEyes from './art/mark-eyes.webp?no-inline';
import markMouth from './art/mark-mouth.webp?no-inline';
import latchPeek from './art/latch-peek.webp?no-inline';
import latchCalm from './art/latch-calm.webp?no-inline';
import latchFed from './art/latch-fed.webp?no-inline';

/** Left, top, width, height, in percent of the frame. */
export type Box = readonly [number, number, number, number];
export interface ArtPiece {
  src: string;
  at: Box;
}

/** Tock's frame, in the pictures' own pixels. */
export const FRAME = { w: 704, h: 608 } as const;

/** The layers, each cut from the frame. */
export const ART = {
  ringBack: { src: ringBack, at: [5.97, 1.64, 94.03, 46.38] },
  ringFront: { src: ringFront, at: [6.25, 26.64, 93.75, 51.97] },
  body: { src: body, at: [19.6, 41.94, 53.69, 31.41] },
  head: { src: head, at: [23.3, 0.16, 59.09, 55.1] },
  farSlip: { src: farSlip, at: [13.92, 20.07, 23.15, 38.65] },
  farOpen: { src: farOpen, at: [15.91, 21.05, 21.59, 32.4] },
  nearHold: { src: nearHold, at: [61.08, 46.71, 28.69, 50.99] },
  nearUp: { src: nearUp, at: [61.08, 19.9, 36.36, 40.95] },
  nearDown: { src: nearDown, at: [61.65, 46.71, 25.0, 52.3] },
  legs: { src: legs, at: [33.52, 50.16, 35.51, 49.51] },
  eyes: { src: eyes, at: [34.66, 9.87, 36.93, 29.28] },
  mouth: { src: mouth, at: [34.09, 10.53, 36.65, 31.25] },
} as const satisfies Record<string, ArtPiece>;

/** How many pictures the legs take to fold into the ball, side by side in one strip. */
export const FOLD_STEPS = 12;

/** The five worlds in one sheet: unlit above, lit below. `size` is one of them, in percent of the frame. */
export const WORLDS = { src: worlds, size: [27.27, 31.58] } as const;

/** The small head mark, and its eyes and mouth in it. */
export const MARK = { w: 149, h: 120, src: mark, eyes: { src: markEyes, at: [16.11, 15.83, 69.13, 59.17] }, mouth: { src: markMouth, at: [14.77, 16.67, 68.46, 63.33] } } as const;

/** One trip round the ring, as the camera sees it: right and down in percent of a world's own box, and size. The first half is behind him. */
export const ORBIT_PATH: readonly (readonly [number, number, number])[] = [
  [170.64, -65.33, 1.000],
  [163.57, -82.06, 0.965],
  [152.16, -97.14, 0.932],
  [136.89, -110.19, 0.900],
  [118.30, -120.94, 0.871],
  [96.98, -129.16, 0.847],
  [73.55, -134.70, 0.827],
  [48.64, -137.49, 0.812],
  [22.89, -137.49, 0.803],
  [-3.06, -134.74, 0.800],
  [-28.60, -129.31, 0.803],
  [-53.08, -121.33, 0.812],
  [-75.91, -110.96, 0.827],
  [-96.50, -98.45, 0.847],
  [-114.26, -84.05, 0.871],
  [-128.67, -68.10, 0.900],
  [-139.23, -50.98, 0.932],
  [-145.52, -33.15, 0.965],
  [-147.21, -15.08, 1.000],
  [-144.05, 2.67, 1.035],
  [-135.98, 19.55, 1.068],
  [-123.06, 34.97, 1.100],
  [-105.55, 48.35, 1.129],
  [-83.92, 59.16, 1.153],
  [-58.81, 66.95, 1.173],
  [-31.05, 71.35, 1.188],
  [-1.63, 72.15, 1.197],
  [28.37, 69.27, 1.200],
  [57.84, 62.80, 1.197],
  [85.67, 53.00, 1.188],
  [110.85, 40.26, 1.173],
  [132.50, 25.10, 1.153],
  [149.92, 8.11, 1.129],
  [162.64, -10.07, 1.100],
  [170.35, -28.79, 1.068],
  [172.98, -47.40, 1.035],
];

/** Latch, the guild's chest: peeking out, lid up, and fed. */
export const LATCH = { w: 366, h: 431, peek: latchPeek, calm: latchCalm, fed: latchFed } as const;
