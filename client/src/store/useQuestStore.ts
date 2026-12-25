import { create } from 'zustand';
import { Trash2, TriangleAlert } from 'lucide-react';
import { useToastStore } from '../components/toastStore';
import {
  api,
  ApiRequestError,
  errorText,
  isRetryable,
  type Quest,
  type CompleteQuestResult,
  type QuestSchedulerHints,
  type UncompleteQuestResult,
  type TimeCall,
} from '../lib/api';
import { planInputsChanged } from '../lib/planEvents';
import { duckReact } from './useMascotStore';

/** How long a deleted quest can still be brought back. Just under the toast's own lifetime. */
// The delete is sent just after the Undo toast goes, never while it is still on screen,
// and at once if the page is hidden or closed first (flushPendingDeletes).
export const UNDO_WINDOW_MS = 8500;

/**
 * A list load that fails with no answer (or the server's own trouble) is
 * tried again after each of these, before the page is told it failed.
 */
export const LOAD_RETRY_DELAYS_MS = [1000, 3000];

/**
 * How long after the server's answer a completed quest leaves the open list.
 * Long enough for Tock's 420 ms pop and the stamp to play on a free main thread.
 */
export const SEAL_SETTLE_MS = 450;

/** Completions whose list move is still held back (SEAL_SETTLE_MS), by quest id. */
const pendingSeals = new Map<string, { timer: ReturnType<typeof setTimeout>; settle: () => void }>();

/** Pending deletes, kept for the tab so a reload inside the Undo window still sends them. */
const PENDING_KEY = 'fg:pending-deletes';

interface QuestState {
  /** Every open quest: ACTIVE, RESCUE and NOT_TODAY. Pick with lib/questState.ts (isCurrent, isLate, isPutOff). */
  quests: Quest[];
  recurring: Quest[];        // active recurring quests (with doneToday flag)
  completed: Quest[];        // completed quests (for weekly chart + history)
  /** True once a load of `quests` has succeeded. Until then an empty list means "not known yet", never "none". */
  loaded: boolean;
  /** A load of `quests` is in flight (retries included). */
  loading: boolean;
  /** Why the last load of `quests` failed, in one plain sentence; null once one succeeds. */
  error: string | null;
  recurringLoaded: boolean;
  recurringError: string | null;
  completedLoaded: boolean;
  completedError: string | null;
  /** Quests taken off the screen with Undo still on offer; no load brings them back. */
  pendingDeletes: string[];

  load: () => Promise<void>;
  loadRecurring: () => Promise<void>;
  loadCompleted: () => Promise<void>;
  add: (
    input: {
      title: string;
      estimatedMinutes?: number;
      mentalLoad?: number;
      impact?: number;
      deadline?: string | null;
      tags?: string[];
      parentQuestId?: string;
      openEnded?: boolean;
    } & QuestSchedulerHints,
  ) => Promise<Quest>;
  update: (
    id: string,
    fields: Partial<Pick<Quest, 'title' | 'estimatedMinutes' | 'mentalLoad' | 'impact' | 'deadline' | 'tags'>> &
      QuestSchedulerHints & { parentQuestId?: string | null; openEnded?: boolean },
  ) => Promise<Quest>;
  complete: (id: string, call?: TimeCall) => Promise<CompleteQuestResult>;
  completeDaily: (id: string, call?: TimeCall) => Promise<CompleteQuestResult>;
  /**
   * Take back a fresh completion (a mis-tap). The server reopens the steps it
   * closed, so the lists are reloaded rather than patched by hand.
   */
  uncomplete: (id: string) => Promise<UncompleteQuestResult>;
  /** Take back today's tick of a round. */
  uncompleteDaily: (id: string) => Promise<UncompleteQuestResult>;
  /** Put a quest off until tomorrow. It stays in `quests`, marked NOT_TODAY. */
  notToday: (id: string) => Promise<void>;
  /** Undo a "Not today": the quest is current again. */
  bringBack: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /**
   * Take quests off the screen now, delete them a few seconds later, and offer
   * Undo in between. Replaces "Are you sure?" boxes: nothing is lost by a
   * slip, and nothing asks a question on the way to a deliberate delete.
   */
  removeWithUndo: (ids: string | string[], opts?: { onUndo?: () => void }) => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Run a load, trying again after each delay while the failure is worth retrying. */
async function withRetry<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (err) {
      const wait = LOAD_RETRY_DELAYS_MS[attempt];
      if (wait == null || !isRetryable(err)) throw err;
      await sleep(wait);
    }
  }
}

