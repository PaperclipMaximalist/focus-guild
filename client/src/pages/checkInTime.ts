/**
 * The energy check's "time available today" is the same value as the Plan's
 * Time available slider: one number, minutes from now. These say which
 * number the check shows before the member moves it.
 */

import type { AvailableTime, CheckIn } from '../lib/api';

export const CHECKIN_STEP_MIN = 15;
/** Sixteen hours: the old check's top, and more than a waking day's free time. */
export const CHECKIN_MAX_MIN = 16 * 60;
const DEFAULT_MIN = 8 * 60;

const snap = (m: number) => Math.min(CHECKIN_MAX_MIN, Math.max(0, Math.round(m / CHECKIN_STEP_MIN) * CHECKIN_STEP_MIN));

/**
 * What the check shows: the member's own pick; else what the plan has now
 * (the slider's value); else today's earlier check; else eight hours.
 */
export function checkInMinutes(
  picked: number | null,
  available: Pick<AvailableTime, 'minutes'> | null | undefined,
  today: Pick<CheckIn, 'availableMinutes'> | null | undefined,
): number {
  if (picked !== null) return snap(picked);
  if (available) return snap(available.minutes);
  if (today) return snap(today.availableMinutes);
  return DEFAULT_MIN;
}
