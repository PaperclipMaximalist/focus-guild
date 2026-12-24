import { create } from 'zustand';
import {
  api,
  errorText,
  setTimingSource,
  type ScheduleBlock,
  type ScheduleResponse,
  type EditOutcome,
  type ScheduleEdit,
  type FeasibilityIssue,
  type PlanInsights,
  type Quest,
  type AvailableTime,
  type PlanRests,
  type TodaySummary,
  type PlanDay,
} from '../lib/api';
import { onPlanInputsChanged } from '../lib/planEvents';
import { firstMovableAhead, nextStop, replanNotice } from './routePlan';
import { workUntilFor } from '../pages/planView';
import { useTimerStore } from './useTimerStore';

// Contract 4: while this device's timer runs, every plan request says which
// quest it is on, so the planner keeps that block's start (a paused session
// still holds its block).
setTimingSource(() => useTimerStore.getState().active?.questId ?? null);

/** Wait this long after the last change before re-planning: a burst of changes makes one re-plan. */
export const PLAN_DEBOUNCE_MS = 1000;
/** whenPlanned() gives up waiting after this long. */
export const WHEN_PLANNED_CAP_MS = 5000;

/** A quiet line about the last re-plan, for the Plan page to show. `at` tells a fresh one from a stale one. */
export interface PlanNotice {
  text: string;
  at: number;
}

interface ScheduleState {
  schedule: ScheduleBlock[];
  /** The quests the plan's blocks belong to, by id. Steps and late quests are only here. */
  blockQuests: Record<string, Quest | undefined>;
  feasibilityReport: { ok: boolean; issues: FeasibilityIssue[] };
  insights: PlanInsights | null;
  /** How long today's quests may run for, from now. Null until the plan has loaded. */
  available: AvailableTime | null;
  /** The gap between quests and the long break the plan was made with. */
  rests: PlanRests | null;
  /** The server's own count of today (free, planned, waiting). Null until a response carried it. */
  summary: { today: TodaySummary } | null;
  /** The plan's days, with the days off marked. */
  days: PlanDay[];
  generatedAt: string | null;
  /** True once a plan request has answered: until then nothing on screen may say "empty". */
  loaded: boolean;
  loading: boolean;
  /** Plain text for the member, never a code. */
  error: string | null;
  /** What the last re-plan changed, said quietly on the Plan page. */
  notice: PlanNotice | null;

  /** Build a whole new plan. Resolves true when it answered. */
  generate: () => Promise<boolean>;
  /** Read the stored plan. Resolves true when the read succeeded: only then may a caller build one. */
  fetch: () => Promise<boolean>;
  /**
   * Keep what is pinned or done, refit the rest. `say` leaves a notice of what
   * moved; `fillToday` fills today's free time too; `refit` also moves a begun
   * block nobody worked on whole to now (Re-fit, contract 1).
   */
  replan: (opts?: { say?: boolean; fillToday?: boolean; refit?: boolean }) => Promise<boolean>;
  /**
   * Resolves once no re-plan for a change (planInputsChanged) is waiting or
   * under way, so a caller can say where a new quest went. Never waits more
   * than about five seconds.
   */
  whenPlanned: () => Promise<void>;
  /** Set the time available today (minutes from now; null for the working hours) and re-plan. */
  setAvailable: (minutes: number | null) => Promise<boolean>;
  /** Change the gap between quests or the long break, and re-plan. */
  setRests: (rests: Partial<PlanRests>) => Promise<boolean>;
  insertQuest: (questId: string) => Promise<boolean>;
  applyEdit: (edit: ScheduleEdit) => Promise<boolean>;
  /**
   * A drag, a swap or the Undo of one: the server says what came of it. A
   * refusal is the answer's `message`, not a broken plan, so `error` stays clear.
   */
  moveByHand: (edit: ScheduleEdit) => Promise<{ outcome: EditOutcome | null; message: string | null }>;
  /**
   * "Do it today" (contract 6): move the quest's first block still ahead to the
   * front of what is left today. `message` is for a toast: "Planned today
   * 2:15 PM", with what else left today when the move pushed it off
   * ("· Email Dana moves to Sunday"), or why it could not be done.
   */
  doToday: (questId: string) => Promise<{ ok: boolean; message: string }>;
  /** Mark a quest finished in the plan's own copy, so its blocks read Done before the re-plan answers. */
  markQuestStatus: (questId: string, status: Quest['status']) => void;
  clearNotice: () => void;
  /** Active block id — user has started a focus session on it. */
  activeBlockId: string | null;
  setActiveBlock: (id: string | null) => void;
}

