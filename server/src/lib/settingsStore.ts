/**
 * Every write of a member's planner settings JSON (`schedulerSettings`) goes
 * through here, one at a time per member (PD6, round 4).
 *
 * The JSON holds values owned by different screens: the Settings page's
 * hours and days off, the Plan's slider and rests, the busy times, and the
 * energy check's end of today. Each route used to write the whole JSON from
 * the copy read at the start of its request, so a busy time and a Settings
 * save a few milliseconds apart overwrote each other (the pre-deploy review
 * lost the busy time in 7 of 80 pairs and the Settings save in 41 of 80).
 *
 * Now a write waits for the member's previous write, reads the stored value
 * inside its turn, changes it and saves it. This queue is the settings'
 * own: it is not schedule.ts's plan queue, and a route re-plans after its
 * write has finished, never inside it (a re-plan inside would hold the next
 * settings write for the length of a plan).
 */

import { Prisma } from '../../generated/prisma/client.js';
import { db } from '../db/client.js';

const queue = new Map<string, Promise<unknown>>();

/** Run `work` after every earlier settings write for this member has finished. */
export function oneAtATime<T>(userId: string, work: () => Promise<T>): Promise<T> {
  const run = (queue.get(userId) ?? Promise.resolve()).catch(() => undefined).then(work);
  const tail = run.catch(() => undefined);
  queue.set(userId, tail);
  void tail.then(() => {
    if (queue.get(userId) === tail) queue.delete(userId);
  });
  return run;
}

/** A copy of a stored settings value as a plain object ({} for anything else). */
export function settingsOf(stored: unknown): Record<string, unknown> {
  return typeof stored === 'object' && stored !== null && !Array.isArray(stored) ? { ...(stored as Record<string, unknown>) } : {};
}

/**
 * The member's stored settings, read fresh (the request's copy may be behind
 * a change just made). When the row can't be read, the request's copy.
 */
export async function storedSettings(userId: string, fallback: unknown): Promise<Record<string, unknown>> {
  try {
    const row = await db.user.findUnique({ where: { id: userId }, select: { schedulerSettings: true } });
    return settingsOf(row ? row.schedulerSettings : fallback);
  } catch {
    return settingsOf(fallback);
  }
}

/** What a change decides: the settings to save (null: save nothing) and what the route answers with. */
export interface SettingsChange<T> {
  save: Record<string, unknown> | null;
  result: T;
}

/**
 * Change a member's settings in their turn: `change` gets the stored value,
 * read inside the turn, and returns what to save. Answers with the settings
 * as they now stand (saved, or as read when nothing was saved) and the
 * change's result. With `nullWhenEmpty`, an empty object clears the column
 * (Settings' Reset all with nothing else kept).
 */
export function editSettings<T>(
  userId: string,
  fallback: unknown,
  change: (current: Record<string, unknown>) => SettingsChange<T> | Promise<SettingsChange<T>>,
  opts: { nullWhenEmpty?: boolean } = {},
): Promise<{ settings: Record<string, unknown>; result: T }> {
  return oneAtATime(userId, async () => {
    const current = await storedSettings(userId, fallback);
    const { save, result } = await change({ ...current });
    if (!save) return { settings: current, result };
    const value = opts.nullWhenEmpty && Object.keys(save).length === 0 ? Prisma.JsonNull : (save as object);
    await db.user.update({ where: { id: userId }, data: { schedulerSettings: value } });
    return { settings: save, result };
  });
}
