/**
 * What the app does when iOS sends it to the background and brings it back
 * (@capacitor/app `pause` and `resume`), kept apart from the plugin calls in
 * shell.ts so it is tested (appLifecycle.test.ts):
 *
 *   - pause: the app is really leaving the front. Every delete still inside its
 *     Undo window is sent now, since the app may be killed in the background.
 *     A glance at Control Center or the app switcher hides the page but sends
 *     no `pause`, so it keeps Undo (lib/webResume.ts leaves hidden pages alone
 *     in the app). X3.11.
 *   - resume: after RESUME_STALE_MS or more away, the stores refetch.
 *
 * The midnight day-turn while the app stays open is lib/webResume.ts's timer.
 */

import { isStale } from './resume';

export interface AppLifecycleDeps {
  now?: () => number;
  /** useQuestStore.flushPendingDeletes */
  flush: () => void;
  /** native/resume.ts refreshAfterResume */
  refresh: (awayMs: number) => void;
}

export function appLifecycleHandlers({ now = Date.now, flush, refresh }: AppLifecycleDeps): { onPause: () => void; onResume: () => void } {
  let pausedAt: number | null = null;
  return {
    onPause: () => {
      pausedAt = now();
      flush();
    },
    onResume: () => {
      const at = now();
      if (isStale(pausedAt, at)) refresh(at - (pausedAt ?? at));
      pausedAt = null;
    },
  };
}