function applyResponse(state: Partial<ScheduleState>, r: ScheduleResponse): Partial<ScheduleState> {
  return {
    ...state,
    schedule: r.schedule,
    ...(r.quests ? { blockQuests: Object.fromEntries(r.quests.map((q) => [q.id, q])) } : {}),
    feasibilityReport: r.feasibilityReport,
    // Absent from responses that don't replan; keep what we had then.
    ...(r.insights !== undefined ? { insights: r.insights } : {}),
    ...(r.available ? { available: r.available } : {}),
    ...(r.rests ? { rests: r.rests } : {}),
    ...(r.summary ? { summary: r.summary } : {}),
    ...(r.days ? { days: r.days } : {}),
    // An edit's answer has no time stamp; it is still a plan made now.
    generatedAt: r.generatedAt ?? state.generatedAt ?? null,
    loaded: true,
    loading: false,
    error: null,
  };
}

// ─── Re-plan when an input of the plan changes ───────────────────────────────
// Module state, not store state: none of it is drawn.

/** When the last plan-input change was heard. */
let lastInputAt = 0;
/** When the last request that makes a plan (not a read) was sent. */
let lastPlanRequestAt = 0;
/** Plan requests still waiting for an answer. */
let inFlight = 0;
let debounce: ReturnType<typeof setTimeout> | undefined;

/** Run a plan request with the bookkeeping the listener relies on. */
async function planRequest(
  set: (fn: (s: ScheduleState) => Partial<ScheduleState>) => void,
  call: () => Promise<ScheduleResponse>,
  opts: { showLoading?: boolean; makesPlan?: boolean } = {},
): Promise<ScheduleResponse | null> {
  if (opts.makesPlan !== false) lastPlanRequestAt = Date.now();
  inFlight += 1;
  if (opts.showLoading !== false) set(() => ({ loading: true, error: null }));
  try {
    const r = await call();
    set((s) => applyResponse(s, r));
    return r;
  } catch (e) {
    set(() => ({ loading: false, error: errorText(e) }));
    return null;
  } finally {
    inFlight -= 1;
  }
}

