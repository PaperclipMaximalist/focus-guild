import { describe, expect, it, vi } from 'vitest';
import { createSheetHistory } from './sheetHistory';

/** A window with a history list, a router listening, and timers run by hand. */
function fakeWindow() {
  const entries: unknown[] = [{ idx: 0 }];
  let at = 0;
  const pendingBacks: number[] = [];
  const capture: Array<(e: Event) => void> = [];
  const bubble: Array<(e: Event) => void> = [];
  const timers = new Map<number, { fn: () => void; ms: number }>();
  let nextTimer = 1;
  const router = vi.fn();

  const dispatchPop = () => {
    let stopped = false;
    const e = { stopImmediatePropagation: () => (stopped = true) } as unknown as Event;
    for (const l of [...capture, ...bubble]) {
      if (stopped) break;
      l(e);
    }
    if (!stopped) router(entries[at]);
  };

  const win = {
    history: {
      get state() {
        return entries[at];
      },
      pushState(state: unknown) {
        entries.splice(at + 1);
        entries.push(state);
        at += 1;
      },
      back() {
        pendingBacks.push(1);
      },
    },
    addEventListener(_t: string, l: (e: Event) => void, opts?: boolean) {
      (opts === true ? capture : bubble).push(l);
    },
    removeEventListener(_t: string, l: (e: Event) => void) {
      for (const list of [capture, bubble]) {
        const i = list.indexOf(l);
        if (i !== -1) list.splice(i, 1);
      }
    },
    setTimeout(fn: () => void, ms = 0) {
      const id = nextTimer++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id: number) {
      timers.delete(id);
    },
  };

  return {
    win: win as unknown as Parameters<typeof createSheetHistory>[0],
    router,
    /** Run the timers due on the next tick (the push's), not the long safety ones. */
    tick() {
      const due = [...timers.entries()].filter(([, t]) => t.ms === 0);
      for (const [id] of due) timers.delete(id);
      for (const [, t] of due) t.fn();
    },
    /** The browser carries out a back (the phone's Back, or a quiet one). */
    pressBack() {
      if (at === 0) return;
      at -= 1;
      dispatchPop();
    },
    /** Let the quiet backs asked for arrive. */
    flushBacks() {
      while (pendingBacks.length) {
        pendingBacks.pop();
        if (at === 0) continue;
        at -= 1;
        dispatchPop();
      }
    },
    depth: () => entries.length,
    at: () => at,
  };
}

describe('Back closes the quest editor and only it (N4.10)', () => {
  it('Back pops the sheet entry and closes it; the router hears no page change', () => {
    const w = fakeWindow();
    const h = createSheetHistory(w.win);
    const closed = vi.fn();
    const release = h.open('editor', closed);
    w.tick();
    expect(w.at()).toBe(1);
    w.pressBack();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(w.at()).toBe(0);
    // The sheet then closes: its release has nothing left to take off.
    release();
    w.flushBacks();
    expect(w.at()).toBe(0);
  });

  it('Cancel or Add takes the entry off quietly: the router never hears it', () => {
    const w = fakeWindow();
    const h = createSheetHistory(w.win);
    const closed = vi.fn();
    const release = h.open('editor', closed);
    w.tick();
    release();
    w.flushBacks();
    expect(w.at()).toBe(0);
    expect(closed).not.toHaveBeenCalled();
    expect(w.router).not.toHaveBeenCalled();
    // The next real Back reaches the router as usual.
    w.win.history.pushState({ idx: 1 }, '');
    w.pressBack();
    expect(w.router).toHaveBeenCalledTimes(1);
  });

  it('a double mount (StrictMode) pushes once', () => {
    const w = fakeWindow();
    const h = createSheetHistory(w.win);
    h.open('editor', () => {})();
    const release = h.open('editor', () => {});
    w.tick();
    expect(w.depth()).toBe(2);
    release();
    w.flushBacks();
    expect(w.at()).toBe(0);
  });

  it('a sheet opening as another closes waits for the quiet back, then keeps its own entry', () => {
    const w = fakeWindow();
    const h = createSheetHistory(w.win);
    const first = h.open('detail', () => {});
    w.tick();
    first();
    const closedSecond = vi.fn();
    h.open('editor', closedSecond);
    w.tick(); // would push, but the quiet back has not arrived: it waits
    w.flushBacks();
    expect(w.at()).toBe(1);
    expect((w.win.history.state as { fgSheet?: string }).fgSheet).toBe('editor');
    expect(closedSecond).not.toHaveBeenCalled();
    w.pressBack();
    expect(closedSecond).toHaveBeenCalledTimes(1);
  });
});
