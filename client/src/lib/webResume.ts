/**
 * The page's life on the website, the way native/shell.ts handles it for the
 * iPhone app:
 *
 *   - back on the tab after WEB_STALE_MS or more, back online, or a new local
 *     day: the stores refetch (native/resume.ts refreshAfterResume), so a
 *     list that failed to load, a quest added on the phone, or yesterday's
 *     ticked routines put themselves right without a reload
 *   - the page hidden or closed: every delete still inside its Undo window is
 *     sent at once (useQuestStore.flushPendingDeletes), so closing the tab
 *     never brings a deleted quest back
 *
 * App.tsx calls startPageLifecycle() once the member is loaded, with
 * `refresh: false` in the app. There:
 *
 *   - the shell refetches on its own after time in the background
 *     (native/shell.ts, App `resume`), so the return and reconnect refetches
 *     here are off;
 *   - the midnight check still runs (X3.11): an app left open in the front
 *     across midnight turns the day over like the website, through the same
 *     refreshAfterResume;
 *   - a hidden page does not send the deletes: in the app the page is "hidden"
 *     whenever Control Center or the app switcher is pulled down, and that
 *     glance must keep Undo. The shell sends them on the App `pause` event
 *     (the app really going to the background), and pagehide still sends them.
 */

import { RESUME_EVENT, refreshAfterResume } from '../native/resume';
import { flushPendingDeletes } from '../store/useQuestStore';

/** Away from the tab for less than this, and nothing is refetched. */
export const WEB_STALE_MS = 60 * 1000;

/** How often the local date is looked at, to notice midnight. */
export const DAY_CHECK_MS = 60 * 1000;

/** The local date, `YYYY-M-D`; only compared, never shown. */
export function localDayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** True when coming back to the tab should refetch: away long enough, or the day turned over. */
export function shouldRefresh(hiddenAt: number | null, now: number, dayThen: string, dayNow: string): boolean {
  if (dayThen !== dayNow) return true;
  return hiddenAt != null && now - hiddenAt >= WEB_STALE_MS;
}

interface LifecycleOptions {
  /**
   * The website (true): refetch on return and on reconnect, and send pending
   * deletes whenever the page is hidden. The app (false): neither; its shell
   * does both on its own App events. The midnight check runs in both.
   */
  refresh: boolean;
  /** For tests. */
  now?: () => number;
  onRefresh?: (awayMs: number) => void;
}

/** Start listening. Returns the function that stops. */
export function startPageLifecycle({ refresh, now = Date.now, onRefresh = refreshAfterResume }: LifecycleOptions): () => void {
  let hiddenAt: number | null = document.visibilityState === 'hidden' ? now() : null;
  let day = localDayKey();

  const doRefresh = (awayMs: number) => {
    day = localDayKey();
    onRefresh(awayMs);
  };

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = now();
      // A phone browser may never fire pagehide after this: send the deletes now. Not in the app (see above).
      if (refresh) flushPendingDeletes();
      return;
    }
    const at = now();
    const awayMs = hiddenAt == null ? 0 : at - hiddenAt;
    const stale = shouldRefresh(hiddenAt, at, day, localDayKey());
    hiddenAt = null;
    if (refresh && stale) doRefresh(awayMs);
  };

  const onPageHide = () => flushPendingDeletes();
  const onOnline = () => {
    if (refresh) doRefresh(0);
  };
  // Someone else refreshed everything (the app's shell on resume): today is read, so midnight need not refresh again.
  const onResumed = () => {
    day = localDayKey();
  };

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('online', onOnline);
  window.addEventListener(RESUME_EVENT, onResumed);

  // Midnight: the plan, the routines' ticks and "today" all turn over. In the app too.
  const dayTimer = setInterval(() => {
    if (localDayKey() !== day && document.visibilityState !== 'hidden') doRefresh(0);
  }, DAY_CHECK_MS);

  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('online', onOnline);
    window.removeEventListener(RESUME_EVENT, onResumed);
    clearInterval(dayTimer);
  };
}