export const useScheduleStore = create<ScheduleState>((set, get) => ({
  schedule: [],
  blockQuests: {},
  feasibilityReport: { ok: true, issues: [] },
  insights: null,
  available: null,
  rests: null,
  summary: null,
  days: [],
  generatedAt: null,
  loaded: false,
  loading: false,
  error: null,
  notice: null,
  activeBlockId: null,

  generate: async () => !!(await planRequest(set, () => api.schedule.generate())),

  fetch: async () => !!(await planRequest(set, () => api.schedule.get(), { makesPlan: false })),

  setRests: async (rests) => !!(await planRequest(set, () => api.schedule.setRests(rests), { showLoading: false })),

  setAvailable: async (minutes) =>
    !!(await planRequest(set, () => api.schedule.setAvailable(minutes), { showLoading: false })),

  replan: async (opts) => {
    const before = nextStop(get().schedule, Date.now());
    const r = await planRequest(set, () =>
      api.schedule.replan({
        ...(opts?.fillToday ? { fillToday: true } : {}),
        ...(opts?.refit ? { refit: true } : {}),
      }),
    );
    if (!r) return false;
    if (opts?.say) {
      const s = get();
      set({ notice: { text: replanNotice(before, nextStop(s.schedule, Date.now()), s.blockQuests), at: Date.now() } });
    }
    return true;
  },

  insertQuest: async (questId) => !!(await planRequest(set, () => api.schedule.insert(questId))),

  applyEdit: async (edit) => !!(await planRequest(set, () => api.schedule.edit(edit))),

  moveByHand: async (edit) => {
    const r = await planRequest(set, () => api.schedule.edit(edit), { showLoading: false });
    if (r) return { outcome: r.outcome ?? null, message: null };
    const message = get().error ?? NOT_MOVED_TEXT;
    set({ error: null });
    return { outcome: null, message };
  },

  doToday: async (questId) => {
    const noTime = () => ({ ok: false, message: noTimeTodayText(get(), questId, Date.now()) });
    // What today held before the move, to say what the move pushed off it.
    const startedAt = Date.now();
    const questsBefore = get().blockQuests;
    const heldBefore = questsAheadToday(get().schedule, questsBefore, startedAt);
    let target = questBlockAhead(get().schedule, get().blockQuests, questId, Date.now());
    // Nothing planned for it yet: place it first, then move what was placed.
    if (!target) {
      if (!(await get().insertQuest(questId))) return { ok: false, message: get().error ?? NOT_MOVED_TEXT };
      target = questBlockAhead(get().schedule, get().blockQuests, questId, Date.now());
    }
    if (!target) return noTime();
    const now = Date.now();
    const today = todayBlocks(get().schedule, now);
    const first = firstMovableAhead(today, now);
    // Already today, at the front (or on now): nothing to move.
    if (isToday(target, now) && (!first || first.id === target.id || startMs(target) <= startMs(first))) {
      return { ok: true, message: plannedTodayText(startMs(target)) };
    }
    if (noTimeToday(get())) return noTime();
    let edit: ScheduleEdit;
    if (first) {
      edit = { kind: 'reorder_block', blockId: target.id, beforeId: first.id };
    } else {
      const last = lastWork(today, target.id);
      if (!last) return noTime();
      edit = { kind: 'reorder_block', blockId: target.id, afterId: last.id };
    }
    if (!(await get().applyEdit(edit))) return { ok: false, message: get().error ?? NOT_MOVED_TEXT };
    const after = Date.now();
    const placed = get()
      .schedule.filter((b) => isQuestBlock(b, get().blockQuests, questId) && endMs(b) > after)
      .sort((a, b) => startMs(a) - startMs(b))[0];
    if (!placed || !isToday(placed, after)) return noTime();
    // Titles from before the move too: a quest pushed off the plan may be gone from the answer's quests.
    const pushed = pushedOffText(heldBefore, get().schedule, { ...questsBefore, ...get().blockQuests }, questId, startedAt);
    return { ok: true, message: pushed ? `${plannedTodayText(startMs(placed))} · ${pushed}` : plannedTodayText(startMs(placed)) };
  },

  markQuestStatus: (questId, status) =>
    set((s) => {
      const q = s.blockQuests[questId];
      return q ? { blockQuests: { ...s.blockQuests, [questId]: { ...q, status } } } : {};
    }),

  clearNotice: () => set({ notice: null }),

  whenPlanned: async () => {
    const until = Date.now() + WHEN_PLANNED_CAP_MS;
    while ((debounce !== undefined || inFlight > 0 || pendingInserts > 0) && Date.now() < until) {
      await new Promise((r) => setTimeout(r, 50));
    }
  },

  setActiveBlock: (id) => set({ activeBlockId: id }),
}));

// ─── Do it today (contract 6) ────────────────────────────────────────────────

/**
 * What doToday says when today cannot take the quest and the Plan has no
 * planner time to offer for it. With one, noTimeTodayText names it.
 */
export const NO_TIME_TODAY_TEXT = 'Today has no time left: use Work until on the Plan';

