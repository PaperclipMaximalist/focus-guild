/**
 * Opening the quest editor for a new quest, from anywhere: the floating +, the
 * sidebar button, the N key, the command palette.
 *
 * It opens over the page the member is on (N3.1). Until round 3 a page with no
 * editor of its own sent the member to Today to open it there, and Cancel left
 * them on Today, their place lost.
 *
 *   1. `quest-modal:open` goes out first. A page with its own editor (Today,
 *      Quests) may answer it and must call preventDefault() to say it opened
 *      it, so exactly one editor opens.
 *   2. When no page did, the app-wide editor (components/QuestOpenHost, mounted
 *      once in App.tsx) is asked with `quest-modal:open-host`.
 *
 * The host registers itself; only if none is mounted at all (a test, or a
 * build without it) does the old way remain: go to Today, which opens it.
 */

export const QUEST_MODAL_OPEN = 'quest-modal:open';
/** Asked of the app-wide editor when no page opened one. */
export const QUEST_MODAL_OPEN_HOST = 'quest-modal:open-host';

let hosts = 0;
let pending = false;

/** The app-wide editor says it is mounted. Returns the function that says it is gone. */
export function registerNewQuestHost(): () => void {
  hosts += 1;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    hosts -= 1;
  };
}

export function openNewQuest(navigate?: (to: string) => void) {
  const opened = !window.dispatchEvent(new CustomEvent(QUEST_MODAL_OPEN, { cancelable: true }));
  if (opened) return;
  if (hosts > 0) {
    window.dispatchEvent(new CustomEvent(QUEST_MODAL_OPEN_HOST));
    return;
  }
  if (!navigate) return;
  pending = true;
  navigate('/');
}

/** True once if a new quest was asked for on the way to Today (only when no app-wide editor is mounted). */
export function takePendingNewQuest(): boolean {
  const was = pending;
  pending = false;
  return was;
}
