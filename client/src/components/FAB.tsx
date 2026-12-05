/**
 * The floating "+" on a phone: add a quest from any main page.
 *
 * Mount it once in the app's layout (`<FAB />`) and it opens the quest editor
 * over the page the member is on (lib/questEditor: the page's own editor if
 * it has one, else the app-wide one in QuestOpenHost; Cancel leaves them
 * there). A page may also mount its own with an onClick; however
 * many are mounted, only the first one draws, so there is never a second "+".
 *
 * Round 4: it steps aside while Today's one-line box is in view (the same
 * action; X4.8, S4.11), and lifts above the notices while they show, so a
 * notice never runs under it (director's decision 2). Both come from
 * fabOwner.ts.
 */

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { openNewQuest } from '../lib/questEditor';
import { defaultFabHiddenOn, fabHidden, fabLift, fabOwner, releaseFab, claimFab, subscribeFab, toastStack } from './fabOwner';

interface Props {
  /** What the button does; by default it opens the quest editor for a new quest. */
  onClick?: () => void;
}

export function FAB({ onClick }: Props) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [me] = useState(() => Symbol('fab'));
  useEffect(() => {
    claimFab(me);
    return () => releaseFab(me);
  }, [me]);
  const owner = useSyncExternalStore(subscribeFab, fabOwner, fabOwner);
  const hidden = useSyncExternalStore(subscribeFab, fabHidden, fabHidden);
  const lift = fabLift(useSyncExternalStore(subscribeFab, toastStack, toastStack));
  if (owner !== me) return null;
  // The Tracker draws its own floating button; the app-wide one keeps off it.
  if (!onClick && defaultFabHiddenOn(pathname)) return null;

  return (
    <button
      type="button"
      onClick={onClick ?? (() => openNewQuest(navigate))}
      title="Add Quest"
      // Hidden (the box is in view): out of sight, out of the tab order and the accessibility tree.
      className={`app-fab fixed bottom-[5.25rem] edge:bottom-[calc(5.25rem+var(--safe-bottom))] right-4 z-[150] flex h-14 w-14 cursor-pointer items-center justify-center rounded-full border-0 bg-(--color-text) text-(--color-bg) shadow-lg shadow-black/50 transition-[translate,scale,opacity,visibility] duration-150 active:scale-95 motion-reduce:transition-none lg:hidden ${hidden ? 'invisible opacity-0' : ''}`}
      style={lift ? { translate: `0 -${lift}px` } : undefined}
      aria-label="Add quest"
      data-lift={lift || undefined}
    >
      <Plus size={26} strokeWidth={2.5} aria-hidden />
    </button>
  );
}
