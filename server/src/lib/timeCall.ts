/**
 * Calling your time: before a focus session gets going the member may say how
 * long the quest will really take, and finds out when it is finished.
 *
 * It is a game about noticing time, not about speed. Being fast earns
 * nothing; a call that lands earns a little XP, and one that misses costs
 * nothing and says by how much. After a few calls the member sees their own
 * habit ("things take you about 1.4 times what you call").
 *
 * The call and its result are kept in the completion's activity-log entry
 * (`data.call`), so they go when the completion is taken back.
 */

import { z } from 'zod';

export const CALL_DEAD_ON_XP = 10;
export const CALL_CLOSE_XP = 5;
/** Under this the quest was as good as finished already: nothing to judge. */
const MIN_ACTUAL = 3;
/** Calls needed before a habit is worth stating. */
export const CALLS_FOR_HABIT = 5;

export const TimeCallSchema = z.object({
  called: z.number().int().min(5).max(600),
  actual: z.number().int().min(0).max(600),
});
export type TimeCall = z.infer<typeof TimeCallSchema>;

export type CallTier = 'dead-on' | 'close' | 'off';
export interface CallResult extends TimeCall {
  tier: CallTier;
  xp: number;
}

/** Within 10 % (or 2 minutes) is dead on, within 25 % (or 3 minutes) is close. Null: too short to judge. */
export function judgeCall({ called, actual }: TimeCall): CallResult | null {
  if (actual < MIN_ACTUAL) return null;
  const miss = Math.abs(actual - called);
  if (miss <= Math.max(2, called * 0.1)) return { called, actual, tier: 'dead-on', xp: CALL_DEAD_ON_XP };
  if (miss <= Math.max(3, called * 0.25)) return { called, actual, tier: 'close', xp: CALL_CLOSE_XP };
  return { called, actual, tier: 'off', xp: 0 };
}

/** The call in a completion's request body, judged. Anything unreadable is no call: a game never blocks a completion. */
export function callFrom(body: unknown): CallResult | null {
  const parsed = TimeCallSchema.safeParse((body as { call?: unknown } | null)?.call);
  return parsed.success ? judgeCall(parsed.data) : null;
}

/** The judged call kept in a log entry's data, or null. */
export function readCall(data: unknown): CallResult | null {
  const c = (data as { call?: unknown } | null)?.call as Partial<CallResult> | null | undefined;
  const parsed = TimeCallSchema.safeParse(c);
  if (!parsed.success) return null;
  return judgeCall(parsed.data);
}

export interface CallHabit {
  calls: number;
  /** Dead on or close. */
  landed: number;
  /** The middle of actual ÷ called, one decimal; null until there are enough calls to say. */
  ratio: number | null;
}

export function callHabit(calls: readonly TimeCall[]): CallHabit {
  const judged = calls.map(judgeCall).filter((c): c is CallResult => c !== null);
  const ratios = judged.map((c) => c.actual / c.called).sort((a, b) => a - b);
  const mid = ratios.length / 2;
  const median = ratios.length % 2 ? ratios[Math.floor(mid)]! : (ratios[mid - 1]! + ratios[mid]!) / 2;
  return {
    calls: judged.length,
    landed: judged.filter((c) => c.tier !== 'off').length,
    ratio: judged.length >= CALLS_FOR_HABIT ? Math.round(median * 10) / 10 : null,
  };
}
