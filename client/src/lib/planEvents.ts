/**
 * One signal for "something the day's plan depends on has changed": a quest
 * added, edited, removed, finished or put off; steps added or ticked; a
 * routine made or changed; the energy check; planner settings; time logged; a
 * calendar read. Whoever makes such a change calls planInputsChanged(reason);
 * the plan (store/useScheduleStore) listens and re-plans, so no page has to
 * remember to. A plain window event, so stores and components can both use it
 * without importing each other.
 */

const EVENT = 'fg:plan-inputs-changed';

export type PlanInputReason =
  | 'quest-added'
  | 'quest-edited'
  | 'quest-removed'
  | 'quest-finished'
  | 'quest-reopened'
  | 'not-today'
  | 'brought-back'
  | 'steps'
  | 'routine'
  | 'check-in'
  | 'settings'
  | 'time-logged'
  | 'calendar';

/** Say that an input of the plan changed. Safe to call often: the listener debounces. */
export function planInputsChanged(reason: PlanInputReason): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<{ reason: PlanInputReason }>(EVENT, { detail: { reason } }));
}

/** Listen for plan-input changes. Returns the function that stops listening. */
export function onPlanInputsChanged(listener: (reason: PlanInputReason) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handle = (e: Event) => listener((e as CustomEvent<{ reason: PlanInputReason }>).detail.reason);
  window.addEventListener(EVENT, handle);
  return () => window.removeEventListener(EVENT, handle);
}
