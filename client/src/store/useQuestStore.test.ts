/**
 * Delete with Undo replaced the browser's "Are you sure?" boxes. Two promises
 * have to hold: Undo within the window means the server is never asked to
 * delete, and letting the window pass deletes exactly what was taken away.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ session: new Map<string, string>() }));

vi.mock('../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/api')>()),
  api: {
    quests: {
      delete: vi.fn(() => Promise.resolve(null)),
      uncomplete: vi.fn(),
      uncompleteDaily: vi.fn(),
      list: vi.fn(),
      completed: vi.fn(),
      recurring: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      complete: vi.fn(),
      notToday: vi.fn(),
      bringBack: vi.fn(),
    },
  },
}));

vi.mock('../lib/planEvents', () => ({ planInputsChanged: vi.fn() }));
vi.mock('./useMascotStore', () => ({ duckReact: vi.fn() }));

vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => h.session.get(k) ?? null,
  setItem: (k: string, v: string) => void h.session.set(k, v),
  removeItem: (k: string) => void h.session.delete(k),
});

import { api, ApiRequestError, ConnectionError, type Quest } from '../lib/api';
import { planInputsChanged } from '../lib/planEvents';
import { useToastStore } from '../components/toastStore';
import { flushPendingDeletes, resetPendingForTests, SEAL_SETTLE_MS, useQuestStore } from './useQuestStore';

const quest = (id: string) => ({ id, title: `Quest ${id}` }) as Quest;
const ids = () => useQuestStore.getState().quests.map((q) => q.id);
const del = vi.mocked(api.quests.delete);

const planned = vi.mocked(planInputsChanged);
const list = vi.mocked(api.quests.list);

beforeEach(() => {
  vi.useFakeTimers();
  resetPendingForTests();
  h.session.clear();
  vi.mocked(api.quests.list).mockReset();
  vi.mocked(api.quests.recurring).mockReset();
  vi.mocked(api.quests.completed).mockReset();
  del.mockClear();
  del.mockImplementation(() => Promise.resolve(null));
  planned.mockClear();
  useToastStore.setState({ toasts: [] });
  useQuestStore.setState({
    quests: [quest('a'), quest('b'), quest('c')],
    recurring: [],
    completed: [],
    loaded: false,
    loading: false,
    error: null,
    recurringLoaded: false,
    recurringError: null,
    completedLoaded: false,
    completedError: null,
    pendingDeletes: [],
  });
});

describe('removeWithUndo', () => {
  it('takes the quest off the list at once and deletes it after the window', async () => {
    useQuestStore.getState().removeWithUndo('b');
    expect(ids()).toEqual(['a', 'c']);
    expect(del).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(9000);
    expect(del).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledWith('b');
  });

  it('Undo puts it back where it was and never calls the server', async () => {
    useQuestStore.getState().removeWithUndo('b');
    const toast = useToastStore.getState().toasts.at(-1)!;
    expect(toast.action?.label).toBe('Undo');

    toast.action!.run();
    expect(ids()).toEqual(['a', 'b', 'c']);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(del).not.toHaveBeenCalled();
  });

  it('removes several at once under one toast', async () => {
    useQuestStore.getState().removeWithUndo(['a', 'c']);
    expect(ids()).toEqual(['b']);
    expect(useToastStore.getState().toasts).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(9000);
    expect(del).toHaveBeenCalledTimes(2);
  });

  it('puts the quest back when the server refuses', async () => {
    del.mockImplementation(() => Promise.reject(new Error('nope')));
    const onUndo = vi.fn();
    useQuestStore.getState().removeWithUndo('a', { onUndo });

    await vi.advanceTimersByTimeAsync(9000);
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(onUndo).toHaveBeenCalled();
    expect(useToastStore.getState().toasts.at(-1)?.variant).toBe('error');
  });
});

/**
 * Undo for a mistaken tick: the server reopens the quest (and any steps the
 * completion closed), so the store reloads its lists from the server rather
 * than guessing what came back.
 */
