/**
 * Tock's names for things: the faces and poses he has, and the colours of the
 * day's three counts. His pictures are in art/, and where each one sits is in
 * tockArt.ts; both are written by design/mascots/pairs/bake_app.py from the model.
 */

/** The faces, in the order they sit in the strips of eyes and mouths (bake_app.py writes them so). */
export const TOCK_FACES = ['idle', 'happy', 'delighted', 'proud', 'focused', 'sleepy', 'worried', 'wink'] as const;
export type TockFace = (typeof TOCK_FACES)[number];

/** How he can stand: hero (a quest slip in hand), cheer (the day is complete), stamp (a quest sealed). */
export const TOCK_POSES = ['hero', 'cheer', 'stamp'] as const;
export type TockPose = (typeof TOCK_POSES)[number];

/** Faces whose eyes are open, so a blink reads as one. */
export const BLINKS: ReadonlySet<TockFace> = new Set(['idle', 'focused', 'worried', 'wink']);

/** The day's counts, in order: quests sealed, focus minutes, routines. */
export const RING_COLORS = ['#79E4FF', '#A68DFF', '#FF3DA8'] as const;
