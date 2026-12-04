/**
 * How many quests are late, for the badge on the More tab, the sidebar row and
 * the More page. One shared number, read from GET /quests/rescue (which counts
 * steps and put-off quests too, as the Late quests page does).
 *
 * Asked again on every move to another page and whenever the quest list
 * changes; requests that overlap share one answer. A failed read keeps the
 * last number rather than showing none.
 */

import { useSyncExternalStore } from 'react';
import { api } from '../lib/api';
import { reportOverdue } from '../lines/live';

let count = 0;
let inFlight: Promise<void> | null = null;
let again = false;
const listeners = new Set<() => void>();

function set(n: number) {
  if (n === count) return;
  count = n;
  listeners.forEach((l) => l());
}

/** Read the count again. Returns when the read has settled. `read` for tests. */
export function refreshLateCount(read: () => Promise<unknown[]> = () => api.quests.rescue()): Promise<void> {
  if (inFlight) {
    // A change landed while a read was out: read once more after it, so the number is never stale.
    again = true;
    return inFlight;
  }
  inFlight = read()
    .then((r) => {
      set(r.length);
      reportOverdue(r.length);
    })
    .catch(() => {})
    .finally(() => {
      inFlight = null;
      if (again) {
        again = false;
        void refreshLateCount(read);
      }
    });
  return inFlight;
}

export function lateCount(): number {
  return count;
}

export function subscribeLateCount(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useLateCount(): number {
  return useSyncExternalStore(subscribeLateCount, lateCount, lateCount);
}

/** Tests only. */
export function resetLateCountForTests() {
  count = 0;
  inFlight = null;
  again = false;
  listeners.clear();
}