describe('uncomplete', () => {
  const back = { quest: quest('d'), totalXP: 40, currentStreak: 2, multiplier: 1.43, relockedAchievements: [] };

  it('takes a quest off the completed list and reloads the active one', async () => {
    vi.mocked(api.quests.uncomplete).mockResolvedValue(back);
    vi.mocked(api.quests.list).mockResolvedValue([quest('a'), quest('d')]);
    vi.mocked(api.quests.completed).mockResolvedValue([]);
    useQuestStore.setState({ quests: [quest('a')], completed: [quest('d')] });

    const result = await useQuestStore.getState().uncomplete('d');
    expect(result.totalXP).toBe(40);
    expect(api.quests.uncomplete).toHaveBeenCalledWith('d');
    expect(ids()).toEqual(['a', 'd']);
    expect(useQuestStore.getState().completed).toEqual([]);
  });

  it('a round reads as not done today again', async () => {
    vi.mocked(api.quests.uncompleteDaily).mockResolvedValue({ ...back, quest: quest('r') });
    vi.mocked(api.quests.recurring).mockResolvedValue([{ ...quest('r'), doneToday: false }]);
    useQuestStore.setState({ recurring: [{ ...quest('r'), doneToday: true }] });

    await useQuestStore.getState().uncompleteDaily('r');
    expect(useQuestStore.getState().recurring[0]?.doneToday).toBe(false);
  });

  it('leaves the lists alone when the server refuses', async () => {
    vi.mocked(api.quests.uncomplete).mockRejectedValue(new Error('TOO_LATE'));
    useQuestStore.setState({ quests: [quest('a')], completed: [quest('d')] });

    await expect(useQuestStore.getState().uncomplete('d')).rejects.toThrow('TOO_LATE');
    expect(useQuestStore.getState().completed.map((q) => q.id)).toEqual(['d']);
  });
});

/**
 * A delete with Undo must reach the server even when the page goes away
 * inside the Undo window, and no reload of the list may bring it back as a
 * ghost meanwhile (PR7, QT6, SV2, SV3).
 */
describe('pending deletes', () => {
  it('a reload of the list inside the Undo window does not bring the quest back', async () => {
    useQuestStore.getState().removeWithUndo('b');
    list.mockResolvedValue([quest('a'), quest('b'), quest('c'), quest('d')]);

    await useQuestStore.getState().load();
    expect(ids()).toEqual(['a', 'c', 'd']);
    expect(useQuestStore.getState().pendingDeletes).toEqual(['b']);

    await vi.advanceTimersByTimeAsync(9000);
    expect(del).toHaveBeenCalledWith('b');
    expect(useQuestStore.getState().pendingDeletes).toEqual([]);
    expect(ids()).toEqual(['a', 'c', 'd']);
    expect(planned).toHaveBeenCalledWith('quest-removed');
  });

  it('hiding the page sends every pending delete at once, with keepalive, and takes Undo away', async () => {
    useQuestStore.getState().removeWithUndo('a');
    useQuestStore.getState().removeWithUndo(['b', 'c']);
    expect(useToastStore.getState().toasts).toHaveLength(2);
    const undo = useToastStore.getState().toasts[0]!.action!;

    flushPendingDeletes();
    expect(del).toHaveBeenCalledTimes(3);
    expect(del).toHaveBeenCalledWith('a', { keepalive: true });
    expect(del).toHaveBeenCalledWith('c', { keepalive: true });
    expect(useToastStore.getState().toasts).toHaveLength(0);

    // Too late now: Undo puts nothing back and sends nothing more.
    undo.run();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(ids()).toEqual([]);
    expect(del).toHaveBeenCalledTimes(3);
  });

  it('keeps pending ids for the tab, and the next page sends them', async () => {
    useQuestStore.getState().removeWithUndo('b');
    expect(JSON.parse(h.session.get('fg:pending-deletes')!)).toEqual(['b']);

    // The page closed before anything was sent: a new page starts.
    resetPendingForTests();
    useQuestStore.setState({ pendingDeletes: [] });
    del.mockClear();
    list.mockResolvedValue([quest('a'), quest('b')]);

    await useQuestStore.getState().load();
    expect(del).toHaveBeenCalledWith('b');
    expect(ids()).toEqual(['a']);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.session.has('fg:pending-deletes')).toBe(false);
  });

  it('Undo clears the stored id and keeps a quest added since', async () => {
    useQuestStore.getState().removeWithUndo('b');
    useQuestStore.setState({ quests: [quest('new'), ...useQuestStore.getState().quests] });
    useToastStore.getState().toasts.at(-1)!.action!.run();
    expect(ids()).toEqual(['new', 'a', 'b', 'c']);
    expect(h.session.has('fg:pending-deletes')).toBe(false);
    expect(useQuestStore.getState().pendingDeletes).toEqual([]);
  });

  it('a delete the server cannot find counts as done', async () => {
    del.mockImplementation(() => Promise.reject(new ApiRequestError('NOT_FOUND', 'Quest not found')));
    useQuestStore.getState().removeWithUndo('a');
    await vi.advanceTimersByTimeAsync(9000);
    expect(ids()).toEqual(['b', 'c']);
    expect(useToastStore.getState().toasts.some((t) => t.variant === 'error')).toBe(false);
  });
});

