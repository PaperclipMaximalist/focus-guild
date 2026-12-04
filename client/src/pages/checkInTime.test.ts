import { describe, expect, it } from 'vitest';
import { busyMinutesIn, busyOfWindowText, checkInMinutes, checkInWindow, CHECKIN_MAX_MIN } from './checkInTime';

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

// Local clock times, so the tests read the same in any time zone.
const at = (h: number, m = 0) => new Date(2026, 11, 4, h, m).getTime();
const iso = (ms: number) => new Date(ms).toISOString();
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

describe('checkInWindow: one place for the label and the saved value (W3.1, N3.2, X3.1)', () => {
  const night = at(1);
  const hours = { minutes: 540, until: iso(at(18)), from: iso(at(9)) };

  it('untouched at 1 AM: the working hours from their start, and nothing saved', () => {
    const w = checkInWindow(null, hours, null, night);
    expect(w.label).toBe(`9h, ${clock(at(9))} to ${clock(at(18))}`);
    expect(w.fromNow).toBe(false);
    expect(w.save).toBeNull();
    expect(w.startMs).toBe(at(9));
    expect(w.endMs).toBe(at(18));
  });

  it('untouched, from a server that does not send `from` yet: the start is the end less the minutes', () => {
    const w = checkInWindow(null, { minutes: 540, until: iso(at(18)) }, null, night);
    expect(w.label).toBe(`9h, ${clock(at(9))} to ${clock(at(18))}`);
    expect(w.save).toBeNull();
  });

  it('untouched during the day: from now until the end of the hours', () => {
    const now = at(13, 53);
    const w = checkInWindow(null, { minutes: 247, until: iso(at(18)), from: iso(now) }, null, now);
    expect(w.label).toBe(`4h 7m, from now until ${clock(at(18))}`);
    expect(w.fromNow).toBe(true);
  });

  it('moved at 1 AM: counted from the window start (9:00), and the minutes are saved', () => {
    const w = checkInWindow(180, hours, null, night);
    expect(w.label).toBe(`3h, ${clock(at(9))} to ${clock(at(12))}`);
    expect(w.save).toBe(180);
  });

  it('moved during the day (or with no window start known): from now', () => {
    const now = at(13, 18);
    expect(checkInWindow(180, { minutes: 200, until: iso(at(18)), from: iso(now) }, null, now).label).toBe(
      `3h, from now until ${clock(at(16, 18))}`,
    );
    expect(checkInWindow(180, null, null, now).label).toBe(`3h, from now until ${clock(at(16, 18))}`);
  });

  it('a window start read a while ago is now at the latest', () => {
    const w = checkInWindow(60, { minutes: 200, until: iso(at(18)), from: iso(at(10)) }, null, at(11));
    expect(w.fromNow).toBe(true);
    expect(w.endMs).toBe(at(12));
  });

  it('none', () => {
    expect(checkInWindow(0, hours, null, night).label).toBe('none');
  });
});

describe('busyMinutesIn: how much of the window is busy', () => {
  const today = (startMin: number, endMin: number) => ({ date: '2026-12-04', startMin, endMin });

  it('counts the busy time inside the window only, each minute once', () => {
    const entries = [today(10 * 60, 11 * 60), today(10 * 60 + 30, 12 * 60), today(17 * 60, 19 * 60), today(7 * 60, 8 * 60)];
    // 10:00 to 12:00 (overlapping entries) and 17:00 to 18:00 (cut at the window's end).
    expect(busyMinutesIn(entries, at(9), at(18))).toBe(180);
    expect(busyOfWindowText(180)).toBe('3h of it busy');
  });

  it('ignores other days and says nothing when none of it is busy', () => {
    expect(busyMinutesIn([{ date: '2026-12-05', startMin: 600, endMin: 660 }], at(9), at(18))).toBe(0);
    expect(busyMinutesIn([{ days: [5], startMin: 600, endMin: 660 }], at(9), at(18))).toBe(60); // 2026-12-04 is a Friday
    expect(busyOfWindowText(0)).toBeNull();
  });
});