/**
 * "Today has no time left: Work until 9:15 PM on the Plan": the time the
 * Plan's own Work until button offers (the planner's work_until suggestion
 * for this quest or its steps, else for any quest, as workUntilFor picks it).
 * Without one, NO_TIME_TODAY_TEXT. Never a literal "…" (decision 7).
 */
export function noTimeTodayText(
  s: Pick<ScheduleState, 'feasibilityReport' | 'blockQuests'>,
  questId: string,
  now: number,
): string {
  const taskIds = [questId, ...Object.keys(s.blockQuests).filter((id) => rootOf(s.blockQuests, id) === questId)];
  const choice = workUntilFor({ issues: s.feasibilityReport.issues, taskIds, needMin: 0, now });
  return choice ? `Today has no time left: ${choice.label} on the Plan` : NO_TIME_TODAY_TEXT;
}
const NOT_MOVED_TEXT = "Couldn't move it. Try again.";

const startMs = (b: Pick<ScheduleBlock, 'start'>) => Date.parse(b.start);
const endMs = (b: Pick<ScheduleBlock, 'end'>) => Date.parse(b.end);

function dayBounds(now: number): [number, number] {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const start = d.getTime();
  d.setDate(d.getDate() + 1);
  return [start, d.getTime()];
}

function isToday(b: ScheduleBlock, now: number): boolean {
  const [from, to] = dayBounds(now);
  const s = startMs(b);
  return s >= from && s < to;
}

function todayBlocks(schedule: ScheduleBlock[], now: number): ScheduleBlock[] {
  return schedule.filter((b) => isToday(b, now));
}

/** A work block of the quest or of one of its steps. */
function isQuestBlock(b: ScheduleBlock, quests: Record<string, Quest | undefined>, questId: string): boolean {
  if (b.type !== 'work' || !b.taskId) return false;
  return b.taskId === questId || quests[b.taskId]?.parentQuestId === questId;
}

/** The quest's first work block that has not ended (the one on now counts: it is already today). */
function questBlockAhead(
  schedule: ScheduleBlock[],
  quests: Record<string, Quest | undefined>,
  questId: string,
  now: number,
): ScheduleBlock | null {
  let best: ScheduleBlock | null = null;
  for (const b of schedule) {
    if (!isQuestBlock(b, quests, questId) || endMs(b) <= now) continue;
    if (!best || startMs(b) < startMs(best)) best = b;
  }
  return best;
}

/** Today's last work block other than `exceptId`: where a block goes when nothing ahead today can move. */
function lastWork(today: ScheduleBlock[], exceptId: string): ScheduleBlock | null {
  let best: ScheduleBlock | null = null;
  for (const b of today) {
    if (b.type !== 'work' || b.id === exceptId) continue;
    if (!best || startMs(b) > startMs(best)) best = b;
  }
  return best;
}

/** The server says today holds no more time. */
function noTimeToday(s: Pick<ScheduleState, 'summary' | 'available'>): boolean {
  if (s.summary?.today.dayOff) return true;
  if (s.available && s.available.minutes <= 0) return true;
  return s.summary ? s.summary.today.availableMin <= 0 : false;
}

/** The top quest a block's quest belongs to (a step's quest, a sub-step's quest's quest). */
function rootOf(quests: Record<string, Quest | undefined>, id: string): string {
  let at = id;
  for (let i = 0; i < 5; i++) {
    const parent = quests[at]?.parentQuestId;
    if (!parent) break;
    at = parent;
  }
  return at;
}

/** The top quests with a work block still ahead today (the one on now counts). */
function questsAheadToday(schedule: ScheduleBlock[], quests: Record<string, Quest | undefined>, now: number): Set<string> {
  const held = new Set<string>();
  for (const b of schedule) {
    if (b.type === 'work' && b.taskId && endMs(b) > now && isToday(b, now)) held.add(rootOf(quests, b.taskId));
  }
  return held;
}

