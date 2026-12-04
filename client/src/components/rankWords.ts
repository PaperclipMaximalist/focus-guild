/**
 * The rank in words, for the top bar and the sidebar foot.
 *
 * Testers read the bare rank title ("Foggy Brain") as the member's name, or a
 * jab. So it is always shown as a labelled rank, "Level 1 · Foggy Brain", and
 * its tooltip says what it takes to reach the next one.
 */

import { levelFromXP, nextLevel } from '../lib/levels';

export interface RankWords {
  /** "Level 1 · Foggy Brain": the line shown. */
  line: string;
  /** "Your rank. 380 XP to Level 2, Task Apprentice.": the tooltip and the link's name. */
  hint: string;
}

export function rankWords(totalXP: number): RankWords {
  const xp = Math.max(0, Math.floor(totalXP || 0));
  const level = levelFromXP(xp);
  const next = nextLevel(xp);
  const line = `Level ${level.level} · ${level.title}`;
  const hint = next
    ? `Your rank: ${line}. ${(next.xpRequired - xp).toLocaleString('en-US')} XP to Level ${next.level}, ${next.title}.`
    : `Your rank: ${line}, the top rank.`;
  return { line, hint };
}
