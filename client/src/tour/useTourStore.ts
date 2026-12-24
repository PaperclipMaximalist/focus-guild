/**
 * Whether the tour is on screen, and where it is. Every change is written to
 * the device (tourState.ts), so a reload carries on from the same step.
 */

import { create } from 'zustand';
import { FRESH_TOUR, TOUR_STEPS, readTour, writeTour, type TourJot, type TourRecord, type TourStep, type TourTiny } from './tourState';

interface TourStore {
  /** The member it is open for; null when it is closed. */
  userId: string | null;
  record: TourRecord;
  /** Which way the last move went, so a screen comes in from the side it lies on. */
  forward: boolean;
  /** Open where it was left (also after a skip, from the notice's "Go back"). */
  resume: (userId: string) => void;
  /** Open from the start, for someone who asks to see it again. */
  restart: (userId: string) => void;
  go: (step: TourStep) => void;
  addJot: (jot: TourJot) => void;
  dropJot: (id: string) => void;
  setTiny: (tiny: TourTiny | null) => void;
  /** Finished or skipped: it never opens by itself again. */
  finish: () => void;
  /** Off the screen without counting as seen (its code could not be loaded). */
  close: () => void;
}

export const useTourStore = create<TourStore>((set, get) => {
  const save = (change: Partial<TourRecord>) => {
    const { userId } = get();
    const record = { ...get().record, ...change };
    set({ record });
    if (userId) writeTour(userId, record);
  };
  return {
    userId: null,
    record: FRESH_TOUR,
    forward: true,
    resume: (userId) => {
      set({ userId, record: readTour(userId) ?? FRESH_TOUR });
      save({ done: false });
    },
    restart: (userId) => {
      set({ userId, record: FRESH_TOUR });
      save({});
    },
    go: (step) => {
      set({ forward: TOUR_STEPS.indexOf(step) >= TOUR_STEPS.indexOf(get().record.step) });
      save({ step });
    },
    addJot: (jot) => save({ jots: [...get().record.jots, jot] }),
    dropJot: (id) => save({ jots: get().record.jots.filter((j) => j.id !== id) }),
    setTiny: (tiny) => save({ tiny }),
    finish: () => {
      save({ done: true });
      set({ userId: null });
    },
    close: () => set({ userId: null }),
  };
});
