/**
 * Pure edit operations on a Schedule. Each returns a new Schedule —
 * never mutates the input. User-applied edits set `locked = true`
 * so the planner respects them on replan.
 */

import type { Block, Edit, Schedule } from './types.js';

const MIN_MS = 60_000;
/** Gap left between blocks laid out again around a fixed block. */
const REORDER_GAP_MS = 5 * MIN_MS;

/**
 * An edit the plan can't take, with the reason in words the Plan shows
 * ("Can't move it past Team meeting."). The edit route answers it as a
 * plain 400 error (contract 11, routes/schedule.ts editRefusal).
 */
export class EditRefused extends Error {
  readonly code = 'EDIT_REFUSED';
  readonly refused = true;
  constructor(message: string) {
    super(message);
    this.name = 'EditRefused';
  }
}

/** Something a block can't be moved past: a busy time, a routine, a pin. */
const holds = (b: Block, now: number) => b.type === 'fixed' || b.locked || (b.start < now && b.end > now);

/** The member's name for what holds the time: "Team meeting", "Gym", "a pinned block". */
export function holdLabel(b: Block): string {
  const note = b.note ?? '';
  const named = /^(Calendar|Daily|Busy):\s*(.+)$/.exec(note);
  if (named) return named[2]!.trim();
  if (b.type === 'fixed') return note.trim() && !note.trim().startsWith('{') ? note.trim() : 'a busy time';
  if (b.locked) return 'a pinned block';
  return 'the block under way';
}

/**
 * Reorder across something that holds its time (W3.4). The movable blocks
 * between the two ends are laid out again in the new order, each in the
 * first free time that holds it whole, around the fixed ones. "Earlier" on
 * the block after a meeting used to point at the block before it, and the
 * plan came back unchanged with nothing said.
 */
function reorderAcross(schedule: Schedule, moved: Block, anchor: Block, before: boolean, now: number): Schedule | null {
  const lo = before ? anchor.start : moved.start;
  const hi = before ? moved.start : anchor.start;
  const between = schedule.filter((b) => b.id !== moved.id && b.id !== anchor.id && b.start >= lo && b.start < hi && b.end > now);
  const blockers = between.filter((b) => holds(b, now)).sort((a, b) => a.start - b.start);
  if (!blockers.length) return null;

  const movable = schedule
    .filter((b) => b.type === 'work' && !b.locked && b.end > now && b.start >= now && b.start >= lo && b.start <= hi && !holds(b, now))
    .sort((a, b) => a.start - b.start);
  const rest = movable.filter((b) => b.id !== moved.id);
  const order = before ? [moved, ...rest] : [...rest, moved];
  const fixed = schedule.filter((b) => holds(b, now) && b.end > now && !order.includes(b));
  const placed = new Map<string, Block>();
  let cursor = Math.max(lo, Math.ceil(now / MIN_MS) * MIN_MS);
  for (const b of order) {
    const len = b.end - b.start;
    let start = cursor;
    for (;;) {
      const clash = fixed.find((f) => f.start < start + len && start < f.end);
      if (!clash) break;
      start = clash.end;
    }
    placed.set(b.id, { ...b, start, end: start + len });
    cursor = start + len + REORDER_GAP_MS;
  }
  const after = placed.get(moved.id)!;
  // It did not get past what holds the time: say so, rather than change nothing.
  const moves = before ? after.start < moved.start : after.start > moved.start;
  if (!moves) {
    const past = before ? blockers[blockers.length - 1]! : blockers[0]!;
    throw new EditRefused(`Can't move it past ${holdLabel(past)}.`);
  }
  return schedule.map((b) => placed.get(b.id) ?? b);
}

function shiftBlock(block: Schedule[number], newStart: number): Schedule[number] {
  const duration = block.end - block.start;
  return { ...block, start: newStart, end: newStart + duration, locked: true };
}

/**
 * Apply one edit. Throws EditRefused when the edit can't change the plan
 * (a reorder past a busy time with no free time on the other side).
 * `now` only matters for that reorder: blocks under way stay put.
 */
export function applyEdit(schedule: Schedule, edit: Edit, now: number = Date.now()): Schedule {
  switch (edit.kind) {
    case 'move_block': {
      const target = schedule.find((b) => b.id === edit.blockId);
      // An unparseable time ("tomorrow") arrives as NaN: moving the block
      // there pinned it at no time at all, and its minutes vanished.
      if (!target || !Number.isFinite(edit.newStart)) return schedule;
      const moved = shiftBlock(target, edit.newStart);
      return schedule.map((b) => (b.id === edit.blockId ? moved : b));
    }
    case 'swap_blocks': {
      const a = schedule.find((b) => b.id === edit.aId);
      const b = schedule.find((bb) => bb.id === edit.bId);
      if (!a || !b) return schedule;
      const aLen = a.end - a.start;
      const bLen = b.end - b.start;
      const newA = { ...a, start: b.start, end: b.start + aLen, locked: true };
      const newB = { ...b, start: a.start, end: a.start + bLen, locked: true };
      return schedule.map((blk) => {
        if (blk.id === a.id) return newA;
        if (blk.id === b.id) return newB;
        return blk;
      });
    }
    case 'reorder_block': {
      // Only the order changes: the block is given its new neighbour's start
      // (or a moment after it), and the packing pass lays the day
      // out again in that order. Its length is kept, and it is not pinned.
      const moved = schedule.find((b) => b.id === edit.blockId);
      const anchor = schedule.find((b) => b.id === (edit.beforeId ?? edit.afterId));
      if (!moved || !anchor || moved.id === anchor.id || moved.locked) return schedule;
      // Past a busy time, a routine or a pin: into the free time on its far side, or a reason why not.
      const across = reorderAcross(schedule, moved, anchor, !!edit.beforeId, now);
      if (across) return across;
      // Before: it takes the neighbour's start and the neighbour steps a moment
      // later, so neither leaves the working window (the first block of a day
      // starts exactly when the window opens).
      const start = edit.beforeId ? anchor.start : anchor.start + 1;
      return schedule.map((b) => {
        if (b.id === moved.id) return { ...b, start, end: start + (moved.end - moved.start) };
        if (edit.beforeId && b.id === anchor.id) return { ...b, start: b.start + 1, end: b.end + 1 };
        return b;
      });
    }
    case 'delete_block': {
      return schedule.filter((b) => b.id !== edit.blockId);
    }
    case 'pin_block': {
      return schedule.map((b) => (b.id === edit.blockId ? { ...b, locked: true } : b));
    }
    case 'unpin_block': {
      return schedule.map((b) => (b.id === edit.blockId ? { ...b, locked: false } : b));
    }
  }
}
