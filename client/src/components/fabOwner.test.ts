import { describe, expect, it, vi } from 'vitest';
import { claimFab, defaultFabHiddenOn, fabOwner, releaseFab, subscribeFab } from './fabOwner';

describe('fabOwner', () => {
  it('only the first mounted FAB draws, and the next takes over when it goes', () => {
    const layout = Symbol('layout');
    const page = Symbol('page');
    const heard = vi.fn();
    const stop = subscribeFab(heard);

    expect(fabOwner()).toBeNull();
    claimFab(page);
    claimFab(layout);
    claimFab(page); // a second claim changes nothing
    expect(fabOwner()).toBe(page);

    releaseFab(page);
    expect(fabOwner()).toBe(layout);
    releaseFab(layout);
    expect(fabOwner()).toBeNull();
    expect(heard).toHaveBeenCalledTimes(4);

    stop();
    claimFab(page);
    expect(heard).toHaveBeenCalledTimes(4);
    releaseFab(page);
  });
});

describe('defaultFabHiddenOn', () => {
  it('keeps the app-wide + off the Tracker, which has its own, and on every other main page', () => {
    expect(defaultFabHiddenOn('/tracker')).toBe(true);
    expect(defaultFabHiddenOn('/tracker/')).toBe(true);
    for (const p of ['/', '/feed', '/quests', '/stats', '/rescue', '/tracker/presets']) expect(defaultFabHiddenOn(p)).toBe(false);
  });
});