/** A list load says when it failed, tries again first, and never empties a list it could not load (PR1, PR3, WD1, PR4). */
describe('load', () => {
  it('marks the list loaded on success', async () => {
    list.mockResolvedValue([quest('x')]);
    const p = useQuestStore.getState().load();
    expect(useQuestStore.getState().loading).toBe(true);
    await p;
    expect(useQuestStore.getState()).toMatchObject({ loaded: true, loading: false, error: null });
    expect(ids()).toEqual(['x']);
  });

  it('tries again after a dropped connection before giving up', async () => {
    list
      .mockRejectedValueOnce(new ConnectionError('Can’t reach the Guild right now.'))
      .mockResolvedValueOnce([quest('x')]);
    const p = useQuestStore.getState().load();
    await vi.advanceTimersByTimeAsync(1000);
    await p;
    expect(list).toHaveBeenCalledTimes(2);
    expect(useQuestStore.getState()).toMatchObject({ loaded: true, error: null });
  });

  it('after the retries, says why in plain words and keeps what was on screen', async () => {
    list.mockRejectedValue(new ConnectionError('The Guild is taking too long to answer. Check your connection, then try again.'));
    const p = useQuestStore.getState().load();
    await vi.advanceTimersByTimeAsync(5000);
    await p;
    expect(list).toHaveBeenCalledTimes(3);
    const s = useQuestStore.getState();
    expect(s.loaded).toBe(false);
    expect(s.loading).toBe(false);
    expect(s.error).toBe('The Guild is taking too long to answer. Check your connection, then try again.');
    expect(ids()).toEqual(['a', 'b', 'c']);
  });

  it('does not retry a refusal, and never shows its code', async () => {
    list.mockRejectedValue(new ApiRequestError('BAD_REQUEST', '[{"code":"invalid_type"}]'));
    await useQuestStore.getState().load();
    expect(list).toHaveBeenCalledTimes(1);
    expect(useQuestStore.getState().error).toBe('Something in the form isn’t right. Check it and try again.');
  });

  it('a later success clears the error', async () => {
    useQuestStore.setState({ error: 'Can’t reach the Guild right now.' });
    list.mockResolvedValue([]);
    await useQuestStore.getState().load();
    expect(useQuestStore.getState()).toMatchObject({ loaded: true, error: null, quests: [] });
  });

  it('an older answer never overwrites a newer one', async () => {
    let first!: (q: Quest[]) => void;
    list.mockImplementationOnce(() => new Promise((r) => (first = r))).mockResolvedValueOnce([quest('new')]);
    const a = useQuestStore.getState().load();
    await useQuestStore.getState().load();
    first([quest('old')]);
    await a;
    expect(ids()).toEqual(['new']);
  });

  it('routines and finished quests have their own flags', async () => {
    vi.mocked(api.quests.recurring).mockRejectedValue(new ApiRequestError('INTERNAL_ERROR', 'Internal server error'));
    const p = useQuestStore.getState().loadRecurring();
    await vi.advanceTimersByTimeAsync(5000);
    await p;
    expect(useQuestStore.getState()).toMatchObject({ recurringLoaded: false, recurringError: 'Internal server error.', error: null });
  });
});

