/**
 * Back closes a sheet, and only the sheet (N4.10).
 *
 * The quest editor opened with no history entry of its own, so the phone's
 * Back (or the browser's) went back a page behind it: Plan turned into Today
 * while the editor stayed open on top. Now a sheet that opens pushes an entry
 * for the same address; Back pops that entry and the sheet closes, and the
 * router sees no change of page. When the sheet closes any other way (Cancel,
 * Add, a tap outside) it takes its own entry back off, and that quiet "back"
 * is swallowed before the router hears it, so nothing behind it moves.
 *
 * The push waits a tick, so React's development double mount (StrictMode)
 * pushes once, and it waits for a quiet "back" still on its way, so a sheet
 * opening as another closes (Edit from a quest's sheet) keeps its own entry.
 *
 * createSheetHistory takes the window, so it is tested with a fake one
 * (sheetHistory.test.ts).
 */

type Win = Pick<Window, 'addEventListener' | 'removeEventListener' | 'setTimeout' | 'clearTimeout'> & {
  history: Pick<History, 'pushState' | 'back' | 'state'>;
};

/** A quiet back that never arrives (it should) stops being waited for after this long. */
const QUIET_BACK_MAX_MS = 1000;

export interface SheetHistory {
  /**
   * The sheet `id` is open: push its entry. `onBack` runs when Back takes the
   * entry off. Returns the release, called when the sheet closes: it takes the
   * entry back off if Back has not.
   */
  open(id: string, onBack: () => void): () => void;
}

export function createSheetHistory(win: Win): SheetHistory {
  /** Quiet backs on their way: their popstate is swallowed. */
  let quiet = 0;
  let quietTimer: number | undefined;
  const waiting: Array<() => void> = [];

  const settle = () => {
    quiet = 0;
    if (quietTimer !== undefined) win.clearTimeout(quietTimer);
    quietTimer = undefined;
    for (const run of waiting.splice(0)) run();
  };

  // First in line (capture, added before the router's): a quiet back stops here.
  win.addEventListener(
    'popstate',
    (e) => {
      if (quiet <= 0) return;
      e.stopImmediatePropagation();
      quiet -= 1;
      if (quiet === 0) settle();
    },
    true,
  );

  const ownedBy = (id: string) => (win.history.state as { fgSheet?: string } | null)?.fgSheet === id;

  return {
    open(id, onBack) {
      let pushed = false;
      let done = false;
      const onPop = () => {
        // Landed on its own entry again (a sheet above it went): still open.
        if (ownedBy(id)) return;
        done = true;
        win.removeEventListener('popstate', onPop);
        onBack();
      };
      const push = () => {
        if (done) return;
        if (quiet > 0) {
          waiting.push(push);
          return;
        }
        const state = (win.history.state as Record<string, unknown> | null) ?? {};
        win.history.pushState({ ...state, fgSheet: id }, '');
        pushed = true;
        win.addEventListener('popstate', onPop);
      };
      const timer = win.setTimeout(push, 0);

      return () => {
        if (done) return;
        done = true;
        win.clearTimeout(timer);
        win.removeEventListener('popstate', onPop);
        if (pushed && ownedBy(id)) {
          quiet += 1;
          if (quietTimer !== undefined) win.clearTimeout(quietTimer);
          quietTimer = win.setTimeout(settle, QUIET_BACK_MAX_MS);
          win.history.back();
        }
      };
    },
  };
}

let shared: SheetHistory | null = null;

/** The app's one sheet history, made on first use (there is no window in a unit test). */
export function sheetHistory(): SheetHistory | null {
  if (typeof window === 'undefined') return null;
  shared ??= createSheetHistory(window);
  return shared;
}
