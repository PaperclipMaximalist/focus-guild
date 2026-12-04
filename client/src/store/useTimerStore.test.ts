/**
 * The timer's session survives a minimise; its screen is separate state.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

// The test environment may not provide localStorage; the store persists the session there.
if (typeof globalThis.localStorage === 'undefined' || typeof globalThis.localStorage.getItem !== 'function') {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
  });
}

vi.mock('../native/notify', () => ({
  scheduleTimerEnd: vi.fn(() => Promise.resolve()),
  cancelTimerEnd: vi.fn(() => Promise.resolve()),
}));

vi.mock('../lib/planEvents', () => ({ planInputsChanged: vi.fn() }));

import { focusedMs, unloggedMinutes, useTimerStore, type ActiveSession } from './useTimerStore';
import { cancelTimerEnd, scheduleTimerEnd } from '../native/notify';
import { planInputsChanged } from '../lib/planEvents';

const s = () => useTimerStore.getState();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
  s().stop();
  vi.mocked(scheduleTimerEnd).mockClear();
  vi.mocked(cancelTimerEnd).mockClear();
  vi.mocked(planInputsChanged).mockClear();
});

describe('useTimerStore screen state', () => {
  it('start opens the screen', () => {
    s().start({ questId: 'q', questTitle: 'Quest', durationMin: 25 });
    expect(s().active?.questId).toBe('q');
    expect(s().open).toBe(true);
  });

  it('hide keeps the session and show reopens it', () => {
    s().start({ questId: 'q', questTitle: 'Quest', durationMin: 25 });
    s().hide();
    expect(s().open).toBe(false);
    expect(s().active).not.toBeNull();
    s().show();
    expect(s().open).toBe(true);
  });

  it('stop clears the session and closes the screen', () => {
    s().start({ questId: 'q', questTitle: 'Quest', durationMin: 25 });
    s().stop();
    expect(s().active).toBeNull();
    expect(s().open).toBe(false);
  });
});

describe('remainingMs', () => {
  it('counts down and goes negative past the end', () => {
    s().start({ questId: 'q', questTitle: 'Quest', durationMin: 10 });
    vi.advanceTimersByTime(4 * 60_000);
    expect(s().remainingMs()).toBe(6 * 60_000);
    vi.advanceTimersByTime(8 * 60_000);
    expect(s().remainingMs()).toBe(-2 * 60_000);
  });

  it('ignores time spent paused', () => {
    s().start({ questId: 'q', questTitle: 'Quest', durationMin: 10 });
    vi.advanceTimersByTime(3 * 60_000);
    s().pause();
    vi.advanceTimersByTime(30 * 60_000);
    expect(s().remainingMs()).toBe(7 * 60_000); // frozen while paused
    s().resume();
    expect(s().remainingMs()).toBe(7 * 60_000);
    vi.advanceTimersByTime(60_000);
    expect(s().remainingMs()).toBe(6 * 60_000);
  });
});

const T0 = new Date('2026-01-01T10:00:00Z').getTime();

describe('time\'s-up notification', () => {
  it('start schedules for now + duration', () => {
    s().start({ questId: 'q', questTitle: 'Write', durationMin: 25 });
    expect(scheduleTimerEnd).toHaveBeenCalledTimes(1);
    expect(scheduleTimerEnd).toHaveBeenCalledWith({
      questTitle: 'Write',
      durationMin: 25,
      endsAt: new Date(T0 + 25 * 60_000),
      askPermission: true,
    });
  });

  it('pause cancels', () => {
    s().start({ questId: 'q', questTitle: 'Write', durationMin: 25 });
    vi.mocked(cancelTimerEnd).mockClear();
    s().pause();
    expect(cancelTimerEnd).toHaveBeenCalledTimes(1);
  });

  it('resume reschedules with the time that was left', () => {
    s().start({ questId: 'q', questTitle: 'Write', durationMin: 25 });
    vi.advanceTimersByTime(10 * 60_000);
    s().pause();
    vi.advanceTimersByTime(60 * 60_000);
    vi.mocked(scheduleTimerEnd).mockClear();
    s().resume();
    expect(scheduleTimerEnd).toHaveBeenCalledTimes(1);
    expect(vi.mocked(scheduleTimerEnd).mock.calls[0][0].endsAt).toEqual(new Date(Date.now() + 15 * 60_000));
  });

  it('stop cancels', () => {
    s().start({ questId: 'q', questTitle: 'Write', durationMin: 25 });
    vi.mocked(cancelTimerEnd).mockClear();
    s().stop();
    expect(cancelTimerEnd).toHaveBeenCalledTimes(1);
  });

  const base = { questId: 'q', questTitle: 'Write', durationMin: 25, pausedAt: null, pausedTotalMs: 0 };

  /** Loads a fresh copy of the store with `session` already in storage, as at app launch. */
  async function launchWith(session: object) {
    localStorage.setItem('focusGuild.activeSession', JSON.stringify(session));
    vi.resetModules();
    const notify = await import('../native/notify');
    await import('./useTimerStore');
    return notify;
  }

  it('a restored running session reschedules for its end, without asking permission', async () => {
    const notify = await launchWith({ ...base, startedAt: T0 - 5 * 60_000 });
    expect(notify.scheduleTimerEnd).toHaveBeenCalledTimes(1);
    expect(notify.scheduleTimerEnd).toHaveBeenCalledWith({
      questTitle: 'Write',
      durationMin: 25,
      endsAt: new Date(T0 + 20 * 60_000),
      askPermission: false,
    });
  });

  it('a restored session that already ended schedules nothing', async () => {
    const notify = await launchWith({ ...base, startedAt: T0 - 30 * 60_000 });
    expect(notify.scheduleTimerEnd).not.toHaveBeenCalled();
  });

  it('a restored paused session schedules nothing', async () => {
    const notify = await launchWith({ ...base, startedAt: T0 - 5 * 60_000, pausedAt: T0 - 60_000 });
    expect(notify.scheduleTimerEnd).not.toHaveBeenCalled();
  });
});

