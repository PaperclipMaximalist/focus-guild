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

// The timer, as the plan store reads it (the real one loads the iPhone plugins).
const timer = vi.hoisted(() => ({ active: null as { questId: string } | null }));
vi.mock('./useTimerStore', () => ({ useTimerStore: { getState: () => timer } }));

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
  setTimingSource: vi.fn(),
  errorText: (e: unknown) => (e instanceof Error && e.message.startsWith('PLAIN:') ? e.message.slice(6) : 'Something went wrong. Try again.'),
}));

import { api, setTimingSource, type ScheduleResponse } from '../lib/api';
import { planInputsChanged } from '../lib/planEvents';
import { NO_TIME_TODAY_TEXT, PLAN_DEBOUNCE_MS, noTimeTodayText, plannedTodayText, useScheduleStore } from './useScheduleStore';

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

// Read before any test clears the mocks: the store registers it on import.
const timingSource = vi.mocked(setTimingSource).mock.calls[0]?.[0];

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

  it('passes Re-fit through (contract 1)', async () => {
    replan.mockResolvedValue(plan(1));
    await useScheduleStore.getState().replan({ refit: true });
    expect(replan).toHaveBeenLastCalledWith({ refit: true });
    await useScheduleStore.getState().replan({ refit: true, fillToday: true, say: true });
    expect(replan).toHaveBeenLastCalledWith({ fillToday: true, refit: true });
  });
});

