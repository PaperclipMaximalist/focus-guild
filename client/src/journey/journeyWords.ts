/**
 * The sentences the journey, the bounty board and time calls use, kept apart
 * from the components so they can be tested (journeyWords.test.ts).
 */

import type { CallHabitDTO, JourneyDTO, TimeCallResult } from '../lib/api';

/** "About 3 quests", from what this member's quests usually earn; null before there is anything to go by. */
export function questsAway(toGo: number, typicalXP: number | null): string | null {
  if (!typicalXP) return null;
  const n = Math.max(1, Math.ceil(toGo / typicalXP));
  return n === 1 ? 'About one quest' : `About ${n} quests`;
}

/** How far along the stretch to the next station, 0 to 100. */
export function legPct(j: Pick<JourneyDTO, 'km' | 'next'>): number {
  const span = j.next.km - j.next.fromKm;
  return span <= 0 ? 0 : Math.max(0, Math.min(100, ((j.km - j.next.fromKm) / span) * 100));
}

/** What a finished time call says in the completion's notice. A miss is a fact, never a fault. */
export function callText(c: TimeCallResult): string {
  const said = `Called ${c.called} min, took ${c.actual}`;
  if (c.tier === 'dead-on') return `${said}. Dead on, +${c.xp} XP`;
  if (c.tier === 'close') return `${said}. Close, +${c.xp} XP`;
  return said;
}

/** The member's own habit with time, in one sentence. */
export function habitText(h: CallHabitDTO): string {
  if (h.calls === 0) return 'Start the timer on a quest and say how long you think it will really take. Land close and it earns extra XP.';
  if (h.ratio === null) {
    const left = Math.max(1, 5 - h.calls);
    return `${left} more ${left === 1 ? 'call' : 'calls'} and the guild can tell you which way you lean.`;
  }
  if (h.ratio >= 1.15) return `Things usually take you ${h.ratio} times as long as you call.`;
  if (h.ratio <= 0.85) return `You usually finish sooner than you call: about ${Math.round(h.ratio * 100)}% of it.`;
  return 'Your calls usually land about right. That is rare.';
}

/** Five round choices about a quest's planned length, for calling its time. Always five, always at least 5 minutes. */
export function callChoices(plannedMin: number): number[] {
  const step = plannedMin <= 40 ? 5 : plannedMin <= 120 ? 10 : 30;
  const round = (n: number) => Math.max(5, Math.round(n / step) * step);
  // The planned length itself is never rounded away.
  const picks = [...new Set([0.5, 0.75, 1, 1.5, 2].map((k) => (k === 1 ? Math.max(5, plannedMin) : round(plannedMin * k))))].sort((a, b) => a - b);
  for (let next = picks[picks.length - 1]! + step; picks.length < 5; next += step) picks.push(next);
  return picks.map((n) => Math.min(600, n)).filter((n, i, all) => all.indexOf(n) === i);
}

/** A call has to be made near the start, or it is not a guess. */
export const CALL_WINDOW_MS = 3 * 60_000;

/** What is left of a sitting: "for 25 min on it, finished or not", then "for 10 min more on it". */
export function sittingText(m: { minutes: number; done: number }): string {
  return m.done > 0 && m.done < m.minutes ? `for ${m.minutes - m.done} min more on it` : `for ${m.minutes} min on it, finished or not`;
}