/** At most this many quests are named; the rest are counted. */
const PUSHED_NAMED = 2;

/**
 * What "Do it today" pushed off today (decision 11): "Email Dana moves to
 * Sunday", "Email Dana and Call Sam move to Sunday", "Email Dana, Call Sam
 * and 2 more move later". Null when nothing left today.
 */
export function pushedOffText(
  heldBefore: Set<string>,
  schedule: ScheduleBlock[],
  quests: Record<string, Quest | undefined>,
  movedId: string,
  now: number,
): string | null {
  const heldAfter = questsAheadToday(schedule, quests, now);
  const gone = [...heldBefore].filter((id) => id !== movedId && !heldAfter.has(id));
  if (gone.length === 0) return null;
  // The day each one now starts on, from its first block still ahead.
  const days = new Set<string>();
  for (const id of gone) {
    let first: ScheduleBlock | null = null;
    for (const b of schedule) {
      if (b.type !== 'work' || !b.taskId || endMs(b) <= now || rootOf(quests, b.taskId) !== id) continue;
      if (!first || startMs(b) < startMs(first)) first = b;
    }
    days.add(first ? new Date(startMs(first)).toLocaleDateString(undefined, { weekday: 'long' }) : '');
  }
  const titles = gone.slice(0, PUSHED_NAMED).map((id) => quests[id]?.title ?? 'a quest');
  const more = gone.length - titles.length;
  const names =
    more > 0
      ? `${titles.join(', ')} and ${more} more`
      : titles.length === 2
        ? `${titles[0]} and ${titles[1]}`
        : titles[0];
  const day = days.size === 1 ? [...days][0] : '';
  const verb = gone.length === 1 ? 'moves' : 'move';
  return day ? `${names} ${verb} to ${day}` : `${names} ${verb} later`;
}

export function plannedTodayText(at: number): string {
  return `Planned today ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

/** This tab holds a plan (one that never read the plan has none to re-make). */
function hasPlan(): boolean {
  const s = useScheduleStore.getState();
  return s.schedule.length > 0 || s.generatedAt !== null;
}

async function replanForInputs(): Promise<void> {
  debounce = undefined;
  // A plan made since the change already knows about it (the energy check sets
  // the time available, which re-plans; adding a quest inserts it).
  if (lastPlanRequestAt >= lastInputAt) return;
  // One request at a time: try again once the one under way has answered.
  if (inFlight > 0) {
    debounce = setTimeout(() => void replanForInputs(), PLAN_DEBOUNCE_MS);
    return;
  }
  // No plan in this tab: read it. The server re-plans a plan older than the
  // change (S3.3), so the read brings the new plan without a second request.
  if (!hasPlan()) {
    await useScheduleStore.getState().fetch();
    return;
  }
  await useScheduleStore.getState().replan({ say: true });
}

/** Reopened quests still waiting to be inserted. */
let pendingInserts = 0;

/**
 * Undo (contract 3): put the reopened quest back by insert, so the planner
 * places it first among the same or later deadlines. The insert plans the
 * whole day with every input, so it stands in for a re-plan that was waiting;
 * it waits for a request already under way, so that answer cannot land on top
 * of it.
 */
async function insertReopened(questId: string): Promise<void> {
  pendingInserts += 1;
  try {
    const until = Date.now() + WHEN_PLANNED_CAP_MS;
    while (inFlight > 0 && Date.now() < until) await new Promise((r) => setTimeout(r, 50));
    await useScheduleStore.getState().insertQuest(questId);
  } finally {
    pendingInserts -= 1;
  }
}

onPlanInputsChanged((reason, questId) => {
  lastInputAt = Date.now();
  if (debounce) clearTimeout(debounce);
  debounce = undefined;
  if (reason === 'quest-reopened' && questId && hasPlan()) {
    void insertReopened(questId);
    return;
  }
  debounce = setTimeout(() => void replanForInputs(), PLAN_DEBOUNCE_MS);
});
