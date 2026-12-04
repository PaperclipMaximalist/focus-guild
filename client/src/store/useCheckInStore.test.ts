/** Saving the energy check tells the plan its inputs changed (SV7, WD3). */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  (globalThis as { window?: unknown }).window = new EventTarget();
});

vi.mock('../lib/api', () => ({
  api: { checkin: { submit: vi.fn(), today: vi.fn() } },
  errorText: () => 'Can’t reach the Guild right now. Check your connection, then try again.',
}));
vi.mock('./useMascotStore', () => ({ duckReact: vi.fn() }));

import { api } from '../lib/api';
import { onPlanInputsChanged, type PlanInputReason } from '../lib/planEvents';
import { useCheckInStore } from './useCheckInStore';

const submit = vi.mocked(api.checkin.submit);

beforeEach(() => {
  vi.clearAllMocks();
  useCheckInStore.setState({ today: null, error: null, loading: false });
});

describe('useCheckInStore.submit', () => {
  it('saves, keeps the answer, and says the plan’s inputs changed', async () => {
    const heard: PlanInputReason[] = [];
    const stop = onPlanInputsChanged((r) => heard.push(r));
    submit.mockResolvedValueOnce({ id: 'c', date: '2026-12-03', energyLevel: 4, availableMinutes: 360 });
    const saved = await useCheckInStore.getState().submit({ energyLevel: 4, availableMinutes: 360 });
    stop();
    expect(saved.availableMinutes).toBe(360);
    expect(useCheckInStore.getState().today?.energyLevel).toBe(4);
    expect(heard).toEqual(['check-in']);
  });

  it('a failed save rejects and says nothing to the plan', async () => {
    const heard: PlanInputReason[] = [];
    const stop = onPlanInputsChanged((r) => heard.push(r));
    submit.mockRejectedValueOnce(new Error('offline'));
    await expect(useCheckInStore.getState().submit({ energyLevel: 2, availableMinutes: 60 })).rejects.toThrow();
    stop();
    expect(heard).toEqual([]);
  });

  it('a failed load is plain words', async () => {
    vi.mocked(api.checkin.today).mockRejectedValueOnce(new Error('x'));
    await useCheckInStore.getState().load();
    expect(useCheckInStore.getState().error).toBe('Can’t reach the Guild right now. Check your connection, then try again.');
  });
});