/** Not today and Bring back keep the quest in the list, marked; every change of a plan input says so. */
describe('quest changes and the plan', () => {
  it('notToday marks the quest in place', async () => {
    vi.mocked(api.quests.notToday).mockResolvedValue({ ...quest('b'), status: 'NOT_TODAY' });
    await useQuestStore.getState().notToday('b');
    expect(useQuestStore.getState().quests.map((q) => [q.id, q.status])).toEqual([
      ['a', undefined],
      ['b', 'NOT_TODAY'],
      ['c', undefined],
    ]);
    expect(planned).toHaveBeenCalledWith('not-today');
  });

  it('bringBack calls the server and makes it current again', async () => {
    useQuestStore.setState({ quests: [{ ...quest('b'), status: 'NOT_TODAY' }] });
    vi.mocked(api.quests.bringBack).mockResolvedValue({ ...quest('b'), status: 'ACTIVE' });
    await useQuestStore.getState().bringBack('b');
    expect(api.quests.bringBack).toHaveBeenCalledWith('b');
    expect(useQuestStore.getState().quests[0]?.status).toBe('ACTIVE');
    expect(planned).toHaveBeenCalledWith('brought-back');
  });

  it('add puts the quest on the list and asks for a re-plan', async () => {
    vi.mocked(api.quests.create).mockResolvedValue(quest('n'));
    list.mockResolvedValue([quest('n'), quest('a')]);
    await useQuestStore.getState().add({ title: 'Quest n' });
    expect(ids()).toEqual(['n', 'a']);
    expect(planned).toHaveBeenCalledWith('quest-added');
  });

  it('update, complete and uncomplete each ask for a re-plan', async () => {
    vi.stubGlobal('window', new EventTarget());
    vi.mocked(api.quests.update).mockResolvedValue(quest('a'));
    list.mockResolvedValue([quest('a')]);
    vi.mocked(api.quests.recurring).mockResolvedValue([]);
    vi.mocked(api.quests.completed).mockResolvedValue([]);
    await useQuestStore.getState().update('a', { title: 'x' });
    expect(planned).toHaveBeenLastCalledWith('quest-edited');

    vi.mocked(api.quests.complete).mockResolvedValue({} as never);
    await useQuestStore.getState().complete('a');
    vi.advanceTimersByTime(SEAL_SETTLE_MS);
    expect(planned).toHaveBeenLastCalledWith('quest-finished');

    vi.mocked(api.quests.uncomplete).mockResolvedValue({} as never);
    await useQuestStore.getState().uncomplete('a');
    expect(planned).toHaveBeenLastCalledWith('quest-reopened', 'a');
  });
});

/** Round 3 contract 5: the seal starts at the tap; a refusal takes it back. */
describe('complete and the seal event', () => {
  it('sends fg:departed with the id before the server answers', async () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const seen: string[] = [];
    target.addEventListener('fg:departed', (e) => seen.push(`departed:${(e as CustomEvent).detail.id}`));
    let answer!: (v: never) => void;
    vi.mocked(api.quests.complete).mockReturnValue(new Promise((r) => (answer = r)));
    const done = useQuestStore.getState().complete('a');
    expect(seen).toEqual(['departed:a']);
    answer({ quest: quest('a') } as never);
    await done;
    vi.advanceTimersByTime(SEAL_SETTLE_MS);
    expect(ids()).toEqual(['b', 'c']);
  });

  it('sends fg:departed-failed and rethrows when the server refuses', async () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const seen: string[] = [];
    target.addEventListener('fg:departed', () => seen.push('departed'));
    target.addEventListener('fg:departed-failed', (e) => seen.push(`failed:${(e as CustomEvent).detail.id}`));
    vi.mocked(api.quests.complete).mockRejectedValue(new ApiRequestError('SERVER', 'No'));
    await expect(useQuestStore.getState().complete('b')).rejects.toBeInstanceOf(ApiRequestError);
    expect(seen).toEqual(['departed', 'failed:b']);
    expect(ids()).toEqual(['a', 'b', 'c']);
  });

  it('a finished step reloads the list, so its quest reads Steps 1/4 (S3.9)', async () => {
    vi.stubGlobal('window', new EventTarget());
    vi.mocked(api.quests.complete).mockResolvedValue({ quest: { ...quest('s1'), parentQuestId: 'a' } } as never);
    list.mockResolvedValue([{ ...quest('a'), subQuestTotal: 4, subQuestDone: 1 }, quest('b'), quest('c')]);
    await useQuestStore.getState().complete('s1');
    vi.advanceTimersByTime(SEAL_SETTLE_MS);
    expect(list).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(useQuestStore.getState().quests[0]?.subQuestDone).toBe(1));
  });

  it('a finished quest that is not a step does not reload', async () => {
    vi.stubGlobal('window', new EventTarget());
    vi.mocked(api.quests.complete).mockResolvedValue({ quest: quest('a') } as never);
    await useQuestStore.getState().complete('a');
    vi.advanceTimersByTime(SEAL_SETTLE_MS);
    expect(list).not.toHaveBeenCalled();
  });
});

