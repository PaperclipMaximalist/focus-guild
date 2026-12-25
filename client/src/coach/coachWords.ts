/**
 * The words of "I'm stuck", coming back and the weekly letter, kept apart
 * from the components so they can be tested. What each way in is worth to a
 * member is counted by the server (lib/stuck.ts).
 */

import type { Blocker, CoachTodayDTO, LetterDTO, Way, WayRecordDTO } from '../lib/api';
import { formatHour } from '../lib/formatters';

export const BLOCKER_TEXT: Record<Blocker, { label: string; when: string }> = {
  boring: { label: 'It’s boring', when: 'a quest is boring' },
  big: { label: 'It’s too big', when: 'a quest feels too big' },
  unclear: { label: 'I don’t know where to start', when: 'you don’t know where to start' },
  worried: { label: 'I’m worried it won’t be good enough', when: 'you worry a quest won’t be good enough' },
  tired: { label: 'I’m worn out', when: 'you are worn out' },
};

export interface WayText {
  title: string;
  how: string;
  /** Under the quest's title on the timer. */
  line: string;
  /** For the letter: "… got you going 3 of 4 times". */
  did: string;
}

/** `easier` names its quest itself (StuckHost). */
export const WAY_TEXT: Record<Way, WayText> = {
  pair: { title: 'Pair it with something you like', how: 'Put on music or a show, or make a good drink. Start the clock when it’s ready.', line: 'With something good on. Only ten minutes.', did: 'pairing it with something you like' },
  race: { title: 'See how much fits in ten minutes', how: 'There’s no finish line, only the clock.', line: 'How much fits before the clock runs out?', did: 'racing the clock for ten minutes' },
  sliver: { title: 'Do ten minutes, then you may stop', how: 'Not the quest, only ten minutes of it. The time is saved either way.', line: 'Only ten minutes of it. Then you may stop.', did: 'doing only ten minutes' },
  first: { title: 'Name the first small thing', how: 'The very first thing your hands would do.', line: '', did: 'naming the first small thing' },
  look: { title: 'Only look at it for five minutes', how: 'Open it, read it, and write down what you don’t know yet. No doing.', line: 'Only look. Write down what you don’t know yet.', did: 'only looking at it first' },
  rough: { title: 'Make a bad version on purpose', how: 'Ten minutes of the worst draft you can stand. Nobody sees it, and it gives you something to fix.', line: 'The bad version first. Nobody sees this one.', did: 'making a bad version first' },
  five: { title: 'Five minutes, then decide', how: 'If five is all there is today, that was still a start.', line: 'Five minutes. Then decide.', did: 'doing five minutes and then deciding' },
  easier: { title: 'Do an easier one first', how: '', line: '', did: 'doing an easier one first' },
};

/** "Got you going 3 of 4 times", or null before it was ever tried, or when it never has. */
export function recordText(r: WayRecordDTO): string | null {
  if (r.worked === 0) return null;
  return r.tried === 1 ? 'Got you going last time' : `Got you going ${r.worked} of ${r.tried} times`;
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** The paused streak, and what brings it back. */
export function repairText(r: NonNullable<CoachTodayDTO['repair']>): { title: string; sub: string } {
  if (r.toGo <= 0) return { title: `Your ${r.was}-day streak can come back`, sub: 'You finished something two days running. That was the way.' };
  const title = `Your ${r.was}-day streak is paused`;
  if (r.today) return { title, sub: 'Today counts. Finish something tomorrow too and it comes back.' };
  return { title, sub: r.toGo === 1 ? 'Finish something today and it comes back.' : 'Finish something today and tomorrow, and it comes back.' };
}

const TWO_MINUTES = 120_000;

/** When a note was left: "just now", "today", "yesterday", "on Monday", "on Dec 3". */
export function leftWhen(at: string, now: Date = new Date()): string {
  const d = new Date(at);
  if (now.getTime() - d.getTime() < TWO_MINUTES) return 'just now';
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ago = Math.round((start(now) - start(d)) / 86_400_000);
  if (ago <= 0) return 'today';
  if (ago === 1) return 'yesterday';
  return `on ${ago < 7 ? d.toLocaleDateString(undefined, { weekday: 'long' }) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

/** "Dec 14 to 20", from the letter's Monday. */
export function weekRange(week: string): string {
  const [y, m, d] = week.split('-').map(Number) as [number, number, number];
  const from = new Date(y, m - 1, d);
  const to = new Date(y, m - 1, d + 6);
  const month = (x: Date) => x.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return from.getMonth() === to.getMonth() ? `${month(from)} to ${to.getDate()}` : `${month(from)} to ${month(to)}`;
}

/** "6 h 20 min", for a sentence. */
export function spelled(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h} h` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ');
}

/** The letter's first lines: what the week held. */
export function weekText(l: LetterDTO): string {
  const time = l.minutes > 0 ? `${spelled(l.minutes)} of focus` : '';
  const quests = l.finished > 0 ? `You finished ${l.finished} ${l.finished === 1 ? 'quest' : 'quests'}` : 'You put in';
  const body = l.finished > 0 ? `${quests}${time ? `, with ${time},` : ''}` : `${quests} ${time}`;
  const more = l.moreThanLastWeek > 0 ? ` That is ${l.moreThanLastWeek} more than the week before.` : '';
  return `${body} on ${days(l.days)}.${more}`;
}

/** The quest that had been waiting, as a small triumph. */
export function longWaitText(w: NonNullable<LetterDTO['longWait']>): string {
  const day = new Date(w.finishedAt).toLocaleDateString(undefined, { weekday: 'long' });
  const before = w.putOff >= 2 ? `had been put off ${w.putOff} times` : `had been on your list for ${days(w.days)}`;
  return `“${w.title}” ${before}. On ${day} you did it.`;
}

/** What the guild has noticed, each with the count it rests on. At most three. */
export function noticedTexts(n: LetterDTO['noticed']): string[] {
  const out: string[] = [];
  if (n.hours) out.push(`${n.hours.count} of your last ${n.hours.of} quests were finished between ${formatHour(n.hours.from)} and ${formatHour(n.hours.to)}. That could be the place for your hardest one.`);
  if (n.way) out.push(`When ${BLOCKER_TEXT[n.way.blocker].when}, ${WAY_TEXT[n.way.way].did} got you going ${n.way.worked} of ${n.way.tried} times.`);
  if (n.calls?.ratio && n.calls.ratio >= 1.15) out.push(`Things take you about ${n.calls.ratio} times as long as you call them. Worth adding before you promise anyone a time.`);
  return out;
}

/** The numbers on the picture to share, leaving out any that is nothing. */
export function shareNumbers(l: LetterDTO): Array<{ value: string; label: string }> {
  return [
    { value: String(l.finished), label: l.finished === 1 ? 'quest finished' : 'quests finished', on: l.finished > 0 },
    { value: spelled(l.minutes), label: 'of focus', on: l.minutes > 0 },
    { value: `${l.km.toLocaleString()} km`, label: 'down the line', on: l.km > 0 },
  ].flatMap(({ on, ...n }) => (on ? [n] : []));
}
