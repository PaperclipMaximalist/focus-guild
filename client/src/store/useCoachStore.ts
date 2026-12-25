/**
 * "I'm stuck", pick-up notes, coming back and the weekly letter, as the
 * server has them (routes/coach.ts), and which of their sheets is open.
 */

import { create } from 'zustand';
import { api, type CoachTodayDTO, type LetterDTO } from '../lib/api';
import { FOCUS_LOGGED_EVENT, useTimerStore } from './useTimerStore';

export interface QuestRef {
  id: string;
  title: string;
}
export interface Note {
  text: string;
  at: string;
}

const LETTER_KEY = 'fg:letter-read';
const SKIPS_KEY = 'fg:note-skips';
/** Skipped this often in a row, the note is not asked for any more. The quest's sheet still offers it. */
const SKIPS_MAX = 3;

const stored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode: forgotten with the visit.
  }
};

interface CoachState {
  today: CoachTodayDTO | null;
  letter: LetterDTO | null;
  /** The week whose letter was opened on this device. */
  letterRead: string | null;
  letterOpen: boolean;
  /** The quest the "stuck" sheet is about. */
  stuck: QuestRef | null;
  /** The quest a note is being left on, and the minutes just saved (0 when it was opened by hand). */
  noting: (QuestRef & { saved: number }) | null;
  /** Notes by quest; null is known to have none. */
  notes: Record<string, Note | null>;
  load: () => Promise<void>;
  openLetter: () => void;
  closeLetter: () => void;
  openStuck: (quest: QuestRef) => void;
  closeStuck: () => void;
  /** After a session: true when the note is asked for, so the caller needs no notice of its own. */
  askNote: (quest: QuestRef, saved: number) => boolean;
  openNote: (quest: QuestRef) => void;
  skipNote: () => void;
  saveNote: (text: string) => Promise<void>;
  loadNote: (questId: string) => Promise<void>;
}

/** A session shorter than this leaves nothing to pick up. */
const NOTE_FROM_MIN = 5;

export const useCoachStore = create<CoachState>((set, get) => ({
  today: null,
  letter: null,
  letterRead: stored(LETTER_KEY),
  letterOpen: false,
  stuck: null,
  noting: null,
  notes: {},

  load: async () => {
    // Extras on Today: when they cannot be read, nothing is said and nothing is missing.
    await Promise.all([
      api.coach.today().then((today) => set({ today })).catch(() => undefined),
      api.coach.letter().then((letter) => set({ letter })).catch(() => undefined),
    ]);
  },

  openLetter: () => {
    const week = get().letter?.week;
    if (!week) return;
    store(LETTER_KEY, week);
    set({ letterOpen: true, letterRead: week });
  },
  closeLetter: () => set({ letterOpen: false }),

  openStuck: (quest) => set({ stuck: { id: quest.id, title: quest.title } }),
  closeStuck: () => set({ stuck: null }),

  askNote: (quest, saved) => {
    if (saved < NOTE_FROM_MIN || Number(stored(SKIPS_KEY) ?? 0) >= SKIPS_MAX) return false;
    set({ noting: { ...quest, saved } });
    return true;
  },
  openNote: (quest) => set({ noting: { id: quest.id, title: quest.title, saved: 0 } }),
  skipNote: () => {
    // Only a note that was asked for can be skipped; closing one opened by hand says nothing.
    if (get().noting?.saved) store(SKIPS_KEY, String(Number(stored(SKIPS_KEY) ?? 0) + 1));
    set({ noting: null });
  },
  saveNote: async (text) => {
    const quest = get().noting;
    if (!quest) return;
    const note = await api.coach.leaveNote(quest.id, text);
    store(SKIPS_KEY, '0');
    set((s) => ({ notes: { ...s.notes, [quest.id]: note }, noting: s.noting?.id === quest.id ? null : s.noting }));
  },
  loadNote: async (questId) => {
    if (questId in get().notes) return;
    try {
      const note = await api.coach.note(questId);
      set((s) => (questId in s.notes ? s : { notes: { ...s.notes, [questId]: note } }));
    } catch {
      // Asked again the next time the quest shows.
    }
  },
}));

// Working on a quest again uses its note up (the server counts it so too).
if (typeof window !== 'undefined') {
  window.addEventListener(FOCUS_LOGGED_EVENT, () => {
    const id = useTimerStore.getState().active?.questId;
    if (id) useCoachStore.setState((s) => ({ notes: { ...s.notes, [id]: null } }));
  });
}
