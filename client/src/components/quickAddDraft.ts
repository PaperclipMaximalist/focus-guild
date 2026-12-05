/**
 * The one-line box keeps what is typed in it (W4.13).
 *
 * A brand-new member's welcome box was replaced by a fresh one as their data
 * arrived, and the text typed into the first one vanished. The box now keeps
 * its text in sessionStorage as it changes (like the new-quest draft, N3.13),
 * so a remount, a page change or a reload keeps it, and clears it on add. Per
 * tab: another tab starts with an empty box.
 *
 * Storage may be blocked (a private window): then the box works as before.
 */

export const QUICK_DRAFT_KEY = 'fg:quick-add-text';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const session = (): Store | null => {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
};

/** What was typed and not yet added, or ''. */
export function readQuickDraft(store: Store | null = session()): string {
  try {
    return store?.getItem(QUICK_DRAFT_KEY) ?? '';
  } catch {
    return '';
  }
}

/** Keep the box's text; an empty box keeps nothing. */
export function writeQuickDraft(text: string, store: Store | null = session()): void {
  try {
    if (text.trim()) store?.setItem(QUICK_DRAFT_KEY, text);
    else store?.removeItem(QUICK_DRAFT_KEY);
  } catch {
    /* storage blocked: the text lives in the box only */
  }
}

export function clearQuickDraft(store: Store | null = session()): void {
  writeQuickDraft('', store);
}
