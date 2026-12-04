import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QUEST_MODAL_OPEN, QUEST_MODAL_OPEN_HOST, openNewQuest, registerNewQuestHost, takePendingNewQuest } from './questEditor';

// The tests run without a browser: a bare EventTarget stands in for window.
const g = globalThis as unknown as { window?: EventTarget };
let had: EventTarget | undefined;

beforeEach(() => {
  had = g.window;
  g.window = new EventTarget();
});
afterEach(() => {
  g.window = had;
  takePendingNewQuest();
});

describe('opening the new-quest editor (N3.1)', () => {
  it('opens over the page you are on: the app-wide editor, never a trip to Today', () => {
    const stop = registerNewQuestHost();
    const host = vi.fn();
    g.window!.addEventListener(QUEST_MODAL_OPEN_HOST, host);
    const navigate = vi.fn();
    openNewQuest(navigate);
    expect(host).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    expect(takePendingNewQuest()).toBe(false);
    stop();
  });

  it('a page with its own editor that takes the open is the only one that opens', () => {
    const stop = registerNewQuestHost();
    const host = vi.fn();
    const page = vi.fn((e: Event) => e.preventDefault());
    g.window!.addEventListener(QUEST_MODAL_OPEN_HOST, host);
    g.window!.addEventListener(QUEST_MODAL_OPEN, page);
    openNewQuest(vi.fn());
    expect(page).toHaveBeenCalledTimes(1);
    expect(host).not.toHaveBeenCalled();
    stop();
  });

  it('a page that listens without taking the open leaves it to the app-wide editor', () => {
    const stop = registerNewQuestHost();
    const host = vi.fn();
    g.window!.addEventListener(QUEST_MODAL_OPEN, () => undefined);
    g.window!.addEventListener(QUEST_MODAL_OPEN_HOST, host);
    openNewQuest();
    expect(host).toHaveBeenCalledTimes(1);
    stop();
  });

  it('with no editor mounted anywhere, falls back to Today', () => {
    const navigate = vi.fn();
    openNewQuest(navigate);
    expect(navigate).toHaveBeenCalledWith('/');
    expect(takePendingNewQuest()).toBe(true);
  });

  it('a host that unmounts twice counts once', () => {
    const stop = registerNewQuestHost();
    stop();
    stop();
    const navigate = vi.fn();
    openNewQuest(navigate);
    expect(navigate).toHaveBeenCalledWith('/');
  });
});
