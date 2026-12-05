import { create } from 'zustand';
import {
  api,
  errorText,
  setTimingSource,
  type ScheduleBlock,
  type ScheduleResponse,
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
  /** Keep what is pinned or done, refit the rest. `say` leaves a notice of what moved; `fillToday` fills today's free time too. */
  replan: (opts?: { say?: boolean; fillToday?: boolean }) => Promise<boolean>;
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
   * "Do it today" (contract 6): move the quest's first block still ahead to the
   * front of what is left today. `message` is for a toast: "Planned today
   * 2:15 PM", or why it could not be done.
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
    const r = await planRequest(set, () => api.schedule.replan(opts?.fillToday ? { fillToday: true } : {}));
    if (!r) return false;
    if (opts?.say) {
      const s = get();
      set({ notice: { text: replanNotice(before, nextStop(s.schedule, Date.now()), s.blockQuests), at: Date.now() } });
    }
    return true;
  },

  insertQuest: async (questId) => !!(await planRequest(set, () => api.schedule.insert(questId))),

  applyEdit: async (edit) => !!(await planRequest(set, () => api.schedule.edit(edit))),

  doToday: async (questId) => {
    let target = questBlockAhead(get().schedule, get().blockQuests, questId, Date.now());
    // Nothing planned for it yet: place it first, then move what was placed.
    if (!target) {
      if (!(await get().insertQuest(questId))) return { ok: false, message: get().error ?? NOT_MOVED_TEXT };
      target = questBlockAhead(get().schedule, get().blockQuests, questId, Date.now());
    }
    if (!target) return { ok: false, message: NO_TIME_TODAY_TEXT };
    const now = Date.now();
    const today = todayBlocks(get().schedule, now);
    const first = firstMovableAhead(today, now);
    // Already today, at the front (or on now): nothing to move.
    if (isToday(target, now) && (!first || first.id === target.id || startMs(target) <= startMs(first))) {
      return { ok: true, message: plannedTodayText(startMs(target)) };
    }
    if (noTimeToday(get())) return { ok: false, message: NO_TIME_TODAY_TEXT };
    let edit: ScheduleEdit;
    if (first) {
      edit = { kind: 'reorder_block', blockId: target.id, beforeId: first.id };
    } else {
      const last = lastWork(today, target.id);
      if (!last) return { ok: false, message: NO_TIME_TODAY_TEXT };
      edit = { kind: 'reorder_block', blockId: target.id, afterId: last.id };
    }
    if (!(await get().applyEdit(edit))) return { ok: false, message: get().error ?? NOT_MOVED_TEXT };
    const after = Date.now();
    const placed = get()
      .schedule.filter((b) => isQuestBlock(b, get().blockQuests, questId) && endMs(b) > after)
      .sort((a, b) => startMs(a) - startMs(b))[0];
    if (!placed || !isToday(placed, after)) return { ok: false, message: NO_TIME_TODAY_TEXT };
    return { ok: true, message: plannedTodayText(startMs(placed)) };
  },

  markQuestStatus: (questId, status) =>
    set((s) => {
      const q = s.blockQuests[questId];
      return q ? { blockQuests: { ...s.blockQuests, [questId]: { ...q, status } } } : {};
    }),

  clearNotice: () => set({ notice: null }),

  whenPlanned: async () => {
    const until = Date.now() + WHEN_PLANNED_CAP_MS;
    while ((debounce !== undefined || inFlight > 0) && Date.now() < until) {
      await new Promise((r) => setTimeout(r, 50));
    }
  },

  setActiveBlock: (id) => set({ activeBlockId: id }),
}));

// ─── Do it today (contract 6) ────────────────────────────────────────────────

/** What doToday says when today cannot take the quest. "Work until …" is the Plan's own button. */
export const NO_TIME_TODAY_TEXT = 'Today has no time left: Work until … on the Plan';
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

onPlanInputsChanged(() => {
  lastInputAt = Date.now();
  if (debounce) clearTimeout(debounce);
  debounce = setTimeout(() => void replanForInputs(), PLAN_DEBOUNCE_MS);
});
