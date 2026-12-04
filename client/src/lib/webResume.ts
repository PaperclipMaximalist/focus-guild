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
 * App.tsx calls startPageLifecycle() once the member is loaded. The refetch
 * half is for the website only (`refresh: false` in the app, whose shell has
 * its own); the delete flush runs in both.
 */

import { refreshAfterResume } from '../native/resume';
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
  /** Refetch on return, on reconnect and at midnight. False in the app. */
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
      // A phone may never fire pagehide after this: send the deletes now.
      flushPendingDeletes();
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

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('online', onOnline);

  // Midnight: the plan, the routines' ticks and "today" all turn over.
  const dayTimer = refresh
    ? setInterval(() => {
        if (localDayKey() !== day && document.visibilityState !== 'hidden') doRefresh(0);
      }, DAY_CHECK_MS)
    : null;

  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('online', onOnline);
    if (dayTimer) clearInterval(dayTimer);
  };
}
