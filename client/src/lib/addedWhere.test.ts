import { describe, expect, it } from 'vitest';
import { placedNotice } from './addedWhere';

// Friday 4 December 2026, 1:00 PM.
const NOW = new Date(2026, 11, 4, 13, 0);

describe('the notice after adding a to-do says where it went (W3.3)', () => {
  it('today, with the time', () => {
    expect(placedNotice({ planned: new Date(2026, 11, 4, 15, 35), title: 'email Dana', now: NOW })).toEqual({ title: 'Planned today 3:35 PM', sub: 'email Dana' });
  });

  it('tomorrow, or a later day marked not today', () => {
    expect(placedNotice({ planned: new Date(2026, 11, 5, 9, 0), title: 'report', now: NOW }).title).toBe('Planned tomorrow 9:00 AM');
    expect(placedNotice({ planned: new Date(2026, 11, 7, 9, 0), title: 'report', now: NOW }).title).toBe('Planned Mon 9:00 AM (not today)');
    expect(placedNotice({ planned: new Date(2026, 11, 14, 9, 0), title: 'report', now: NOW }).title).toBe('Planned Mon 14 Dec 9:00 AM (not today)');
  });

  it('not in the plan yet', () => {
    expect(placedNotice({ planned: null, title: 'report', now: NOW })).toEqual({ title: 'Added. Not planned yet', sub: 'report' });
  });

  it('a High quest that did not land today says so plainly', () => {
    expect(placedNotice({ planned: new Date(2026, 11, 5, 9, 0), title: 'fix Acme invoice', priorityTier: 'HIGH', now: NOW })).toEqual({
      title: 'Planned tomorrow 9:00 AM',
      sub: 'High priority, but it did not fit today: fix Acme invoice',
    });
    expect(placedNotice({ planned: null, title: 'fix Acme invoice', priorityTier: 'HIGH', now: NOW }).sub).toBe('High priority, but it did not fit today: fix Acme invoice');
    // Landed today: nothing to warn about.
    expect(placedNotice({ planned: new Date(2026, 11, 4, 14, 0), title: 'fix Acme invoice', priorityTier: 'HIGH', now: NOW }).sub).toBe('fix Acme invoice');
  });
});
