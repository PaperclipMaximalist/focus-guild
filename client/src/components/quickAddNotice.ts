/**
 * The notice after adding from the one-line box: where the new quest went.
 *
 * A quest added with a deadline already behind it does not go into the plan:
 * it is late at once, and shows under Late. Saying "Added" alone left people
 * looking for it in the plan (round 1).
 *
 * Pure; tested in quickAddNotice.test.ts.
 */

import type { Quest } from '../lib/api';
import { addedNotice, type QuestKind } from '../lib/questForm';
import { isLate } from '../lib/questState';
import { WORDS } from '../lib/names';
import { busySpan, type BusyParse } from '../lib/quickAdd';

export function quickAddNotice(o: {
  kind: QuestKind;
  created: Pick<Quest, 'status' | 'deadline'>;
  planned: Date | null;
  now?: number;
}): string {
  if (o.kind === 'todo' && isLate(o.created, o.now)) return `Already past its deadline: it is under ${WORDS.late}`;
  if (o.kind === 'routine') return `Added to ${WORDS.routines}`;
  return addedNotice({ kind: o.kind, planned: o.planned, ...(o.now !== undefined ? { now: new Date(o.now) } : {}) });
}

/**
 * The notice after a busy time is saved from the box. One already over today
 * (the morning's meeting typed at 11) says so, and that nothing moved (W4.10).
 */
export function busyNotice(b: Pick<BusyParse, 'title' | 'startMin' | 'endMin' | 'dayLabel' | 'over'>): { title: string; sub: string } {
  const span = busySpan(b.startMin, b.endMin);
  if (b.over) return { title: `${WORDS.busy} today ${span}: already over, nothing moved`, sub: b.title };
  return { title: `${WORDS.busy} ${b.dayLabel === 'today' ? '' : `${b.dayLabel} `}${span}: ${b.title}`, sub: 'Work is planned around it.' };
}
