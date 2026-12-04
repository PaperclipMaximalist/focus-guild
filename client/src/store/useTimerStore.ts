/**
 * Focus Timer store.
 *
 * Tracks a single active focus session:
 *   - questId / questTitle / durationMin — what to work on
 *   - startedAt — when the session began
 *   - paused — true if user clicked pause
 *
 * The UI countdown is computed from `startedAt` + accumulated paused time,
 * so a page refresh doesn't break the timer (we persist active session to
 * localStorage).
 *
 * Logged time: the session remembers how many of its minutes the server has
 * already taken (`loggedMinutes`), so pressing Complete again after a failed
 * completion, or "Stop for now" after that, never writes the same minutes
 * twice (unloggedMinutes, logFocus).
 */

import { create } from 'zustand';
import { cancelTimerEnd, scheduleTimerEnd } from '../native/notify';
import { planInputsChanged } from '../lib/planEvents';

export interface ActiveSession {
  questId: string;
  questTitle: string;
  durationMin: number;
  startedAt: number; // ms-epoch
  pausedAt: number | null; // ms-epoch when paused; null when running
  /** Cumulative paused milliseconds, applied as offset to expected-end. */
  pausedTotalMs: number;
  /**
   * The quest is a round (repeats). Kept with the session because the timer can
   * be finished from any page, including ones that never loaded the rounds, and
   * a round finished through the ordinary route would be closed for good.
   */
  daily?: boolean;
  /** Minutes of this session the server already has. Absent on sessions saved before it existed: none. */
  loggedMinutes?: number;
  /** How many times the session was paused (interruptions). */
  pauseCount?: number;
}

/** The most one session logs, the same cap as POST /quests/:id/focus. */
export const MAX_SESSION_MIN = 600;

/** Milliseconds actually focused as of `now`: wall time minus pauses, a pause in progress included. */
export function focusedMs(s: ActiveSession, now: number): number {
  const pausedNow = s.pausedAt !== null ? now - s.pausedAt : 0;
  return Math.max(0, now - s.startedAt - s.pausedTotalMs - pausedNow);
}

/**
 * Whole minutes of the session the server does not have yet. The first log
 * rounds to the nearest minute (as the timer always has); after that only
 * whole new minutes count, so a quick retry logs nothing.
 */
export function unloggedMinutes(s: ActiveSession, now: number): number {
  const focused = focusedMs(s, now) / 60_000;
  const logged = Math.max(0, s.loggedMinutes ?? 0);
  const total = logged === 0 ? Math.round(focused) : logged + Math.floor(focused - logged + 1e-9);
  return Math.max(0, Math.min(MAX_SESSION_MIN, total) - logged);
}

/** The session after `minutes` more of it were logged. */
export function withLogged(s: ActiveSession, minutes: number): ActiveSession {
  return { ...s, loggedMinutes: (s.loggedMinutes ?? 0) + minutes };
}

/** Sends minutes to the server (api.quests.focus); rejects when they were not saved. */
export type SendFocus = (questId: string, minutes: number) => Promise<unknown>;

interface TimerState {
  active: ActiveSession | null;
  /** Whether the timer's screen is showing. Never persisted: after a reload the session runs and the screen is closed. */
  open: boolean;
  show: () => void;
  hide: () => void;
  start: (input: { questId: string; questTitle: string; durationMin: number; daily?: boolean }) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  /**
   * Logs the minutes the server does not have yet, at most once however often
   * it is called. Resolves with the minutes logged (0 when there were none);
   * rejects, changing nothing, when the server did not take them.
   */
  logFocus: (send: SendFocus) => Promise<number>;
  /** Ends the session without logging; returns it so `restore` can undo. */
  discard: () => ActiveSession | null;
  /** Puts a discarded session back (Undo) and reopens its screen. Does nothing while another session runs. */
  restore: (session: ActiveSession) => void;
  /** Returns ms until end, accounting for pauses. Negative if past end. */
  remainingMs: () => number;
}

const STORAGE_KEY = 'focusGuild.activeSession';

function loadFromStorage(): ActiveSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ActiveSession;
  } catch {
    return null;
  }
}

