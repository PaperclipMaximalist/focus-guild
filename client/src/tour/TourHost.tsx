/**
 * Mounted once in the shell: opens the tour for a brand-new member the first
 * time they land on Today, and shows it while it is open. The tour itself is
 * its own chunk, so a member who has seen it never downloads it.
 */

import { lazy, Suspense, useEffect, useRef, type ComponentType } from 'react';
import { useLocation } from 'react-router-dom';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { PAGES } from '../lib/names';
import { useQuestStore } from '../store/useQuestStore';
import { useUserStore } from '../store/useUserStore';
import { isNewcomer, opensByItself, readTour } from './tourState';
import { useTourStore } from './useTourStore';

/** No code (offline, a build since replaced): Today and its own guide are there, so step aside. */
function TourUnavailable() {
  const close = useTourStore((s) => s.close);
  useEffect(() => close(), [close]);
  return null;
}

const loadTour = () => import('./Tour');
const Tour = lazy<ComponentType>(() => loadTour().catch(() => ({ default: TourUnavailable })));

export function TourHost() {
  const { pathname } = useLocation();
  const userId = useUserStore((s) => s.user?.id ?? null);
  const open = useTourStore((s) => s.userId !== null);
  // Today loads all three; until each has answered, nobody is known to be new.
  const known = useQuestStore((s) => s.loaded && s.recurringLoaded && s.completedLoaded);
  // Asked once per visit: a member who later empties their list is not new.
  const asked = useRef(false);

  // Someone with no XP may be new: fetch the tour while Today's lists load, so it does not open late over a page in use.
  useEffect(() => {
    if (!userId || useUserStore.getState().user?.totalXP !== 0 || readTour(userId)?.done) return;
    // A failure here is met again, and handled, when the tour is shown.
    loadTour().catch(() => {});
  }, [userId]);

  useEffect(() => {
    if (asked.current || !known || !userId || pathname !== PAGES.today.path) return;
    asked.current = true;
    const { quests, recurring, completed } = useQuestStore.getState();
    const newcomer = isNewcomer({
      totalXP: useUserStore.getState().user?.totalXP ?? 0,
      quests: quests.length,
      routines: recurring.length,
      finished: completed.length,
    });
    if (opensByItself(readTour(userId), newcomer)) useTourStore.getState().resume(userId);
  }, [known, userId, pathname]);

  // It opened by itself, so there is no button to give focus back to: start the keyboard at the top of Today.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open && (!document.activeElement || document.activeElement === document.body)) {
      document.getElementById('main')?.focus({ preventScroll: true });
    }
    wasOpen.current = open;
  }, [open]);

  if (!open) return null;
  return (
    <ErrorBoundary>
      <Suspense fallback={null}>
        <Tour />
      </Suspense>
    </ErrorBoundary>
  );
}
