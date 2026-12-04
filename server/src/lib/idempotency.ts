/**
 * Logging time once, however often the request is sent.
 *
 * A focus session that ends on a flaky connection is sent again by the
 * client, and the first try may well have been written: the minutes were
 * counted twice (SV, "logs its minutes twice"). So POST /quests/:id/focus and
 * POST /quests/:id/hours take an optional `idempotencyKey` (any id the client
 * makes up for that one session or entry). It is kept in the `data` of the
 * activity row the log writes (no new table, no migration), with the moment
 * it was written. The same key for the same quest within a day is answered
 * with the first result, and nothing new is logged.
 *
 * Two copies racing each other (sent before the first has been answered) are
 * held one behind the other on this server (`withKeyLock`), so the second
 * finds the first's row. That lock is per process: the API runs as one.
 *
 * Pure except for the lock's map; tested directly.
 */

import { z } from 'zod';

/** How long a key is remembered: the same key a day later logs again. */
export const IDEMPOTENCY_WINDOW_MS = 24 * 60 * 60_000;

/** A key as a client sends it: any short id (a UUID fits). */
export const IdempotencyKeySchema = z.string().trim().min(1).max(100).optional();

/** What a log keeps in its row's `data` so a repeat can be recognised. */
export function keyData(key: string | undefined, now: Date): { idempotencyKey?: string; loggedAt?: string } {
  return key ? { idempotencyKey: key, loggedAt: now.toISOString() } : {};
}

/**
 * The row an earlier send of this key wrote, or null when there is none (or
 * it is more than a day old). `rows` are the quest's log rows of the same
 * kind; when they carry no `loggedAt` (older rows) their `at` stands in.
 */
export function firstWithKey<T extends { at: Date; data: unknown }>(rows: T[], key: string, now: Date): T | null {
  let first: { row: T; t: number } | null = null;
  for (const row of rows) {
    const d = row.data as { idempotencyKey?: unknown; loggedAt?: unknown } | null;
    if (!d || d.idempotencyKey !== key) continue;
    const logged = typeof d.loggedAt === 'string' ? Date.parse(d.loggedAt) : NaN;
    const t = Number.isFinite(logged) ? logged : row.at.getTime();
    if (now.getTime() - t > IDEMPOTENCY_WINDOW_MS) continue;
    if (!first || t < first.t) first = { row, t };
  }
  return first?.row ?? null;
}

const inFlight = new Map<string, Promise<unknown>>();

/**
 * Run `fn` only after any earlier call with the same `lockKey` has finished,
 * so a check-then-write cannot interleave with its own twin. No key: runs at
 * once. The map holds only calls still running.
 */
export async function withKeyLock<T>(lockKey: string | null, fn: () => Promise<T>): Promise<T> {
  if (!lockKey) return fn();
  const before = inFlight.get(lockKey);
  // Nothing ahead: start now (not a tick later), so the slot is taken at once.
  const run = before ? before.then(fn) : fn();
  const settled = run.catch(() => undefined);
  inFlight.set(lockKey, settled);
  try {
    return await run;
  } finally {
    if (inFlight.get(lockKey) === settled) inFlight.delete(lockKey);
  }
}

/** For tests: how many keys are held right now. */
export function locksHeld(): number {
  return inFlight.size;
}
