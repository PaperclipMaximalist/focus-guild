import { describe, expect, it, vi } from 'vitest';

vi.mock('./resume', () => ({
  RESUME_STALE_MS: 180_000,
  isStale: (pausedAt: number | null, now: number) => pausedAt != null && now - pausedAt >= 180_000,
}));

import { appLifecycleHandlers } from './appLifecycle';

describe('the app going to the background and back', () => {
  it('sends pending deletes when the app is paused (really backgrounded)', () => {
    const flush = vi.fn();
    const h = appLifecycleHandlers({ now: () => 0, flush, refresh: vi.fn() });
    expect(flush).not.toHaveBeenCalled();
    h.onPause();
    expect(flush).toHaveBeenCalledTimes(1);
  });

  it('refetches on resume only after three minutes away', () => {
    let t = 0;
    const refresh = vi.fn();
    const h = appLifecycleHandlers({ now: () => t, flush: vi.fn(), refresh });
    h.onPause();
    t = 60_000;
    h.onResume();
    expect(refresh).not.toHaveBeenCalled();
    h.onPause();
    t += 200_000;
    h.onResume();
    expect(refresh).toHaveBeenCalledWith(200_000);
  });

  it('a resume with no pause before it refetches nothing', () => {
    const refresh = vi.fn();
    appLifecycleHandlers({ now: () => 10_000_000, flush: vi.fn(), refresh }).onResume();
    expect(refresh).not.toHaveBeenCalled();
  });
});
