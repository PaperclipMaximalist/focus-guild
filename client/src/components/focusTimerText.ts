/**
 * The words on the focus timer's screen, kept apart so they can be tested:
 * each button says what it does to the time.
 */

/** "mm:ss" for a countdown; 0 or less reads 00:00. */
export function clock(ms: number): { mm: string; ss: string } {
  const total = ms <= 0 ? 0 : Math.ceil(ms / 1000);
  return {
    mm: String(Math.floor(total / 60)).padStart(2, '0'),
    ss: String(total % 60).padStart(2, '0'),
  };
}

/** The same as one string, for names read aloud and tests. */
export function clockText(ms: number): string {
  const { mm, ss } = clock(ms);
  return `${mm}:${ss}`;
}

/** The discard button: names the minutes it throws away. */
export function discardLabel(unlogged: number, armed: boolean): string {
  const what = unlogged >= 1 ? `${unlogged} min` : '';
  if (armed) return what ? `Tap again to discard ${what}` : 'Tap again to discard';
  return what ? `Discard ${what}` : 'Discard';
}

/** "Stop for now": says the minutes are kept. */
export function stopLabel(unlogged: number): string {
  return unlogged >= 1 ? `Stop for now, save ${unlogged} min` : 'Stop for now';
}

/** The main button of a sitting (today's bounty on a long quest): the time counts, the quest stays open. */
export function sittingButton(unlogged: number): string {
  return unlogged >= 1 ? `Save ${unlogged} min and stop` : 'Stop for now';
}

/** What finishing does: a step finishes only itself and its quest goes on. */
export function completeText(step: { isStep: boolean; parentTitle?: string | null }): { button: string; note: string | null } {
  if (!step.isStep) return { button: 'Complete', note: null };
  return {
    button: 'Complete step',
    note: step.parentTitle ? `A step of ${step.parentTitle}. The quest goes on after it.` : 'A step. Its quest goes on after it.',
  };
}

/** How often the session was interrupted, or null for none. */
export function pausesText(count: number | undefined): string | null {
  if (!count) return null;
  return count === 1 ? 'Paused once' : `Paused ${count} times`;
}
