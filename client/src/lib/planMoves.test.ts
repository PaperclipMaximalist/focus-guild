import { describe, expect, it } from 'vitest';
import type { SwapOption } from './api';
import { dropEdit, dropTargetAt, dropText, pickAtRandom, shiftsFor, swapText, type BoardRow } from './planMoves';

/** Rows 60 px tall with a hairline between: work unless the id says otherwise; "!" marks one already begun. */
const board = (...ids: string[]): BoardRow[] =>
  ids.map((raw, i) => ({
    id: raw.replace('!', ''),
    top: i * 61,
    bottom: i * 61 + 60,
    work: !raw.startsWith('break'),
    begun: raw.includes('!'),
  }));
const mid = (i: number) => i * 61 + 30;

describe('dropTargetAt', () => {
  const rows = board('now!', 'a', 'b', 'break', 'c', 'd');

  it('goes after the row it passed on the way down, before the one it passed on the way up', () => {
    expect(dropTargetAt(rows, 'a', mid(2) + 5)).toEqual({ at: 3, beside: 'b', side: 'after' });
    expect(dropTargetAt(rows, 'd', mid(4) - 5)).toEqual({ at: 4, beside: 'c', side: 'before' });
    expect(dropTargetAt(rows, 'a', 9999)).toEqual({ at: 6, beside: 'd', side: 'after' });
  });

  it('is nowhere new over its own place, or past a break alone', () => {
    expect(dropTargetAt(rows, 'a', mid(1))).toBeNull();
    expect(dropTargetAt(rows, 'a', mid(2) - 5)).toBeNull();
    expect(dropTargetAt(rows, 'b', mid(3) + 5)).toBeNull();
  });

  it('never goes before what is on now or has passed', () => {
    expect(dropTargetAt(rows, 'b', -500)).toEqual({ at: 1, beside: 'a', side: 'before' });
    expect(dropTargetAt(rows, 'a', -500)).toBeNull();
  });

  it('goes before the quest below when there is a break right above', () => {
    expect(dropTargetAt(rows, 'a', mid(3) + 5)).toEqual({ at: 4, beside: 'c', side: 'before' });
  });

  it('is null for a row that is not there', () => {
    expect(dropTargetAt(rows, 'x', 10)).toBeNull();
  });
});

describe('shiftsFor', () => {
  const rows = board('a', 'b', 'c', 'd');
  it('slides the passed rows over by the height of the block, and its place to where they were', () => {
    expect(shiftsFor(rows, 'a', 3)).toEqual({ b: -61, c: -61, a: 122 });
    expect(shiftsFor(rows, 'd', 1)).toEqual({ b: 61, c: 61, d: -122 });
  });
  it('moves nothing while it is over its own place', () => {
    expect(shiftsFor(rows, 'b', null)).toEqual({});
    expect(shiftsFor(rows, 'b', 1)).toEqual({});
    expect(shiftsFor(rows, 'b', 2)).toEqual({});
  });
});

describe('dropEdit', () => {
  it('asks for the drop to be held', () => {
    expect(dropEdit('x', { beside: 'y', side: 'after' })).toEqual({ kind: 'reorder_block', blockId: 'x', hold: true, afterId: 'y' });
    expect(dropEdit('x', { beside: 'y', side: 'before' })).toEqual({ kind: 'reorder_block', blockId: 'x', hold: true, beforeId: 'y' });
  });
});

describe('pickAtRandom', () => {
  const opt = (questId: string, why: string | null = null): SwapOption => ({
    questId, title: questId, parentTitle: null, category: null, deadline: null, minutes: 30, plannedAt: null, why,
  });
  const all = [opt('a'), opt('b', 'Due before this time'), opt('c')];
  it('picks only what can go there, and any of it', () => {
    expect(pickAtRandom(all, null, () => 0)?.questId).toBe('a');
    expect(pickAtRandom(all, null, () => 0.999)?.questId).toBe('c');
    expect(pickAtRandom([opt('b', 'no')], null)).toBeNull();
  });
  it('does not show the same one twice running, unless it is the only one', () => {
    expect(pickAtRandom(all, 'a', () => 0)?.questId).toBe('c');
    expect(pickAtRandom([opt('a')], 'a', () => 0)?.questId).toBe('a');
  });
});

describe('what the Plan says', () => {
  const now = new Date(2026, 11, 23, 10, 0);
  const at = (h: number, m = 0, day = 23) => new Date(2026, 11, day, h, m).toISOString();
  const nameOf = (id: string) => `quest ${id}`;
  const o = { blockId: 'b', start: at(14, 5), pinned: false, asked: true };

  it('after a drop', () => {
    expect(dropText('Chemistry', at(11), o, nameOf, now).title).toMatch(/^Chemistry moved to 2:05/);
    expect(dropText('Chemistry', at(11), o, nameOf, now).sub).toBeUndefined();
    expect(dropText('Chemistry', at(11), { ...o, pinned: true }, nameOf, now).sub).toBe('Pinned there, so a re-plan leaves it.');
    expect(dropText('Chemistry', at(11), { ...o, pinned: true, asked: false }, nameOf, now).sub).toMatch(/changed places/);
  });
  it('names the pinned quest that made way', () => {
    expect(dropText('Chemistry', at(11), { ...o, pinned: true, pushed: { questId: 'q', start: at(14, 40) } }, nameOf, now).sub).toMatch(/quest q, pinned too, makes way and starts at 2:40/);
  });
  it('after a drop that could not be held: never that it moved', () => {
    expect(dropText('Chemistry', at(14, 5), { ...o, asked: false }, nameOf, now).title).toMatch(/^Chemistry stays at 2:05/);
    expect(dropText('Chemistry', at(11), { ...o, asked: false }, nameOf, now).title).toMatch(/^Chemistry went to 2:05/);
  });
  it('after a swap, with where the other quest went, or how short it is now', () => {
    const s = { ...o, pinned: true, swappedOut: { questId: 'y', start: at(15, 35) } };
    expect(swapText('X', 'Y', s, [], now)).toMatchObject({ title: expect.stringMatching(/^X takes 2:05/), sub: expect.stringMatching(/^Y moves to 3:35/) });
    expect(swapText('X', 'Y', s, [{ taskId: 'y', shortfallMin: 25 }], now).sub).toMatch(/^Y is now 25.* short of its deadline\.$/);
    expect(swapText('X', 'Y', { ...s, swappedOut: { questId: 'y', start: null } }, [], now).sub).toBe('Y has no time on the plan yet.');
  });
});
