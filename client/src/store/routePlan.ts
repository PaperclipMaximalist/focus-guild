/**
 * The Plan page's decisions, as plain functions so they can be tested:
 *
 *   - whether opening the Plan should re-plan (only when the plan is out of
 *     date: from another day, or a block ahead belongs to a quest that is
 *     finished, gone or put off), never on every visit;
 *   - which block is next, and what to say when a re-plan moves it;
 *   - how a past block reads (Done, Worked or Missed), and which missed
 *     blocks still need fitting back in; past pieces of one quest as one row;
 *   - the line that says what the time available now is;
 *   - moving a block (Earlier, Later, "Do this next"), and what to say when
 *     the planner cannot move it.
 */

import type { AvailableTime, Quest, ScheduleBlock } from '../lib/api';
import { WORDS } from '../lib/names';

type QuestLookup = Record<string, Pick<Quest, 'status' | 'title'> | undefined>;

const MIN = 60_000;
/** A next block that moves less than this is not worth a word. */
export const MOVE_WORTH_SAYING_MIN = 30;

function startOfLocalDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function nextLocalMidnight(ms: number): number {
  const d = new Date(startOfLocalDay(ms));
  d.setDate(d.getDate() + 1);
  return d.getTime();
}

const startMs = (b: Pick<ScheduleBlock, 'start'>) => Date.parse(b.start);
const endMs = (b: Pick<ScheduleBlock, 'end'>) => Date.parse(b.end);

export type OpenReplanReason = 'new-day' | 'finished' | 'gone' | 'put-off';

/**
 * Should opening the Plan re-plan? Only when what is on screen is no longer
 * true: the plan was made on another day, or a block still ahead belongs to a
 * quest that is finished, deleted, or put off until tomorrow. A finished
 * quest's past blocks do not count (they stay on the board as Done), so a
 * plan is not rebuilt on every visit after the first tick.
 */
export function replanReasonOnOpen(input: {
  schedule: ScheduleBlock[];
  quests: QuestLookup;
  generatedAt: string | null;
  now: number;
}): OpenReplanReason | null {
  const { schedule, quests, generatedAt, now } = input;
  if (schedule.length === 0) return null;
  const made = generatedAt ? Date.parse(generatedAt) : NaN;
  if (!Number.isFinite(made) || made < startOfLocalDay(now)) return 'new-day';
  const tomorrow = nextLocalMidnight(now);
  // With no quest rows at all (an answer without them) nothing can be called gone.
  const known = Object.keys(quests).length > 0;
  let reason: OpenReplanReason | null = null;
  for (const b of schedule) {
    if (b.type !== 'work' || !b.taskId || endMs(b) <= now) continue;
    const q = quests[b.taskId];
    if (!q) {
      if (known) return 'gone';
      continue;
    }
    if (q.status === 'COMPLETE') return 'finished';
    // Put off: it may sit on tomorrow's board, just not on today's.
    if (q.status === 'NOT_TODAY' && startMs(b) < tomorrow) reason = 'put-off';
  }
  return reason;
}

/** The block to do now or next: the first quest block that has not ended. */
export function nextStop(schedule: ScheduleBlock[], now: number): ScheduleBlock | null {
  let best: ScheduleBlock | null = null;
  for (const b of schedule) {
    if (b.type !== 'work' || endMs(b) <= now) continue;
    if (!best || startMs(b) < startMs(best)) best = b;
  }
  return best;
}

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/**
 * What to say after a re-plan: "Plan updated", and when the next block
 * changed, which one it is now and when.
 */
export function replanNotice(
  before: ScheduleBlock | null,
  after: ScheduleBlock | null,
  quests: QuestLookup,
): string {
  const title = (b: ScheduleBlock) => (b.taskId ? quests[b.taskId]?.title : undefined) ?? 'a quest';
  if (!after) return before ? 'Plan updated. Nothing more is planned for now.' : 'Plan updated';
  if (!before || before.taskId !== after.taskId) {
    return `Plan updated. ${WORDS.next}: ${title(after)} at ${clock(startMs(after))}.`;
  }
  if (Math.abs(startMs(after) - startMs(before)) >= MOVE_WORTH_SAYING_MIN * MIN) {
    return `Plan updated. ${title(after)} moved from ${clock(startMs(before))} to ${clock(startMs(after))}.`;
  }
  return 'Plan updated';
}

export type PastOutcome = 'done' | 'worked' | 'missed';

