/**
 * Stored schedule rows -> the blocks the plan feed publishes.
 *
 * Pure, so it can be tested without a database. Two rules the feed had broken:
 * a work block whose quest is gone or finished is left out, and the reason a
 * block was placed is published as plain words, never as the planner's stored
 * JSON note.
 */

import type { FeedBlock } from './publish.js';

export interface FeedRow {
  id: string;
  startTime: Date;
  endTime: Date;
  blockType: string;
  note: string | null;
  reason: string | null;
  quest: { title: string; status: string } | null;
}

/** The readable sentence from a stored note or reason: the `why` of the planner's JSON, or the text itself. */
export function plainReason(raw: string | null | undefined): string | null {
  const text = raw?.trim();
  if (!text) return null;
  if (text.startsWith('{')) {
    try {
      const v = JSON.parse(text) as { why?: unknown };
      return typeof v.why === 'string' && v.why.trim() ? v.why.trim() : null;
    } catch {
      return null; // broken JSON is never worth showing
    }
  }
  return text;
}

export function feedBlocksFromRows(rows: FeedRow[]): FeedBlock[] {
  const out: FeedBlock[] = [];
  for (const r of rows) {
    const type = r.blockType === 'FIXED' || r.blockType === 'CALENDAR' ? 'fixed' : r.blockType === 'BREAK' ? 'break' : r.blockType === 'BUFFER' ? 'buffer' : 'work';
    if (type === 'work') {
      if (!r.quest || r.quest.status === 'COMPLETE') continue;
      out.push({
        id: r.id,
        start: r.startTime,
        end: r.endTime,
        type,
        title: r.quest.title,
        reason: plainReason(r.note) ?? plainReason(r.reason),
      });
      continue;
    }
    // Fixed blocks carry their label in `note` ("Calendar: …", "Daily: …"); breaks and buffers are not published.
    out.push({ id: r.id, start: r.startTime, end: r.endTime, type, title: plainReason(r.note) ?? 'Busy', reason: null });
  }
  return out;
}