function saveToStorage(session: ActiveSession | null) {
  if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else localStorage.removeItem(STORAGE_KEY);
}

/** Milliseconds until the session ends, as of `now` (the pause clock if paused). */
function msLeft(s: ActiveSession, now: number): number {
  return s.startedAt + s.durationMin * 60_000 + s.pausedTotalMs - (s.pausedAt ?? now);
}

/** Tells the "time's up" notification when this session ends. A no-op on the website. */
function scheduleEnd(s: ActiveSession, askPermission = true) {
  const now = Date.now();
  void scheduleTimerEnd({
    questTitle: s.questTitle,
    durationMin: s.durationMin,
    endsAt: new Date(now + msLeft(s, now)),
    askPermission,
  });
}

const sameSession = (a: ActiveSession | null, b: ActiveSession) =>
  !!a && a.questId === b.questId && a.startedAt === b.startedAt;

/** The log request in flight, so a second press waits for it instead of sending the minutes again. */
let logging: Promise<number> | null = null;

export const useTimerStore = create<TimerState>((set, get) => ({
  active: loadFromStorage(),
  open: false,

  show: () => set({ open: true }),
  hide: () => set({ open: false }),

  start: (input) => {
    const session: ActiveSession = {
      questId: input.questId,
      questTitle: input.questTitle,
      durationMin: input.durationMin,
      daily: input.daily ?? false,
      startedAt: Date.now(),
      pausedAt: null,
      pausedTotalMs: 0,
      loggedMinutes: 0,
      pauseCount: 0,
    };
    saveToStorage(session);
    set({ active: session, open: true });
    scheduleEnd(session);
  },

  pause: () => {
    const s = get().active;
    if (!s || s.pausedAt !== null) return;
    const next = { ...s, pausedAt: Date.now(), pauseCount: (s.pauseCount ?? 0) + 1 };
    saveToStorage(next);
    set({ active: next });
    void cancelTimerEnd();
  },

  resume: () => {
    const s = get().active;
    if (!s || s.pausedAt === null) return;
    const pausedMs = Date.now() - s.pausedAt;
    const next = {
      ...s,
      pausedAt: null,
      pausedTotalMs: s.pausedTotalMs + pausedMs,
    };
    saveToStorage(next);
    set({ active: next });
    scheduleEnd(next);
  },

  stop: () => {
    saveToStorage(null);
    set({ active: null, open: false });
    void cancelTimerEnd();
  },

  logFocus: (send) => {
    if (logging) return logging;
    const s = get().active;
    if (!s) return Promise.resolve(0);
    const minutes = unloggedMinutes(s, Date.now());
    if (minutes < 1) return Promise.resolve(0);
    logging = (async () => {
      try {
        await send(s.questId, minutes);
      } finally {
        logging = null;
      }
      // Recorded on the session as it is now (it may have been paused meanwhile).
      const cur = get().active;
      if (cur && sameSession(cur, s)) {
        const next = withLogged(cur, minutes);
        saveToStorage(next);
        set({ active: next });
      }
      planInputsChanged('time-logged');
      return minutes;
    })();
    return logging;
  },

  discard: () => {
    const s = get().active;
    if (!s) return null;
    get().stop();
    return s;
  },

  restore: (session) => {
    if (get().active) return;
    saveToStorage(session);
    set({ active: session, open: true });
    if (session.pausedAt === null && msLeft(session, Date.now()) > 0) scheduleEnd(session, false);
  },

  remainingMs: () => {
    const s = get().active;
    if (!s) return 0;
    const expectedEnd = s.startedAt + s.durationMin * 60_000 + s.pausedTotalMs;
    const effectiveNow = s.pausedAt ?? Date.now();
    return expectedEnd - effectiveNow;
  },
}));

// A session restored from storage that is still running: make sure the notification is set for its end
// (the same id, so scheduling again is harmless). One that ended while the app was closed schedules nothing.
// Never shows the permission prompt here: that is asked when a timer is started.
{
  const restored = useTimerStore.getState().active;
  if (restored && restored.pausedAt === null && msLeft(restored, Date.now()) > 0) scheduleEnd(restored, false);
}
