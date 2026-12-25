/**
 * What the navigation lists, in which order, and which page counts as "here".
 *
 * Pure (no React), so the phone tabs, the sidebar, the More page and the
 * floating add button agree, and the rules are unit-tested (navModel.test.ts).
 * Names and addresses come from lib/names.ts; nothing here spells a page's name.
 */

import { PAGES, WORDS, type PageName } from '../lib/names';

export type PageKey = keyof typeof PAGES;

/** The phone's five tabs. Five, because a sixth makes every target too small to hit. */
export const PHONE_TABS: readonly PageKey[] = ['today', 'plan', 'quests', 'progress', 'more'];

/** The rows of the More page, in order. */
export const MORE_ROWS: readonly PageKey[] = ['late', 'journey', 'expeditions', 'journal', 'trophies', 'energy', 'settings', 'advanced'];

/**
 * The sidebar on a wide screen: everything, all visible. The main group is the
 * phone's tabs (without More); the second group is the More page's rows in the
 * same order, so a page sits in the same group on a phone and a laptop.
 */
export const SIDEBAR_MAIN: readonly PageKey[] = PHONE_TABS.filter((k) => k !== 'more');
export const SIDEBAR_MORE: readonly PageKey[] = MORE_ROWS;

/** A line under each More row, saying what it is for. Taken from the page's own sub line. */
export function rowLine(key: PageKey): string {
  const page: PageName = PAGES[key];
  if (page.sub) return page.sub;
  if (key === 'settings') return 'Working hours, sound and your account';
  return '';
}

/** Pages reached through More (and their own pages under them): on a phone, the More tab is lit there. */
const UNDER_MORE: readonly string[] = [
  ...MORE_ROWS.map((k) => PAGES[k].path),
  PAGES.connections.path,
  '/share',
];

const within = (pathname: string, path: string) =>
  path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`);

/** True when `key` is the place the member is at, for aria-current and the lit tab. */
export function isHere(key: PageKey, pathname: string, where: 'tabs' | 'sidebar' = 'sidebar'): boolean {
  const path = PAGES[key].path;
  if (key === 'more') return where === 'tabs' && (pathname === path || UNDER_MORE.some((p) => within(pathname, p)));
  return within(pathname, path);
}

/** The main pages: each has the floating add button on a phone. */
const FAB_PATHS = new Set<string>(['today', 'plan', 'quests', 'progress', 'more', 'late'].map((k) => PAGES[k as PageKey].path));

export function showsAddButton(pathname: string): boolean {
  return FAB_PATHS.has(pathname.replace(/\/+$/, '') || '/');
}

/** The count of late quests in words: "3 late", or nothing when there are none. */
export function lateWords(n: number): string {
  return n > 0 ? `${n} ${WORDS.late.toLowerCase()}` : '';
}

/** The page's name for the browser tab: the exact address first, then its first part. */
export function pageNameFor(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const all = Object.values(PAGES) as PageName[];
  const exact = all.find((p) => p.path === clean);
  if (exact) return exact.label;
  // The installed web app's share target saves into the Expeditions stash.
  if (clean === '/share') return PAGES.expeditions.label;
  // The longest address the path sits under (/advanced/records/x is Records, /tracker/presets is Expeditions).
  const under = all.filter((p) => p.path !== '/' && clean.startsWith(`${p.path}/`)).sort((a, b) => b.path.length - a.path.length)[0];
  return under?.label ?? null;
}

/**
 * G then one of these keys goes to the page. The letter is the page's plain
 * name where it can be (P for Plan, L for Late quests, E for Expeditions);
 * `also` keeps the letters of the old names working, so fingers that learnt
 * G F still land on the Plan. The help sheet lists them in this order.
 */
export const GO_TO: ReadonlyArray<{ key: string; page: PageKey; also?: readonly string[] }> = [
  { key: 't', page: 'today' },
  { key: 'p', page: 'plan', also: ['f'] },
  { key: 'q', page: 'quests' },
  { key: 's', page: 'progress' },
  { key: 'l', page: 'late', also: ['r'] },
  { key: 'e', page: 'expeditions', also: ['k'] },
  { key: 'j', page: 'journal' },
  { key: ',', page: 'settings', also: ['.'] },
];

/** The page G then `key` goes to, or null. Case does not matter. */
export function goToPage(key: string): PageKey | null {
  const k = key.toLowerCase();
  return GO_TO.find((g) => g.key === k || g.also?.includes(k))?.page ?? null;
}
