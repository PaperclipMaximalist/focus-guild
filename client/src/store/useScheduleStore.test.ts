/**
 * The plan store: a failed read never builds a plan over the stored one
 * (PR2), and a change to an input of the plan re-plans once, a second later,
 * only when there is a plan (SD5, SV9, WD2).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

// The store listens on window at import; tests run in node.
vi.hoisted(() => {
  (globalThis as { window?: unknown }).window = new EventTarget();
});

vi.mock('../lib/api', () => ({
  api: {
    schedule: {
      get: vi.fn(),
      generate: vi.fn(),
      replan: vi.fn(),
      setAvailable: vi.fn(),
      setRests: vi.fn(),
      insert: vi.fn(),
      edit: vi.fn(),
    },
  },
  errorText: (e: unknown) => (e instanceof Error && e.message.startsWith('PLAIN:') ? e.message.slice(6) : 'Something went wrong. Try again.'),
}));

import { api, type ScheduleResponse } from '../lib/api';
import { planInputsChanged } from '../lib/planEvents';
import { PLAN_DEBOUNCE_MS, useScheduleStore } from './useScheduleStore';

const plan = (blocks: number, generatedAt = new Date().toISOString()): ScheduleResponse => ({
  schedule: Array.from({ length: blocks }, (_, i) => ({
    id: `b${i}`,
    taskId: `q${i}`,
    start: new Date(Date.now() + (i + 1) * 3_600_000).toISOString(),
    end: new Date(Date.now() + (i + 1.5) * 3_600_000).toISOString(),
    durationMin: 30,
    type: 'work' as const,
    locked: false,
    note: null,
  })),
  quests: Array.from({ length: blocks }, (_, i) => ({ id: `q${i}`, title: `Quest ${i}`, status: 'ACTIVE' }) as never),
  feasibilityReport: { ok: true, issues: [] },
  available: { minutes: 240, until: new Date(Date.now() + 240 * 60_000).toISOString(), set: true },
  generatedAt,
});

const get = vi.mocked(api.schedule.get);
const replan = vi.mocked(api.schedule.replan);
const generate = vi.mocked(api.schedule.generate);
const setAvailable = vi.mocked(api.schedule.setAvailable);

const reset = () =>
  useScheduleStore.setState({ schedule: [], blockQuests: {}, generatedAt: null, loaded: false, loading: false, error: null, notice: null, summary: null, days: [] });

// The store keeps when it last asked for a plan across tests: keep the clock moving forward.
let clock = Date.now();

beforeEach(() => {
  vi.useFakeTimers();
  clock += 3_600_000;
  vi.setSystemTime(clock);
  vi.clearAllMocks();
  reset();
});

describe('fetch (PR2)', () => {
  it('answers false on a failed read, keeps the plan on screen, and shows plain words', async () => {
    useScheduleStore.setState({ ...plan(2), loaded: true } as never);
    get.mockRejectedValueOnce(new Error('PLAIN:The Guild’s server is having trouble. Try again in a moment.'));
    const ok = await useScheduleStore.getState().fetch();
    expect(ok).toBe(false);
    expect(useScheduleStore.getState().schedule).toHaveLength(2);
    expect(useScheduleStore.getState().error).toBe('The Guild’s server is having trouble. Try again in a moment.');
    expect(generate).not.toHaveBeenCalled();
  });

  it('answers true on a good read and marks the plan loaded', async () => {
    get.mockResolvedValueOnce(plan(0, null as never));
    expect(useScheduleStore.getState().loaded).toBe(false);
    expect(await useScheduleStore.getState().fetch()).toBe(true);
    expect(useScheduleStore.getState().loaded).toBe(true);
  });
});

describe('re-plan on plan-input changes', () => {
  it('re-plans once, about a second after a burst of changes, and says so', async () => {
    useScheduleStore.setState({ ...plan(2), loaded: true } as never);
    replan.mockResolvedValue(plan(1));
    planInputsChanged('quest-added');
    planInputsChanged('steps');
    planInputsChanged('settings');
    await vi.advanceTimersByTimeAsync(PLAN_DEBOUNCE_MS - 100);
    expect(replan).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(replan).toHaveBeenCalledTimes(1);
    expect(useScheduleStore.getState().notice?.text).toMatch(/^Plan updated/);
  });

  it('with no plan in this tab, reads the plan instead of re-planning (the server re-plans a stale one, S3.3)', async () => {
    get.mockResolvedValueOnce(plan(1));
    planInputsChanged('quest-added');
    await vi.advanceTimersByTimeAsync(PLAN_DEBOUNCE_MS * 2);
    expect(replan).not.toHaveBeenCalled();
    expect(get).toHaveBeenCalledTimes(1);
    expect(useScheduleStore.getState().schedule).toHaveLength(1);
  });

  it('does not re-plan again when a plan was made after the change (the energy check sets the time)', async () => {
    useScheduleStore.setState({ ...plan(2), loaded: true } as never);
    setAvailable.mockResolvedValue(plan(2));
    planInputsChanged('check-in');
    await useScheduleStore.getState().setAvailable(240);
    await vi.advanceTimersByTimeAsync(PLAN_DEBOUNCE_MS * 2);
    expect(setAvailable).toHaveBeenCalledTimes(1);
    expect(replan).not.toHaveBeenCalled();
    expect(useScheduleStore.getState().available?.minutes).toBe(240);
  });

  it('a failed re-plan is shown as plain words, and answers false', async () => {
    useScheduleStore.setState({ ...plan(2), loaded: true } as never);
    replan.mockRejectedValueOnce(new Error('VALIDATION_ERROR: {"raw":"json"}'));
    expect(await useScheduleStore.getState().replan()).toBe(false);
    expect(useScheduleStore.getState().error).toBe('Something went wrong. Try again.');
    expect(useScheduleStore.getState().schedule).toHaveLength(2);
  });
});

describe('summary and days (contract 2)', () => {
  it('keeps the server’s summary and days from a response, and keeps them when an answer has none', async () => {
    expect(useScheduleStore.getState().summary).toBeNull();
    const today = { dayOff: false, availableMin: 540, plannedMin: 300, openMin: 240, usedShare: 0.56, waitingMin: 60, canFill: true, loggedMin: 25 };
    get.mockResolvedValueOnce({ ...plan(1), summary: { today }, days: [{ date: '2026-12-06', dayOff: true }] });
    await useScheduleStore.getState().fetch();
    expect(useScheduleStore.getState().summary?.today).toEqual(today);
    expect(useScheduleStore.getState().days).toEqual([{ date: '2026-12-06', dayOff: true }]);
    vi.mocked(api.schedule.edit).mockResolvedValueOnce(plan(1));
    await useScheduleStore.getState().applyEdit({ type: 'pin' } as never);
    expect(useScheduleStore.getState().summary?.today.openMin).toBe(240);
    expect(useScheduleStore.getState().days).toHaveLength(1);
  });
});

describe('replan(fillToday)', () => {
  it('asks the server to fill today only when told to', async () => {
    replan.mockResolvedValue(plan(1));
    await useScheduleStore.getState().replan();
    expect(replan).toHaveBeenLastCalledWith({});
    await useScheduleStore.getState().replan({ fillToday: true });
    expect(replan).toHaveBeenLastCalledWith({ fillToday: true });
  });
});

describe('whenPlanned (contract 4)', () => {
  it('resolves at once when nothing waits', async () => {
    let done = false;
    void useScheduleStore.getState().whenPlanned().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toBe(true);
  });

  it('waits for the debounced re-plan and its answer', async () => {
    useScheduleStore.setState({ ...plan(2), loaded: true } as never);
    let answer: (r: ScheduleResponse) => void = () => undefined;
    replan.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    planInputsChanged('quest-added');
    let done = false;
    void useScheduleStore.getState().whenPlanned().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(PLAN_DEBOUNCE_MS + 200);
    expect(replan).toHaveBeenCalledTimes(1);
    expect(done).toBe(false);
    answer(plan(3));
    await vi.advanceTimersByTimeAsync(100);
    expect(done).toBe(true);
    expect(useScheduleStore.getState().schedule).toHaveLength(3);
  });

  it('gives up after about five seconds', async () => {
    useScheduleStore.setState({ ...plan(2), loaded: true } as never);
    let answer: (r: ScheduleResponse) => void = () => undefined;
    replan.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    planInputsChanged('quest-added');
    let done = false;
    void useScheduleStore.getState().whenPlanned().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(4000);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1200);
    expect(done).toBe(true);
    answer(plan(1));
    await vi.advanceTimersByTimeAsync(100);
  });
});

describe('markQuestStatus', () => {
  it('marks a quest finished in the plan’s own copy', () => {
    useScheduleStore.setState({ blockQuests: { q1: { id: 'q1', title: 'x', status: 'ACTIVE' } as never } });
    useScheduleStore.getState().markQuestStatus('q1', 'COMPLETE');
    expect(useScheduleStore.getState().blockQuests.q1?.status).toBe('COMPLETE');
    useScheduleStore.getState().markQuestStatus('missing', 'COMPLETE');
    expect(useScheduleStore.getState().blockQuests.missing).toBeUndefined();
  });
});
