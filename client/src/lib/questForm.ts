/**
 * The quest editor's form, as pure functions: what kind of quest it is, what
 * the form sends, what it checks before sending, and what it says after.
 *
 * Kept apart from components/QuestModal.tsx so each rule has a test:
 *   - only the fields the member changed are sent when editing (a hint left
 *     to the planner stays null, and the load is not rounded by a round trip);
 *   - lengths and sessions are checked before the server has to refuse them;
 *   - a refused or failed save is said in one plain sentence;
 *   - after a save the notice says where the quest went.
 */

import type { PriorityTier, Quest, ScheduleBlock } from './api';
import { todayKey, type RepeatRule } from './repeat';
import { WORDS } from './names';

/** To-do: done once, maybe by a deadline. Routine: comes round. Log hours: no end, time is written down. */
export type QuestKind = 'todo' | 'routine' | 'log';
export type RepeatKind = 'daily' | 'weekly' | 'interval';

/** The editor's 1–5 load picker in the database's 1–10 scale. */
export const LOAD_5_TO_10 = [0, 2, 4, 6, 8, 10];
export function loadToFive(load: number): number {
  if (load <= 2) return 1;
  if (load <= 4) return 2;
  if (load <= 6) return 3;
  if (load <= 8) return 4;
  return 5;
}

/** The server's longest title (routes/quests.ts). */
export const TITLE_MAX = 280;
/** Longer than this is a project: steps, not one estimate. */
export const HOURS_MAX = 100;
/** A session's bounds, in minutes, as the server takes them. */
export const CHUNK_MIN = 5;
export const CHUNK_MAX = 480;

export interface QuestForm {
  kind: QuestKind;
  title: string;
  deadline: Date | null;
  /** As typed, in hours; '' = not said. */
  hours: string;
  load5: number;
  impact: number;
  repeatKind: RepeatKind;
  repeatDays: number[];
  repeatWeeks: number;
  repeatEvery: string;
  oneSitting: boolean;
  priorityTier: PriorityTier;
  category: string;
  /** '' = no preference. */
  preferredHour: string;
  tediousness: number;
  minChunk: string;
  maxChunk: string;
  setupCost: number;
  urgencyMult: number;
  tags: string[];
}

export const kindOf = (q: Pick<Quest, 'estimatedMinutes' | 'isRecurring'>): QuestKind =>
  q.estimatedMinutes === 0 ? 'log' : q.isRecurring ? 'routine' : 'todo';

export function blankForm(today = new Date()): QuestForm {
  return {
    kind: 'todo',
    title: '',
    deadline: null,
    hours: '',
    load5: 3,
    impact: 5,
    repeatKind: 'daily',
    repeatDays: [today.getDay()],
    repeatWeeks: 1,
    repeatEvery: '2',
    oneSitting: false,
    priorityTier: 'MED',
    category: 'deep_work',
    preferredHour: '',
    tediousness: 0.4,
    minChunk: '15',
    // Empty: the planner decides, up to the member's Longest single block (N5.5).
    maxChunk: '',
    setupCost: 0.3,
    urgencyMult: 1,
    tags: [],
  };
}

/** The form as it opens on a quest. */
export function formFromQuest(q: Quest, today = new Date()): QuestForm {
  const rule = q.repeat ?? null;
  const kind = kindOf(q);
  return {
    kind,
    title: q.title,
    deadline: q.deadline ? new Date(q.deadline) : null,
    hours: kind === 'log' ? '' : String(q.estimatedMinutes / 60),
    load5: loadToFive(q.mentalLoad),
    impact: q.impact,
    repeatKind: rule ? rule.kind : 'daily',
    repeatDays: rule?.kind === 'weekly' ? rule.days : [today.getDay()],
    repeatWeeks: rule?.kind === 'weekly' ? (rule.every ?? 1) : 1,
    repeatEvery: rule?.kind === 'interval' ? String(rule.every) : '2',
    oneSitting: q.oneSitting ?? false,
    priorityTier: q.priorityTier ?? 'MED',
    category: q.category ?? 'deep_work',
    preferredHour: q.preferredHour != null ? String(q.preferredHour) : '',
    tediousness: q.tediousness ?? 0.4,
    minChunk: String(q.minChunkMin ?? 15),
    maxChunk: q.maxChunkMin == null ? '' : String(q.maxChunkMin),
    setupCost: q.setupCost ?? 0.3,
    urgencyMult: q.urgencyMult ?? 1,
    tags: q.tags ?? [],
  };
}

