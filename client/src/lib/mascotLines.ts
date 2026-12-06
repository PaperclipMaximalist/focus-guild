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
  | 'greetMorningClear'
  | 'greetAfternoon'
  | 'greetWorkEvening'
  | 'greetEvening'
  | 'greetEveningTiny'
  | 'greetLateEvening'
  | 'greetNight'
  | 'questDone'
  | 'timeLogged'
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
  | 'poke'
  | 'welcome';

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
    ],
  },
  // A morning with nothing late: only then "nothing late yet" (X4.5).
  greetMorningClear: {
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
  // From 17:00, still inside the working day (N4.12).
  greetWorkEvening: {
    mood: 'idle',
    priority: 1,
    lines: [
      'last stretch of the work day. one at a time.',
      'still on the clock. i’ve got the stamp ready.',
    ],
  },
  // After the working day ends (available.until).
  greetEvening: {
    mood: 'idle',
    priority: 1,
    lines: ['evening shift. keep it light.'],
  },
  // After the working day, with something small enough left to fit.
  greetEveningTiny: {
    mood: 'idle',
    priority: 1,
    lines: [
      'evening shift. keep it light.',
      'winding down: one tiny thing, then rest.',
    ],
  },
  // 22:00 to midnight: late, but not "past midnight" (X4.5).
  greetLateEvening: {
    mood: 'sleepy',
    priority: 1,
    lines: [
      'it’s late. future you says thanks for sleeping.',
      'late hour. the clock says rest.',
    ],
  },
  // Midnight to 05:00.
  greetNight: {
    mood: 'sleepy',
    priority: 1,
    lines: [
      'up past midnight? i’ll keep the clock quiet.',
      'it’s late. future you says thanks for sleeping.',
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
  // Time logged that finished nothing (an hour log, a session): never "sealed" (S4.13).
  // `{t}` is the minutes logged ("1h 15m"); without them the plain line is said.
  timeLogged: {
    mood: 'happy',
    priority: 2,
    lines: [
      { one: 'time logged. nice.', other: '{t} in. nice.' },
      { one: 'logged. the rings are filling.', other: '{t} logged. the rings are filling.' },
      { one: 'written down. every minute counts.', other: '{t} written down. every minute counts.' },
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
      'level up! polishing my seal for this.',
      'new rank. i’ll deliver the news myself.',
    ],
  },
  achievement: {
    mood: 'party',
    priority: 3,
    // n: how many trophies came at once (MascotDock reads it from the toast).
    lines: [
      { one: 'a trophy! stamping it.', other: '{n} trophies. stamping them all.' },
      { one: 'trophy earned. i’ll file it somewhere shiny.', other: '{n} trophies earned. i’ll need a bigger shelf.' },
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
        // The Late page's own buttons: move it, finish it, delete it.
        one: 'one late one. move it, finish it or delete it. all fine.',
        other: '{n} late ones. move one, finish one, or delete one. all fine.',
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
  // A brand-new member (no XP, no quests): who Tock is, and what to do first.
  welcome: {
    mood: 'happy',
    priority: 2,
    lines: ['i’m tock, the guild courier. hand me your first quest.'],
  },
};

/** What the greeting knows about the member's day, beyond the hour. */
export interface GreetingContext {
  /** Now, epoch ms (with workEnd). */
  now?: number;
  /** When today's working day ends (available.until), epoch ms, if known. */
  workEnd?: number | null;
  /** Open quests that are late, if known. */
  late?: number;
  /** Something open for today is small enough to fit in the evening. */
  smallLeft?: boolean;
  /** A quest due tonight is short of time: never "keep it light" then (S5.11). */
  dueTonightShort?: boolean;
}

/** When the working day ends if nothing says (S5.11): 18:00, not 17:00. */
export const WORK_END_FALLBACK_HOUR = 18;

/**
 * Greeting for the hour of day, local time, and what the day holds (X4.5,
 * N4.12, S5.11): "nothing late yet" only when nothing is known to be late;
 * evening lines only after the working day ends (available.until; 18:00 when
 * it is not known), and never while a quest due tonight is short of time;
 * "one tiny thing" only when something that small is left; "past midnight"
 * only from midnight to 05:00.
 */
export function greetingFor(hour: number, ctx: GreetingContext = {}): MascotEvent {
  if (hour < 5) return 'greetNight';
  if (hour >= 22) return 'greetLateEvening';
  if (hour < 12) return ctx.late === 0 ? 'greetMorningClear' : 'greetMorning';
  if (hour < 17) return 'greetAfternoon';
  const afterWork = ctx.workEnd != null && ctx.now != null ? ctx.now >= ctx.workEnd : hour >= WORK_END_FALLBACK_HOUR;
  if (!afterWork || ctx.dueTonightShort) return 'greetWorkEvening';
  return ctx.smallLeft ? 'greetEveningTiny' : 'greetEvening';
}

/** "40m", "1h", "1h 15m": minutes as the lines say them. */
function spellMin(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
}

/**
 * Every line of an event as Tock would say it for a count, with `{n}` (the
 * count) and `{t}` (the count as minutes) filled in. No count reads as one.
 */
export function linesFor(event: MascotEvent, n: number | undefined): string[] {
  return MASCOT_EVENTS[event].lines.map((l) => {
    const text = typeof l === 'string' ? l : n === 1 || n === undefined ? l.one : l.other;
    return text.replace('{n}', String(n ?? '')).replace('{t}', spellMin(n ?? 0));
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
 * tockDay.ts (panelState) picks the state.
 *   welcome        - a brand-new member: who Tock is
 *   empty          - no quests yet: what to do first
 *   preDawn        - 00:00 to 05:00, nothing done yet: "still up?"
 *   beforeWork     - 05:00 or later, before the working day, nothing done yet (R4.4)
 *   dayoff         - a day off, nothing planned
 *   nothingPlanned - quests exist, none for today, no routines with a time today
 *   routinesOnly   - no quests today, routines still to do
 *   routinesDone   - no quests today, the routines done
 *   start          - quests for today, nothing done yet: names the first one
 *   timing         - a timer is running: Tock keeps the time
 *   blockOn        - a quest's block is on now, no timer running (W4.4)
 *   noTimeLeft     - quests for today, none with a time ahead (N4.6)
 *   going          - something sealed, rings still open
 *   goingFocus     - time logged, nothing sealed yet
 *   questsDone     - every quest done, routines left
 *   delivered      - every quest and routine done, focus time short of the plan
 *   closed         - every ring that asks something is closed
 *   night          - from 22:00, work open, nothing due today or late
 *   nightDue       - from 22:00, with something late, due today or on now
 *
 * Some lines name a time or a quest: `{t}` is when the plan starts ("9 am"),
 * `{title}` a quest's title (shortened).
 */
export type PanelState =
  | 'welcome'
  | 'empty'
  | 'preDawn'
  | 'beforeWork'
  | 'dayoff'
  | 'nothingPlanned'
  | 'routinesOnly'
  | 'routinesDone'
  | 'start'
  | 'timing'
  | 'blockOn'
  | 'noTimeLeft'
  | 'going'
  | 'goingFocus'
  | 'questsDone'
  | 'delivered'
  | 'closed'
  | 'night'
  | 'nightDue';

export const PANEL_LINES: Record<PanelState, string[]> = {
  welcome: ['i’m tock, the guild courier. hand me your first quest.'],
  empty: [
    'hand me your first quest and i’ll plan your day.',
    'nothing to carry yet. add a quest to start.',
  ],
  preDawn: ['still up? today’s plan starts in the morning.'],
  beforeWork: ['morning. your plan starts soon. coffee first?'],
  dayoff: ['day off. i’m charging. you should too.'],
  nothingPlanned: ['nothing planned today. add one, or enjoy it.'],
  routinesOnly: ['no quests today. just your routines.'],
  routinesDone: ['routines done. no quests today.'],
  start: [
    'your day is planned. one small quest to begin?',
    'rings are empty. the first quest fills them.',
    'bag’s packed. start with the first one.',
  ],
  // Only while a timer runs (W4.4).
  timing: ['steady work. i’m keeping the time.'],
  blockOn: ['a quest is on now. start when you’re ready.'],
  noTimeLeft: ['no time left today for what’s open. see the plan.'],
  going: [
    'good pace. the rings are filling.',
    'stamped and filed. what’s next?',
  ],
  // Time logged, nothing stamped yet (R4.9).
  goingFocus: ['time logged. the rings are filling.'],
  questsDone: ['every quest delivered. routines left.'],
  delivered: ['every quest delivered. that’s the day’s list.'],
  closed: [
    'all three rings closed. the day is delivered.',
    'every ring sealed. rest counts too.',
  ],
  night: [
    'late now. one small thing, or rest.',
    'the rest can wait for tomorrow.',
  ],
  // Something is late, due today or on now: never "it can wait", and not night's words (R4.9).
  nightDue: [
    'something’s still due. one small step, then rest.',
    'one small step on what’s due, then sleep.',
  ],
};

/** Lines that name the plan's start (`{t}`) or a quest (`{title}`), said when it is known. */
export const PANEL_LINES_WITH: Partial<Record<PanelState, string>> = {
  preDawn: 'still up? today’s plan starts at {t}.',
  beforeWork: 'morning. the plan starts at {t}. coffee first?',
  start: 'first up: {title}. i’ve got the stamp.',
  blockOn: 'on now: {title}. start when you’re ready.',
};
/** Before a working day that starts after noon: not "morning". */
export const BEFORE_WORK_LATER = 'your plan starts at {t}. a quiet start first?';
export const BEFORE_WORK_LATER_PLAIN = 'your plan starts later. a quiet start first?';
/** Closed when only one or two rings asked anything today: not "all three". */
export const CLOSED_FEW = [
  'every ring you had today is closed. the day is delivered.',
  'every ring sealed. rest counts too.',
];

export interface PanelLineFacts {
  /** When today's plan starts ("9 am"). */
  t?: string | null;
  /** The quest a line names (start: the plan's next; blockOn: the one on now). */
  title?: string | null;
  /** The hour now, local: a working day that starts after noon is not greeted with "morning". */
  hour?: number;
  /** How many of the three rings ask anything today: fewer than three, and "closed" doesn't say "all three". */
  asked?: number;
}

/**
 * The panel's line for a state. Steady within a day (seed: the day), so it
 * doesn't flicker as the page redraws. `facts` (or, as before, just the
 * plan's start time) fill in the lines that name a time or a quest.
 */
export function panelLine(state: PanelState, seed: number, facts?: PanelLineFacts | string | null): string {
  const f: PanelLineFacts = typeof facts === 'string' ? { t: facts } : (facts ?? {});
  if (state === 'beforeWork' && f.hour != null && f.hour >= 12) {
    return f.t ? BEFORE_WORK_LATER.replace('{t}', f.t) : BEFORE_WORK_LATER_PLAIN;
  }
  const withFact = PANEL_LINES_WITH[state];
  if (withFact) {
    const fact = withFact.includes('{t}') ? f.t : f.title;
    if (fact) return withFact.replace('{t}', f.t ?? '').replace('{title}', f.title ?? '');
  }
  const pool = state === 'closed' && f.asked != null && f.asked < 3 ? CLOSED_FEW : PANEL_LINES[state];
  const i = ((Math.floor(seed) % pool.length) + pool.length) % pool.length;
  return pool[i]!;
}
