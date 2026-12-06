/**
 * Tock's brain (the guild's courier, the app's mascot): what it's saying,
 * how it feels, and when to stay quiet. The face on its screen follows the
 * mood (components/mascot/tockDay.ts, faceForMood).
 *
 * A mascot that talks over everything is noise, and noise is the enemy for
 * an ADHD brain — so Tock rate-limits itself. Each event has a priority;
 * while a line is on screen, only something more important may interrupt it.
 * Tapping Tock always gets an answer, because you asked.
 *
 * Visibility persists per device. Turning the mascot off silences every
 * `react()` call, so callers never need to check.
 */

import { create } from 'zustand';
import { MASCOT_EVENTS, pickLine, type MascotEvent, type MascotMood } from '../lib/mascotLines';
import type { TockFace } from '../components/mascot/tockShapes';

const ENABLED_KEY = 'fg:mascot-enabled';
/** How long a line stays up. Long enough to read, short enough to not nag. */
const SHOW_MS = 5200;

function readEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) !== '0';
  } catch {
    return true;
  }
}

interface MascotState {
  enabled: boolean;
  mood: MascotMood;
  message: string | null;
  /** The event the line is for (the dock keeps some quiet on Today, R5.5). */
  event: MascotEvent | null;
  /** Bumps on every reaction, so the mascot can react again (the dock's nod). */
  beat: number;
  priority: number;
  /**
   * The face Tock rests with when no reaction is playing: the Today panel's
   * face (TockPanel sets it, and clears it when it leaves), so the dock's
   * head and the panel never disagree (R3.10). Null: the mood's face.
   */
  restingFace: TockFace | null;
  setRestingFace: (face: TockFace | null) => void;
  /**
   * The line Tock's panel on Today shows now (the visible panel sets it and
   * clears it when it leaves), so the dock's bubble never says the same
   * words beside it (N5.8). Null: no panel is speaking.
   */
  panelSays: string | null;
  setPanelSays: (line: string | null) => void;
  /**
   * The quest whose completion raised the line on screen, for a reward line
   * (a quest done, a trophy, a level up, a streak); `DAILY_SEAL` when the
   * completion was a routine's; null for any other line. An Undo of that
   * completion takes the line down (takeBack).
   */
  source: string | null;
  react: (event: MascotEvent, n?: number) => void;
  dismiss: () => void;
  setEnabled: (on: boolean) => void;
}

let hideTimer: ReturnType<typeof setTimeout> | null = null;

export const useMascotStore = create<MascotState>((set, get) => ({
  enabled: readEnabled(),
  mood: 'idle',
  message: null,
  event: null,
  beat: 0,
  priority: 0,
  restingFace: null,
  panelSays: null,
  source: null,

  setRestingFace: (face) => {
    if (get().restingFace !== face) set({ restingFace: face });
  },

  setPanelSays: (line) => {
    if (get().panelSays !== line) set({ panelSays: line });
  },

  react: (event, n) => {
    // Whose completion this is, worked out before anything may stay quiet,
    // so the queue of seals keeps step with the answers.
    const source = rewardSource(event, Date.now());
    const { enabled, message, priority } = get();
    if (!enabled) return;
    const spec = MASCOT_EVENTS[event];
    // Something is being said: only a more important event cuts in.
    if (message && spec.priority <= priority && event !== 'poke') return;

    set({
      mood: spec.mood,
      message: pickLine(event, n, message),
      event,
      source,
      beat: get().beat + 1,
      priority: spec.priority,
    });

    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      set({ message: null, event: null, source: null, priority: 0, mood: 'idle' });
    }, SHOW_MS);
  },

  dismiss: () => {
    if (hideTimer) clearTimeout(hideTimer);
    set({ message: null, event: null, source: null, priority: 0, mood: 'idle' });
  },

  setEnabled: (on) => {
    try {
      localStorage.setItem(ENABLED_KEY, on ? '1' : '0');
    } catch {
      // Non-fatal — the choice just won't survive a reload.
    }
    if (hideTimer) clearTimeout(hideTimer);
    set({ enabled: on, message: null, event: null, source: null, priority: 0, mood: 'idle' });
  },
}));

/** The source of a reward line raised by a routine's completion (it has no seal at the tap). */
export const DAILY_SEAL = 'daily';
/**
 * How long after a completion's answer its trophy, streak or level up still
 * counts as its own (the level up follows 500 ms later, useCompleteQuest).
 */
const REWARD_WINDOW_MS = 1500;

const REWARDS: ReadonlySet<MascotEvent> = new Set<MascotEvent>(['questDone', 'achievement', 'levelUp', 'streak']);

