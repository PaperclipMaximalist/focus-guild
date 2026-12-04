import { describe, expect, it } from 'vitest';
import { quickAddNotice } from './quickAddNotice';

const NOW = new Date(2026, 11, 3, 15, 0).getTime();

describe('the notice after adding from the one-line box', () => {
  it('says when the deadline is already past, and where the quest is', () => {
    const created = { status: 'ACTIVE' as const, deadline: new Date(2026, 11, 2, 23, 59).toISOString() };
    expect(quickAddNotice({ kind: 'todo', created, planned: null, now: NOW })).toBe('Already past its deadline: it is under Late');
  });

  it('a quest with a deadline ahead says where it was planned', () => {
    const created = { status: 'ACTIVE' as const, deadline: new Date(2026, 11, 4, 17, 0).toISOString() };
    expect(quickAddNotice({ kind: 'todo', created, planned: new Date(2026, 11, 3, 16, 0), now: NOW })).toBe('Added, planned for today 16:00');
  });

  it('a routine goes under Routines', () => {
    expect(quickAddNotice({ kind: 'routine', created: { status: 'ACTIVE', deadline: null }, planned: null, now: NOW })).toBe('Added to Routines');
  });
});
