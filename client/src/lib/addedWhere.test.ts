import { describe, expect, it } from 'vitest';
import { dayAndTime, placedNotice } from './addedWhere';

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
});

describe('a High quest is warned about only when today really had no room (W4.1)', () => {
  const tomorrow = new Date(2026, 11, 5, 9, 0);

  it('says it did not fit today when today has fewer free minutes than the quest', () => {
    expect(placedNotice({ planned: tomorrow, title: 'fix Acme invoice', priorityTier: 'HIGH', minutes: 20, today: { openMin: 10, limit: null }, now: NOW })).toEqual({
      title: 'Planned tomorrow 9:00 AM',
      sub: 'High priority, but it did not fit today: fix Acme invoice',
    });
    expect(placedNotice({ planned: null, title: 'fix Acme invoice', priorityTier: 'HIGH', minutes: 20, today: { openMin: 0, limit: null }, now: NOW }).sub).toBe(
      'High priority, but it did not fit today: fix Acme invoice',
    );
  });

  it('does not claim that when today still has room: it says where it went', () => {
    // The walk: 2.5 hours of today unused while "did not fit today" showed.
    expect(placedNotice({ planned: tomorrow, title: 'fix Acme invoice', priorityTier: 'HIGH', minutes: 20, today: { openMin: 150, limit: null }, now: NOW })).toEqual({
      title: 'Planned tomorrow 9:00 AM',
      sub: 'fix Acme invoice',
    });
    // Nothing known about today: no claim either.
    expect(placedNotice({ planned: tomorrow, title: 'fix Acme invoice', priorityTier: 'HIGH', now: NOW }).sub).toBe('fix Acme invoice');
  });

  it('says when the energy check holds today short', () => {
    expect(placedNotice({ planned: tomorrow, title: 'book flights', minutes: 30, today: { openMin: 90, limit: 'energy' }, now: NOW }).sub).toBe(
      'Today is held to your energy check: book flights',
    );
    expect(placedNotice({ planned: tomorrow, title: 'fix invoice', priorityTier: 'HIGH', minutes: 30, today: { openMin: 90, limit: 'energy' }, now: NOW }).sub).toBe(
      'Today is held to your energy check: fix invoice',
    );
    // Landed today: nothing to explain.
    expect(placedNotice({ planned: new Date(2026, 11, 4, 14, 0), title: 'fix invoice', priorityTier: 'HIGH', today: { openMin: 0, limit: 'energy' }, now: NOW }).sub).toBe('fix invoice');
  });
});

describe('a quest that does not fit before its deadline says so, with a way to the Plan (S4.6)', () => {
  it('names the deadline and links to the Plan', () => {
    expect(
      placedNotice({ planned: null, title: 'Read Bio ch. 7', deadline: new Date(2026, 11, 5, 9, 0).toISOString(), doesNotFit: true, now: NOW }),
    ).toEqual({ title: "Added. It doesn't fit before tomorrow 9:00 AM: open the Plan", sub: 'Read Bio ch. 7', openPlan: true });
    expect(placedNotice({ planned: null, title: 'read', deadline: new Date(2026, 11, 4, 23, 0).toISOString(), doesNotFit: true, now: NOW }).title).toBe(
      "Added. It doesn't fit before 11:00 PM: open the Plan",
    );
  });

  it('says when part of it is planned', () => {
    const r = placedNotice({ planned: new Date(2026, 11, 4, 16, 0), title: 'essay', deadline: new Date(2026, 11, 6, 17, 0).toISOString(), doesNotFit: true, now: NOW });
    expect(r.title).toBe("Added. It doesn't fit before Sun 5:00 PM: open the Plan");
    expect(r.sub).toBe('Part of it is planned today 4:00 PM: essay');
  });
});

describe('dayAndTime', () => {
  it('reads like the rest of the app', () => {
    expect(dayAndTime(new Date(2026, 11, 4, 18, 0), NOW)).toBe('6:00 PM');
    expect(dayAndTime(new Date(2026, 11, 5, 9, 30), NOW)).toBe('tomorrow 9:30 AM');
    expect(dayAndTime(new Date(2026, 11, 8, 9, 0), NOW)).toBe('Tue 9:00 AM');
    expect(dayAndTime(new Date(2026, 11, 20, 9, 0), NOW)).toBe('Sun 20 Dec 9:00 AM');
  });
});
