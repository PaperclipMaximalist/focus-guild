/**
 * Asking for an hour log's sheet from outside the Quests page (the command
 * palette). The sheet itself lives in HourLogs.tsx on the Quests page, so a
 * request is kept until that list is there to take it:
 *
 *   - requestHourLog(id) remembers the id and fires `fg:open-hour-log`
 *     (detail { id }) for a list that is already on screen;
 *   - HourLogs, when it mounts or hears the event, calls takeHourLogRequest()
 *     and opens the sheet for the id it gets (once: taking clears it).
 */

export const OPEN_HOUR_LOG_EVENT = 'fg:open-hour-log';

let pending: string | null = null;

export function requestHourLog(id: string): void {
  pending = id;
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(OPEN_HOUR_LOG_EVENT, { detail: { id } }));
}

/** The id asked for, once; null when nothing is waiting. */
export function takeHourLogRequest(): string | null {
  const id = pending;
  pending = null;
  return id;
}
