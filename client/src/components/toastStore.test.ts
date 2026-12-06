/**
 * Notices (WD10): at most two at once, an Undo is not pushed out by passing
 * news, the same news twice is one notice, and each toast's own timer clears it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Star, Undo2 } from 'lucide-react';
import { evictionIndex, MAX_TOASTS, TOAST_ACTION_MS, TOAST_MS, toastStamp, useToastStore } from './toastStore';

const titles = () => useToastStore.getState().toasts.map((t) => t.title);
const push = (title: string, extra: { action?: boolean; sub?: string; variant?: 'xp' | 'error' } = {}) =>
  useToastStore.getState().push({
    icon: Star,
    title,
    sub: extra.sub ?? '',
    variant: extra.variant ?? 'xp',
    action: extra.action ? { label: 'Undo', run: () => {} } : undefined,
  });

beforeEach(() => {
  vi.useFakeTimers();
  for (const t of useToastStore.getState().toasts) useToastStore.getState().dismiss(t.id);
});
afterEach(() => vi.useRealTimers());

describe('toastStore', () => {
  it('shows at most two notices; a third pushes out the oldest', () => {
    expect(MAX_TOASTS).toBe(2);
    push('one');
    push('two');
    push('three');
    expect(titles()).toEqual(['two', 'three']);
  });

  it('pushes out passing news before an Undo', () => {
    push('+8 XP · Call the plumber', { action: true });
    push('Saved');
    push('+5 XP · Expense report', { action: true });
    expect(titles()).toEqual(['+8 XP · Call the plumber', '+5 XP · Expense report']);
  });

  it('when every notice has an Undo, the oldest gives way', () => {
    push('a', { action: true });
    push('b', { action: true });
    push('c', { action: true });
    expect(titles()).toEqual(['b', 'c']);
  });

  it('a pushed-out toast does not later remove another', () => {
    push('one');
    push('two');
    push('three');
    vi.advanceTimersByTime(TOAST_MS - 1);
    expect(titles()).toEqual(['two', 'three']);
    vi.advanceTimersByTime(1);
    expect(titles()).toEqual([]);
  });

  it('the same news twice is one notice, and its time starts again', () => {
    const first = push('Saved', { sub: 'Settings' });
    vi.advanceTimersByTime(TOAST_MS - 500);
    const again = push('Saved', { sub: 'Settings' });
    expect(again).toBe(first);
    expect(titles()).toEqual(['Saved']);
    vi.advanceTimersByTime(TOAST_MS - 1);
    expect(titles()).toEqual(['Saved']);
    vi.advanceTimersByTime(1);
    expect(titles()).toEqual([]);
  });

  it('two Undo notices with the same words stay two: each undoes its own thing', () => {
    push('Quest deleted', { action: true, sub: 'x' });
    push('Quest deleted', { action: true, sub: 'x' });
    expect(titles()).toHaveLength(2);
  });

  it('an Undo stays long enough to reach; dismiss removes at once', () => {
    const id = push('+8 XP · Call the plumber', { action: true });
    vi.advanceTimersByTime(TOAST_ACTION_MS - 1);
    expect(titles()).toHaveLength(1);
    useToastStore.getState().dismiss(id);
    expect(titles()).toEqual([]);
  });

  it('evictionIndex prefers the oldest toast without an action', () => {
    const undo = { action: { label: 'Undo', run: () => {} } };
    expect(evictionIndex([undo, {}, {}])).toBe(1);
    expect(evictionIndex([undo, undo])).toBe(0);
    expect(evictionIndex([{}, undo])).toBe(0);
  });
});

describe("the XP notice carries Tock's head stamp", () => {
  it('the star XP notice, or a toast that asks; nothing else', () => {
    expect(toastStamp({ icon: Star, variant: 'xp' })).toBe('tock');
    expect(toastStamp({ icon: Undo2, variant: 'xp', stamp: 'tock' })).toBe('tock');
    expect(toastStamp({ icon: Undo2, variant: 'xp' })).toBeNull();
    // A trophy notice with a star icon keeps its own icon.
    expect(toastStamp({ icon: Star, variant: 'badge' })).toBeNull();
    // the mascot off: never Tock, the plain star (R5.3)
    expect(toastStamp({ icon: Star, variant: 'xp' }, false)).toBeNull();
    expect(toastStamp({ icon: Undo2, variant: 'xp', stamp: 'tock' }, false)).toBeNull();
    expect(toastStamp({ icon: Star, variant: 'xp' }, true)).toBe('tock');
  });
});