/**
 * R5.1: the lists move SEAL_SETTLE_MS after the answer, so Tock's pop plays
 * on a free main thread. complete() itself resolves at the answer, so the
 * caller's XP and notice are not held back.
 */
describe('complete holds the list move until after the pop', () => {
  beforeEach(() => {
    vi.stubGlobal('window', new EventTarget());
    vi.mocked(api.quests.complete).mockResolvedValue({ quest: quest('a') } as never);
  });

  it('resolves at the answer and moves the quest to the finished list a moment later', async () => {
    const result = await useQuestStore.getState().complete('a');
    expect(result).toEqual({ quest: quest('a') });
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(planned).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SEAL_SETTLE_MS - 1);
    expect(ids()).toEqual(['a', 'b', 'c']);
    vi.advanceTimersByTime(1);
    expect(ids()).toEqual(['b', 'c']);
    expect(useQuestStore.getState().completed.map((q) => q.id)).toEqual(['a']);
    expect(useQuestStore.getState().completed[0].status).toBe('COMPLETE');
    expect(planned).toHaveBeenCalledWith('quest-finished');
  });

  it('a list load in the meantime does not put the quest on the finished list twice', async () => {
    await useQuestStore.getState().complete('a');
    useQuestStore.setState({ quests: [quest('b'), quest('c')], completed: [quest('a')] });
    vi.advanceTimersByTime(SEAL_SETTLE_MS);
    expect(ids()).toEqual(['b', 'c']);
    expect(useQuestStore.getState().completed.map((q) => q.id)).toEqual(['a']);
  });

  it('Undo inside the wait cancels the move and asks the plan to put the quest back', async () => {
    vi.mocked(api.quests.uncomplete).mockResolvedValue({} as never);
    list.mockResolvedValue([quest('a'), quest('b'), quest('c')]);
    vi.mocked(api.quests.completed).mockResolvedValue([]);
    await useQuestStore.getState().complete('a');
    await useQuestStore.getState().uncomplete('a');
    vi.advanceTimersByTime(SEAL_SETTLE_MS * 2);
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(useQuestStore.getState().completed).toEqual([]);
    expect(planned).not.toHaveBeenCalledWith('quest-finished');
    expect(planned).toHaveBeenLastCalledWith('quest-reopened', 'a');
  });

  it('an Undo the server refuses inside the wait still finishes the move', async () => {
    vi.mocked(api.quests.uncomplete).mockRejectedValue(new Error('TOO_LATE'));
    await useQuestStore.getState().complete('a');
    await expect(useQuestStore.getState().uncomplete('a')).rejects.toThrow('TOO_LATE');
    expect(ids()).toEqual(['b', 'c']);
    expect(useQuestStore.getState().completed.map((q) => q.id)).toEqual(['a']);
    expect(planned).toHaveBeenCalledWith('quest-finished');
    vi.advanceTimersByTime(SEAL_SETTLE_MS * 2);
    expect(useQuestStore.getState().completed.map((q) => q.id)).toEqual(['a']);
  });

  it('a refused completion moves nothing, now or later', async () => {
    vi.mocked(api.quests.complete).mockRejectedValue(new ApiRequestError('SERVER', 'No'));
    await expect(useQuestStore.getState().complete('a')).rejects.toBeInstanceOf(ApiRequestError);
    vi.advanceTimersByTime(SEAL_SETTLE_MS * 2);
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(planned).not.toHaveBeenCalled();
  });
});

/** Round 2 leftover: a routine put off or brought back moves on the routines list too. */
describe('notToday and bringBack on a routine', () => {
  it('marks the routine in place, then brings it back', async () => {
    useQuestStore.setState({ quests: [], recurring: [{ ...quest('gym'), isRecurring: true, status: 'ACTIVE' }] });
    vi.mocked(api.quests.notToday).mockResolvedValue({ ...quest('gym'), status: 'NOT_TODAY' });
    await useQuestStore.getState().notToday('gym');
    expect(useQuestStore.getState().recurring[0]?.status).toBe('NOT_TODAY');

    vi.mocked(api.quests.bringBack).mockResolvedValue({ ...quest('gym'), status: 'ACTIVE' });
    await useQuestStore.getState().bringBack('gym');
    expect(useQuestStore.getState().recurring[0]?.status).toBe('ACTIVE');
    expect(list).not.toHaveBeenCalled();
    expect(planned).toHaveBeenLastCalledWith('brought-back');
  });
});