/** Minutes of work the server found inside a block (contract 2); 0 when it sent none. */
export function workedMinOf(block: Pick<ScheduleBlock, 'workedMin'>): number {
  const m = block.workedMin;
  return typeof m === 'number' && Number.isFinite(m) && m > 0 ? m : 0;
}

/**
 * How a past quest block reads: Done when its quest is finished, Worked when
 * time was logged or timed on its quest inside it (the server's `workedMin`),
 * Missed when it is still open and nothing was done in it. Null for anything
 * else (a routine, a break, a block that has not ended, a quest the plan no
 * longer knows), which keeps the clock's word. A block the member started a
 * timer on is not called missed.
 */
export function pastOutcome(
  block: ScheduleBlock,
  quest: Pick<Quest, 'status'> | null | undefined,
  now: number,
  opts: { startedBlockId?: string | null; timingQuestId?: string | null } = {},
): PastOutcome | null {
  if (block.type !== 'work' || !block.taskId || endMs(block) > now || !quest) return null;
  if (quest.status === 'COMPLETE') return 'done';
  if (workedMinOf(block) > 0) return 'worked';
  if (block.id === opts.startedBlockId || block.taskId === opts.timingQuestId) return null;
  return 'missed';
}

/**
 * Today's missed blocks that the plan has not yet found a new time for: past,
 * missed, and their quest still current with nothing planned ahead.
 */
export function missedStops(
  schedule: ScheduleBlock[],
  quests: QuestLookup,
  now: number,
  opts: { startedBlockId?: string | null; timingQuestId?: string | null } = {},
): { count: number; minutes: number; blocks: ScheduleBlock[] } {
  const today = startOfLocalDay(now);
  const ahead = new Set(schedule.filter((b) => b.type === 'work' && b.taskId && endMs(b) > now).map((b) => b.taskId));
  const blocks = schedule.filter((b) => {
    if (startMs(b) < today || !b.taskId) return false;
    const q = quests[b.taskId];
    if (!q || q.status === 'NOT_TODAY') return false;
    return pastOutcome(b, q, now, opts) === 'missed' && !ahead.has(b.taskId);
  });
  return { count: blocks.length, minutes: blocks.reduce((s, b) => s + b.durationMin, 0), blocks };
}

/**
 * How a block's row reads once it is past. An unworked past block is always
 * Missed, never "Moved" (S4.3, X4.3): nothing was moved, the member did not
 * get to it. Missed comes in two strengths so the rows still agree with "Fit
 * them back in" (W3.7): `missed` for exactly the blocks `missedStops` counts
 * (and any day before today), `refit` for a missed block whose quest already
 * has a new time ahead (the same word, quieter). One whose quest is put off is
 * `later`. `missedIds` are the ids of `missedStops(...).blocks`.
 */
export function boardOutcome(
  block: ScheduleBlock,
  quest: Pick<Quest, 'status'> | null | undefined,
  now: number,
  opts: { startedBlockId?: string | null; timingQuestId?: string | null },
  missedIds: ReadonlySet<string>,
): PastOutcome | 'refit' | 'later' | null {
  const o = pastOutcome(block, quest, now, opts);
  if (o !== 'missed') return o;
  // Days before today keep the plain word: Fit them back in is about today.
  if (startMs(block) < startOfLocalDay(now) || missedIds.has(block.id)) return 'missed';
  return quest?.status === 'NOT_TODAY' ? 'later' : 'refit';
}

/** A row on the board: a block, or several past pieces of one quest shown as one. */
export type BoardBlock = ScheduleBlock & { memberIds?: string[] };

/**
 * Past pieces of the same quest that follow each other become one row
 * (X4.3): a 30-minute quest is not four rows of stubs. Only blocks that have
 * ended merge, and only when nothing but breaks lies between them; those
 * breaks go with them. The row keeps the first piece's id and start, the last
 * piece's end, and adds up the planned and worked minutes. `memberIds` lists
 * every piece, so a caller can tell whether any of them was counted missed.
 */
