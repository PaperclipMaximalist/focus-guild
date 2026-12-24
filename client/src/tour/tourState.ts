/**
 * The first-open tour, without React: its steps, what this device remembers
 * of it, and who gets it.
 *
 * A brand-new member gets the tour once, over Today. "New" is read from the
 * account (no quests, no routines, nothing finished, no XP), so it needs no
 * column of its own. Someone who skips it with an empty account is offered it
 * again on another device, and nowhere else. A tour cut off half way (a
 * reload, the phone put away) carries on at the step it was on, although the
 * account is no longer empty by then.
 */

export const TOUR_STEPS = ['pitch', 'cost', 'hello', 'world', 'jot', 'energy', 'plan', 'win', 'done'] as const;
export type TourStep = (typeof TOUR_STEPS)[number];

/** The steps that are counted for the member: "2 of 5". The pitch before them and the last screen are not work. */
export const COUNTED_STEPS: readonly TourStep[] = ['world', 'jot', 'energy', 'plan', 'win'];

/** Something the member jotted during the tour, as its list shows it. */
export interface TourJot {
  id: string;
  kind: 'quest' | 'busy';
  title: string;
  /** "45m · Fri, Dec 25": what the line was read as. */
  facts: string;
}

/** The two-minute quest picked for the first win. */
export interface TourTiny {
  id: string;
  title: string;
}

export interface TourRecord {
  /** Finished or skipped: never opened by itself again. */
  done: boolean;
  step: TourStep;
  jots: TourJot[];
  tiny: TourTiny | null;
}

export const FRESH_TOUR: TourRecord = { done: false, step: TOUR_STEPS[0], jots: [], tiny: null };

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const device = (): Store | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const keyFor = (userId: string) => `fg:tour:${userId}`;

/** What this device remembers of the member's tour, or null when it never started here. */
export function readTour(userId: string, store: Store | null = device()): TourRecord | null {
  try {
    const raw = JSON.parse(store?.getItem(keyFor(userId)) ?? 'null') as Partial<TourRecord> | null;
    if (!raw || typeof raw !== 'object') return null;
    const step = TOUR_STEPS.find((s) => s === raw.step) ?? TOUR_STEPS[0];
    return {
      done: raw.done === true,
      step,
      jots: Array.isArray(raw.jots) ? raw.jots : [],
      tiny: raw.tiny && typeof raw.tiny.id === 'string' ? raw.tiny : null,
    };
  } catch {
    return null;
  }
}

export function writeTour(userId: string, record: TourRecord, store: Store | null = device()): void {
  try {
    store?.setItem(keyFor(userId), JSON.stringify(record));
  } catch {
    // Storage blocked: remembered for this visit only.
  }
}

/** Nothing on the account yet. Every list must have been read: "not known yet" is not "none". */
export function isNewcomer(a: { totalXP: number; quests: number; routines: number; finished: number }): boolean {
  return a.totalXP === 0 && a.quests === 0 && a.routines === 0 && a.finished === 0;
}

/** Whether the tour opens by itself when the member lands on Today. */
export function opensByItself(record: TourRecord | null, newcomer: boolean): boolean {
  return record ? !record.done : newcomer;
}
