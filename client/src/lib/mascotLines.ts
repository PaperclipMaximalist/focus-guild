/**
 * What Tock says.
 *
 * Tock is the guild's courier: a small robot who keeps the time, carries
 * quests to the member and stamps them sealed when they are done. Its voice
 * is brisk and kind, lower-case, a little dry. Nothing here scolds; late
 * quests are something to sort out together, a dropped item is a good call,
 * an empty day is fine. Tock never says "overdue".
 *
 * Lines stay short enough to read at a glance (roughly one line on a phone).
 * `{n}` is replaced with the event's count where one applies.
 */

export type MascotEvent =
  | 'greetMorning'
  | 'greetAfternoon'
  | 'greetEvening'
  | 'greetNight'
  | 'questDone'
  | 'streak'
  | 'levelUp'
  | 'achievement'
  | 'checkIn'
  | 'trackerDone'
  | 'dropped'
  | 'logged'
  | 'undo'
  | 'overdue'
  | 'rescueClear'
  | 'poke';

export type MascotMood = 'idle' | 'happy' | 'party' | 'sleepy' | 'sweat';

/** A line, or a pair of lines when the wording depends on the count (`one` is used when n is 1). */
export type MascotLine = string | { one: string; other: string };

interface EventSpec {
  mood: MascotMood;
  /** Higher interrupts lower; equal or lower waits its turn. */
  priority: 1 | 2 | 3;
  lines: MascotLine[];
}

export const MASCOT_EVENTS: Record<MascotEvent, EventSpec> = {
  greetMorning: {
    mood: 'happy',
    priority: 1,
    lines: [
      'morning. one small quest first?',
      'clock’s wound, bag’s packed. where to first?',
      'fresh day, nothing late yet. good start.',
    ],
  },
  greetAfternoon: {
    mood: 'idle',
    priority: 1,
    lines: [
      'afternoon dip? take the easy one.',
      'still here, still on your side.',
      'half the day left. that’s plenty of day.',
    ],
  },
  greetEvening: {
    mood: 'idle',
    priority: 1,
    lines: [
      'evening shift. keep it light.',
      'winding down: one tiny thing, then rest.',
    ],
  },
  greetNight: {
    mood: 'sleepy',
    priority: 1,
    lines: [
      'late one? i’ll keep the clock quiet.',
      'it’s late. tomorrow you says thanks for sleeping.',
    ],
  },
  questDone: {
    mood: 'happy',
    priority: 2,
    lines: [
      'stamped and sealed. nice.',
      'one delivered. that counts.',
      'seal’s on it. done is done.',
      'you did the work. i did the stamp.',
      'filed under finished.',
      'small or not, that one’s sealed.',
    ],
  },
  streak: {
    mood: 'party',
    priority: 2,
    lines: [
      {
        one: 'day one of a streak. the clock noticed.',
        other: '{n} days in a row. right on schedule.',
      },
      {
        one: 'a streak begins. i’m logging it.',
        other: '{n}-day streak. logged and stamped.',
      },
    ],
  },
  levelUp: {
    mood: 'party',
    priority: 3,
    lines: [
      'LEVEL UP. polishing my seal for this.',
      'new rank. i’ll deliver the news myself.',
    ],
  },
  achievement: {
    mood: 'party',
    priority: 3,
    lines: [
      'trophy earned. i’ll file it somewhere shiny.',
      'a trophy! stamping it twice.',
    ],
  },
  checkIn: {
    mood: 'happy',
    priority: 2,
    lines: [
      'energy noted. i’ll plan around it.',
      'thanks for checking in. that’s the hard part.',
    ],
  },
  trackerDone: {
    mood: 'party',
    priority: 2,
    lines: [
      'long one delivered. that took real stamina.',
      'done done. not “nearly”. done.',
    ],
  },
  dropped: {
    mood: 'idle',
    priority: 1,
    lines: [
      'dropping is allowed. lighter bag, quicker steps.',
      'good call. not everything needs delivering.',
      'off the list. no regrets.',
    ],
  },
  logged: {
    mood: 'happy',
    priority: 1,
    lines: [
      'noted. one less thing to carry.',
      'written down. you can put it down now.',
      'logged. i’ll know where to find it.',
    ],
  },
  undo: {
    mood: 'idle',
    priority: 1,
    lines: ['unstamped. no harm done.', 'taken back. like it never happened.'],
  },
  overdue: {
    mood: 'sweat',
    priority: 2,
    lines: [
      {
        one: '1 late quest. we sort it, we don’t panic.',
        other: '{n} late quests. we sort them, we don’t panic.',
      },
      'late isn’t failing. pick one and nudge it.',
      {
        one: 'one late one. new date, finish it, or drop it. all fine.',
        other: '{n} late ones. a new date, finish one, or drop one. all fine.',
      },
    ],
  },
  rescueClear: {
    mood: 'party',
    priority: 3,
    lines: ['nothing late. clean slate.', 'all clear. even my clock is relaxed.'],
  },
  poke: {
    mood: 'happy',
    priority: 3,
    lines: [
      'tock.',
      'you’re doing better than you think.',
      'tell me the quest. i’m listening.',
      'courier on duty.',
      'water first. then one tiny step.',
      'i believe in you. also in good stamps.',
      'stuck? make the next step smaller.',
      'beep. that was encouragement.',
      'starting is the hard part. start badly, it still counts.',
    ],
  },
};

