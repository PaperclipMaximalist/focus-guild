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