export function mergePastRuns(dayBlocks: ScheduleBlock[], now: number): BoardBlock[] {
  const sorted = [...dayBlocks].sort((a, b) => startMs(a) - startMs(b));
  const out: BoardBlock[] = [];
  let run: BoardBlock | null = null;
  let held: ScheduleBlock[] = [];
  for (const b of sorted) {
    const past = endMs(b) <= now;
    if (run !== null && past && (b.type === 'break' || b.type === 'buffer')) {
      held.push(b);
      continue;
    }
    if (run !== null && past && b.type === 'work' && b.taskId === run.taskId) {
      const worked: number = workedMinOf(run) + workedMinOf(b);
      const merged: BoardBlock = {
        ...run,
        end: b.end,
        durationMin: run.durationMin + b.durationMin,
        memberIds: [...(run.memberIds ?? [run.id]), b.id],
      };
      if (worked > 0) merged.workedMin = worked;
      run = merged;
      held = [];
      continue;
    }
    if (run !== null) out.push(run);
    out.push(...held);
    run = null;
    held = [];
    if (past && b.type === 'work' && b.taskId) run = { ...b };
    else out.push(b);
  }
  if (run !== null) out.push(run);
  out.push(...held);
  return out;
}

/** The ids a row stands for: its pieces when merged, else its own. */
export function rowIds(b: BoardBlock): string[] {
  return b.memberIds ?? [b.id];
}

// ─── Moving a block ──────────────────────────────────────────────────────────

type MoveBlock = Pick<ScheduleBlock, 'id' | 'start' | 'end' | 'type' | 'locked' | 'taskId'>;

/** The first block of the day that can still move (a quest block ahead, not pinned): where "Do this next" puts a block. */
export function firstMovableAhead<B extends MoveBlock>(dayBlocks: B[], now: number): B | null {
  let best: B | null = null;
  for (const b of dayBlocks) {
    if (b.type !== 'work' || b.locked || startMs(b) <= now) continue;
    if (!best || startMs(b) < startMs(best)) best = b;
  }
  return best;
}

/** The day's quest blocks as one string: the same string after an edit means the edit changed nothing. */
function workShape(schedule: ScheduleBlock[]): string {
  return schedule
    .filter((b) => b.type === 'work')
    .map((b) => `${b.taskId ?? b.id}@${b.start}+${b.durationMin}`)
    .sort()
    .join('|');
}

/** True when an edit's answer left every quest block where it was. */
export function planUnchanged(before: ScheduleBlock[], after: ScheduleBlock[]): boolean {
  return workShape(before) === workShape(after);
}

/**
 * What to say when Earlier or Later could not move a block: the server's own
 * reason when it gave one (contract 11), else the busy time in the way
 * ("Can't move it past Team meeting."), else a plain "Can't move it earlier."
 * `isFixed` tells a busy time or calendar event from the rest.
 */
export function refusedMoveText(input: {
  serverMessage?: string | null;
  dayBlocks: ScheduleBlock[];
  blockId: string;
  /** -1 Earlier, 1 Later, 0 "Do this next". */
  dir: -1 | 0 | 1;
  isFixed: (b: ScheduleBlock) => boolean;
  fixedTitle: (b: ScheduleBlock) => string;
}): string {
  const msg = input.serverMessage?.trim();
  if (msg) return msg;
  const sorted = [...input.dayBlocks].sort((a, b) => startMs(a) - startMs(b));
  const at = sorted.findIndex((b) => b.id === input.blockId);
  if (at >= 0) {
    if (input.dir <= 0) {
      for (let i = at - 1; i >= 0; i -= 1) {
        const b = sorted[i]!;
        if (input.isFixed(b)) return `Can't move it past ${input.fixedTitle(b)}.`;
        if (b.type === 'work') break;
      }
    } else {
      for (let i = at + 1; i < sorted.length; i += 1) {
        const b = sorted[i]!;
        if (input.isFixed(b)) return `Can't move it past ${input.fixedTitle(b)}.`;
        if (b.type === 'work') break;
      }
    }
  }
  return input.dir > 0 ? "Can't move it later." : "Can't move it earlier.";
}

/** "4h", "1h 30m", "45m", "None". */
export function spellMinutes(minutes: number): string {
  if (minutes <= 0) return 'None';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return [h ? `${h}h` : '', m ? `${m}m` : ''].filter(Boolean).join(' ');
}

/** "Plan updated: 4h until 9:00 PM", from the time available the plan was made with. */
export function availableText(available: AvailableTime | null | undefined): string {
  if (!available) return 'Plan updated';
  if (available.minutes <= 0) return 'Plan updated: no time left today';
  const until = available.until ? Date.parse(available.until) : NaN;
  return Number.isFinite(until)
    ? `Plan updated: ${spellMinutes(available.minutes)} until ${clock(until)}`
    : `Plan updated: ${spellMinutes(available.minutes)} today`;
}
