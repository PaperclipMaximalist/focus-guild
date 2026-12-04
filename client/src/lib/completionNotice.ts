/**
 * The words of the one notice a completion gets (WD4, WD10): what was done,
 * what it earned, and any streak or trophy news, together, so ticking a quest
 * shows one notice with one Undo that names the quest it undoes.
 */

import { ApiRequestError, errorText, type CompleteQuestResult } from './api';

/** Streak lengths worth a word in the notice. */
export const STREAK_MILESTONES = [3, 5, 7, 10, 14, 21, 30];

export interface CompletionNotice {
  /** "+8 XP · Call the plumber" */
  title: string;
  /** The extra news, joined: "Streak started · Trophy: First Steps". Empty when there is none. */
  sub: string;
  /** The streak line, if this completion started or grew the streak to a milestone. */
  streak?: string;
  /** Trophy titles this completion unlocked. */
  trophies: string[];
}

export function completionNotice(
  result: Pick<CompleteQuestResult, 'quest' | 'xpAwarded' | 'streakEvent' | 'newStreak' | 'newlyUnlocked'>,
  context?: string,
): CompletionNotice {
  const name = result.quest.title.trim() || 'Quest';
  const title = `+${result.xpAwarded} XP · ${name}`;

  let streak: string | undefined;
  if (result.streakEvent === 'extended' && STREAK_MILESTONES.includes(result.newStreak)) {
    streak = `${result.newStreak}-day streak`;
  } else if (result.streakEvent === 'started') {
    streak = 'Streak started';
  }

  const trophies = (result.newlyUnlocked ?? []).map((a) => a.title);
  const trophyLine =
    trophies.length === 0 ? undefined : trophies.length === 1 ? `Trophy: ${trophies[0]}` : `${trophies.length} trophies`;

  const sub = [context, streak, trophyLine].filter((x): x is string => !!x && x.trim() !== '').join(' · ');
  return { title, sub, streak, trophies };
}

/** Why an Undo did not go through, in one plain sentence. */
export function undoFailedText(err: unknown, questTitle: string, daily = false): string {
  const code = err instanceof ApiRequestError ? err.code : '';
  // A one-off quest can still be reopened from Today's Completed list; a routine's round cannot.
  const where = daily ? '' : ' You can reopen it from Completed on Today.';
  if (code === 'TOO_LATE' || code === 'SUPERSEDED') return `${questTitle} stays done.${where}`;
  return `${questTitle} stays done. ${errorText(err)}`;
}
