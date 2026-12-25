/**
 * The words a completion's notices carry (WD4, WD10, N3.12): what was done,
 * what it earned and where the total stands, with any streak news, in one
 * notice with one Undo that names the quest it undoes. Trophies earned with
 * it get a notice of their own, by name and XP, so none hides behind an
 * ellipsis.
 */

import { callText } from '../journey/journeyWords';
import { achievementName } from './achievementCatalog';
import { ApiRequestError, errorText, type CompleteQuestResult } from './api';

/** Streak lengths worth a word in the notice. */
export const STREAK_MILESTONES = [3, 5, 7, 10, 14, 21, 30];

export interface CompletionNotice {
  /** "+8 XP · Call the plumber" */
  title: string;
  /** The extra news, joined: "Streak started · 96 XP total". */
  sub: string;
  /** The streak line, if this completion started or grew the streak to a milestone. */
  streak?: string;
  /** Trophy titles this completion unlocked. */
  trophies: string[];
  /** The trophies' own notice ("Trophy: First Steps +25 XP"), or null when none were earned. */
  trophyNotice: { title: string; sub: string } | null;
}

/** "+25 XP", or nothing when a trophy carries no XP. */
const xpOf = (n: number | undefined) => (n && n > 0 ? ` +${n} XP` : '');

export function completionNotice(
  result: Pick<CompleteQuestResult, 'quest' | 'xpAwarded' | 'streakEvent' | 'newStreak' | 'newlyUnlocked'> &
    Partial<Pick<CompleteQuestResult, 'totalXP' | 'bounty' | 'call'>>,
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

  const unlocked = result.newlyUnlocked ?? [];
  const trophies = unlocked.map(achievementName);
  let trophyNotice: CompletionNotice['trophyNotice'] = null;
  if (unlocked.length === 1) {
    trophyNotice = { title: `Trophy: ${achievementName(unlocked[0]!)}${xpOf(unlocked[0]!.xpReward)}`, sub: '' };
  } else if (unlocked.length > 1) {
    const xp = unlocked.reduce((n, a) => n + (a.xpReward || 0), 0);
    trophyNotice = {
      title: `${unlocked.length} trophies${xpOf(xp)}`,
      sub: unlocked.map((a) => `${achievementName(a)}${a.xpReward ? ` +${a.xpReward}` : ''}`).join(' · '),
    };
  }

  const total = typeof result.totalXP === 'number' ? `${result.totalXP} XP total` : undefined;
  // A bounty or a time call is the news; the running total and where it was ticked can wait for next time.
  const extra = [result.bounty ? `Bounty claimed, +${result.bounty} XP` : undefined, result.call ? callText(result.call) : undefined].filter(Boolean);
  const sub = (extra.length ? [...extra, streak] : [context, streak, total]).filter((x): x is string => !!x && x.trim() !== '').join(' · ');
  return { title, sub, streak, trophies, trophyNotice };
}

/** How many trophies a trophy notice announces ("3 trophies +85 XP" is 3; "Trophy: …" is 1). */
export function trophyCount(title: string): number {
  const m = /^(\d+)\s+trophies\b/i.exec(title.trim());
  return m ? Number(m[1]) : 1;
}

/** Why an Undo did not go through, in one plain sentence. */
export function undoFailedText(err: unknown, questTitle: string, daily = false): string {
  const code = err instanceof ApiRequestError ? err.code : '';
  // A one-off quest can still be reopened from Today's Completed list; a routine's round cannot.
  const where = daily ? '' : ' You can reopen it from Completed on Today.';
  if (code === 'TOO_LATE' || code === 'SUPERSEDED') return `${questTitle} stays done.${where}`;
  return `${questTitle} stays done. ${errorText(err)}`;
}