/** Quests sealed at the tap ("fg:departed") whose answer has not come yet, oldest first. */
let pendingSeals: string[] = [];
/** Quests sealed at the tap this visit: an Undo of any other is a routine's. */
const sealedEver = new Set<string>();
/** The completion that answered last, and when. */
let lastDone: { id: string; at: number } | null = null;

/** A quest was sealed at the tap (the quest store's "fg:departed"). */
export function noteSeal(id: string): void {
  pendingSeals = [...pendingSeals.filter((x) => x !== id), id].slice(-20);
  sealedEver.add(id);
}

/** A seal failed ("fg:departed-failed"): it raised nothing. */
export function noteSealFailed(id: string): void {
  pendingSeals = pendingSeals.filter((x) => x !== id);
}

/**
 * Which completion a reward line belongs to. "Quest done" is said once per
 * completion, the moment its answer comes: it takes the oldest seal still
 * waiting, or is a routine's when none waits. A trophy, streak or level up
 * belongs to the completion that answered just before it; one from anywhere
 * else (a check-in, much later) belongs to none.
 */
function rewardSource(event: MascotEvent, now: number): string | null {
  if (event === 'questDone') {
    const id = pendingSeals.shift() ?? DAILY_SEAL;
    lastDone = { id, at: now };
    return id;
  }
  if (!REWARDS.has(event)) return null;
  return lastDone && now - lastDone.at <= REWARD_WINDOW_MS ? lastDone.id : null;
}

/**
 * A completion was undone ("fg:quest-uncompleted"): a reward line that it
 * raised (quest done, trophy, level up, streak) comes down at once, on every
 * page, and Tock says the Undo's own line instead (on Today the panel says
 * it, and the dock keeps that bubble closed: dockSpeaks). A reward line for
 * something that was not undone stays.
 */
export function takeBack(questId: string): void {
  if (lastDone?.id === questId) lastDone = null;
  const { message, event, source } = useMascotStore.getState();
  if (!message || event == null || !REWARDS.has(event) || source == null) return;
  const mine = source === questId || (source === DAILY_SEAL && !sealedEver.has(questId));
  if (!mine) return;
  useMascotStore.getState().dismiss();
  useMascotStore.getState().react('undo');
}

/** For tests: forget the seals seen. */
export function resetSeals(): void {
  pendingSeals = [];
  sealedEver.clear();
  lastDone = null;
}

if (typeof window !== 'undefined') {
  const idOf = (e: Event): string | null => {
    const d = (e as CustomEvent<{ id?: unknown; questId?: unknown }>).detail;
    const id = d?.id ?? d?.questId;
    return typeof id === 'string' ? id : null;
  };
  window.addEventListener('fg:departed', (e) => {
    const id = idOf(e);
    if (id) noteSeal(id);
  });
  window.addEventListener('fg:departed-failed', (e) => {
    const id = idOf(e);
    if (id) noteSealFailed(id);
  });
  window.addEventListener('fg:quest-uncompleted', (e) => {
    const id = idOf(e);
    if (id) takeBack(id);
  });
}

/**
 * Fire-and-forget helper for code outside React (stores, handlers). The name
 * is from the duck's days; callers across the app use it, so it stays.
 */
export function duckReact(event: MascotEvent, n?: number): void {
  useMascotStore.getState().react(event, n);
}

/**
 * Events whose words Tock's panel says itself on Today (R5.5, N5.8): a seal,
 * an undo and the hello. There the dock's head still nods and changes its
 * face, but keeps the bubble closed, so one Tock speaks.
 */
const PANEL_SPEAKS: ReadonlySet<MascotEvent> = new Set<MascotEvent>([
  'questDone',
  'undo',
  'welcome',
  'greetMorning',
  'greetMorningClear',
  'greetAfternoon',
  'greetWorkEvening',
  'greetEvening',
  'greetEveningTiny',
  'greetLateEvening',
  'greetNight',
]);

/**
 * Whether the dock opens its bubble for the line it holds: never for what
 * the panel says on Today, and never with the very words the panel shows
 * (R5.5, N5.8). Every other page keeps the bubble.
 */
export function dockSpeaks({
  message,
  event,
  onMainPage,
  panelSays,
}: {
  message: string | null;
  event: MascotEvent | null;
  onMainPage: boolean;
  panelSays: string | null;
}): boolean {
  if (!message) return false;
  if (panelSays != null && message === panelSays) return false;
  return !(onMainPage && event != null && PANEL_SPEAKS.has(event));
}
