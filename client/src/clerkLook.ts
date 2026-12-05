/**
 * The colours Clerk's sign-in widget is given: the current look's own accent
 * and the text that sits on it, read from the line's CSS variables. Before,
 * main.tsx gave Clerk a fixed '#F2B33D' (the Night Line's yellow), so the
 * sign-in button stayed yellow on the pink Ring Line (round 3 report).
 */

/** The Night Line's colours, for when a variable cannot be read. */
export const FALLBACK_PRIMARY = '#FFD23A';
export const FALLBACK_ON_PRIMARY = '#0A0F1C';

export interface ClerkColours {
  colorPrimary: string;
  colorTextOnPrimaryBackground: string;
}

/** Clerk's variables from a reader of CSS custom properties (empty when unset). */
export function clerkColours(read: (name: string) => string): ClerkColours {
  const primary = read('--color-primary').trim();
  const onPrimary = read('--color-on-primary').trim();
  return {
    colorPrimary: primary || FALLBACK_PRIMARY,
    colorTextOnPrimaryBackground: onPrimary || FALLBACK_ON_PRIMARY,
  };
}

/** The colours of the look that is on now. */
export function currentClerkColours(): ClerkColours {
  if (typeof document === 'undefined') return clerkColours(() => '');
  const style = getComputedStyle(document.documentElement);
  return clerkColours((name) => style.getPropertyValue(name));
}

/** The same colours as one string, so a store snapshot changes only when the look does. */
export function clerkColoursKey(): string {
  const c = currentClerkColours();
  return `${c.colorPrimary}|${c.colorTextOnPrimaryBackground}`;
}
