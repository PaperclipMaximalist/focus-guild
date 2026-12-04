import { describe, expect, it } from 'vitest';
import { DEFAULT_END_HOUR, endHourFrom, pastEndOfDay, reflectedToday } from './reflection';

const at = (h: number, m = 0) => new Date(2026, 11, 3, h, m);

describe('when the reflection shows', () => {
  it('uses the member’s own working-hours end, not a fixed 18:00', () => {
    expect(endHourFrom({ defaults: { workingHours: { endHour: 18 } }, overrides: { workingHours: { endHour: 23.5 } } })).toBe(23.5);
    expect(pastEndOfDay(at(19), 23.5)).toBe(false);
    expect(pastEndOfDay(at(23, 29), 23.5)).toBe(false);
    expect(pastEndOfDay(at(23, 30), 23.5)).toBe(true);
  });
  it('falls back to the defaults, then to 18', () => {
    expect(endHourFrom({ defaults: { workingHours: { endHour: 17 } }, overrides: {} })).toBe(17);
    expect(endHourFrom({ defaults: { workingHours: { endHour: 17 } }, overrides: { workingHours: { startHour: 7 } as never } })).toBe(17);
    expect(endHourFrom(null)).toBe(DEFAULT_END_HOUR);
    expect(pastEndOfDay(at(18), DEFAULT_END_HOUR)).toBe(true);
    expect(pastEndOfDay(at(17, 59), DEFAULT_END_HOUR)).toBe(false);
  });
});

describe('already reflected today comes from the journal', () => {
  const now = at(20);
  it('a rated note from today counts', () => {
    expect(reflectedToday([{ kind: 'note', rating: 4, at: at(19, 10).toISOString() }], now)).toBe(true);
  });
  it('an unrated note, an hours entry or yesterday’s reflection does not', () => {
    expect(reflectedToday([{ kind: 'note', rating: null, at: at(19).toISOString() }], now)).toBe(false);
    expect(reflectedToday([{ kind: 'hours', rating: 3, at: at(19).toISOString() }], now)).toBe(false);
    expect(reflectedToday([{ kind: 'note', rating: 3, at: new Date(2026, 11, 2, 22).toISOString() }], now)).toBe(false);
    expect(reflectedToday([], now)).toBe(false);
  });
});
