/**
 * Words for the connection pages: what a calendar problem means and what to
 * do about it, and the line said after the plan takes in a calendar. Pure, so
 * they can be tested without a page.
 */

const RESET_LINK =
  'The calendar did not accept this link. It may have been reset or switched off. Copy the secret link again from the calendar’s settings.';

/** A message from the server or a failed read, without a `CODE:` prefix or an "Error:" label. */
export function plainMessage(text: string | null | undefined): string {
  return (text ?? '')
    .replace(/^\w*Error:\s*/, '')
    .replace(/^[A-Z][A-Z0-9_]{2,}:\s*/, '')
    .trim();
}

/**
 * What went wrong reading a calendar, in a member's words, and what to do.
 * Status numbers become sentences; a message that is already a sentence stays.
 */
export function calendarProblem(raw: string | null | undefined): string {
  const text = plainMessage(raw);
  if (!text) return 'The calendar could not be read. Try again in a moment.';
  if (/\b(401|403|404|410)\b/.test(text)) return RESET_LINK;
  if (/\b(429)\b/.test(text)) return 'The calendar asked us to slow down. Try again in a few minutes.';
  if (/\b5\d\d\b/.test(text)) return 'The calendar’s own server had a problem. Try again in a few minutes.';
  if (/answered \d{3}/i.test(text)) return 'The calendar did not answer properly. Check the link and try again.';
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/** The line said after the plan has taken in a calendar's busy times. */
export function planUpdatedText(count: number): string {
  const n = Math.max(0, Math.round(count));
  return `Plan updated around ${n} busy ${n === 1 ? 'time' : 'times'}`;
}

/** True when the server can keep AI keys. Older servers do not say, so only an explicit false counts. */
export function canStoreKeys(state: object): boolean {
  return (state as { canStore?: unknown }).canStore !== false;
}
