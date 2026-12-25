/**
 * The journey and today's bounty board, as the server has them, and which
 * postcard is open. Which cards have been read is kept on this device only:
 * nothing depends on it but the "New" mark.
 */

import { create } from 'zustand';
import { api, type BountyDTO, type JourneyDTO } from '../lib/api';

const READ_KEY = 'fg:postcards-read';

function readSet(): number[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(READ_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
}

interface JourneyState {
  journey: JourneyDTO | null;
  bounty: BountyDTO | null;
  /** The first load failed and there is nothing to show. */
  failed: boolean;
  /** Stations whose card has been opened here. */
  read: number[];
  /** The open postcard's station, or null. */
  card: number | null;
  load: () => Promise<void>;
  take: (questId: string) => Promise<void>;
  openCard: (index: number) => void;
  closeCard: () => void;
}

/** Only the newest answer is kept: a slow one from before a completion must not undo it. */
let asked = 0;

export const useJourneyStore = create<JourneyState>((set, get) => ({
  journey: null,
  bounty: null,
  failed: false,
  read: readSet(),
  card: null,

  load: async () => {
    const mine = ++asked;
    try {
      const [journey, bounty] = await Promise.all([api.journey.get(), api.journey.bounty()]);
      if (mine === asked) set({ journey, bounty, failed: false });
    } catch {
      // What was loaded before stays; with nothing loaded the page says so.
      if (mine === asked) set({ failed: get().journey === null });
    }
  },

  take: async (questId) => {
    const bounty = await api.journey.takeBounty(questId);
    asked += 1;
    set({ bounty });
    void get().load();
  },

  openCard: (index) => {
    const read = get().read.includes(index) ? get().read : [...get().read, index];
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(read));
    } catch {
      // Private mode: the mark comes back next visit.
    }
    set({ card: index, read });
    // Arrived a moment ago and not in the loaded journey yet.
    if (!get().journey?.stops.some((s) => s.index === index)) void get().load();
  },
  closeCard: () => set({ card: null }),
}));

/** Stations reached whose card has not been opened, oldest first. */
export function unreadStops(journey: JourneyDTO | null, read: readonly number[]): number[] {
  return journey ? journey.stops.map((s) => s.index).filter((i) => !read.includes(i)) : [];
}
