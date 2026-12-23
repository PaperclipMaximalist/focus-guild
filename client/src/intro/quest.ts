/** The one thing the visitor types. Kept apart from the film, so asking for it costs the sign-in page almost nothing. */

/** Stands in when nothing was typed. */
export const SAMPLE_QUEST = 'Reply to the wizard';
export const MAX_QUEST_LENGTH = 48;

/** What the visitor typed, made safe to draw: one line, a sensible length, the sample when empty. */
export function cleanQuest(raw: string | null | undefined): string {
  const one = (raw ?? '').replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!one) return SAMPLE_QUEST;
  const chars = Array.from(one);
  return chars.length > MAX_QUEST_LENGTH ? `${chars.slice(0, MAX_QUEST_LENGTH - 1).join('').trimEnd()}…` : one;
}
