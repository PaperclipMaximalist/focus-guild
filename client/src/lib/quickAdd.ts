/**
 * Natural-language quick-add parser: the one-line box on Today, and (through
 * `lib/manifest.ts`) every line of an import.
 *
 *   "Write report 2h by fri #work !high"
 *     → { title: "Write report", estimatedMinutes: 120,
 *         deadline: next Friday 17:00, priorityTier: 'HIGH', tags: ['work'] }
 *
 * Grammar (order-independent; matched words are taken out of the title).
 * Only the title is required: everything left out keeps the quest editor's
 * default, listed in `PARAMETERS` below.
 *
 *   length    — 2h, 1.5h, 90m, 45 min, 1h30m, 2 hours, 90 minutes,
 *               an hour, half an hour, an hour and a half, a quarter of an hour
 *   deadline  — by | due | before, then a day and an optional time, or the day
 *               alone at the start or the end of the line:
 *                 today | tonight | tomorrow | tmr | yesterday | mon…sun (next one)
 *                 2026-10-15 | oct 15 | 15 oct | oct 15 2027
 *                 … 9pm | 9:30pm | 21:00   (17:00 when no time is given)
 *               "for 2pm" (as in "slides for 2pm meeting") sets 2pm today and
 *               stays in the title.
 *   priority  — !high / !h · !med / !m · !low / !l · urgent · asap · high priority
 *   routine   — daily · every day · weekdays · every mon,thu · every 3 days ·
 *               every other day · weekly · every 2 weeks on thu, with an
 *               optional time ("every day 7am": planned around 7)
 *   hour log  — "log …" at the start, "log hours", track:hours
 *   one go    — in one go · in one sitting · nosplit · "once" at the end
 *   tags      — #word (repeatable)
 *   settings  — key:value, one per setting (see `PARAMETERS`):
 *                 load: impact: cat: hour: min: max: tedious: setup: urgency: repeat: track:
 *
 * The category is guessed from the first word when none is given (call,
 * email, reply → comms; book, pay, file, pick up → admin), unless the caller
 * turns that off.
 *
 * A value that can't be read is never guessed at: the token is dropped, the
 * default applies, and `warnings` says so. Words that look like part of the
 * grammar but could not be read stay in the title and are listed in `unread`.
 *
 * Pure + timezone-local; `now` injectable for tests.
 */
import type { LucideIcon } from 'lucide-react';

import type { PriorityTier } from './api';
import type { RepeatRule } from './repeat';
import { CATEGORY_LABEL } from './names';
import { CalendarDays, Clock, Flame, Hourglass, Leaf, Minus, Repeat, SlidersHorizontal, Tag, Timer } from 'lucide-react';

/** What a chip stands for, where a screen needs to find one (the box makes the category chip a button). */
export type ChipKey = 'length' | 'deadline' | 'priority' | 'tags' | 'repeat' | 'log' | 'oneGo' | 'category' | 'setting';

export interface QuickAddParse {
  title: string;
  estimatedMinutes?: number;
  /** ISO string, or undefined when no deadline phrase found. */
  deadline?: string;
  /** The deadline is already behind `now`. */
  pastDeadline?: boolean;
  priorityTier?: PriorityTier;
  tags: string[];
  /** 1..10, as stored (the editor's five levels are 2, 4, 6, 8, 10). */
  mentalLoad?: number;
  /** 1..10 */
  impact?: number;
  category?: Category;
  /** The category came from the first word, not from `cat:`. */
  categoryGuessed?: boolean;
  /** 0..23 */
  preferredHour?: number;
  minChunkMin?: number;
  maxChunkMin?: number;
  /** 0..1 */
  tediousness?: number;
  /** 0..1 */
  setupCost?: number;
  urgencyMult?: number;
  isRecurring?: boolean;
  /** For a routine: how often it comes round. null (or absent) = every day. */
  repeat?: RepeatRule | null;
  /** Done in one sitting, never split into pieces. */
  oneSitting?: boolean;
  /** An hour log: no estimate, time is written down as it is spent. */
  openEnded?: boolean;
  /** Human-readable chips describing what was recognized (for live preview). */
  chips: Array<{ icon: LucideIcon; label: string; key?: ChipKey }>;
  /** What was typed but could not be used, in words for the person who typed it. */
  warnings: string[];
  /** Words that look like part of the grammar but were not understood; they stay in the title. */
  unread: string[];
  /** Set when the line is a busy time, not a quest (only with `options.busy`). */
  busy?: BusyParse;
}

export interface QuickAddOptions {
  /**
   * Guess the category from the first word (default true). The importer turns
   * it off: an import makes what the line says, so it also keeps an hour log's
   * title as written (no capital added, N5.10).
   */
  guessCategory?: boolean;
  /**
   * Read a meeting, call, class or shift typed with a time as a busy time
   * (`busy` on the result). Only the one-line box asks: an import line or a
   * step is always a quest.
   */
  busy?: boolean;
}

/**
 * A busy time read from a line ("team meeting at 2pm 1h", "lecture 10-11am
 * tomorrow"): what POST /busy takes, plus what the preview says.
 */
export interface BusyParse {
  title: string;
  /** Minutes from local midnight. */
  startMin: number;
  endMin: number;
  /** 'YYYY-MM-DD' for a one-off; absent when it repeats. */
  date?: string;
  /** 0 = Sunday … 6 = Saturday, for one that comes every week. */
  days?: number[];
  /** "today", "tomorrow", "Fri, Dec 11" or "every Mon, Wed". */
  dayLabel: string;
  /** A one-off today whose end has already gone: saved as a time that has been, nothing moves (W4.10). */
  over?: boolean;
}

export type Category = 'deep_work' | 'comms' | 'admin' | 'creative';

/** Every setting a line can carry, for the on-page reference and the copyable guide. */
export const PARAMETERS: Array<{ token: string; means: string; values: string; fallback: string }> = [
  { token: '2h', means: 'Estimate', values: '2h · 1.5h · 90m · 1h30m', fallback: '30m' },
  { token: 'by oct 15', means: 'Deadline', values: '2026-10-15 · oct 15 · 15 oct · fri · tomorrow, then an optional time: 9pm · 21:00', fallback: 'none; 17:00 if no time' },
  { token: '!high', means: 'Priority', values: '!high · !med · !low', fallback: 'med' },
  { token: '#tag', means: 'Tag', values: 'any word, repeatable', fallback: 'none' },
  { token: 'load:4', means: 'Mental load', values: '1–5, or easy · mild · medium · hard · brutal', fallback: '3 (medium)' },
  { token: 'impact:8', means: 'Impact', values: '1–10', fallback: '5' },
  { token: 'cat:deep', means: 'Category', values: 'deep · comms · admin · creative', fallback: 'deep' },
  { token: 'hour:10', means: 'Preferred hour', values: '0–23, or 7am · 7pm', fallback: 'no preference' },
  { token: 'min:15', means: 'Shortest session', values: '5m–8h', fallback: '15m' },
  { token: 'max:50', means: 'Longest session', values: '5m–8h', fallback: '50m' },
  { token: 'tedious:70', means: 'Tediousness', values: '0–100 (%)', fallback: '40' },
  { token: 'setup:30', means: 'Setup cost', values: '0–100 (%)', fallback: '30' },
  { token: 'urgency:1.5', means: 'Urgency multiplier', values: '0.5–3', fallback: '1' },
  { token: 'repeat:daily', means: 'Daily routine', values: 'daily', fallback: 'one-off' },
];

