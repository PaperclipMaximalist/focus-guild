/**
 * The Settings page's form logic, kept apart from React so it can be tested.
 *
 * What the page shows is what is saved: the planner settings save to the
 * member's account as they change (after a short pause, so a slider drag is one
 * save), and "is anything unsaved" compares the form with what was last loaded
 * or saved, never with the defaults. A move back to a default is a change like
 * any other, and saving sends the whole set of differences from the defaults
 * (PUT /settings replaces the stored set, so {} puts everything back).
 */

import {
  errorText,
  type ScoreWeights,
  type SchedulerConfigShape,
  type WorkingHours,
} from '../lib/api';

/**
 * The planner settings this page edits. `workDays` (0 = Sunday to 6 =
 * Saturday) is the round 2 days-off setting (WD12): the planner plans no
 * work on other days. Default: all seven, today's behaviour.
 */
export type PlannerConfig = SchedulerConfigShape & { workDays: number[] };
export type PlannerOverrides = Partial<PlannerConfig>;

/** Every day of the week: the default for `workDays`. */
export const EVERY_DAY: readonly number[] = [0, 1, 2, 3, 4, 5, 6];

/** A list of weekdays as the server takes it: whole days 0 to 6, once each, in order. Null when unusable. */
export function cleanDays(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null;
  const days = [...new Set(raw.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
  return days;
}

/** Only the fields this page knows. Old saved sets may carry dead keys (weights, breakPolicy); they are dropped. */
export function knownOverrides(raw: unknown): PlannerOverrides {
  const { scoreWeights, workingHours, horizonDays, softMaxBlockMin, chronotype, workDays } =
    (raw ?? {}) as PlannerOverrides;
  const days = cleanDays(workDays);
  return {
    ...(scoreWeights ? { scoreWeights } : {}),
    ...(workingHours ? { workingHours } : {}),
    ...(horizonDays !== undefined ? { horizonDays } : {}),
    ...(softMaxBlockMin !== undefined ? { softMaxBlockMin } : {}),
    ...(chronotype ? { chronotype } : {}),
    ...(days && days.length ? { workDays: days } : {}),
  };
}

/** The defaults with the member's own settings laid over them: what the planner uses. */
export function mergeConfig(defaults: SchedulerConfigShape & { workDays?: number[] }, overrides: PlannerOverrides): PlannerConfig {
  return {
    scoreWeights: { ...defaults.scoreWeights, ...(overrides.scoreWeights ?? {}) },
    workingHours: { ...defaults.workingHours, ...(overrides.workingHours ?? {}) },
    horizonDays: overrides.horizonDays ?? defaults.horizonDays,
    softMaxBlockMin: overrides.softMaxBlockMin ?? defaults.softMaxBlockMin,
    chronotype: overrides.chronotype ?? defaults.chronotype ?? 'standard',
    workDays: cleanDays(overrides.workDays) ?? cleanDays(defaults.workDays) ?? [...EVERY_DAY],
  };
}

/** Only what differs from the defaults: the set PUT /settings stores. */
export function diffFromDefault(defaults: SchedulerConfigShape & { workDays?: number[] }, current: PlannerConfig): PlannerOverrides {
  const out: PlannerOverrides = {};

  const weightDiff: Partial<ScoreWeights> = {};
  (Object.keys(current.scoreWeights) as Array<keyof ScoreWeights>).forEach((k) => {
    if (current.scoreWeights[k] !== defaults.scoreWeights[k]) weightDiff[k] = current.scoreWeights[k];
  });
  if (Object.keys(weightDiff).length) out.scoreWeights = weightDiff as ScoreWeights;

  const hoursDiff: Partial<WorkingHours> = {};
  (Object.keys(current.workingHours) as Array<keyof WorkingHours>).forEach((k) => {
    if (current.workingHours[k] !== defaults.workingHours[k]) hoursDiff[k] = current.workingHours[k];
  });
  if (Object.keys(hoursDiff).length) out.workingHours = hoursDiff as WorkingHours;

  if (current.horizonDays !== defaults.horizonDays) out.horizonDays = current.horizonDays;
  if (current.softMaxBlockMin !== defaults.softMaxBlockMin) out.softMaxBlockMin = current.softMaxBlockMin;
  if (current.chronotype !== (defaults.chronotype ?? 'standard')) out.chronotype = current.chronotype;
  const defaultDays = cleanDays(defaults.workDays) ?? [...EVERY_DAY];
  const days = cleanDays(current.workDays) ?? defaultDays;
  if (!sameValue(days, defaultDays)) out.workDays = days;
  return out;
}

/**
 * The body PUT /settings is sent: the differences from the defaults, always
 * with `workDays` (all seven when none is off). The server keeps the stored
 * days when a body has none (PD1, so an old tab cannot erase days off), so
 * clearing the last day off must say every day out loud.
 */
export function settingsBody(
  defaults: (SchedulerConfigShape & { workDays?: number[] }) | null,
  overrides: PlannerOverrides,
): PlannerOverrides {
  const days = cleanDays(overrides.workDays);
  if (days && days.length) return { ...overrides, workDays: days };
  const fallback = cleanDays(defaults?.workDays);
  return { ...overrides, workDays: fallback && fallback.length ? fallback : [...EVERY_DAY] };
}

/** Turn one weekday on or off. The last day on stays on: a week with no work days plans nothing at all. */
export function toggleDay(days: readonly number[], day: number): number[] {
  const on = days.includes(day);
  if (on && days.length === 1) return [...days];
  return (cleanDays(on ? days.filter((d) => d !== day) : [...days, day]) ?? []);
}

/** A stored set as the planner reads it: the same settings always give the same set (no keys that equal a default). */
export function normalizeOverrides(defaults: SchedulerConfigShape & { workDays?: number[] }, overrides: PlannerOverrides): PlannerOverrides {
  return diffFromDefault(defaults, mergeConfig(defaults, knownOverrides(overrides)));
}

/** Deep equality for plain JSON values, key order ignored. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a as object).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b as object).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Hours that start and end at the same time leave nothing to plan (the server refuses them too). */
export function hoursAreEmpty({ startHour, endHour }: WorkingHours): boolean {
  return startHour === endHour;
}

export type NumberCheck = { ok: true; value: number } | { ok: false; message: string };

/**
 * A number field as the server takes it: a whole number from min to max.
 * `what` names the field in the sentence ("Planning horizon").
 */
export function checkWholeNumber(text: string, min: number, max: number, what: string, unit: string): NumberCheck {
  const t = text.trim();
  const range = `from ${min} to ${max} ${unit}`;
  if (t === '') return { ok: false, message: `${what} needs a number, ${range}.` };
  const n = Number(t);
  if (!Number.isFinite(n)) return { ok: false, message: `${what} needs a number, ${range}.` };
  if (!Number.isInteger(n)) return { ok: false, message: `${what} must be a whole number, ${range}.` };
  if (n < min || n > max) return { ok: false, message: `${what} must be ${range}.` };
  return { ok: true, value: n };
}

// ─── Saving as the member goes ──────────────────────────────────────────────

export type SaveState =
  /** Nothing to save, and nothing saved during this visit. */
  | { kind: 'idle' }
  /** A change is waiting for the pause before it is sent. */
  | { kind: 'pending' }
  | { kind: 'saving' }
  /** The last change reached the server. */
  | { kind: 'saved' }
  | { kind: 'error'; message: string };

export interface Autosaver<T> {
  /** The form now holds `value`; save it after the pause unless it is what is saved. */
  change(value: T): void;
  /** Send a waiting change now (leaving the page). Resolves when nothing is waiting or being sent. */
  flush(): Promise<void>;
  /** Hold saving: drop a waiting change (the form became invalid). The next change() lifts the hold. */
  cancel(): void;
  /** Send the form again after a failed save. */
  retry(): Promise<void>;
  /** What the server holds now (after a load or a reset): drops anything waiting. */
  reset(saved: T): void;
  /** True while the form differs from what is saved, or a save is on its way. */
  dirty(): boolean;
  state(): SaveState;
}

export function createAutosaver<T>(opts: {
  initial: T;
  save: (value: T) => Promise<void>;
  same: (a: T, b: T) => boolean;
  delayMs: number;
  onState?: (s: SaveState) => void;
  /** Called after each successful save, with what was saved. */
  onSaved?: (value: T) => void;
  /** The sentence for a failed save; errorText (lib/api.ts) by default. */
  errorMessage?: (err: unknown) => string;
}): Autosaver<T> {
  let saved = opts.initial;
  let latest = opts.initial;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight: Promise<void> | null = null;
  let st: SaveState = { kind: 'idle' };
  // Bumped by reset(): a save that started before a reset must not overwrite the new baseline.
  let epoch = 0;
  // Set by cancel(): the form is invalid, so nothing is sent until the next change().
  let held = false;

  const set = (s: SaveState) => {
    st = s;
    opts.onState?.(s);
  };
  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const run = (): Promise<void> => {
    clearTimer();
    if (inFlight) return inFlight;
    if (held) return Promise.resolve();
    if (opts.same(latest, saved)) {
      // Back to what the server holds: nothing waits and nothing is wrong.
      if (st.kind === 'pending' || st.kind === 'error') set({ kind: 'idle' });
      return Promise.resolve();
    }
    const value = latest;
    const myEpoch = epoch;
    set({ kind: 'saving' });
    inFlight = opts
      .save(value)
      .then(
        () => {
          inFlight = null;
          if (myEpoch !== epoch) return;
          saved = value;
          opts.onSaved?.(value);
          if (held || opts.same(latest, saved)) set({ kind: 'saved' });
          else return run();
        },
        (err: unknown) => {
          inFlight = null;
          if (myEpoch !== epoch) return;
          set({ kind: 'error', message: (opts.errorMessage ?? errorText)(err) });
        },
      );
    return inFlight;
  };

  return {
    change(value) {
      latest = value;
      held = false;
      clearTimer();
      if (inFlight) {
        // The running save checks `latest` when it ends and sends again if needed.
        return;
      }
      if (opts.same(latest, saved)) {
        if (st.kind === 'pending' || st.kind === 'error') set({ kind: 'idle' });
        return;
      }
      set({ kind: 'pending' });
      timer = setTimeout(() => void run(), opts.delayMs);
    },
    async flush() {
      await run();
      // A save that was running may have queued one more for a later change.
      while (inFlight) await inFlight;
    },
    cancel() {
      clearTimer();
      held = true;
      if (st.kind === 'pending') set({ kind: 'idle' });
    },
    retry() {
      return run();
    },
    reset(value) {
      epoch += 1;
      clearTimer();
      inFlight = null;
      saved = value;
      latest = value;
      held = false;
      set({ kind: 'idle' });
    },
    dirty() {
      return timer !== null || inFlight !== null || (!held && !opts.same(latest, saved));
    },
    state() {
      return st;
    },
  };
}

/** A value kept outside React's render (whether the page is open, why it cannot save), read and set by effects. */
export interface Box<T> {
  get(): T;
  set(value: T): void;
}

export function box<T>(initial: T): Box<T> {
  let v = initial;
  return {
    get: () => v,
    set: (value) => {
      v = value;
    },
  };
}

// ─── After a save: is the plan up to date? (S3.3) ────────────────────────────

/** What the page needs from the plan to say whether it was re-made. */
export interface PlanFollow {
  /** Read the plan (the server already re-made it). */
  fetch: () => Promise<boolean>;
  /** Tell the plan its inputs changed (planInputsChanged('settings')). */
  notify: () => void;
  /** Resolves once that re-plan has answered or given up (useScheduleStore.whenPlanned). */
  whenPlanned: () => Promise<void>;
  /** When the plan in this tab was made, and whether its last request failed. */
  stamp: () => { generatedAt: string | null; error: string | null };
}

/**
 * After a settings save: when the server re-made the plan, read it (no second
 * re-plan); otherwise ask for one. Resolves true only when a re-plan really
 * answered, so the page says "Plan updated" only then.
 */
export async function followSettingsSave(replanned: boolean, plan: PlanFollow): Promise<boolean> {
  if (replanned) {
    void plan.fetch();
    return true;
  }
  const before = plan.stamp().generatedAt;
  plan.notify();
  await plan.whenPlanned();
  const after = plan.stamp();
  return after.error === null && after.generatedAt !== null && after.generatedAt !== before;
}

/** The status bar's words once a save went through. */
export function savedText(planUpdated: boolean): string {
  return planUpdated ? 'Saved. Plan updated.' : 'Saved.';
}