describe('Undo re-plans by insert (contract 3)', () => {
  const insert = vi.mocked(api.schedule.insert);

  it('inserts the reopened quest at once, in place of a re-plan that was waiting', async () => {
    useScheduleStore.setState({ ...plan(2), loaded: true } as never);
    replan.mockResolvedValue(plan(2));
    insert.mockResolvedValue(plan(3));
    planInputsChanged('steps');
    planInputsChanged('quest-reopened', 'q9');
    await vi.advanceTimersByTimeAsync(0);
    expect(insert).toHaveBeenCalledWith('q9');
    await vi.advanceTimersByTimeAsync(PLAN_DEBOUNCE_MS * 3);
    expect(replan).not.toHaveBeenCalled();
    expect(insert).toHaveBeenCalledTimes(1);
    expect(useScheduleStore.getState().schedule).toHaveLength(3);
  });

  it('waits for a request under way, so its answer cannot land on top of the insert', async () => {
    useScheduleStore.setState({ ...plan(2), loaded: true } as never);
    let answer: (r: ScheduleResponse) => void = () => undefined;
    replan.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    insert.mockResolvedValue(plan(3));
    void useScheduleStore.getState().replan();
    planInputsChanged('quest-reopened', 'q9');
    let done = false;
    void useScheduleStore.getState().whenPlanned().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(200);
    expect(insert).not.toHaveBeenCalled();
    expect(done).toBe(false);
    answer(plan(1));
    await vi.advanceTimersByTimeAsync(200);
    expect(insert).toHaveBeenCalledWith('q9');
    expect(useScheduleStore.getState().schedule).toHaveLength(3);
    expect(done).toBe(true);
  });

  it('a change after the insert still re-plans once', async () => {
    useScheduleStore.setState({ ...plan(2), loaded: true } as never);
    insert.mockResolvedValue(plan(3));
    replan.mockResolvedValue(plan(4));
    planInputsChanged('quest-reopened', 'q9');
    await vi.advanceTimersByTimeAsync(10);
    planInputsChanged('quest-edited');
    await vi.advanceTimersByTimeAsync(PLAN_DEBOUNCE_MS + 100);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(replan).toHaveBeenCalledTimes(1);
  });

  it('a reopened quest without an id, or with no plan in this tab, goes the usual way', async () => {
    useScheduleStore.setState({ ...plan(2), loaded: true } as never);
    replan.mockResolvedValue(plan(2));
    planInputsChanged('quest-reopened');
    await vi.advanceTimersByTimeAsync(PLAN_DEBOUNCE_MS + 100);
    expect(replan).toHaveBeenCalledTimes(1);
    expect(insert).not.toHaveBeenCalled();
    reset();
    get.mockResolvedValueOnce(plan(1));
    planInputsChanged('quest-reopened', 'q9');
    await vi.advanceTimersByTimeAsync(PLAN_DEBOUNCE_MS + 100);
    expect(get).toHaveBeenCalledTimes(1);
    expect(insert).not.toHaveBeenCalled();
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

describe('the timing hint (contract 4)', () => {
  it('registers the running timer’s quest as the timing source', () => {
    const source = timingSource;
    expect(source).toBeTypeOf('function');
    timer.active = null;
    expect(source!()).toBeNull();
    timer.active = { questId: 'q7' };
    expect(source!()).toBe('q7');
    timer.active = null;
  });
});

describe('doToday (contract 6)', () => {
  const MIN = 60_000;
  /** A work block `fromNow` minutes ahead, `len` long. */
  const block = (id: string, taskId: string, fromNow: number, len = 30, extra: Record<string, unknown> = {}) => ({
    id,
    taskId,
    start: new Date(Date.now() + fromNow * MIN).toISOString(),
    end: new Date(Date.now() + (fromNow + len) * MIN).toISOString(),
    durationMin: len,
    type: 'work' as const,
    locked: false,
    note: null,
    ...extra,
  });
  const edit = vi.mocked(api.schedule.edit);
  const insert = vi.mocked(api.schedule.insert);
  const summary = (availableMin: number) => ({
    today: { dayOff: false, availableMin, plannedMin: 0, openMin: availableMin, usedShare: 0, waitingMin: 0, canFill: false },
  });

  beforeEach(() => {
    // Late morning, so "today" has room on both sides whatever the machine's zone.
    const d = new Date(clock);
    d.setHours(10, 0, 0, 0);
    if (d.getTime() < clock) d.setDate(d.getDate() + 1);
    clock = d.getTime();
    vi.setSystemTime(clock);
  });

  it('moves the quest’s first block ahead in front of the first movable block today, and names the new time', async () => {
    const tomorrow = 24 * 60;
    const today = [block('a', 'qa', 30), block('pin', 'qp', 10, 15, { locked: true }), block('b', 'qb', 90)];
    useScheduleStore.setState({ schedule: [...today, block('x', 'qx', tomorrow)], summary: summary(300), available: null } as never);
    const moved = [block('x', 'qx', 30), block('a', 'qa', 65), block('pin', 'qp', 10, 15, { locked: true }), block('b', 'qb', 125)];
    edit.mockResolvedValueOnce({ ...plan(0), schedule: moved });
    const r = await useScheduleStore.getState().doToday('qx');
    expect(edit).toHaveBeenCalledWith({ kind: 'reorder_block', blockId: 'x', beforeId: 'a' });
    expect(r).toEqual({ ok: true, message: plannedTodayText(Date.now() + 30 * MIN) });
    expect(r.message).toMatch(/^Planned today \d{1,2}:\d{2}/);
  });

  it('goes after today’s last block when nothing ahead today can move', async () => {
    const today = [block('done', 'qd', -120), block('pin', 'qp', 20, 30, { locked: true })];
    useScheduleStore.setState({ schedule: [...today, block('x', 'qx', 24 * 60)], summary: summary(120) } as never);
    edit.mockResolvedValueOnce({ ...plan(0), schedule: [...today, block('x', 'qx', 60)] });
    const r = await useScheduleStore.getState().doToday('qx');
    expect(edit).toHaveBeenCalledWith({ kind: 'reorder_block', blockId: 'x', afterId: 'pin' });
    expect(r.ok).toBe(true);
  });

  it('says so, and sends nothing, when today has no time left', async () => {
    useScheduleStore.setState({ schedule: [block('a', 'qa', 30), block('x', 'qx', 24 * 60)], summary: summary(0) } as never);
    expect(await useScheduleStore.getState().doToday('qx')).toEqual({ ok: false, message: NO_TIME_TODAY_TEXT });
    expect(edit).not.toHaveBeenCalled();
    expect(NO_TIME_TODAY_TEXT).toBe('Today has no time left: use Work until on the Plan');
    expect(NO_TIME_TODAY_TEXT).not.toContain('…');
  });

  it('names the time the Plan’s Work until offers for the quest (decision 7)', async () => {
    const until = new Date(Date.now() + 150 * MIN);
    until.setSeconds(0, 0);
    const issue = (taskId: string, at: Date) => ({ taskId, kind: 'deadline', shortfallMin: 30, suggestions: [`work_until:${at.toISOString()}`] });
    useScheduleStore.setState({
      schedule: [block('a', 'qa', 30), block('x', 'step1', 24 * 60)],
      blockQuests: { step1: { id: 'step1', parentQuestId: 'qx', title: 's', status: 'ACTIVE' } as never },
      feasibilityReport: { ok: false, issues: [issue('other', new Date(until.getTime() + 60 * MIN)), issue('step1', until)] },
      summary: summary(0),
    } as never);
    const clock = until.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const r = await useScheduleStore.getState().doToday('qx');
    expect(r).toEqual({ ok: false, message: `Today has no time left: Work until ${clock} on the Plan` });
    expect(r.message).not.toContain('…');
    // No offer for any quest: the plain words.
    expect(noTimeTodayText({ feasibilityReport: { ok: true, issues: [] }, blockQuests: {} }, 'qx', Date.now())).toBe(NO_TIME_TODAY_TEXT);
  });

  it('says what the move pushed off today (decision 11)', async () => {
    const tomorrow = 24 * 60;
    const names = { qa: 'Email Dana', qb: 'Call Sam', qc: 'Read ch. 4', qx: 'Essay' };
    const blockQuests = Object.fromEntries(Object.entries(names).map(([id, title]) => [id, { id, title, status: 'ACTIVE' }]));
    useScheduleStore.setState({
      schedule: [block('a', 'qa', 30), block('x', 'qx', tomorrow)],
      blockQuests,
      summary: summary(60),
    } as never);
    edit.mockResolvedValueOnce({ ...plan(0), schedule: [block('x', 'qx', 30), block('a', 'qa', tomorrow + 60)], quests: Object.values(blockQuests) as never });
    const weekday = new Date(Date.now() + (tomorrow + 60) * MIN).toLocaleDateString(undefined, { weekday: 'long' });
    let r = await useScheduleStore.getState().doToday('qx');
    expect(r).toEqual({ ok: true, message: `${plannedTodayText(Date.now() + 30 * MIN)} · Email Dana moves to ${weekday}` });

    // Three pushed off: two named, the rest counted; one has no block left at all.
    useScheduleStore.setState({
      schedule: [block('a', 'qa', 30), block('b', 'qb', 70), block('c', 'qc', 110), block('x', 'qx', tomorrow)],
      blockQuests,
    } as never);
    edit.mockResolvedValueOnce({
      ...plan(0),
      schedule: [block('x', 'qx', 30, 150), block('a', 'qa', tomorrow), block('b', 'qb', tomorrow + 40)],
      // The answer's quests may leave out what was pushed off: the names come from before the move.
      quests: [],
    });
    r = await useScheduleStore.getState().doToday('qx');
    expect(r.message).toBe(`${plannedTodayText(Date.now() + 30 * MIN)} · Email Dana, Call Sam and 1 more move later`);
  });

  it('names nothing when the move pushed nothing off today', async () => {
    useScheduleStore.setState({ schedule: [block('a', 'qa', 30), block('x', 'qx', 24 * 60)], summary: summary(200) } as never);
    edit.mockResolvedValueOnce({ ...plan(0), schedule: [block('x', 'qx', 30), block('a', 'qa', 70)] });
    expect(await useScheduleStore.getState().doToday('qx')).toEqual({ ok: true, message: plannedTodayText(Date.now() + 30 * MIN) });
  });

  it('is not ok when the planner still put the block on another day', async () => {
    useScheduleStore.setState({ schedule: [block('a', 'qa', 30), block('x', 'qx', 24 * 60)], summary: summary(60) } as never);
    edit.mockResolvedValueOnce({ ...plan(0), schedule: [block('a', 'qa', 30), block('x', 'qx', 24 * 60)] });
    expect(await useScheduleStore.getState().doToday('qx')).toEqual({ ok: false, message: NO_TIME_TODAY_TEXT });
  });

  it('leaves a quest that is already first today where it is', async () => {
    useScheduleStore.setState({ schedule: [block('x', 'qx', 15), block('a', 'qa', 60)], summary: summary(200) } as never);
    const r = await useScheduleStore.getState().doToday('qx');
    expect(edit).not.toHaveBeenCalled();
    expect(r).toEqual({ ok: true, message: plannedTodayText(Date.now() + 15 * MIN) });
  });

  it('finds a step’s block for its quest', async () => {
    useScheduleStore.setState({
      schedule: [block('a', 'qa', 30), block('s', 'step1', 24 * 60)],
      blockQuests: { step1: { id: 'step1', parentQuestId: 'qx', title: 's', status: 'ACTIVE' } as never },
      summary: summary(200),
    } as never);
    edit.mockResolvedValueOnce({
      ...plan(0),
      schedule: [block('s', 'step1', 30), block('a', 'qa', 70)],
      quests: [{ id: 'step1', parentQuestId: 'qx', title: 's', status: 'ACTIVE' } as never],
    });
    const r = await useScheduleStore.getState().doToday('qx');
    expect(edit).toHaveBeenCalledWith({ kind: 'reorder_block', blockId: 's', beforeId: 'a' });
    expect(r.ok).toBe(true);
  });

  it('places a quest with no block first, then moves it', async () => {
    useScheduleStore.setState({ schedule: [block('a', 'qa', 30)], summary: summary(200) } as never);
    insert.mockResolvedValueOnce({ ...plan(0), schedule: [block('a', 'qa', 30), block('x', 'qx', 24 * 60)], summary: summary(200) });
    edit.mockResolvedValueOnce({ ...plan(0), schedule: [block('x', 'qx', 30), block('a', 'qa', 70)] });
    const r = await useScheduleStore.getState().doToday('qx');
    expect(insert).toHaveBeenCalledWith('qx');
    expect(r.ok).toBe(true);
  });

  it('a refused move reads as the store’s plain error', async () => {
    useScheduleStore.setState({ schedule: [block('a', 'qa', 30), block('x', 'qx', 24 * 60)], summary: summary(200) } as never);
    edit.mockRejectedValueOnce(new Error('PLAIN:Can’t move it past Lecture.'));
    expect(await useScheduleStore.getState().doToday('qx')).toEqual({ ok: false, message: 'Can’t move it past Lecture.' });
  });
});