function readStoredPending(): string[] {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    const ids: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeStoredPending(ids: string[]): void {
  try {
    if (ids.length) sessionStorage.setItem(PENDING_KEY, JSON.stringify(ids));
    else sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // No session storage: the page-hide flush still sends them.
  }
}

/** Put items back where they were, keeping anything that came since. */
function restoreInto<T extends { id: string }>(now: T[], was: T[], gone: Set<string>): T[] {
  const out = [...now];
  was.forEach((q, index) => {
    if (!gone.has(q.id) || out.some((x) => x.id === q.id)) return;
    // Just after the nearest earlier neighbour still there, else before the nearest later one.
    for (let j = index - 1; j >= 0; j--) {
      const at = out.findIndex((x) => x.id === was[j]!.id);
      if (at >= 0) return void out.splice(at + 1, 0, q);
    }
    for (let j = index + 1; j < was.length; j++) {
      const at = out.findIndex((x) => x.id === was[j]!.id);
      if (at >= 0) return void out.splice(at, 0, q);
    }
    out.push(q);
  });
  return out;
}

const without = <T extends { id: string }>(list: T[], gone: Set<string>) => list.filter((q) => !gone.has(q.id));

/** A delete the server could not find is already done. */
const alreadyGone = (err: unknown) => err instanceof ApiRequestError && err.code === 'NOT_FOUND';

/** One removeWithUndo: its ids, what the lists were, and its timer. */
interface PendingBatch {
  ids: Set<string>;
  before: { quests: Quest[]; recurring: Quest[]; completed: Quest[] };
  timer: ReturnType<typeof setTimeout>;
  toastId: number;
  onUndo?: () => void;
}

const batches = new Set<PendingBatch>();
// Deleted on the server from this page: a list fetched before the delete
// landed must not show them either.
const deletedIds = new Set<string>();
// Bumped by each load of a list, so an older answer never overwrites a newer one.
const seq = { quests: 0, recurring: 0, completed: 0 };
let storedPendingResumed = false;

// The pending-delete machinery reads and writes the store from outside it, so
// the page-hide flush (flushPendingDeletes) can reach it too.
const get = () => useQuestStore.getState();
const set = (partial: Partial<QuestState>) => useQuestStore.setState(partial);
/** Ids no list may show: waiting on Undo, or deleted from this page. */
const pendingSet = () => new Set([...get().pendingDeletes, ...deletedIds]);

function forgetPending(ids: Iterable<string>): void {
  const drop = new Set(ids);
  set({ pendingDeletes: get().pendingDeletes.filter((id) => !drop.has(id)) });
  writeStoredPending(readStoredPending().filter((id) => !drop.has(id)));
}

/** Send a batch's deletes now. `keepalive` when the page is going away. */
function commit(batch: PendingBatch, keepalive: boolean): void {
  if (!batches.delete(batch)) return; // already sent or undone
  clearTimeout(batch.timer);
  const ids = [...batch.ids];
  void Promise.all(
    ids.map((id) =>
      (keepalive ? api.quests.delete(id, { keepalive: true }) : api.quests.delete(id)).catch((err: unknown) => {
        if (!alreadyGone(err)) throw err;
        return null;
      }),
    ),
  ).then(
    () => {
      ids.forEach((id) => deletedIds.add(id));
      forgetPending(ids);
      // Gone for good: off every list, even one reloaded meanwhile.
      set({
        quests: without(get().quests, batch.ids),
        recurring: without(get().recurring, batch.ids),
        completed: without(get().completed, batch.ids),
      });
      planInputsChanged('quest-removed');
    },
    () => {
      // The server said no: put them back rather than pretend.
      forgetPending(ids);
      set({
        quests: restoreInto(get().quests, batch.before.quests, batch.ids),
        recurring: restoreInto(get().recurring, batch.before.recurring, batch.ids),
        completed: restoreInto(get().completed, batch.before.completed, batch.ids),
      });
      batch.onUndo?.();
      useToastStore.getState().push({ icon: TriangleAlert, title: "Couldn't delete", sub: 'Nothing was removed. Try again.', variant: 'error' });
    },
  );
}

/** Deletes left in session storage by a page that closed inside the Undo window: send them now. */
function resumeStoredPending(): void {
  if (storedPendingResumed) return;
  storedPendingResumed = true;
  const known = pendingSet();
  const ids = readStoredPending().filter((id) => !known.has(id));
  if (!ids.length) return;
  set({ pendingDeletes: [...get().pendingDeletes, ...ids] });
  void Promise.allSettled(ids.map((id) => api.quests.delete(id))).then((results) => {
    // Sent or not, these are settled: a refusal (another member's id in a
    // dev tab) must not hide the quest for ever.
    const done = ids.filter((_, i) => results[i]!.status === 'fulfilled');
    done.forEach((id) => deletedIds.add(id));
    forgetPending(ids);
    if (done.length) {
      const gone = new Set(done);
      set({ quests: without(get().quests, gone), recurring: without(get().recurring, gone), completed: without(get().completed, gone) });
      planInputsChanged('quest-removed');
    }
  });
}

export const useQuestStore = create<QuestState>((set, get) => {
  return {
    quests: [],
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

    load: async () => {
      resumeStoredPending();
      const mine = ++seq.quests;
      set({ loading: true });
      try {
        const quests = await withRetry(() => api.quests.list());
        if (mine !== seq.quests) return;
        const gone = pendingSet();
        set({ quests: without(quests, gone), loaded: true, loading: false, error: null });
      } catch (err) {
        if (mine !== seq.quests) return;
        // Keep what is on screen: a failed refresh never empties a list.
        set({ error: errorText(err), loading: false });
      }
    },

    loadRecurring: async () => {
      resumeStoredPending();
      const mine = ++seq.recurring;
      try {
        const recurring = await withRetry(() => api.quests.recurring());
        if (mine !== seq.recurring) return;
        set({ recurring: without(recurring, pendingSet()), recurringLoaded: true, recurringError: null });
      } catch (err) {
        if (mine !== seq.recurring) return;
        set({ recurringError: errorText(err) });
      }
    },

    loadCompleted: async () => {
      resumeStoredPending();
      const mine = ++seq.completed;
      try {
        const completed = await withRetry(() => api.quests.completed());
        if (mine !== seq.completed) return;
        set({ completed: without(completed, pendingSet()), completedLoaded: true, completedError: null });
      } catch (err) {
        if (mine !== seq.completed) return;
        set({ completedError: errorText(err) });
      }
    },

    add: async (input) => {
      const quest = await api.quests.create(input);
      if (input.isRecurring) {
        await get().loadRecurring();
        planInputsChanged('routine');
      } else if (input.openEnded) {
        // An hour log is never planned, so the plan has nothing to change.
        window.dispatchEvent(new CustomEvent('fg:hour-logs-changed'));
      } else {
        // On the list at once (a top-level quest), then the server's own order.
        if (!input.parentQuestId && !get().quests.some((q) => q.id === quest.id)) {
          set({ quests: [quest, ...get().quests] });
        }
        await get().load();
        // The plan re-plans on this (store/useScheduleStore listens).
        planInputsChanged(input.parentQuestId ? 'steps' : 'quest-added');
      }
      return quest;
    },

    update: async (id, fields) => {
      const wasRoutine = get().recurring.some((q) => q.id === id);
      const quest = await api.quests.update(id, fields);
      await Promise.all([get().load(), get().loadRecurring()]);
      planInputsChanged(wasRoutine || fields.isRecurring ? 'routine' : 'quest-edited');
      return quest;
    },

    complete: async (id, call) => {
      // The seal plays at the tap, not after the server answers (round3 contract 5).
      window.dispatchEvent(new CustomEvent('fg:departed', { detail: { id } }));
      let result: CompleteQuestResult;
      try {
        result = await api.quests.complete(id, call);
      } catch (err) {
        window.dispatchEvent(new CustomEvent('fg:departed-failed', { detail: { id } }));
        throw err;
      }
      duckReact('questDone');
      const movedQuest = get().quests.find((q) => q.id === id);
      // The lists move a moment later, after Tock's pop and the stamp: this
      // write redraws Today, and done at once it froze the seal for half a
      // second (R5.1). The row is ticked already, and XP and the notice come
      // at once from the caller. Undo cancels the move (uncomplete).
      const settle = () => {
        pendingSeals.delete(id);
        const completed = get().completed;
        set({
          quests: get().quests.filter((q) => q.id !== id),
          completed:
            movedQuest && !completed.some((q) => q.id === id)
              ? [{ ...movedQuest, status: 'COMPLETE', completedAt: new Date().toISOString() }, ...completed]
              : completed,
        });
        // A step: its main quest's "Steps n/m" comes from the server's count.
        if (result?.quest?.parentQuestId) void get().load();
        planInputsChanged('quest-finished');
      };
      clearTimeout(pendingSeals.get(id)?.timer);
      pendingSeals.set(id, { timer: setTimeout(settle, SEAL_SETTLE_MS), settle });
      return result;
    },

    completeDaily: async (id, call) => {
      const result = await api.quests.completeDaily(id, call);
      duckReact('questDone');
      // Flip doneToday locally so the row dims instantly.
      set({
        recurring: get().recurring.map((q) =>
          q.id === id ? { ...q, doneToday: true } : q,
        ),
      });
      return result;
    },

    uncomplete: async (id) => {
      // A seal whose lists have not moved yet: they need not move at all.
      const pending = pendingSeals.get(id);
      if (pending) {
        clearTimeout(pending.timer);
        pendingSeals.delete(id);
      }
      let result: UncompleteQuestResult;
      try {
        result = await api.quests.uncomplete(id);
      } catch (err) {
        // Still done on the server: finish the move that was held back.
        pending?.settle();
        throw err;
      }
      // Off the completed list at once; the reload brings it (and any steps it
      // had closed) back onto the active list where the server now has them.
      set({ completed: get().completed.filter((q) => q.id !== id) });
      await Promise.all([get().load(), get().loadCompleted()]);
      // With the id, so the plan puts this quest back in (contract 3).
      planInputsChanged('quest-reopened', id);
      return result;
    },

    uncompleteDaily: async (id) => {
      const result = await api.quests.uncompleteDaily(id);
      set({ recurring: get().recurring.map((q) => (q.id === id ? { ...q, doneToday: false } : q)) });
      await get().loadRecurring();
      return result;
    },

    notToday: async (id) => {
      const quest = await api.quests.notToday(id);
      // Marked in place: it is still the member's quest, just not today's.
      const mark = (q: Quest) => (q.id === id ? { ...q, ...(quest ?? {}), status: 'NOT_TODAY' as const } : q);
      set({ quests: get().quests.map(mark), recurring: get().recurring.map(mark) });
      planInputsChanged('not-today');
    },

    bringBack: async (id) => {
      const quest = await api.quests.bringBack(id);
      const status = quest?.status && quest.status !== 'NOT_TODAY' ? quest.status : 'ACTIVE';
      const back = (q: Quest) => (q.id === id ? { ...q, ...(quest ?? {}), status } : q);
      const inQuests = get().quests.some((q) => q.id === id);
      const inRoutines = get().recurring.some((q) => q.id === id);
      set({ quests: get().quests.map(back), recurring: get().recurring.map(back) });
      if (!inQuests && !inRoutines) await get().load();
      planInputsChanged('brought-back');
    },

    remove: async (id) => {
      await api.quests.delete(id);
      set({
        quests: get().quests.filter((q) => q.id !== id),
        recurring: get().recurring.filter((q) => q.id !== id),
        completed: get().completed.filter((q) => q.id !== id),
      });
      planInputsChanged('quest-removed');
    },

    removeWithUndo: (ids, opts) => {
      const gone = new Set((Array.isArray(ids) ? ids : [ids]).filter((id) => !pendingSet().has(id)));
      if (gone.size === 0) return;
      const before = { quests: get().quests, recurring: get().recurring, completed: get().completed };
      set({
        quests: without(before.quests, gone),
        recurring: without(before.recurring, gone),
        completed: without(before.completed, gone),
        pendingDeletes: [...get().pendingDeletes, ...gone],
      });
      writeStoredPending([...new Set([...readStoredPending(), ...gone])]);

      const title = [...before.quests, ...before.recurring, ...before.completed].find((q) => gone.has(q.id))?.title;
      const batch: PendingBatch = {
        ids: gone,
        before,
        onUndo: opts?.onUndo,
        timer: setTimeout(() => commit(batch, false), UNDO_WINDOW_MS),
        toastId: 0,
      };
      batches.add(batch);

      batch.toastId = useToastStore.getState().push({
        icon: Trash2,
        title: gone.size === 1 ? 'Quest deleted' : `${gone.size} quests deleted`,
        sub: gone.size === 1 && title ? title : 'Undo to bring them back',
        variant: 'xp',
        action: {
          label: 'Undo',
          run: () => {
            // Already sent (the page was hidden): too late to bring back.
            if (!batches.delete(batch)) return;
            clearTimeout(batch.timer);
            forgetPending(gone);
            // Restore only what this delete took; leave later changes alone.
            set({
              quests: restoreInto(get().quests, before.quests, gone),
              recurring: restoreInto(get().recurring, before.recurring, gone),
              completed: restoreInto(get().completed, before.completed, gone),
            });
            opts?.onUndo?.();
          },
        },
      });
    },
  };
});

/**
 * Send every delete still waiting out its Undo window, now, with keepalive so
 * it survives the page closing. Called when the page is hidden or closed
 * (lib/webResume.ts). Their Undo toasts go, since Undo can no longer work.
 */
export function flushPendingDeletes(): void {
  for (const batch of [...batches]) {
    useToastStore.getState().dismiss(batch.toastId);
    commit(batch, true);
  }
}

/** For tests: forget batches and the stored-pending check between cases. */
export function resetPendingForTests(): void {
  for (const b of batches) clearTimeout(b.timer);
  batches.clear();
  for (const p of pendingSeals.values()) clearTimeout(p.timer);
  pendingSeals.clear();
  deletedIds.clear();
  storedPendingResumed = false;
  seq.quests = seq.recurring = seq.completed = 0;
}
