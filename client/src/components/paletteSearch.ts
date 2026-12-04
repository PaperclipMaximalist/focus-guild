/**
 * The command palette's matching, kept pure so it can be tested
 * (paletteSearch.test.ts).
 *
 * Strict on purpose: a result has to contain what was typed as a whole
 * string, at the start of a word or anywhere inside its own label. The old
 * matcher also took letters scattered in order ("math" found "Go to
 * Mileage") and searched long keyword lists the member never sees, so typing
 * a quest's name listed unrelated commands first (SD11).
 *
 * Ranking: a label that starts with the text, then a word in the label that
 * starts with it, then the text anywhere in the label, then a keyword that
 * starts with it (three letters or more). Ties keep their given order (quests before commands when
 * the caller puts them first).
 */

export interface Searchable {
  /** What the member reads. */
  label: string;
  /** Other words it answers to, separated by spaces. Matched by word start only. */
  keywords?: string;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const wordStarts = (text: string, q: string) => text.split(/[^a-z0-9]+/).some((w) => w.startsWith(q));

/** How well `item` answers `query`: higher is better, 0 means not at all. An empty query matches everything with 1. */
export function matchScore(query: string, item: Searchable): number {
  const q = norm(query);
  if (!q) return 1;
  const label = norm(item.label);
  if (label.startsWith(q)) return 400;
  // Several words typed: each must start a word of the label, in any order.
  const parts = q.split(' ');
  if (parts.length > 1 && parts.every((p) => wordStarts(label, p))) return 320;
  if (wordStarts(label, q)) return 300;
  if (q.length >= 3 && label.includes(q)) return 200;
  // Keywords are words the member never sees, so they need three letters at least ("ma" is not "markdown").
  const keywords = q.length >= 3 ? norm(item.keywords ?? '') : '';
  if (keywords && (parts.length > 1 ? parts.every((p) => wordStarts(keywords, p)) : wordStarts(keywords, q))) return 100;
  return 0;
}

/** The items that match, best first; equal scores keep their order. */
export function search<T extends Searchable>(query: string, items: readonly T[], limit = 50): T[] {
  return items
    .map((item, i) => ({ item, i, score: matchScore(query, item) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((r) => r.item);
}

/** True on a Mac, iPhone or iPad, where the palette's chord is Cmd rather than Ctrl. */
export function isApplePlatform(nav: { platform?: string; userAgent?: string; userAgentData?: { platform?: string } } | undefined =
  typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { userAgentData?: { platform?: string } })): boolean {
  if (!nav) return false;
  const p = nav.userAgentData?.platform || nav.platform || nav.userAgent || '';
  return /mac|iphone|ipad|ipod/i.test(p);
}

/** The palette's chord as the member's keyboard writes it: "⌘ K" on Apple, "Ctrl K" elsewhere. */
export function paletteChord(apple: boolean = isApplePlatform()): string {
  return apple ? '⌘ K' : 'Ctrl K';
}
