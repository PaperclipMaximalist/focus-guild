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

  it('says it did not fit today only when today has less time left than the quest (W5.2: availableMin, not openMin)', () => {
    // The walk at 15:37: 144 minutes left today, the plan full (openMin 0), a 15-minute High call put on tomorrow.
    const walk = placedNotice({ planned: tomorrow, title: 'call client back re invoice', priorityTier: 'HIGH', minutes: 15, today: { availableMin: 144 }, now: NOW });
    expect(walk.sub).not.toContain('did not fit');
    expect(walk.sub).toBe('Today’s time is taken by work due sooner: call client back re invoice');
    expect(placedNotice({ planned: tomorrow, title: 'fix Acme invoice', priorityTier: 'HIGH', minutes: 20, today: { availableMin: 10 }, now: NOW })).toEqual({
      title: 'Planned tomorrow 9:00 AM',
      sub: 'High priority, but it did not fit today: fix Acme invoice',
    });
    expect(placedNotice({ planned: null, title: 'fix Acme invoice', priorityTier: 'HIGH', minutes: 20, today: { availableMin: 0 }, now: NOW }).sub).toBe(
      'High priority, but it did not fit today: fix Acme invoice',
    );
  });

  it('does not claim that when today still has time: it says today’s time is taken by work due sooner (W5.2)', () => {
    // The walk: 2.5 hours of today unused while "did not fit today" showed.
    expect(placedNotice({ planned: tomorrow, title: 'fix Acme invoice', priorityTier: 'HIGH', minutes: 20, today: { availableMin: 150 }, now: NOW })).toEqual({
      title: 'Planned tomorrow 9:00 AM',
      sub: 'Today’s time is taken by work due sooner: fix Acme invoice',
    });
    // Exactly enough time left today is not "did not fit".
    expect(placedNotice({ planned: tomorrow, title: 'call client back', priorityTier: 'HIGH', minutes: 15, today: { availableMin: 15 }, now: NOW }).sub).toBe(
      'Today’s time is taken by work due sooner: call client back',
    );
    // A quest that is not High says only where it went.
    expect(placedNotice({ planned: tomorrow, title: 'reply to Mark', minutes: 20, today: { availableMin: 150 }, now: NOW }).sub).toBe('reply to Mark');
    // Landed today: nothing to explain, whatever today's figures say.
    expect(placedNotice({ planned: new Date(2026, 11, 4, 16, 0), title: 'fix Acme invoice', priorityTier: 'HIGH', minutes: 20, today: { availableMin: 0 }, now: NOW }).sub).toBe('fix Acme invoice');
    // Nothing known about today: no claim either.
    expect(placedNotice({ planned: tomorrow, title: 'fix Acme invoice', priorityTier: 'HIGH', now: NOW }).sub).toBe('fix Acme invoice');
  });

  it('never blames the energy check: it does not shorten today (round 5B, director)', () => {
    // A summary that still says limit 'energy' (an older server) changes nothing in the notice.
    const energy = { availableMin: 90, limit: 'energy' } as { availableMin: number };
    const plain = placedNotice({ planned: tomorrow, title: 'book flights', minutes: 30, today: energy, now: NOW });
    expect(plain.sub).toBe('book flights');
    expect(plain.sub).not.toMatch(/energy/i);
    // A High quest gets the reason that is true: today had 90 minutes, so the time went to work due sooner.
    expect(placedNotice({ planned: tomorrow, title: 'fix invoice', priorityTier: 'HIGH', minutes: 30, today: energy, now: NOW }).sub).toBe(
      'Today’s time is taken by work due sooner: fix invoice',
    );
    // Or that it did not fit, when today really had less time than it needs.
    expect(placedNotice({ planned: tomorrow, title: 'fix invoice', priorityTier: 'HIGH', minutes: 120, today: energy, now: NOW }).sub).toBe(
      'High priority, but it did not fit today: fix invoice',
    );
    // Landed today: nothing to explain.
    expect(placedNotice({ planned: new Date(2026, 11, 4, 14, 0), title: 'fix invoice', priorityTier: 'HIGH', today: { availableMin: 0 }, now: NOW }).sub).toBe('fix invoice');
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