/** Real lines for the box's placeholder and the help line under it. */
export const QUICK_EXAMPLES = ['call Sam tomorrow 9am', 'essay 2h by fri !high', 'gym 45m every mon,thu', 'log piano'] as const;

/** The same reference as plain text, to keep beside a list or hand to whoever writes it. */
export const FORMAT_GUIDE = [
  'Focus Guild quest list: one quest per line. Only the title is required.',
  'Put any of these anywhere on the line; what is left over is the title.',
  '',
  ...PARAMETERS.map((p) => `${p.token.padEnd(13)} ${p.means}: ${p.values}. Default: ${p.fallback}.`),
  '',
  'Example:',
  'Finish chem IA analysis 2h by 2026-10-15 9pm #chem !high load:hard impact:9 max:45',
].join('\n');

const WEEKDAYS: Record<string, number> = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tues: 2, tuesday: 2,
  wed: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};
const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const WEEKDAY = 'sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?';
const DAY_WORD = `today|tonight|tomorrow|tmr|yesterday|${WEEKDAY}`;
/** What may follow a token: the input is padded, so there is always something. */
const EDGE = '(?=[\\s.,!?])';
/** A time that cannot be a plain number: "9pm", "9 am", "21:00", "9:30pm". */
const CLOCK = '\\d{1,2}:\\d{2}\\s*(?:am|pm)?|\\d{1,2}\\s*(?:am|pm)';
/** One weekday, plural allowed ("mondays"), not the start of a longer word. */
const WD_ONE = `(?:${WEEKDAY})s?(?![a-z])`;
const DAY_LIST = `${WD_ONE}(?:(?:\\s*[,/&+]\\s*|\\s+and\\s+|\\s+)${WD_ONE})*`;

const LOAD_WORDS: Record<string, number> = { easy: 1, mild: 2, medium: 3, med: 3, hard: 4, brutal: 5 };
const LOAD_NAMES = ['', 'easy', 'mild', 'medium', 'hard', 'brutal'];
const CATEGORY_WORDS: Record<string, Category> = {
  deep: 'deep_work', deep_work: 'deep_work', deepwork: 'deep_work', focus: 'deep_work',
  comms: 'comms', comm: 'comms',
  admin: 'admin',
  creative: 'creative',
};
export const CATEGORY_NAMES: Record<Category, string> = { deep_work: 'deep work', comms: 'comms', admin: 'admin', creative: 'creative' };
export const CATEGORY_ORDER: Category[] = ['deep_work', 'comms', 'admin', 'creative'];
/**
 * The category chip in the one-line box, in plain words with a line saying
 * what it means (N4.11): an "admin" chip appeared unasked and meant nothing.
 */
export const CATEGORY_CHIP: Record<Category, { label: string; tip: string }> = {
  deep_work: { label: CATEGORY_LABEL.deep_work, tip: `${CATEGORY_LABEL.deep_work}: needs focus, like writing or code` },
  comms: { label: CATEGORY_LABEL.comms, tip: `${CATEGORY_LABEL.comms}: email, chats, phone calls` },
  admin: { label: CATEGORY_LABEL.admin, tip: `${CATEGORY_LABEL.admin}: forms, errands, bills, bookings` },
  creative: { label: CATEGORY_LABEL.creative, tip: `${CATEGORY_LABEL.creative}: ideas, sketches, design` },
};

/**
 * The title with its first letter a capital when it starts with a small one;
 * otherwise as it is. A first word with a capital inside ("iPhone", "eBay") is a name: left alone.
 */
export function capitalFirst(title: string): string {
  const first = title.charAt(0);
  const word = title.split(' ')[0] ?? '';
  if (first === first.toUpperCase() || word !== word.toLowerCase()) return title;
  return first.toUpperCase() + title.slice(1);
}

/** First words that say what kind of work a line is. */
const GUESS_COMMS = new Set(['call', 'phone', 'ring', 'email', 'e-mail', 'reply', 'respond', 'message', 'text', 'ping', 'dm']);
const GUESS_ADMIN = new Set(['book', 'pay', 'file', 'expense', 'expenses', 'renew', 'buy']);
const GUESS_ADMIN_PAIRS = new Set(['pick up', 'drop off']);

/** Spellings of each setting's key. */
const KEYS: Record<string, 'load' | 'impact' | 'cat' | 'hour' | 'min' | 'max' | 'tedious' | 'setup' | 'urgency' | 'repeat' | 'priority' | 'track'> = {
  load: 'load', effort: 'load',
  impact: 'impact',
  cat: 'cat', category: 'cat',
  hour: 'hour', at: 'hour', around: 'hour',
  min: 'min',
  max: 'max', session: 'max',
  tedious: 'tedious', tedium: 'tedious', boring: 'tedious',
  setup: 'setup', warmup: 'setup',
  urgency: 'urgency', urg: 'urgency',
  repeat: 'repeat', every: 'repeat', recurring: 'repeat',
  pri: 'priority', priority: 'priority',
  track: 'track', log: 'track',
};

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, fifty: 50, sixty: 60, ninety: 90,
};

function fmtDuration(min: number): string {
  if (min % 60 === 0) return `${min / 60}h`;
  if (min > 60) return `${Math.floor(min / 60)}h ${min % 60}m`;
  return `${min}m`;
}

/** "Every day 7am" and the like: today's date as the server keys a routine's start. */
function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "9pm", "9:30pm", "21:00" → hour and minute. A bare "9" is a number, not a time, unless `bare`. */
function readClock(s: string, bare = false): { hour: number; minute: number } | null {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(s.trim());
  if (!m) return null;
  if (!bare && m[2] === undefined && m[3] === undefined) return null;
  let hour = parseInt(m[1]!, 10);
  const minute = m[2] ? parseInt(m[2], 10) : 0;
  const half = m[3]?.toLowerCase();
  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half === 'pm' ? 12 : 0);
  }
  return hour <= 23 && minute <= 59 ? { hour, minute } : null;
}

/** "50", "50m", "1h", "1.5h" → minutes. */
function readMinutes(s: string): number | null {
  const m = /^(\d+(?:[.,]\d+)?)\s*(h|hr|hrs|hours?|m|min|mins|minutes?)?$/i.exec(s);
  if (!m) return null;
  const n = parseFloat(m[1]!.replace(',', '.'));
  return Math.round(m[2] && /^h/i.test(m[2]) ? n * 60 : n);
}

/** "mon", "Thursdays" → 0..6. */
function weekdayNumber(word: string): number | undefined {
  const w = word.toLowerCase();
  return WEEKDAYS[w] ?? WEEKDAYS[w.replace(/s$/, '')];
}

/** "mon, thu and sat" → [1, 4, 6], or null when any piece is not a weekday. */
function readDayList(s: string): number[] | null {
  const parts = s.split(/\s*[,/&+]\s*|\s+and\s+|\s+/i).filter(Boolean);
  const days: number[] = [];
  for (const p of parts) {
    const d = weekdayNumber(p);
    if (d === undefined) return null;
    if (!days.includes(d)) days.push(d);
  }
  return days.length ? days.sort((a, b) => a - b) : null;
}

