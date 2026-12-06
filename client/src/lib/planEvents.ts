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

/**
 * Say that an input of the plan changed. Safe to call often: the listener
 * debounces. `questId` names the quest the change is about; a reopened quest
 * (Undo) carries it, so the plan can put that quest back first (contract 3).
 */
export function planInputsChanged(reason: PlanInputReason, questId?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<PlanInputDetail>(EVENT, { detail: questId ? { reason, questId } : { reason } }),
  );
}

interface PlanInputDetail {
  reason: PlanInputReason;
  questId?: string;
}

/** Listen for plan-input changes. Returns the function that stops listening. */
export function onPlanInputsChanged(listener: (reason: PlanInputReason, questId?: string) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handle = (e: Event) => {
    const detail = (e as CustomEvent<PlanInputDetail>).detail;
    listener(detail.reason, detail.questId);
  };
  window.addEventListener(EVENT, handle);
  return () => window.removeEventListener(EVENT, handle);
}
