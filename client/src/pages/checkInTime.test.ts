import { describe, expect, it } from 'vitest';
import { checkInMinutes, CHECKIN_MAX_MIN } from './checkInTime';

describe('checkInMinutes: the check shows the same time as the Route’s slider (SV7, SD4, WD3, NV4)', () => {
  it('shows the plan’s time available before the member moves it', () => {
    expect(checkInMinutes(null, { minutes: 127 }, { availableMinutes: 480 })).toBe(120);
  });

  it('falls back to today’s earlier check, then eight hours', () => {
    expect(checkInMinutes(null, null, { availableMinutes: 360 })).toBe(360);
    expect(checkInMinutes(null, null, null)).toBe(480);
  });

  it('the member’s own pick wins, kept to 15-minute steps within range', () => {
    expect(checkInMinutes(95, { minutes: 240 }, null)).toBe(90);
    expect(checkInMinutes(5000, null, null)).toBe(CHECKIN_MAX_MIN);
    expect(checkInMinutes(0, { minutes: 240 }, null)).toBe(0);
  });
});
