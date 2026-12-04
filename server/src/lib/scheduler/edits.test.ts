import { describe, it, expect } from 'vitest';
import { applyEdit } from './edits.js';
import type { Schedule } from './types.js';

const NOW = Date.UTC(2026, 4, 18, 9, 0, 0);
const MS_PER_HOUR = 60 * 60_000;

function sched(): Schedule {
  return [
    { id: 'a', start: NOW, end: NOW + MS_PER_HOUR, type: 'work', taskId: 'ta', locked: false, note: null },
    { id: 'b', start: NOW + MS_PER_HOUR, end: NOW + 2 * MS_PER_HOUR, type: 'work', taskId: 'tb', locked: false, note: null },
  ];
}

describe('applyEdit', () => {
  it('move_block preserves duration and sets locked=true', () => {
    const s = applyEdit(sched(), { kind: 'move_block', blockId: 'a', newStart: NOW + 5 * MS_PER_HOUR });
    const a = s.find((b) => b.id === 'a')!;
    expect(a.start).toBe(NOW + 5 * MS_PER_HOUR);
    expect(a.end - a.start).toBe(MS_PER_HOUR);
    expect(a.locked).toBe(true);
  });

  it('swap_blocks swaps start times and locks both', () => {
    const s = applyEdit(sched(), { kind: 'swap_blocks', aId: 'a', bId: 'b' });
    const a = s.find((x) => x.id === 'a')!;
    const b = s.find((x) => x.id === 'b')!;
    expect(a.start).toBe(NOW + MS_PER_HOUR);
    expect(b.start).toBe(NOW);
    expect(a.locked).toBe(true);
    expect(b.locked).toBe(true);
  });

  it('delete_block removes the block', () => {
    const s = applyEdit(sched(), { kind: 'delete_block', blockId: 'a' });
    expect(s.find((b) => b.id === 'a')).toBeUndefined();
    expect(s).toHaveLength(1);
  });

  it('pin_block / unpin_block toggles locked', () => {
    const s1 = applyEdit(sched(), { kind: 'pin_block', blockId: 'a' });
    expect(s1.find((b) => b.id === 'a')!.locked).toBe(true);
    const s2 = applyEdit(s1, { kind: 'unpin_block', blockId: 'a' });
    expect(s2.find((b) => b.id === 'a')!.locked).toBe(false);
  });

  it('is pure — does not mutate the input', () => {
    const s = sched();
    const before = JSON.stringify(s);
    applyEdit(s, { kind: 'move_block', blockId: 'a', newStart: NOW + 5 * MS_PER_HOUR });
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('reorder_block past a busy time (W3.4)', () => {
  const MIN = 60_000;
  const H = MS_PER_HOUR;
  const T0 = NOW + 12 * H; // well ahead of the real clock in the test: nothing is under way
  const blk = (id: string, start: number, min: number, over: Partial<Schedule[number]> = {}): Schedule[number] => ({
    id, start, end: start + min * MIN, type: 'work', taskId: `t-${id}`, locked: false, note: null, ...over,
  });
  const meeting = blk('m', T0 + H, 60, { type: 'fixed', taskId: null, locked: true, note: 'Calendar: Team meeting' });

  it('Earlier moves the block after a meeting into the free time before it', () => {
    const s = [blk('x', T0 + 30 * MIN, 30), meeting, blk('cfo', T0 + 2 * H, 30)];
    const out = applyEdit(s, { kind: 'reorder_block', blockId: 'cfo', beforeId: 'x' }, T0);
    const cfo = out.find((b) => b.id === 'cfo')!;
    const x = out.find((b) => b.id === 'x')!;
    expect(cfo.start).toBe(T0 + 30 * MIN);
    expect(cfo.end).toBe(T0 + H);
    expect(cfo.locked).toBe(false);
    // The block it went in front of goes after the meeting; nothing sits on the meeting.
    expect(x.start).toBe(T0 + 2 * H);
    for (const b of out) if (b.id !== 'm') expect(b.start < meeting.end && meeting.start < b.end).toBe(false);
  });

  it('with no free time before the meeting it says why, in words', () => {
    // 50 minutes do not fit in the 30 before the meeting.
    const s = [blk('x', T0 + 30 * MIN, 30), meeting, blk('cfo', T0 + 2 * H, 50)];
    expect(() => applyEdit(s, { kind: 'reorder_block', blockId: 'cfo', beforeId: 'x' }, T0)).toThrow("Can't move it past Team meeting.");
    try {
      applyEdit(s, { kind: 'reorder_block', blockId: 'cfo', beforeId: 'x' }, T0);
    } catch (e) {
      expect((e as { code?: string }).code).toBe('EDIT_REFUSED');
    }
  });

  it('Later moves a block before a meeting to after it', () => {
    const s = [blk('cfo', T0 + 30 * MIN, 30), meeting, blk('y', T0 + 2 * H, 30)];
    const out = applyEdit(s, { kind: 'reorder_block', blockId: 'cfo', afterId: 'y' }, T0);
    // They swap places: the block after the meeting takes the free time before it.
    expect(out.find((b) => b.id === 'y')!.start).toBe(T0 + 30 * MIN);
    expect(out.find((b) => b.id === 'cfo')!.start).toBe(T0 + 2 * H);
  });

  it('with nothing fixed in between it reorders as before', () => {
    const s = [blk('x', T0, 30), blk('cfo', T0 + H, 30)];
    const out = applyEdit(s, { kind: 'reorder_block', blockId: 'cfo', beforeId: 'x' }, T0);
    expect(out.find((b) => b.id === 'cfo')!.start).toBe(T0);
  });
});
