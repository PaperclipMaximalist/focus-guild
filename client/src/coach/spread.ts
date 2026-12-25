/**
 * New dates for a pile of late quests: spread over the coming week, the
 * shortest first, so the first days back are the easy ones and no single day
 * inherits the whole pile.
 */

import type { Quest } from '../lib/api';
import { pushedDeadline } from '../pages/pushDate';

const DAYS = 7;

export function spreadDates(late: readonly Pick<Quest, 'id' | 'deadline' | 'estimatedMinutes'>[], now: Date): Array<{ id: string; deadline: Date }> {
  const perDay = Math.max(1, Math.ceil(late.length / DAYS));
  return [...late]
    .sort((a, b) => a.estimatedMinutes - b.estimatedMinutes || (a.id < b.id ? -1 : 1))
    .map((q, i) => ({ id: q.id, deadline: pushedDeadline(q.deadline, 1 + Math.floor(i / perDay), now) }));
}