/** A month and day typed with no year that has gone by fewer days than this is a passed deadline, not next year's. */
export const PAST_DATE_DAYS = 60;

interface DayRead {
  length: number;
  day: Date | null;
  /** A calendar date was written (it may not exist: feb 30). */
  dated: boolean;
  /** The day word, lower case ("fri", "today"), or '' for a date. */
  word: string;
  /**
   * Today's own weekday, typed without "next" ("fri" on a Friday): today,
   * unless the time it names has already gone, then a week on.
   */
  rollIfPast?: boolean;
}

/** A day at the start of `rest`, at 17:00, or null when it isn't one. */
function readDay(rest: string, now: Date): DayRead | null {
  const exact = (y: number, mo: number, d: number) => {
    const at = new Date(y, mo, d, 17, 0, 0, 0);
    // The 30th of February is not the 2nd of March.
    return at.getFullYear() === y && at.getMonth() === mo && at.getDate() === d ? at : null;
  };
  /**
   * A month and day with no year: this year's, unless that is long gone, then
   * next year's. A date gone less than PAST_DATE_DAYS ago ("by dec 1" on Dec 5)
   * stays this year and is marked as passed, rather than becoming a deadline
   * a year away (N4.5); "jan 10" typed in December is next January.
   */
  const coming = (mo: number, d: number, year?: string) => {
    if (year) return exact(parseInt(year, 10), mo, d);
    const thisYear = exact(now.getFullYear(), mo, d);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (!thisYear || thisYear.getTime() >= today) return thisYear;
    return today - thisYear.getTime() < PAST_DATE_DAYS * 86_400_000 ? thisYear : exact(now.getFullYear() + 1, mo, d);
  };
  const monthOf = (s: string) => MONTH_NAMES.indexOf(s.slice(0, 3).toLowerCase());

  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?=[\sT.,!?])/i.exec(rest))) {
    return { length: m[0].length, day: exact(parseInt(m[1]!, 10), parseInt(m[2]!, 10) - 1, parseInt(m[3]!, 10)), dated: true, word: '' };
  }
  if ((m = new RegExp(`^(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?${EDGE}`, 'i').exec(rest))) {
    return { length: m[0].length, day: coming(monthOf(m[1]!), parseInt(m[2]!, 10), m[3]), dated: true, word: '' };
  }
  if ((m = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH})\\.?(?:,?\\s+(\\d{4}))?${EDGE}`, 'i').exec(rest))) {
    return { length: m[0].length, day: coming(monthOf(m[2]!), parseInt(m[1]!, 10), m[3]), dated: true, word: '' };
  }
  if ((m = new RegExp(`^(?:(next|this)\\s+)?(${DAY_WORD})${EDGE}`, 'i').exec(rest))) {
    const lead = m[1]?.toLowerCase();
    const word = m[2]!.toLowerCase();
    // "next" and "this" go with a weekday only ("next today" is not a day).
    if (lead && WEEKDAYS[word] === undefined) return null;
    const day = new Date(now);
    day.setHours(17, 0, 0, 0);
    if (word === 'tonight') {
      day.setHours(21, 0, 0, 0);
    } else if (word === 'tomorrow' || word === 'tmr') {
      day.setDate(day.getDate() + 1);
    } else if (word === 'yesterday') {
      day.setDate(day.getDate() - 1);
    } else if (word !== 'today') {
      let delta = (WEEKDAYS[word]! - day.getDay() + 7) % 7;
      // "by fri" on a Friday is today while its time is still ahead (readWhen
      // moves it a week on once that time has gone); "next fri" is a week on.
      if (delta === 0 && lead === 'next') delta = 7;
      day.setDate(day.getDate() + delta);
      if (delta === 0) return { length: m[0].length, day, dated: false, word, rollIfPast: true };
    }
    return { length: m[0].length, day, dated: false, word };
  }
  return null;
}

interface When {
  /** Characters of `rest` the phrase took. */
  length: number;
  date: Date | null;
  timed: boolean;
  /** A day was named (not just a time). */
  hasDay: boolean;
}

/** The day and time at the start of `rest` ("fri 9pm", "5pm today", "9pm"), or null when it isn't one. */
function readWhen(rest: string, now: Date): When | null {
  let d = readDay(rest, now);
  let used = d?.length ?? 0;

  // An optional time after the day ("fri 9pm", "2026-10-15T21:00", "oct 15 at 9:30pm"), or a time alone.
  const t = new RegExp(`^(?:T|\\s+(?:(?:at|@)\\s*)?)?(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)?)${EDGE}`, 'i').exec(rest.slice(used));
  const clock = t ? readClock(t[1]!) : null;
  if (clock) used += t![0].length;
  if (!d && clock) {
    // A day after the time: "5pm today", "9am on fri".
    const gap = /^\s+(?:on\s+)?/i.exec(rest.slice(used));
    const after = gap ? readDay(rest.slice(used + gap[0].length), now) : null;
    if (after && !after.dated) {
      d = after;
      used += gap![0].length + after.length;
    }
  }
  if (!d && !clock) return null;
  if (d?.dated && !d.day) return { length: used, date: null, timed: false, hasDay: true };

  let day = d?.day ?? null;
  if (clock) {
    if (!day) {
      // "by 9pm": today, or tomorrow once that hour has gone.
      day = new Date(now);
      day.setHours(clock.hour, clock.minute, 0, 0);
      if (day.getTime() <= now.getTime()) day.setDate(day.getDate() + 1);
    } else {
      day.setHours(clock.hour, clock.minute, 0, 0);
    }
  } else if (d?.word === 'today' && day!.getTime() <= now.getTime()) {
    // keep today 17:00; if that's already past, end of today (23:00)
    day!.setHours(23, 0, 0, 0);
  }
  // "fri" typed on a Friday after its time (17:00 when none): next Friday.
  if (d?.rollIfPast && day && day.getTime() <= now.getTime()) day.setDate(day.getDate() + 7);
  return { length: used, date: day, timed: clock !== null, hasDay: d !== null };
}

/** Weekday abbreviations that are also words or names: "Sun Li", "the sat", "SAT prep". */
const AMBIGUOUS_DAY = /^(sun|sat|wed)$/i;
const ARTICLE = /^(the|a|an|my|your|our|their|in|of|to|under|for)$/i;
const isCapitalised = (w: string | undefined) => !!w && /^[A-Z][a-z]/.test(w);

/**
 * A day with no "by" in front, at the start or the end of what is left of the
 * line ("expense report fri", "tomorrow 9am call the bank"). In the middle of
 * a line a day word is too often part of the title to be taken.
 */
function readBareWhen(text: string, now: Date): { start: number; length: number; when: When; typed: string } | null {
  const words = [...text.matchAll(/\S+/g)];
  for (let i = 0; i < words.length; i += 1) {
    const at = words[i]!.index!;
    const when = readWhen(text.slice(at), now);
    if (!when || !when.hasDay) continue;
    const after = text.slice(at + when.length);
    const first = i === 0;
    const last = after.trim() === '';
    if (!first && !last) continue;
    const token = words[i]![0].replace(/[.,!?]+$/, '');
    if (AMBIGUOUS_DAY.test(token)) {
      // "SAT", "WED": an acronym. "Sun Li": a name. "the sat": a noun.
      if (token === token.toUpperCase()) continue;
      const prev = words[i - 1]?.[0];
      const next = words[i + 1]?.[0];
      if (isCapitalised(token) && (isCapitalised(prev) || isCapitalised(next))) continue;
      if (prev && ARTICLE.test(prev)) continue;
    }
    let start = at;
    // "on fri", "next mon", "this thu", "for tuesday", "by fri": the little word
    // goes too, and so does one more before "next" or "this" ("for next mon"),
    // so the title is not left with a dangling "for" (W4.9).
    const lead = i > 0 ? words[i - 1]! : null;
    if (lead && /^(on|next|this|for|by)$/i.test(lead[0])) {
      start = lead.index!;
      const before = /^(next|this)$/i.test(lead[0]) && i > 1 ? words[i - 2]! : null;
      if (before && /^(on|for|by)$/i.test(before[0])) start = before.index!;
    }
    return { start, length: at + when.length - start, when, typed: text.slice(start, at + when.length).trim() };
  }
  return null;
}

/** A routine's rule from a `repeat:` value: "daily", "weekly", "mon,thu", "3d", "2w:thu". */
function readRepeatValue(v: string, now: Date): RepeatRule | null | 'off' | undefined {
  if (/^(daily|day|everyday|yes|true|1d)$/.test(v)) return null;
  if (/^(no|none|never|false|off)$/.test(v)) return 'off';
  if (/^(weekly|week|1w)$/.test(v)) return { kind: 'weekly', days: [now.getDay()] };
  if (v === 'weekdays') return { kind: 'weekly', days: [1, 2, 3, 4, 5] };
  if (v === 'weekends') return { kind: 'weekly', days: [0, 6] };
  let m = /^(\d+)(?:d|days?)?$/.exec(v);
  if (m) return intervalRule(parseInt(m[1]!, 10), now);
  m = /^(\d+)w(?:eeks?)?(?::(.+))?$/.exec(v);
  if (m) {
    const days = m[2] ? readDayList(m[2]) : [now.getDay()];
    return days ? weeklyRule(days, parseInt(m[1]!, 10), now) : undefined;
  }
  const days = readDayList(v);
  return days ? weeklyRule(days, 1, now) : undefined;
}

function intervalRule(every: number, now: Date): RepeatRule | null | undefined {
  if (every === 1) return null;
  if (every < 2 || every > 90) return undefined;
  return { kind: 'interval', every, from: dayKey(now) };
}

function weeklyRule(days: number[], every: number, now: Date): RepeatRule | null | undefined {
  if (every < 1 || every > 4) return undefined;
  if (every === 1) return days.length === 7 ? null : { kind: 'weekly', days };
  return { kind: 'weekly', days, every, from: dayKey(now) };
}

function describeRule(rule: RepeatRule | null): string {
  if (!rule) return 'daily';
  if (rule.kind === 'interval') return `every ${rule.every} days`;
  const weekdays = rule.days.length === 5 && [1, 2, 3, 4, 5].every((d) => rule.days.includes(d));
  const weekend = rule.days.length === 2 && rule.days.includes(0) && rule.days.includes(6);
  const days = weekdays ? 'weekday' : weekend ? 'weekend' : [...rule.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => SHORT_DAY[d]).join(', ');
  return (rule.every ?? 1) > 1 ? `every ${rule.every} weeks: ${days}` : `every ${days}`;
}

/** Same calendar day. */
function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "5 PM", "9:30 AM" from minutes after midnight. */
export function clockLabel(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "2:00 PM" (always with minutes), for a busy time's span. */
export function clockFull(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(min % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "2:00 to 3:00 PM", or "11:30 AM to 1:00 PM" when the halves differ. */
export function busySpan(startMin: number, endMin: number): string {
  const end = clockFull(endMin);
  const start = clockFull(startMin);
  return start.slice(-2) === end.slice(-2) ? `${start.slice(0, -3)} to ${end}` : `${start} to ${end}`;
}

/** Words that make a line with a time a busy time. "call" counts unless it opens the line ("call Sam 9am" is a to-do). */
const BUSY_WORD = /(?:^|\s)(meetings?|mtg|calls?|class(?:es)?|lectures?|seminars?|tutorials?|shifts?|appointments?|appt|interviews?|stand-?ups?|lunch\s+(?:with|w\/)|dinner\s+(?:with|w\/))(?=[\s.,!?:]|$)/i;
/** Words before the meeting word that make the line work about a meeting ("prep for the 2pm meeting"). */
const ABOUT_MEETING = /(?:^|\s)(?:for|before|after|prep|prepare|agenda|notes|slides|recap|follow[- ]?up|reschedule|cancel|book|schedule)(?=\s)/i;

/** "10-11am", "2pm-3pm", "10:30 to 11:15", "from 2 to 3pm". */
const RANGE = /(?:^|\s)(?:from\s+)?(\d{1,2}(?::\d{2})?)\s*(am|pm)?\s*(?:-|–|to|until|till)\s*(\d{1,2}(?::\d{2})?)\s*(am|pm)?(?=[\s.,!?]|$)/i;
/** "at 2pm", "@ 14:00", "at 2". */
const AT_TIME = /(?:^|\s)(?:at|@)\s*(\d{1,2}(?::\d{2})?)\s*(am|pm)?(?=[\s.,!?]|$)/i;
/** "2pm", "14:00", "12:30" with nothing in front. */
const BARE_TIME = /(?:^|\s)(\d{1,2}:\d{2}|\d{1,2})\s*(am|pm)?(?=[\s.,!?]|$)/gi;
/** "1h", "90m", "1h30m", "45 min", "for an hour". */
const BUSY_LENGTH = /(?:^|\s)(?:for\s+)?(?:(\d+(?:[.,]\d+)?)\s*h(?:ours?|rs?)?(?:\s*(\d{1,2})\s*m(?:in(?:ute)?s?)?)?|(\d+)\s*m(?:in(?:ute)?s?)?|(an?|one)\s+hour|(half\s+an?\s+hour))(?=[\s.,!?]|$)/i;

/** Hours and minutes of "2", "14:00" with an optional half; null when it is not a time. */
function hm(s: string, half: string | undefined): { h: number; m: number; half: boolean } | null {
  const [hs, ms] = s.split(':');
  let h = Number(hs);
  const m = ms === undefined ? 0 : Number(ms);
  if (!Number.isInteger(h) || !Number.isInteger(m) || m > 59) return null;
  if (half) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (half.toLowerCase() === 'pm' ? 12 : 0);
    return { h, m, half: true };
  }
  return h <= 23 ? { h, m, half: false } : null;
}

/** A time with no am/pm said: 1 to 6 is the afternoon (meetings are seldom at 3 at night); 7 to 11 the morning. */
function guessHalf(t: { h: number; m: number; half: boolean }, colon: boolean): number {
  if (t.half || t.h >= 13 || t.h === 0) return t.h * 60 + t.m;
  if (colon && t.h >= 7) return t.h * 60 + t.m;
  return (t.h >= 1 && t.h <= 6 ? t.h + 12 : t.h) * 60 + t.m;
}

/**
 * A busy time in a line, or null. It needs a meeting word and a time; a
 * length ("1h") is optional and defaults to an hour. A day (today, tomorrow,
 * a weekday, "next fri") or a weekly rhythm ("every mon, wed") may be given.
 */
export function parseBusy(input: string, now: Date = new Date()): BusyParse | null {
  let text = ` ${input.replace(/\s+/g, ' ').trim()} `;
  if (!text.trim()) return null;
  // A deadline, an hour log or a setting: a quest, not a busy time.
  if (/\s(?:by|due|before)\s/i.test(text) || /^\s(?:log|track)\s/i.test(text) || /\s[a-z]+:\S/i.test(text)) return null;
  const word = BUSY_WORD.exec(text);
  if (!word) return null;
  const firstWord = text.trim().split(' ')[0]!.toLowerCase();
  if (/^calls?$/.test(word[1]!.toLowerCase()) && firstWord === word[1]!.toLowerCase() && !/^\s*calls?\s+with\s/i.test(text)) return null;
  if (ABOUT_MEETING.test(text.slice(0, word.index + 1))) return null;
  // "slides for 2pm meeting": the time is a deadline.
  if (/\sfor\s+(?:the\s+)?(?:\d{1,2}:\d{2}|\d{1,2}\s*(?:am|pm))(?=[\s.,!?])/i.test(text)) return null;

  const cut = (start: number, length: number) => {
    text = `${text.slice(0, start)} ${text.slice(start + length)}`;
  };

  let startMin: number | null = null;
  let endMin: number | null = null;
  const range = RANGE.exec(text);
  if (range) {
    const a = hm(range[1]!, range[2]);
    const b = hm(range[3]!, range[4] ?? range[2]);
    // "2-3" alone is a page range; a range needs am/pm or a colon somewhere.
    const timeLike = !!(range[2] || range[4] || range[1]!.includes(':') || range[3]!.includes(':'));
    if (a && b && timeLike) {
      const e = guessHalf(b, range[3]!.includes(':'));
      let st: number;
      if (a.half) st = a.h * 60 + a.m;
      else if (range[4]) {
        // "10-11am", "2-3pm", "11-1pm": the end's half, unless that puts the start after the end.
        const same = hm(range[1]!, range[4]);
        st = same && same.h * 60 + same.m < e ? same.h * 60 + same.m : a.h * 60 + a.m;
      } else st = guessHalf(a, range[1]!.includes(':'));
      if (e > st && e <= 24 * 60) {
        startMin = st;
        endMin = e;
        cut(range.index, range[0].length);
      }
    }
  }
  if (startMin === null) {
    const at = AT_TIME.exec(text);
    const t = at ? hm(at[1]!, at[2]) : null;
    if (at && t) {
      startMin = guessHalf(t, at[1]!.includes(':'));
      cut(at.index, at[0].length);
    } else {
      for (const m of text.matchAll(BARE_TIME)) {
        // A bare number is a count ("3 calls"); a time has am/pm or a colon.
        if (!m[2] && !m[1]!.includes(':')) continue;
        const bt = hm(m[1]!, m[2]);
        if (!bt) continue;
        startMin = guessHalf(bt, m[1]!.includes(':'));
        cut(m.index!, m[0].length);
        break;
      }
    }
  }
  if (startMin === null) return null;

  if (endMin === null) {
    let length = 60;
    const len = BUSY_LENGTH.exec(text);
    if (len) {
      if (len[1]) length = Math.round(parseFloat(len[1].replace(',', '.')) * 60 + (len[2] ? parseInt(len[2], 10) : 0));
      else if (len[3]) length = parseInt(len[3], 10);
      else if (len[4]) length = 60;
      else if (len[5]) length = 30;
      cut(len.index, len[0].length);
    }
    if (length < 5) return null;
    endMin = Math.min(startMin + length, 24 * 60 - 1);
    if (endMin <= startMin) return null;
  }

  // ── a weekly rhythm, or a day ──
  let days: number[] | undefined;
  const every = new RegExp(`\\s(?:every\\s+(${DAY_LIST})|(every\\s+day|daily)|(every\\s+weekday|(?:on\\s+)?weekdays))${EDGE}`, 'i').exec(text);
  if (every) {
    days = every[1] ? (readDayList(every[1]) ?? undefined) : every[2] ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
    if (!days) return null;
    cut(every.index, every[0].length);
  }
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days) {
    for (const m of text.matchAll(/\S+/g)) {
      const at = m.index!;
      const lead = /^(on|this|next)$/i.test(m[0]) ? m[0].toLowerCase() : '';
      const from = lead ? at + m[0].length + 1 : at;
      const d = new RegExp(`^(${DAY_WORD})${EDGE}`, 'i').exec(text.slice(from));
      if (!d) continue;
      const w = d[1]!.toLowerCase();
      if (w === 'yesterday') return null;
      if (AMBIGUOUS_DAY.test(w) && (d[1] === d[1]!.toUpperCase() || isCapitalised(d[1]))) continue;
      if (w === 'tomorrow' || w === 'tmr') day.setDate(day.getDate() + 1);
      else if (w !== 'today' && w !== 'tonight') {
        let delta = (WEEKDAYS[w]! - day.getDay() + 7) % 7;
        // Today's weekday: today while the busy time is still ahead; "next" is a week on.
        if (delta === 0 && (lead === 'next' || now.getHours() * 60 + now.getMinutes() >= startMin)) delta = 7;
        day.setDate(day.getDate() + delta);
      }
      cut(at, from - at + d[1]!.length);
      break;
    }
    // No day said and it is already over: it stays today, as a time that has
    // been (the morning's meeting typed at 11). Rolling it to tomorrow left a
    // phantom meeting on tomorrow's plan (W4.10). The box says it is over.
  }

  // What is left is the name, without tags, priorities or a dangling "at".
  const title = text
    .replace(/\s#[\w-]+/g, ' ')
    .replace(/\s!\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:on|at|from)\s+/i, '')
    .replace(/\s+(?:on|at|from|for)$/i, '')
    .replace(/[\s,.;:-]+$/, '')
    .slice(0, 80);
  if (!title) return null;

  if (days) {
    const label = days.length === 7 ? 'every day' : describeRule({ kind: 'weekly', days });
    return { title, startMin, endMin, days, dayLabel: label };
  }
  const diff = Math.round((day.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  const dayLabel = diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : day.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const over = diff === 0 && now.getHours() * 60 + now.getMinutes() >= endMin;
  return { title, startMin, endMin, date: dayKey(day), dayLabel, ...(over ? { over: true } : {}) };
}

export function parseQuickAdd(input: string, now: Date = new Date(), options: QuickAddOptions = {}): QuickAddParse {
  let text = ` ${input} `; // pad so \s-anchored patterns hit at string edges
  const chips: QuickAddParse['chips'] = [];
  const warnings: string[] = [];
  const unread: string[] = [];
  const out: QuickAddParse = { title: '', tags: [], chips, warnings, unread };
  const cut = (start: number, length: number) => {
    text = `${text.slice(0, start)} ${text.slice(start + length)}`;
  };
  let timed = false;
  let deadlineTyped = '';
  /** A time that set the deadline but stays in the title ("for 2pm meeting"). */
  let keptClock = '';
  const setDeadline = (when: When, typed: string) => {
    if (!when.date) {
      warnings.push(`"${typed}" isn't a real date, so no deadline was set`);
      return;
    }
    out.deadline = when.date.toISOString();
    timed = when.timed;
    deadlineTyped = typed;
  };

  // ── deadline after by / due / before ── (first, so "by fri 9pm" and "due:2026-10-15" are whole before anything else reads them)
  const lead = /\s(?:by|due|before)(?:\s+|:\s*)/gi;
  for (let m = lead.exec(text); m; m = lead.exec(text)) {
    const from = m.index + m[0].length;
    const when = readWhen(text.slice(from), now);
    if (!when) {
      // "by 10/15" is the 15th of October to some and the 10th of May to others.
      const tried = /^\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{1,4})?/.exec(text.slice(from));
      if (tried) {
        warnings.push(`Couldn't read "${tried[0]}" as a date: write it as 2026-10-15 or "oct 15"`);
        cut(m.index, m[0].length + tried[0].length);
        break;
      }
      continue;
    }
    const typed = text.slice(from, from + when.length).trim();
    cut(m.index, m[0].length + when.length);
    setDeadline(when, typed);
    break;
  }

  // ── routine ── before the bare days, so "every mon" is a rhythm and not a deadline.
  const AT = `(?:\\s+(?:at\\s+|@\\s*)?(${CLOCK}))?`;
  const routines: Array<{ re: RegExp; rule: (m: RegExpExecArray) => RepeatRule | null | undefined; adjective?: boolean }> = [
    { re: new RegExp(`\\severy\\s+(\\d+)\\s+weeks?(?:\\s+on\\s+(${DAY_LIST}))?${AT}${EDGE}`, 'i'), rule: (m) => { const days = m[2] ? readDayList(m[2]) : [now.getDay()]; return days ? weeklyRule(days, parseInt(m[1]!, 10), now) : undefined; } },
    { re: new RegExp(`\\severy\\s+other\\s+week(?:\\s+on\\s+(${DAY_LIST}))?${AT}${EDGE}`, 'i'), rule: (m) => weeklyRule(m[1] ? readDayList(m[1]) ?? [now.getDay()] : [now.getDay()], 2, now) },
    { re: new RegExp(`\\severy\\s+other\\s+day${AT}${EDGE}`, 'i'), rule: () => intervalRule(2, now) },
    { re: new RegExp(`\\severy\\s+(\\d+)\\s+days?${AT}${EDGE}`, 'i'), rule: (m) => intervalRule(parseInt(m[1]!, 10), now) },
    { re: new RegExp(`\\s(?:every\\s+weekday|(?:on\\s+)?weekdays)${AT}${EDGE}`, 'i'), rule: () => ({ kind: 'weekly', days: [1, 2, 3, 4, 5] }) },
    { re: new RegExp(`\\s(?:every\\s+weekend|(?:on\\s+)?weekends)${AT}${EDGE}`, 'i'), rule: () => ({ kind: 'weekly', days: [0, 6] }) },
    { re: new RegExp(`\\s(?:every\\s+(?:single\\s+)?day|everyday|daily)${AT}${EDGE}`, 'i'), rule: () => null, adjective: true },
    { re: new RegExp(`\\s(?:every\\s+week|weekly)(?:\\s+on\\s+(${DAY_LIST}))?${AT}${EDGE}`, 'i'), rule: (m) => weeklyRule(m[1] ? readDayList(m[1]) ?? [now.getDay()] : [now.getDay()], 1, now), adjective: true },
    { re: new RegExp(`\\severy\\s+(${DAY_LIST})${AT}${EDGE}`, 'i'), rule: (m) => { const days = readDayList(m[1]!); return days ? weeklyRule(days, 1, now) : undefined; } },
  ];
  for (const r of routines) {
    const m = r.re.exec(text);
    if (!m) continue;
    const rule = r.rule(m);
    const typed = m[0].trim();
    if (rule === undefined) {
      warnings.push(`"${typed}" isn't a rhythm a routine can have (every 2 to 90 days, or every 1 to 4 weeks), so it stayed a one-off`);
      cut(m.index, m[0].length);
      break;
    }
    out.isRecurring = true;
    out.repeat = rule;
    const time = m[m.length - 1];
    const clock = time ? readClock(time) : null;
    if (clock) out.preferredHour = clock.hour;
    // "Daily journaling": the word is part of the name as well as the rhythm.
    const firstWord = text.slice(0, m.index).trim() === '';
    if (!(r.adjective && firstWord && /^\s?\S+$/.test(m[0]))) cut(m.index, m[0].length);
    break;
  }

  // ── hour log ── "log piano" at the start, "log hours" / "track hours" anywhere.
  const logPhrase = /\s(?:log|track)\s+(?:hours|time)(?=[\s.,!?])/i.exec(text);
  if (logPhrase) {
    out.openEnded = true;
    cut(logPhrase.index, logPhrase[0].length);
  } else {
    const leading = /^\s+(log)\s+(?!(?:in|into|out|off|on|onto|the|a)\b)(?=\S)/i.exec(text);
    if (leading) {
      out.openEnded = true;
      cut(0, leading[0].length);
    }
  }

  // ── in one go ──
  const oneGo = /\s(?:in\s+one\s+(?:go|sitting)|one\s+sitting|no\s?split)(?=[\s.,!?])/i.exec(text) ?? /\sonce(?=[.,!?]?\s*$)/i.exec(text);
  if (oneGo) {
    out.oneSitting = true;
    cut(oneGo.index, oneGo[0].length);
  }

  // ── duration ── written as numbers ("2h", "90 min", "1h30m") or words ("half an hour", "an hour").
  const FOR = '(?:\\s+for)?';
  const durations: Array<{ re: RegExp; minutes: (m: RegExpExecArray) => number }> = [
    { re: new RegExp(`${FOR}\\s(?:an?|one)\\s+hour\\s+and\\s+a\\s+half${EDGE}`, 'i'), minutes: () => 90 },
    { re: new RegExp(`${FOR}\\s(\\d+|an?|one|two|three|four)\\s+and\\s+a\\s+half\\s+hours?${EDGE}`, 'i'), minutes: (m) => ((NUMBER_WORDS[m[1]!.toLowerCase()] ?? parseInt(m[1]!, 10)) * 60) + 30 },
    { re: new RegExp(`${FOR}\\s(?:half\\s+an?\\s+hour|half\\s+hour|half-hour)${EDGE}`, 'i'), minutes: () => 30 },
    { re: new RegExp(`${FOR}\\s(?:a\\s+)?quarter\\s+(?:of\\s+)?(?:an?\\s+)?hour${EDGE}`, 'i'), minutes: () => 15 },
    { re: new RegExp(`${FOR}\\s(\\d+(?:[.,]\\d+)?)\\s*h(?:ours?|rs?)?(?:\\s*(\\d{1,2})\\s*m(?:in(?:ute)?s?)?|(\\d{1,2})(?=[\\s.,!?]))?${EDGE}`, 'i'), minutes: (m) => parseFloat(m[1]!.replace(',', '.')) * 60 + (m[2] ? parseInt(m[2], 10) : m[3] ? parseInt(m[3], 10) : 0) },
    { re: new RegExp(`${FOR}\\s(an?|one|two|three|four|five|six|seven|eight)\\s+hours?${EDGE}`, 'i'), minutes: (m) => NUMBER_WORDS[m[1]!.toLowerCase()]! * 60 },
    { re: new RegExp(`${FOR}\\s(\\d+)\\s*m(?:in(?:ute)?s?)?${EDGE}`, 'i'), minutes: (m) => parseInt(m[1]!, 10) },
    { re: new RegExp(`${FOR}\\s(ten|fifteen|twenty|thirty|forty-five|forty|fifty|sixty|ninety)\\s+min(?:ute)?s${EDGE}`, 'i'), minutes: (m) => NUMBER_WORDS[m[1]!.toLowerCase()]! },
  ];
  for (const d of durations) {
    const m = d.re.exec(text);
    if (!m) continue;
    const min = Math.round(d.minutes(m));
    cut(m.index, m[0].length);
    if (min < 1) warnings.push(`"${m[0].trim()}" isn't a length of time, so the default (30m) was kept`);
    else out.estimatedMinutes = Math.max(5, min);
    break;
  }

  // ── priority ──
  const pri = new RegExp(`\\s!(high|medium|med|low|urgent|asap|h|m|l)${EDGE}`, 'i').exec(text);
  if (pri) {
    const p = pri[1]!.toLowerCase();
    out.priorityTier = p === 'urgent' || p === 'asap' || p[0] === 'h' ? 'HIGH' : p[0] === 'l' ? 'LOW' : 'MED';
    cut(pri.index, pri[0].length);
  } else {
    const word = /\s(urgent|asap|(?:high|top)\s+priority|low\s+priority)(?=[\s.,!?:])/i.exec(text);
    if (word) {
      out.priorityTier = /^low/i.test(word[1]!) ? 'LOW' : 'HIGH';
      cut(word.index, word[0].length + (text[word.index + word[0].length] === ':' ? 1 : 0));
    }
  }
  // Once the tier is set, every other urgency word goes too ("urgent: … asap"),
  // so none is left in the title (W4.9).
  if (out.priorityTier) {
    const urgency = /\s(?:urgent|asap|(?:high|top)\s+priority)!?:?(?=[\s.,!?])/i;
    for (let m = urgency.exec(text); m; m = urgency.exec(text)) cut(m.index, m[0].length);
  }

  // ── settings ── key:value. Read right to left, so cutting one out doesn't
  // move those still to come, and the leftmost of a repeated key wins.
  for (const m of [...text.matchAll(/\s([a-z]+)[:=]([^\s]+)/gi)].reverse()) {
    const key = KEYS[m[1]!.toLowerCase()];
    const raw = m[2]!.replace(/[.,!?]+$/, '');
    const token = `${m[1]}:${raw}`;
    if (!key) {
      // A web address is a title, not a mistyped setting.
      if (!raw.startsWith('//')) warnings.unshift(`"${token}" isn't a setting, so it stayed in the title`);
      continue;
    }
    cut(m.index!, m[0].length);
    const bad = (expected: string) => {
      warnings.unshift(`"${token}" isn't ${expected}, so the default was kept`);
    };
    const v = raw.toLowerCase();
    const num = Number(v.replace(/[%x×]$/, '').replace(',', '.'));
    if (key === 'load') {
      const five = LOAD_WORDS[v] ?? (Number.isInteger(num) && num >= 1 && num <= 5 ? num : null);
      if (five === null) bad('1–5 or easy, mild, medium, hard, brutal');
      else out.mentalLoad = five * 2;
    } else if (key === 'impact') {
      if (Number.isInteger(num) && num >= 1 && num <= 10) out.impact = num;
      else bad('a whole number from 1 to 10');
    } else if (key === 'cat') {
      if (CATEGORY_WORDS[v]) out.category = CATEGORY_WORDS[v];
      else bad('deep, comms, admin or creative');
    } else if (key === 'hour') {
      const clock = readClock(v, true);
      if (clock) out.preferredHour = clock.hour;
      else bad('an hour such as 10, 7am or 19:00');
    } else if (key === 'min' || key === 'max') {
      const min = readMinutes(v);
      if (min === null || min < 5 || min > 480) bad('between 5 minutes and 8 hours');
      else if (key === 'min') out.minChunkMin = min;
      else out.maxChunkMin = min;
    } else if (key === 'tedious' || key === 'setup') {
      if (!Number.isFinite(num) || num < 0 || num > 100) bad('a percentage from 0 to 100');
      else if (key === 'tedious') out.tediousness = num / 100;
      else out.setupCost = num / 100;
    } else if (key === 'urgency') {
      if (Number.isFinite(num) && num >= 0.5 && num <= 3) out.urgencyMult = num;
      else bad('between 0.5 and 3');
    } else if (key === 'repeat') {
      const rule = readRepeatValue(v, now);
      if (rule === 'off') {
        out.isRecurring = false;
        delete out.repeat;
      } else if (rule === undefined) {
        bad('a repeat such as daily, weekly, mon,thu, 3d (every 3 days) or 2w:thu (every 2 weeks)');
      } else {
        out.isRecurring = true;
        out.repeat = rule;
      }
    } else if (key === 'track') {
      if (/^(hours?|time|yes|true)$/.test(v)) out.openEnded = true;
      else bad('"track:hours"');
    } else if (!pri) {
      const p = v[0];
      if (/^(high|h|medium|med|m|low|l)$/.test(v)) out.priorityTier = p === 'h' ? 'HIGH' : p === 'l' ? 'LOW' : 'MED';
      else bad('high, med or low');
    }
  }
  const longest = out.maxChunkMin ?? 50;
  if (out.minChunkMin !== undefined && out.minChunkMin > longest) {
    warnings.push(`The shortest session (${out.minChunkMin}m) is longer than the longest (${longest}m), so the default was kept`);
    delete out.minChunkMin;
  }

  // ── tags ──
  let tagMatch: RegExpExecArray | null;
  const tagRe = /\s#([\w-]+)/g;
  while ((tagMatch = tagRe.exec(text)) !== null) {
    if (!out.tags.includes(tagMatch[1]!)) out.tags.push(tagMatch[1]!);
  }
  if (out.tags.length > 0) text = text.replace(/\s#[\w-]+/g, ' ');

  // ── "for 2pm meeting": the meeting's time is the deadline, and stays part of the name ──
  if (!out.deadline) {
    const forClock = new RegExp(`\\sfor\\s+(${CLOCK})${EDGE}`, 'i').exec(text);
    const clock = forClock ? readClock(forClock[1]!) : null;
    if (forClock && clock) {
      const when = readWhen(forClock[1]!.replace(/\s+/g, '') + ' ', now);
      if (when?.date) {
        setDeadline(when, forClock[1]!);
        keptClock = forClock[1]!;
      }
    }
  }

  // ── a day with no "by": at the start or the end of what is left ──
  if (!out.deadline) {
    const bare = readBareWhen(text, now);
    if (bare) {
      cut(bare.start, bare.length);
      setDeadline(bare.when, bare.typed);
    }
  }

  // ── what kind of quest it is decides what it can carry ──
  if (out.openEnded) {
    if (out.estimatedMinutes !== undefined) {
      warnings.push(`An hour log has no estimate, so "${fmtDuration(out.estimatedMinutes)}" was left out`);
      delete out.estimatedMinutes;
    }
    if (out.deadline) {
      warnings.push(`An hour log has no deadline, so "${deadlineTyped}" was left out`);
      delete out.deadline;
    }
    if (out.isRecurring) {
      warnings.push("An hour log can't also be a routine, so the repeat was left out");
      delete out.isRecurring;
      delete out.repeat;
    }
    if (out.oneSitting) {
      warnings.push('An hour log is never planned, so "in one go" was left out');
      delete out.oneSitting;
    }
  } else if (out.isRecurring) {
    if (out.deadline) {
      if (timed && out.preferredHour === undefined) {
        // "standup every mon 9am" is a time of day, not a deadline.
        out.preferredHour = new Date(out.deadline).getHours();
      } else {
        warnings.push(`A routine has no deadline, so "${deadlineTyped}" was left out`);
      }
      delete out.deadline;
    }
    if (out.oneSitting) {
      warnings.push('A routine is always planned as one block, so "in one go" was left out');
      delete out.oneSitting;
    }
  }
  if (out.deadline && new Date(out.deadline).getTime() < now.getTime()) {
    out.pastDeadline = true;
    warnings.push(`The deadline "${deadlineTyped}" has already passed`);
  }

  out.title = text.replace(/\s+/g, ' ').trim();

  // ── the category, guessed from the first word when none was given ──
  if (out.category === undefined && options.guessCategory !== false) {
    const [first = '', second = ''] = out.title.toLowerCase().split(' ').map((w) => w.replace(/[.,!?:]+$/, ''));
    const guess = GUESS_COMMS.has(first) ? 'comms' : GUESS_ADMIN.has(first) || GUESS_ADMIN_PAIRS.has(`${first} ${second}`) ? 'admin' : undefined;
    // A word alone is a title ("Call"), not a kind of work.
    if (guess && out.title.includes(' ')) {
      out.category = guess;
      out.categoryGuessed = true;
    }
  }

  // ── words that look like the grammar but were not understood: they stay, and are named ──
  const left = ` ${out.title} `;
  const seen = (s: string) => {
    if (!unread.includes(s)) unread.push(s);
  };
  for (const m of left.matchAll(/(?<=\s)!\S+/g)) seen(m[0]);
  for (const m of left.matchAll(new RegExp(`(?<=\\s)(${CLOCK})(?=[\\s.,!?])`, 'gi'))) if (m[0] !== keptClock) seen(m[0]);
  // Day words, written small (a capital "Sun" or "Friday" is too often a name), not the ones that are also words.
  for (const m of left.matchAll(/(?<=\s)(today|tonight|tomorrow|tmr|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|thu|thur|thurs|fri)(?=[\s.,!?])/g)) seen(m[0]);
  for (const m of left.matchAll(/(?<=\s)every\s+(?:\d+\s*\S*|other\s+\S+|fortnight|month\S*|year\S*)/gi)) seen(m[0].trim());

  // An hour log's title starts with a capital, like the rest of the list, once "log" is gone (N5.10):
  // "log guitar practice" is "Guitar practice". A digit or a capital is left as typed; an import keeps its line as written.
  if (out.openEnded && options.guessCategory !== false) out.title = capitalFirst(out.title);

  // ── chips: one per thing recognised, read off the result so they cannot disagree with it ──
  if (out.openEnded) chips.push({ icon: Hourglass, label: 'hour log', key: 'log' });
  if (out.estimatedMinutes) chips.push({ icon: Clock, label: fmtDuration(out.estimatedMinutes), key: 'length' });
  if (out.deadline) {
    const d = new Date(out.deadline);
    chips.push({
      icon: CalendarDays,
      // Today says so ("today 5 PM"): "fri" typed on a Friday is today, and the chip shows it.
      label: sameDay(d, now) ? `today ${clockLabel(d.getHours() * 60 + d.getMinutes())}` : d.toLocaleString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
        ...(timed ? { hour: 'numeric', minute: '2-digit' } : {}),
      }),
      key: 'deadline',
    });
  }
  if (out.priorityTier) {
    chips.push({ icon: out.priorityTier === 'HIGH' ? Flame : out.priorityTier === 'LOW' ? Leaf : Minus, label: out.priorityTier.toLowerCase(), key: 'priority' });
  }
  if (out.tags.length > 0) chips.push({ icon: Tag, label: out.tags.map((t) => `#${t}`).join(' '), key: 'tags' });
  if (out.isRecurring) chips.push({ icon: Repeat, label: describeRule(out.repeat ?? null), key: 'repeat' });
  if (out.oneSitting) chips.push({ icon: Timer, label: 'in one go', key: 'oneGo' });
  const settings: Array<[string | false, ChipKey]> = [
    [out.mentalLoad !== undefined && `load ${LOAD_NAMES[out.mentalLoad / 2]}`, 'setting'],
    [out.impact !== undefined && `impact ${out.impact}`, 'setting'],
    [out.category !== undefined && CATEGORY_NAMES[out.category], 'category'],
    [out.preferredHour !== undefined && `around ${String(out.preferredHour).padStart(2, '0')}:00`, 'setting'],
    [out.minChunkMin !== undefined && `sessions from ${fmtDuration(out.minChunkMin)}`, 'setting'],
    [out.maxChunkMin !== undefined && `sessions up to ${fmtDuration(out.maxChunkMin)}`, 'setting'],
    [out.tediousness !== undefined && `tedious ${Math.round(out.tediousness * 100)}%`, 'setting'],
    [out.setupCost !== undefined && `setup ${Math.round(out.setupCost * 100)}%`, 'setting'],
    [out.urgencyMult !== undefined && `urgency ${out.urgencyMult}×`, 'setting'],
  ];
  for (const [label, key] of settings) if (typeof label === 'string') chips.push({ icon: SlidersHorizontal, label, key });

  if (options.busy) {
    const busy = parseBusy(input, now);
    if (busy) out.busy = busy;
  }

  return out;
}