/** The routine's rule as stored; null = every day. Keeps its start date while its rhythm is unchanged. */
export function repeatRuleOf(f: QuestForm, prev: RepeatRule | null, today = new Date()): RepeatRule | null {
  if (f.repeatKind === 'weekly' && f.repeatDays.length) {
    const days = [...f.repeatDays].sort((a, b) => a - b);
    if (f.repeatWeeks <= 1) return days.length === 7 ? null : { kind: 'weekly', days };
    const from = prev?.kind === 'weekly' && prev.every === f.repeatWeeks && prev.from ? prev.from : todayKey(today);
    return { kind: 'weekly', days, every: f.repeatWeeks, from };
  }
  if (f.repeatKind === 'interval') {
    const every = Math.min(90, Math.round(Number(f.repeatEvery)));
    if (!Number.isFinite(every) || every < 2) return null;
    const from = prev?.kind === 'interval' && prev.every === every ? prev.from : todayKey(today);
    return { kind: 'interval', every, from };
  }
  return null;
}

/** Hours as typed → minutes, or null when blank or unreadable. */
export function hoursToMinutes(hours: string): number | null {
  if (hours.trim() === '') return null;
  const n = Number(hours.trim().replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 60) : null;
}

/**
 * What the empty Longest session field says (N5.5): no limit of its own until the member types one.
 * Short, so it is read whole in the editor's half-width field on a laptop; the rest is on the line
 * under it (MAX_CHUNK_EMPTY_HINT): "Planner decides (up to your Longest single block)" was cut off there.
 * That line says what the planner does: with no length of its own a quest is cut into pieces of 50
 * minutes (server adapter.ts, ADAPTER_DEFAULTS.maxChunkMin), shorter where the member's Longest single
 * block is shorter (constructor.ts, softMaxBlockMin). "About", because the last piece may run up to 20
 * minutes over to finish the quest (TAIL_ABSORB_MIN): a 60-minute quest is one piece. It used to say
 * "up to your Longest single block", which was not true for the default of 90 minutes (pre-deploy review).
 */
export const MAX_CHUNK_PLACEHOLDER = 'Planner decides';
/** The line under the Longest session field while it is empty. */
export const MAX_CHUNK_EMPTY_HINT = 'Empty: pieces of about 50 minutes, or shorter if your Longest single block is shorter.';
/** The line under it once the member has typed a length. */
export const MAX_CHUNK_HINT = 'Longer work is split into pieces this long.';

const wholeIn = (s: string, lo: number, hi: number) => {
  const n = Number(s.trim());
  return s.trim() !== '' && Number.isInteger(n) && n >= lo && n <= hi;
};

export interface QuestBody {
  title: string;
  estimatedMinutes?: number;
  mentalLoad: number;
  impact: number;
  deadline: string | null;
  isRecurring: boolean;
  repeat: RepeatRule | null;
  oneSitting: boolean;
  openEnded: boolean;
  priorityTier: PriorityTier;
  category: string;
  preferredHour: number | null;
  tediousness: number;
  minChunkMin: number;
  /** Null: no limit of its own; the planner uses the member's Longest single block. */
  maxChunkMin: number | null;
  setupCost: number;
  urgencyMult: number;
  tags: string[];
}

/**
 * Everything the form says, in the API's words, for its kind. Fields a kind
 * does not have are set to nothing (an hour log has no estimate or deadline, a
 * routine no deadline), so changing kind clears what no longer applies.
 */