/** Greeting for the hour of day, local time. */
export function greetingFor(hour: number): MascotEvent {
  if (hour >= 5 && hour < 12) return 'greetMorning';
  if (hour >= 12 && hour < 17) return 'greetAfternoon';
  if (hour >= 17 && hour < 22) return 'greetEvening';
  return 'greetNight';
}

/** Every line of an event as Tock would say it for a count, with `{n}` filled in. */
export function linesFor(event: MascotEvent, n: number | undefined): string[] {
  return MASCOT_EVENTS[event].lines.map((l) => {
    const text = typeof l === 'string' ? l : n === 1 ? l.one : l.other;
    return text.replace('{n}', String(n ?? ''));
  });
}

/** Pick a line, avoiding the one said last time where there's a choice. */
export function pickLine(event: MascotEvent, n: number | undefined, previous: string | null): string {
  const pool = linesFor(event, n);
  const fresh = pool.length > 1 ? pool.filter((l) => l !== previous) : pool;
  return fresh[Math.floor(Math.random() * fresh.length)]!;
}

/**
 * Tock's one line beside the day's rings on Today: what fits the day so far.
 *   empty  - no quests yet: what to do first
 *   start  - quests planned, nothing done yet
 *   going  - something done, rings still open
 *   closed - all three rings closed
 *   night  - late, rings still open
 */
export type PanelState = 'empty' | 'start' | 'going' | 'closed' | 'night';

export const PANEL_LINES: Record<PanelState, string[]> = {
  empty: [
    'hand me your first quest and i’ll plan your day.',
    'nothing to carry yet. add a quest to start.',
  ],
  start: [
    'your day is planned. one small quest to begin?',
    'rings are empty. the first quest fills them.',
    'bag’s packed. start with the easy one.',
  ],
  going: [
    'good pace. the rings are filling.',
    'stamped and filed. what’s next?',
    'steady work. i’m keeping the time.',
  ],
  closed: [
    'all three rings closed. the day is delivered.',
    'every ring sealed. rest counts too.',
  ],
  night: [
    'late now. one small thing, or rest.',
    'the rest can wait for tomorrow.',
  ],
};

/** The panel's line for a state. Steady within a day (seed: the day), so it doesn't flicker as the page redraws. */
export function panelLine(state: PanelState, seed: number): string {
  const pool = PANEL_LINES[state];
  const i = ((Math.floor(seed) % pool.length) + pool.length) % pool.length;
  return pool[i]!;
}
