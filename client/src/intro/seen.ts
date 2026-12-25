/** Whether the intro opens by itself: once, for a stranger, at the front door. */

const KEY = 'fg:intro';

interface Where { pathname: string; search: string; hash: string }

export function wantsIntro(where: Where, seen: boolean, installed = false): boolean {
  // A link that asks for it: focus-guild-ten.vercel.app/?intro
  if (new URLSearchParams(where.search).has('intro')) return true;
  // A hash means Clerk is part-way through a sign-in.
  return !seen && !installed && where.pathname === '/' && where.hash.replace(/^#\/?/, '') === '';
}

export function introSeen(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    // Storage is blocked: better never than every time.
    return true;
  }
}

export function markIntroSeen(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // Nothing kept.
  }
}
