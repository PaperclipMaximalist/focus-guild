/**
 * The website refetches on its own (PR4): back on the tab after a minute,
 * back online, or a new day. And a hidden or closing page sends the deletes
 * still waiting on Undo (PR7, QT6, SV2).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const flush = vi.hoisted(() => vi.fn());
vi.mock('../store/useQuestStore', () => ({ flushPendingDeletes: flush }));
vi.mock('../native/resume', () => ({ refreshAfterResume: vi.fn(), RESUME_EVENT: 'fg:resume' }));

import { localDayKey, shouldRefresh, startPageLifecycle, WEB_STALE_MS } from './webResume';

const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
const win = new EventTarget();

function setVisibility(v: DocumentVisibilityState) {
  doc.visibilityState = v;
  doc.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 3, 10, 0, 0));
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);
  doc.visibilityState = 'visible';
  flush.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('shouldRefresh', () => {
  it('after a minute away, or on a new day', () => {
    expect(shouldRefresh(0, WEB_STALE_MS - 1, 'd', 'd')).toBe(false);
    expect(shouldRefresh(0, WEB_STALE_MS, 'd', 'd')).toBe(true);
    expect(shouldRefresh(null, 5, 'd1', 'd2')).toBe(true);
    expect(shouldRefresh(null, 5, 'd', 'd')).toBe(false);
  });

  it('the day key changes at local midnight', () => {
    expect(localDayKey(new Date(2026, 11, 3, 23, 59))).not.toBe(localDayKey(new Date(2026, 11, 4, 0, 0)));
  });
});

describe('startPageLifecycle', () => {
  it('refetches on return after more than a minute, not after a glance away', () => {
    const onRefresh = vi.fn();
    const stop = startPageLifecycle({ refresh: true, onRefresh });

    setVisibility('hidden');
    vi.advanceTimersByTime(10_000);
    setVisibility('visible');
    expect(onRefresh).not.toHaveBeenCalled();

    setVisibility('hidden');
    vi.advanceTimersByTime(WEB_STALE_MS + 1000);
    setVisibility('visible');
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(onRefresh.mock.calls[0]![0]).toBeGreaterThanOrEqual(WEB_STALE_MS);
    stop();
  });

  it('refetches when the browser comes back online', () => {
    const onRefresh = vi.fn();
    const stop = startPageLifecycle({ refresh: true, onRefresh });
    win.dispatchEvent(new Event('online'));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    stop();
  });

  it('refetches when the local date changes with the tab open', () => {
    const onRefresh = vi.fn();
    vi.setSystemTime(new Date(2026, 11, 3, 23, 59, 30));
    const stop = startPageLifecycle({ refresh: true, onRefresh });
    vi.advanceTimersByTime(60_000);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5 * 60_000);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    stop();
  });

  it('sends pending deletes when the page is hidden or closed', () => {
    const stop = startPageLifecycle({ refresh: true, onRefresh: vi.fn() });
    setVisibility('hidden');
    expect(flush).toHaveBeenCalledTimes(1);
    win.dispatchEvent(new Event('pagehide'));
    expect(flush).toHaveBeenCalledTimes(2);
    stop();
  });

  it('in the app a return or reconnect refetches nothing (the shell does), and a glance away keeps Undo', () => {
    const onRefresh = vi.fn();
    const stop = startPageLifecycle({ refresh: false, onRefresh });
    setVisibility('hidden');
    vi.advanceTimersByTime(WEB_STALE_MS * 2);
    setVisibility('visible');
    win.dispatchEvent(new Event('online'));
    expect(onRefresh).not.toHaveBeenCalled();
    // Control Center or the app switcher hides the page; the deletes wait for the shell's App pause.
    expect(flush).not.toHaveBeenCalled();
    stop();
  });

  it('in the app a closing page still sends the deletes', () => {
    const stop = startPageLifecycle({ refresh: false, onRefresh: vi.fn() });
    win.dispatchEvent(new Event('pagehide'));
    expect(flush).toHaveBeenCalledTimes(1);
    stop();
  });

  it('in the app the day still turns over at midnight with the app open', () => {
    const onRefresh = vi.fn();
    vi.setSystemTime(new Date(2026, 11, 3, 23, 59, 30));
    const stop = startPageLifecycle({ refresh: false, onRefresh });
    vi.advanceTimersByTime(60_000);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5 * 60_000);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    stop();
  });

  it('a refresh by the shell (resume) counts as today read: midnight does not refresh again', () => {
    const onRefresh = vi.fn();
    vi.setSystemTime(new Date(2026, 11, 3, 23, 58, 0));
    const stop = startPageLifecycle({ refresh: false, onRefresh });
    setVisibility('hidden');
    vi.setSystemTime(new Date(2026, 11, 4, 7, 0, 0));
    setVisibility('visible');
    win.dispatchEvent(new Event('fg:resume'));
    vi.advanceTimersByTime(60_000);
    expect(onRefresh).not.toHaveBeenCalled();
    stop();
  });

  it('the midnight check waits while the page is hidden', () => {
    const onRefresh = vi.fn();
    vi.setSystemTime(new Date(2026, 11, 3, 23, 59, 30));
    const stop = startPageLifecycle({ refresh: false, onRefresh });
    setVisibility('hidden');
    vi.advanceTimersByTime(120_000);
    expect(onRefresh).not.toHaveBeenCalled();
    stop();
  });

  it('stops listening when stopped', () => {
    const onRefresh = vi.fn();
    startPageLifecycle({ refresh: true, onRefresh })();
    win.dispatchEvent(new Event('online'));
    expect(onRefresh).not.toHaveBeenCalled();
  });
});