const MIN = 60_000;
const session = (over: Partial<ActiveSession> = {}): ActiveSession => ({
  questId: 'q', questTitle: 'Groceries', durationMin: 30, startedAt: T0, pausedAt: null, pausedTotalMs: 0, ...over,
});

describe('unloggedMinutes (pure)', () => {
  it('rounds the first log to the nearest minute, without pauses', () => {
    expect(unloggedMinutes(session(), T0 + 31 * MIN + 20_000)).toBe(31);
    expect(unloggedMinutes(session(), T0 + 30 * MIN + 40_000)).toBe(31);
    expect(unloggedMinutes(session({ pausedTotalMs: 5 * MIN }), T0 + 31 * MIN)).toBe(26);
    expect(unloggedMinutes(session({ pausedAt: T0 + 10 * MIN }), T0 + 31 * MIN)).toBe(10);
  });

  it('is 0 once the minutes are logged, and a quick retry never logs them again', () => {
    expect(unloggedMinutes(session({ loggedMinutes: 31 }), T0 + 31 * MIN + 20_000)).toBe(0);
    // Rounded up at 30:40, retried at 31:10: still nothing new.
    expect(unloggedMinutes(session({ loggedMinutes: 31 }), T0 + 31 * MIN + 10_000)).toBe(0);
  });

  it('counts only whole new minutes after a log', () => {
    expect(unloggedMinutes(session({ loggedMinutes: 31 }), T0 + 40 * MIN + 59_000)).toBe(9);
  });

  it('never logs more than 600 minutes for one session', () => {
    expect(unloggedMinutes(session(), T0 + 900 * MIN)).toBe(600);
    expect(unloggedMinutes(session({ loggedMinutes: 600 }), T0 + 900 * MIN)).toBe(0);
  });

  it('a session saved before loggedMinutes existed counts as nothing logged', () => {
    expect(focusedMs(session(), T0 + 2 * MIN)).toBe(2 * MIN);
    expect(unloggedMinutes(session({ loggedMinutes: undefined }), T0 + 2 * MIN)).toBe(2);
  });
});

