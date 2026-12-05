import { describe, expect, it } from 'vitest';
import { busyNotice, quickAddNotice } from './quickAddNotice';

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

describe('the notice after a busy time from the box', () => {
  it('a meeting already over today says so, and that nothing moved (W4.10)', () => {
    expect(busyNotice({ title: 'team meeting', startMin: 600, endMin: 660, dayLabel: 'today', over: true })).toEqual({
      title: 'Busy today 10:00 to 11:00 AM: already over, nothing moved',
      sub: 'team meeting',
    });
  });

  it('one still ahead says the plan goes round it', () => {
    expect(busyNotice({ title: 'team meeting', startMin: 840, endMin: 900, dayLabel: 'today' })).toEqual({ title: 'Busy 2:00 to 3:00 PM: team meeting', sub: 'Work is planned around it.' });
    expect(busyNotice({ title: 'standup', startMin: 540, endMin: 555, dayLabel: 'tomorrow' }).title).toBe('Busy tomorrow 9:00 to 9:15 AM: standup');
  });
});
