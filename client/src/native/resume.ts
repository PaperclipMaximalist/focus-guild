/**
 * Coming back to the app after a while: what is on screen may be hours old
 * (a new day, quests finished on the website). native/shell.ts calls
 * refreshAfterResume() when the app returns from the background after
 * RESUME_STALE_MS or more.
 *
 * It re-fetches only what has already been loaded, through the stores' own
 * loaders, so the page re-renders in place: no reload, no skeleton, nothing
 * the member typed is lost. Pages or stores with anything else to refresh can
 * listen for RESUME_EVENT on window.
 *
 * The website calls the same function from lib/webResume.ts: back on the tab
 * after a minute, back online, or a new day.
 */

import { useUserStore } from '../store/useUserStore';
import { useQuestStore } from '../store/useQuestStore';
import { useCheckInStore } from '../store/useCheckInStore';
import { useScheduleStore } from '../store/useScheduleStore';
import { useTrackerStore } from '../store/useTrackerStore';

/** Away for less than this, and nothing is refetched. */
export const RESUME_STALE_MS = 3 * 60 * 1000;

/** Fired on window after the stores below have been asked to refresh. `detail.awayMs` says for how long. */
export const RESUME_EVENT = 'fg:resume';

/** True when the app was in the background long enough for the screen to be stale. */
export function isStale(pausedAt: number | null, now: number): boolean {
  return pausedAt != null && now - pausedAt >= RESUME_STALE_MS;
}

export function refreshAfterResume(awayMs: number): void {
  const userState = useUserStore.getState();
  if (!userState.user) {
    // The first load failed ("Can't reach the Guild"): try it again now.
    if (userState.error && !userState.loading) void userState.init();
    // Signed out, or still loading the first time: nothing on screen to refresh.
    return;
  }

  void userState.refresh();

  // Every list a page has asked for, loaded or failed: a failed load is the
  // one that most needs another go.
  const quests = useQuestStore.getState();
  if (quests.loaded || quests.error || quests.quests.length) void quests.load();
  if (quests.recurringLoaded || quests.recurringError || quests.recurring.length) void quests.loadRecurring();
  if (quests.completedLoaded || quests.completedError || quests.completed.length) void quests.loadCompleted();

  // Cheap, and Today's "checked in" state turns over with the day.
  void useCheckInStore.getState().load();

  const schedule = useScheduleStore.getState();
  if (schedule.generatedAt || schedule.error) void schedule.fetch();

  if (useTrackerStore.getState().loaded) void useTrackerStore.getState().load();

  window.dispatchEvent(new CustomEvent(RESUME_EVENT, { detail: { awayMs } }));
}