describe('logFocus: a session’s minutes are logged exactly once', () => {
  it('Complete, completion fails, Complete again: one log of 31 minutes', async () => {
    const send = vi.fn(() => Promise.resolve({}));
    s().start({ questId: 'q', questTitle: 'Groceries', durationMin: 30 });
    vi.advanceTimersByTime(31 * MIN);
    expect(await s().logFocus(send)).toBe(31);
    // The completion failed; the member presses Complete again a few seconds later.
    vi.advanceTimersByTime(5_000);
    expect(await s().logFocus(send)).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('q', 31);
    expect(s().active?.loggedMinutes).toBe(31);
    expect(JSON.parse(localStorage.getItem('focusGuild.activeSession')!).loggedMinutes).toBe(31);
  });

  it('two presses at once send one request', async () => {
    let finish: (v: unknown) => void = () => {};
    const send = vi.fn(() => new Promise((r) => { finish = r; }));
    s().start({ questId: 'q', questTitle: 'Groceries', durationMin: 30 });
    vi.advanceTimersByTime(12 * MIN);
    const a = s().logFocus(send);
    const b = s().logFocus(send);
    finish({});
    expect(await a).toBe(12);
    expect(await b).toBe(12);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('a failed log rejects, keeps the session and remembers nothing, so a retry sends the minutes', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({});
    s().start({ questId: 'q', questTitle: 'Groceries', durationMin: 30 });
    vi.advanceTimersByTime(20 * MIN);
    await expect(s().logFocus(send)).rejects.toThrow('offline');
    expect(s().active).not.toBeNull();
    expect(s().active?.loggedMinutes).toBe(0);
    expect(planInputsChanged).not.toHaveBeenCalled();
    expect(await s().logFocus(send)).toBe(20);
    expect(send).toHaveBeenLastCalledWith('q', 20);
  });

  it('tells the plan that time was logged, only when something was', async () => {
    const send = vi.fn(() => Promise.resolve({}));
    s().start({ questId: 'q', questTitle: 'Groceries', durationMin: 30 });
    vi.advanceTimersByTime(20_000);
    expect(await s().logFocus(send)).toBe(0); // under a minute: nothing to log
    expect(send).not.toHaveBeenCalled();
    expect(planInputsChanged).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10 * MIN);
    await s().logFocus(send);
    expect(planInputsChanged).toHaveBeenCalledWith('time-logged');
  });
});

describe('pauses, discard and undo', () => {
  it('counts pauses', () => {
    s().start({ questId: 'q', questTitle: 'Quest', durationMin: 25 });
    s().pause(); s().resume(); s().pause();
    expect(s().active?.pauseCount).toBe(2);
  });

  it('discard ends the session and restore puts it back with its time', () => {
    s().start({ questId: 'q', questTitle: 'Quest', durationMin: 25 });
    vi.advanceTimersByTime(7 * MIN);
    const gone = s().discard();
    expect(s().active).toBeNull();
    expect(localStorage.getItem('focusGuild.activeSession')).toBeNull();
    s().restore(gone!);
    expect(s().active).toEqual(gone);
    expect(s().open).toBe(true);
    expect(unloggedMinutes(s().active!, Date.now())).toBe(7);
  });

  it('restore does nothing while another session runs', () => {
    s().start({ questId: 'a', questTitle: 'A', durationMin: 25 });
    const gone = s().discard()!;
    s().start({ questId: 'b', questTitle: 'B', durationMin: 25 });
    s().restore(gone);
    expect(s().active?.questId).toBe('b');
  });
});
