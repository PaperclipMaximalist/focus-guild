/**
 * Whether an expedition's linked quest is still on the plan.
 *
 * Open is what counts, whatever the stored status says: a late quest (stored
 * RESCUE) and one put off until tomorrow (NOT_TODAY) are still the member's,
 * so the card must not offer to schedule the next step again. Round 2 checked
 * `status === 'ACTIVE'`, which treated those as finished.
 */

import type { Quest } from '../../lib/api';
import { isCurrent, isPutOff } from '../../lib/questState';

/** `status` is a plain string in the tracker's linked-quest list (lib/api.ts). */
export function linkedQuestOnPlan(q: { status: string } | undefined): boolean {
  if (!q) return false;
  const quest = q as Pick<Quest, 'status'>;
  return isCurrent(quest) || isPutOff(quest);
}
