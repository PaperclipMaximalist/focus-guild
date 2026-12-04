/**
 * Which quest's sheet is open from outside a page (the command palette).
 * QuestOpenHost.tsx draws it; anything may call openQuestSheet.
 */

import type { Quest } from '../lib/api';

let openId: string | null = null;
/** The quest as it was found, in case the store drops it (finished from the sheet). */
let openSnapshot: Quest | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Show this quest's sheet. */
export function openQuestSheet(quest: Quest): void {
  openId = quest.id;
  openSnapshot = quest;
  notify();
}

export function closeQuestSheet(): void {
  openId = null;
  openSnapshot = null;
  notify();
}

export function subscribeQuestSheet(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const openQuestSheetId = (): string | null => openId;
export const openQuestSheetSnapshot = (): Quest | null => openSnapshot;
