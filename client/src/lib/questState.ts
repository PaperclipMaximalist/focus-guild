/**
 * Where an open quest stands, worked out on the client the same way
 * everywhere. GET /quests returns every open quest (ACTIVE, RESCUE and
 * NOT_TODAY), and the store keeps them all, so a page picks what it shows
 * with these rather than by asking the server for a narrower list:
 *
 *   - isCurrent: on today's list. Open and not put off; late ones included.
 *   - isLate:    current, with its deadline in the past.
 *   - isPutOff:  put off with "Not today". Back on the list tomorrow, or now
 *                with Bring back.
 *
 * Late is never stored: a stored RESCUE means the same as ACTIVE (the
 * server's contract), so status alone never decides lateness.
 */

import type { Quest } from './api';

type Q = Pick<Quest, 'status'> & Partial<Pick<Quest, 'deadline'>>;

const isOpen = (q: Q) => q.status !== 'COMPLETE';

/** Put off with "Not today". */
export function isPutOff(q: Q): boolean {
  return q.status === 'NOT_TODAY';
}

/** On today's list: open and not put off. Late quests are current. */
export function isCurrent(q: Q): boolean {
  return isOpen(q) && !isPutOff(q);
}

/** Current, with its deadline already past. `now` for tests. */
export function isLate(q: Q, now: number = Date.now()): boolean {
  if (!isCurrent(q) || !q.deadline) return false;
  const due = Date.parse(q.deadline);
  return Number.isFinite(due) && due < now;
}
