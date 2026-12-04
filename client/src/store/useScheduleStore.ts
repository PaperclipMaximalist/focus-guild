import { create } from 'zustand';
import {
  api,
  errorText,
  type ScheduleBlock,
  type ScheduleResponse,
  type ScheduleEdit,
  type FeasibilityIssue,
  type PlanInsights,
  type Quest,
  type AvailableTime,
  type PlanRests,
} from '../lib/api';
import { onPlanInputsChanged } from '../lib/planEvents';
import { nextStop, replanNotice } from './routePlan';

/** Wait this long after the last change before re-planning: a burst of changes makes one re-plan. */
export const PLAN_DEBOUNCE_MS = 1000;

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
  /** Keep what is pinned or done, refit the rest. `say` leaves a notice of what moved. */
  replan: (opts?: { say?: boolean }) => Promise<boolean>;
  /** Set the time available today (minutes from now; null for the working hours) and re-plan. */
  setAvailable: (minutes: number | null) => Promise<boolean>;
  /** Change the gap between quests or the long break, and re-plan. */
  setRests: (rests: Partial<PlanRests>) => Promise<boolean>;
  insertQuest: (questId: string) => Promise<boolean>;
  applyEdit: (edit: ScheduleEdit) => Promise<boolean>;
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
    const r = await planRequest(set, () => api.schedule.replan());
    if (!r) return false;
    if (opts?.say) {
      const s = get();
      set({ notice: { text: replanNotice(before, nextStop(s.schedule, Date.now()), s.blockQuests), at: Date.now() } });
    }
    return true;
  },

  insertQuest: async (questId) => !!(await planRequest(set, () => api.schedule.insert(questId))),

  applyEdit: async (edit) => !!(await planRequest(set, () => api.schedule.edit(edit))),

  markQuestStatus: (questId, status) =>
    set((s) => {
      const q = s.blockQuests[questId];
      return q ? { blockQuests: { ...s.blockQuests, [questId]: { ...q, status } } } : {};
    }),

  clearNotice: () => set({ notice: null }),

  setActiveBlock: (id) => set({ activeBlockId: id }),
}));

/** There is a plan to keep up to date (a member who never opened the Plan has none to re-make). */
function hasPlan(): boolean {
  const s = useScheduleStore.getState();
  return s.schedule.length > 0 || s.generatedAt !== null;
}

async function replanForInputs(): Promise<void> {
  debounce = undefined;
  if (!hasPlan()) return;
  // A plan made since the change already knows about it (the energy check sets
  // the time available, which re-plans; adding a quest inserts it).
  if (lastPlanRequestAt >= lastInputAt) return;
  // One request at a time: try again once the one under way has answered.
  if (inFlight > 0) {
    debounce = setTimeout(() => void replanForInputs(), PLAN_DEBOUNCE_MS);
    return;
  }
  await useScheduleStore.getState().replan({ say: true });
}

onPlanInputsChanged(() => {
  lastInputAt = Date.now();
  if (debounce) clearTimeout(debounce);
  debounce = setTimeout(() => void replanForInputs(), PLAN_DEBOUNCE_MS);
});
