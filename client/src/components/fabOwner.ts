/**
 * Which mounted FAB draws: the first one still mounted. Lets the layout mount
 * one for every page while a page keeps its own, with only one "+" on screen.
 *
 * Pure module state; unit-tested in fabOwner.test.ts.
 */

const mounted: symbol[] = [];
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function claimFab(id: symbol): void {
  if (mounted.includes(id)) return;
  mounted.push(id);
  notify();
}

export function releaseFab(id: symbol): void {
  const i = mounted.indexOf(id);
  if (i === -1) return;
  mounted.splice(i, 1);
  notify();
}

/** The FAB that draws, or null when none is mounted. */
export function fabOwner(): symbol | null {
  return mounted[0] ?? null;
}

export function subscribeFab(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Pages with a floating button of their own: the app-wide "+" stays off them. */
const OWN_FAB = new Set(['/tracker']);

/** True where the app-wide FAB (mounted with no onClick) should not draw. */
export function defaultFabHiddenOn(pathname: string): boolean {
  return OWN_FAB.has(pathname.replace(/\/+$/, '') || '/');
}

// ── Hiding the + while the same action is on screen (X4.8, S4.11) ──
// Today's one-line box is the same action as the +. While it is in view the
// + stays away, so it covers neither the box's hint nor the Energy check row.

const hiders = new Set<symbol>();

/** Ask the + to stay away (true) or let it back (false). Each caller keeps its own say. */
export function setFabHiddenBy(id: symbol, hidden: boolean): void {
  if (hidden === hiders.has(id)) return;
  if (hidden) hiders.add(id);
  else hiders.delete(id);
  notify();
}

/** True while anything asks the + to stay away. */
export function fabHidden(): boolean {
  return hiders.size > 0;
}

// ── Keeping the + clear of the notices (director's decision 2) ──
// On a phone the notices sit just above the tab bar, and the + just above
// that line too: a notice ran under the +. While notices show, the + lifts
// above them; the notices stay where they are, so neither covers the tab bar.

let toastStackPx = 0;

/** The height of the notices on screen now (0 when none), from the toast container. */
export function setToastStack(px: number): void {
  const next = Math.max(0, Math.round(px));
  if (next === toastStackPx) return;
  toastStackPx = next;
  notify();
}

export function toastStack(): number {
  return toastStackPx;
}

/** Where the notices start above the bottom, and where the + sits, in CSS px (Toasts.tsx bottom-[4.5rem], FAB.tsx bottom-[5.25rem]). */
export const TOAST_BOTTOM_PX = 72;
export const FAB_BOTTOM_PX = 84;
/** The room kept between the top notice and the +. */
export const FAB_TOAST_GAP_PX = 8;

/** How far the + lifts so it sits above `stackPx` of notices. 0 when there are none. */
export function fabLift(stackPx: number): number {
  if (stackPx <= 0) return 0;
  return Math.max(0, TOAST_BOTTOM_PX + stackPx + FAB_TOAST_GAP_PX - FAB_BOTTOM_PX);
}