export function questBody(f: QuestForm, prev: RepeatRule | null = null, today = new Date()): QuestBody {
  const common = {
    title: f.title.trim(),
    mentalLoad: LOAD_5_TO_10[f.load5]!,
    impact: f.impact,
    priorityTier: f.priorityTier,
    category: f.category,
    preferredHour: f.preferredHour === '' ? null : Number(f.preferredHour),
    tediousness: f.tediousness,
    setupCost: f.setupCost,
    urgencyMult: f.urgencyMult,
    tags: f.tags,
    // Shown for a to-do only, but in every kind's body, so a change of kind alone does not send them.
    // A half-typed value (hidden while "in one go" is ticked) is not sent.
    // An empty Longest session sends null: the planner decides (N5.5).
    minChunkMin: wholeIn(f.minChunk, CHUNK_MIN, CHUNK_MAX) ? Number(f.minChunk) : 15,
    maxChunkMin: wholeIn(f.maxChunk, CHUNK_MIN, CHUNK_MAX) ? Number(f.maxChunk) : null,
  };
  if (f.kind === 'log') {
    return { ...common, deadline: null, isRecurring: false, repeat: null, oneSitting: false, openEnded: true };
  }
  const minutes = hoursToMinutes(f.hours);
  const estimatedMinutes = minutes !== null && minutes > 0 ? minutes : 30;
  if (f.kind === 'routine') {
    return { ...common, estimatedMinutes, deadline: null, isRecurring: true, repeat: repeatRuleOf(f, prev, today), oneSitting: false, openEnded: false };
  }
  return {
    ...common,
    estimatedMinutes,
    deadline: f.deadline ? f.deadline.toISOString() : null,
    isRecurring: false,
    repeat: null,
    oneSitting: f.oneSitting,
    openEnded: false,
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The fields of `after` that differ from `before`. Both are built by
 * `questBody`, so a value the member did not touch comes out the same and is
 * not sent: a hint the planner decides stays null, and a load of 5 stays 5.
 */
export function changedFields(before: QuestBody, after: QuestBody): Partial<QuestBody> {
  const out: Partial<QuestBody> = {};
  for (const key of Object.keys(after) as Array<keyof QuestBody>) {
    if (!same(after[key], before[key])) (out as Record<string, unknown>)[key] = after[key];
  }
  return out;
}

/** What a new quest sends: its title, and whatever differs from a blank form (the server fills in the rest). */
export function createFields(f: QuestForm, today = new Date()): Partial<QuestBody> & { title: string } {
  const body = questBody(f, null, today);
  return { ...changedFields(questBody(blankForm(today), null, today), body), title: body.title };
}

export type FormField = 'title' | 'hours' | 'repeatEvery' | 'minChunk' | 'maxChunk';
export type FormProblems = Partial<Record<FormField, string>>;


/** What would stop the save, by field, in words. Empty when it can be sent. */
export function checkForm(f: QuestForm): FormProblems {
  const out: FormProblems = {};
  const title = f.title.trim();
  if (!title) out.title = 'Give the quest a name first.';
  else if (title.length > TITLE_MAX) out.title = `Keep the name to ${TITLE_MAX} characters or fewer (it has ${title.length}).`;

  if (f.kind !== 'log' && f.hours.trim() !== '') {
    const minutes = hoursToMinutes(f.hours);
    if (minutes === null || minutes < 1) out.hours = 'Write how long in hours, such as 0.5 or 2.';
    else if (minutes > HOURS_MAX * 60) out.hours = `That is over ${HOURS_MAX} hours. Split it into steps, or write a smaller number.`;
  }

  if (f.kind === 'routine' && f.repeatKind === 'interval' && !wholeIn(f.repeatEvery, 2, 90)) {
    out.repeatEvery = 'Write a whole number of days from 2 to 90.';
  }

  if (f.kind === 'todo') {
    const range = `a whole number of minutes from ${CHUNK_MIN} to ${CHUNK_MAX}`;
    const minOk = wholeIn(f.minChunk, CHUNK_MIN, CHUNK_MAX);
    const maxEmpty = f.maxChunk.trim() === '';
    const maxOk = wholeIn(f.maxChunk, CHUNK_MIN, CHUNK_MAX);
    if (!minOk) out.minChunk = `Shortest session: write ${range}.`;
    if (!maxOk && !maxEmpty && !f.oneSitting) out.maxChunk = `Longest session: write ${range}.`;
    if (minOk && maxOk && Number(f.minChunk) > Number(f.maxChunk)) {
      out.minChunk = 'The shortest session is longer than the longest. Make it the same or shorter.';
    }
  }
  return out;
}

/** The fields in the order they appear, for focusing the first one with a problem. */
export const FIELD_ORDER: FormField[] = ['title', 'hours', 'repeatEvery', 'maxChunk', 'minChunk'];

/** A server refusal (lib/api.ts ApiRequestError) or a connection failure (ConnectionError), by shape. */
interface ErrorLike {
  name?: string;
  code?: string;
  detail?: string;
  message?: string;
}

const PLAIN_BY_CODE: Record<string, string> = {
  VALIDATION_ERROR: 'Something in the form is out of range. Check the numbers and try again.',
  BAD_HOUR_LOG: 'A quest with steps, a step or a routine cannot log hours. Choose To-do instead.',
  BAD_PARENT: 'Routines and hour logs do not take steps. Choose another quest under "Part of".',
  MAX_DEPTH: 'Steps go three tiers deep at most. Choose a quest higher up under "Part of".',
  NOT_FOUND: 'That quest is no longer there. Close this and look again.',
  RATE_LIMITED: 'Too many saves at once. Wait a moment and try again.',
};

/** Looks like a sentence a person can read, not JSON or a stack. */
const readable = (s: string | undefined): s is string => !!s && s.length <= 200 && !/[{}[\]]|\bat\s+\S+\s+\(|Error:/.test(s);

/** Why a save failed, in one or two plain sentences that say what to do. */
export function saveProblem(err: unknown): string {
  const e = (err ?? {}) as ErrorLike;
  if (e.name === 'ConnectionError') {
    return readable(e.message) ? `${e.message.replace(/\.?$/, '.')} Your changes are still here.` : 'Could not reach Focus Guild. Check your connection and try again.';
  }
  if (e.name === 'ApiRequestError' && e.code) {
    if (e.code !== 'VALIDATION_ERROR' && readable(e.detail)) return e.detail.replace(/\.?$/, '.');
    if (PLAIN_BY_CODE[e.code]) return PLAIN_BY_CODE[e.code]!;
  }
  if (e.name === 'TypeError' && /fetch|network/i.test(e.message ?? '')) {
    return 'Could not reach Focus Guild. Check your connection and try again.';
  }
  return 'The quest was not saved. Try again in a moment.';
}

/** The first planned piece of a quest still to come, or null. */
export function plannedStart(blocks: ScheduleBlock[], questId: string, now = new Date()): Date | null {
  const starts = blocks
    .filter((b) => b.taskId === questId && b.type === 'work')
    .map((b) => new Date(b.start))
    .filter((d) => d.getTime() >= now.getTime() - 60_000)
    .sort((a, b) => a.getTime() - b.getTime());
  return starts[0] ?? null;
}

const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "today 9:00", "tomorrow 14:30", "Fri 9:00". */
export function whenLabel(d: Date, now = new Date()): string {
  const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(now)) / 86_400_000);
  if (diff === 0) return `today ${time}`;
  if (diff === 1) return `tomorrow ${time}`;
  if (diff > 1 && diff < 7) return `${SHORT_DAY[d.getDay()]} ${time}`;
  return `${d.getDate()} ${d.toLocaleDateString('en', { month: 'short' })} ${time}`;
}

/**
 * The notice after a quest is added: where it went. Routines (the section on
 * Today, WORDS.routines) and Hour logs (on Quests) are the names on screen.
 */
export function addedNotice(o: { kind: QuestKind; parentTitle?: string | null; planned?: Date | null; now?: Date }): string {
  if (o.kind === 'routine') return `Added to ${WORDS.routines}`;
  if (o.kind === 'log') return 'Added to Hour logs';
  if (o.parentTitle) return `Added as a step of “${o.parentTitle}”`;
  if (o.planned) return `Added, planned for ${whenLabel(o.planned, o.now)}`;
  return 'Added';
}

/** The notice after an edit: where the quest is now, when that changed. */
export function savedNotice(from: QuestKind, to: QuestKind): string {
  if (from === to) return 'Changes saved';
  if (to === 'routine') return `Saved. It is under ${WORDS.routines} now`;
  if (to === 'log') return 'Saved. It is under Hour logs now';
  return 'Saved. It is on your quest list now';
}

/** "HH:MM" of a deadline, or '' when it is the end of its day (23:59). */
export function timeOfDeadline(d: Date | null): string {
  if (!d) return '';
  if (d.getHours() === 23 && d.getMinutes() === 59) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** The same day at "HH:MM", or at the end of the day (23:59) for ''. */
export function withTime(day: Date, time: string): Date {
  const d = new Date(day);
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (m) d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  else d.setHours(23, 59, 0, 0);
  return d;
}

// ─── The new-quest draft (N3.13) ─────────────────────────────────────────────
// A reload in the middle of the editor used to lose what was typed. The form
// for a new quest is kept in sessionStorage as it changes, offered again the
// next time the editor opens ("Continue your draft?"), and cleared on Add or
// Cancel. Per tab, like the form itself: another tab starts fresh.

export const DRAFT_KEY = 'fg:new-quest-draft';

/** Nothing typed or chosen yet: the form a new quest opens with. */
export function isBlankForm(f: QuestForm, today = new Date()): boolean {
  const fields = createFields(f, today);
  return fields.title === '' && Object.keys(fields).length === 1;
}

/** The form as stored text (a deadline as an ISO time). */
export function draftText(f: QuestForm): string {
  return JSON.stringify({ ...f, deadline: f.deadline ? f.deadline.toISOString() : null });
}

/**
 * The form back from stored text, or null when there is none worth offering
 * (unreadable, or nothing in it). Fields that are missing or of the wrong type
 * take the blank form's value, so an old draft cannot break the editor.
 */
export function readDraft(raw: string | null, today = new Date()): QuestForm | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  const blank = blankForm(today);
  const out: QuestForm = { ...blank };
  for (const key of Object.keys(blank) as Array<keyof QuestForm>) {
    if (key === 'deadline') continue;
    const v = d[key];
    const want = blank[key];
    if (Array.isArray(want) ? Array.isArray(v) : typeof v === typeof want) (out as unknown as Record<string, unknown>)[key] = v;
  }
  if (!['todo', 'routine', 'log'].includes(out.kind)) out.kind = 'todo';
  if (typeof d.deadline === 'string') {
    const when = new Date(d.deadline);
    if (!Number.isNaN(when.getTime())) out.deadline = when;
  }
  return isBlankForm(out, today) ? null : out;
}