/**
 * What a parsed line creates, in the API's words. Only what was typed is sent:
 * the server and the planner fill in the rest, the same for the quick-add bar
 * and for an import.
 */
export function questFields(p: QuickAddParse) {
  return {
    title: p.title,
    ...(p.estimatedMinutes !== undefined ? { estimatedMinutes: p.estimatedMinutes } : {}),
    ...(p.deadline !== undefined ? { deadline: p.deadline } : {}),
    ...(p.priorityTier !== undefined ? { priorityTier: p.priorityTier } : {}),
    ...(p.tags.length > 0 ? { tags: p.tags } : {}),
    ...(p.mentalLoad !== undefined ? { mentalLoad: p.mentalLoad } : {}),
    ...(p.impact !== undefined ? { impact: p.impact } : {}),
    ...(p.category !== undefined ? { category: p.category } : {}),
    ...(p.preferredHour !== undefined ? { preferredHour: p.preferredHour } : {}),
    ...(p.minChunkMin !== undefined ? { minChunkMin: p.minChunkMin } : {}),
    ...(p.maxChunkMin !== undefined ? { maxChunkMin: p.maxChunkMin } : {}),
    ...(p.tediousness !== undefined ? { tediousness: p.tediousness } : {}),
    ...(p.setupCost !== undefined ? { setupCost: p.setupCost } : {}),
    ...(p.urgencyMult !== undefined ? { urgencyMult: p.urgencyMult } : {}),
    ...(p.isRecurring ? { isRecurring: true } : {}),
    // No rule means every day, which is what the server does when none is sent.
    ...(p.isRecurring && p.repeat ? { repeat: p.repeat } : {}),
    ...(p.oneSitting ? { oneSitting: true } : {}),
    ...(p.openEnded ? { openEnded: true } : {}),
  };
}
