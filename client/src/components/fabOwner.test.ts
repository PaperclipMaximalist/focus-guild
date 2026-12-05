import { describe, expect, it, vi } from 'vitest';
import { claimFab, defaultFabHiddenOn, FAB_BOTTOM_PX, FAB_TOAST_GAP_PX, fabHidden, fabLift, fabOwner, releaseFab, setFabHiddenBy, setToastStack, subscribeFab, TOAST_BOTTOM_PX, toastStack } from './fabOwner';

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

describe('hiding the + while the one-line box is in view (X4.8)', () => {
  it('stays hidden while any caller asks, and comes back when all let go', () => {
    const box = Symbol('box');
    const other = Symbol('other');
    const heard = vi.fn();
    const stop = subscribeFab(heard);
    expect(fabHidden()).toBe(false);
    setFabHiddenBy(box, true);
    setFabHiddenBy(box, true); // no change, no news
    expect(fabHidden()).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
    setFabHiddenBy(other, true);
    setFabHiddenBy(box, false);
    expect(fabHidden()).toBe(true);
    setFabHiddenBy(other, false);
    expect(fabHidden()).toBe(false);
    stop();
  });
});

describe('the + keeps clear of the notices (decision 2)', () => {
  it('does not move without notices', () => {
    expect(fabLift(0)).toBe(0);
  });

  it('lifts so its bottom is above the top notice, with a gap', () => {
    // One one-line notice, about 44px tall: its top is 72 + 44 = 116px up.
    expect(FAB_BOTTOM_PX + fabLift(44)).toBe(TOAST_BOTTOM_PX + 44 + FAB_TOAST_GAP_PX);
    // Two notices.
    expect(FAB_BOTTOM_PX + fabLift(110)).toBe(TOAST_BOTTOM_PX + 110 + FAB_TOAST_GAP_PX);
  });

  it('the toast container reports its height once per change', () => {
    const heard = vi.fn();
    const stop = subscribeFab(heard);
    setToastStack(52.4);
    setToastStack(52);
    expect(toastStack()).toBe(52);
    expect(heard).toHaveBeenCalledTimes(1);
    setToastStack(0);
    expect(toastStack()).toBe(0);
    stop();
  });
});
