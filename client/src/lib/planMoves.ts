/**
 * Rearranging the Plan by hand: where a dragged block would land, which quest
 * a random swap picks, and what the Plan says afterwards. Pure; the pointer
 * work is in components/plan/usePlanDrag.ts.
 */

import type { EditOutcome, FeasibilityIssue, ScheduleBlock, ScheduleEdit, SwapOption } from './api';
import { formatDayAndTime, formatMinutes } from './formatters';

/** One row of the board as it is on screen, top to bottom. */
export interface BoardRow {
  id: string;
  top: number;
  bottom: number;
  /** Quest work: something a block can be dropped beside. */
  work: boolean;
  /** Passed, or on now: nothing goes before it. */
  begun: boolean;
}

export interface DropTarget {
  /** Its new place in the list: before the row at this index (rows.length = the end). */
  at: number;
  /** The quest block it goes beside, and on which side. */
  beside: string;
  side: 'before' | 'after';
}

/**
 * Where a block dropped at `y` goes: between two rows, beside the nearest
 * quest there. Null when that is where it already is, or nowhere it can go.
 */
export function dropTargetAt(rows: readonly BoardRow[], draggedId: string, y: number): DropTarget | null {
  const from = rows.findIndex((r) => r.id === draggedId);
  if (from < 0) return null;
  let at = rows.findIndex((r) => y < (r.top + r.bottom) / 2);
  if (at < 0) at = rows.length;
  // Nothing goes before what has passed or is on now.
  let first = 0;
  rows.forEach((r, i) => { if (r.begun) first = i + 1; });
  at = Math.max(at, first);
  // The two gaps on either side of the block are where it already is.
  if (at === from || at === from + 1) return null;
  const down = at > from;
  const above = () => {
    for (let i = at - 1; i >= 0; i -= 1) if (rows[i]!.work && i !== from) return rows[i]!;
    return null;
  };
  const below = () => {
    for (let i = at; i < rows.length; i += 1) if (rows[i]!.work && i !== from) return rows[i]!;
    return null;
  };
  // The quest right at the line on the near side, else the nearest one either way.
  const prev = at > 0 && at - 1 !== from && rows[at - 1]!.work ? rows[at - 1]! : null;
  const next = at < rows.length && rows[at]!.work ? rows[at]! : null;
  const after = down ? prev ?? (next ? null : above()) : next ? null : prev ?? (below() ? null : above());
  const before = after ? null : next ?? below();
  const beside = after ?? before;
  if (!beside) return null;
  // Past a break only, the order of the quests would not change.
  const order = rows.filter((r) => r.work).map((r) => r.id);
  const i = order.indexOf(draggedId);
  if (after ? order[i - 1] === beside.id : order[i + 1] === beside.id) return null;
  return { at, beside: beside.id, side: after ? 'after' : 'before' };
}

/**
 * How far each row slides, in pixels, to open the place the block would take:
 * the rows it passed move over by its height, and its own (empty) place goes
 * where they were. A row that stays put has no entry.
 */
export function shiftsFor(rows: readonly BoardRow[], draggedId: string, at: number | null): Record<string, number> {
  const from = rows.findIndex((r) => r.id === draggedId);
  if (from < 0 || at === null || at === from || at === from + 1) return {};
  const down = at > from;
  const passed = down ? rows.slice(from + 1, at) : rows.slice(at, from);
  // Row to row, so the hairline between them counts.
  const own = rows[from]!;
  const height = down ? passed[0]!.top - own.top : own.bottom - passed[passed.length - 1]!.bottom;
  const span = down ? passed[passed.length - 1]!.bottom - own.bottom : own.top - passed[0]!.top;
  return {
    ...Object.fromEntries(passed.map((r) => [r.id, down ? -height : height])),
    [draggedId]: down ? span : -span,
  };
}

export function dropEdit(blockId: string, t: Pick<DropTarget, 'beside' | 'side'>): ScheduleEdit {
  return { kind: 'reorder_block', blockId, hold: true, ...(t.side === 'after' ? { afterId: t.beside } : { beforeId: t.beside }) };
}

/** A quest at random among those that can go there, never the one just shown when there is another. */
export function pickAtRandom(options: readonly SwapOption[], notId: string | null, random: () => number = Math.random): SwapOption | null {
  const open = options.filter((o) => !o.why);
  const fresh = open.filter((o) => o.questId !== notId);
  const from = fresh.length ? fresh : open;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))] ?? null;
}

const clock = (at: string) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** "2:05 PM" today, "tomorrow at 9:00 AM" on another day. */
function when(at: string, now: Date): string {
  const text = formatDayAndTime(at, now);
  return text.startsWith('today') ? clock(at) : text;
}

/** What the Plan says after a drop. `from` is when the block started before it; `nameOf` names a quest by id. */
export function dropText(title: string, from: string, o: EditOutcome, nameOf: (questId: string) => string, now: Date = new Date()): { title: string; sub?: string } {
  if (!o.start) return { title: `${title} moved` };
  const at = when(o.start, now);
  if (!o.asked && !o.pinned) {
    const stayed = new Date(o.start).getTime() === new Date(from).getTime();
    return { title: stayed ? `${title} stays at ${at}` : `${title} went to ${at}`, sub: 'There was no room for it where you dropped it.' };
  }
  if (o.pushed) return { title: `${title} moved to ${at}`, sub: `Pinned there. ${nameOf(o.pushed.questId)}, pinned too, makes way and starts at ${when(o.pushed.start, now)}.` };
  if (!o.pinned) return { title: `${title} moved to ${at}` };
  return { title: `${title} moved to ${at}`, sub: o.asked ? 'Pinned there, so a re-plan leaves it.' : 'Pinned there. Quests around it changed places.' };
}

/** What the Plan says after a swap: what came in, and where the other quest went. */
export function swapText(
  into: string,
  out: string,
  o: EditOutcome,
  issues: readonly Pick<FeasibilityIssue, 'taskId' | 'shortfallMin'>[],
  now: Date = new Date(),
): { title: string; sub?: string } {
  const title = o.start ? `${into} takes ${when(o.start, now)}` : `${into} is in`;
  const short = issues.find((i) => i.taskId === o.swappedOut?.questId)?.shortfallMin ?? 0;
  if (short > 0) return { title, sub: `${out} is now ${formatMinutes(Math.round(short))} short of its deadline.` };
  if (o.swappedOut?.start) return { title, sub: `${out} moves to ${when(o.swappedOut.start, now)}.` };
  return { title, sub: `${out} has no time on the plan yet.` };
}

/** Can a hand move this block? Quest work still ahead, pinned or not. */
export function canDrag(b: Pick<ScheduleBlock, 'type'>, status: 'past' | 'active' | 'upcoming'): boolean {
  return b.type === 'work' && status === 'upcoming';
}
