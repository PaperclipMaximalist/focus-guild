import { afterEach, describe, expect, it, vi } from 'vitest';
import { lateCount, refreshLateCount, resetLateCountForTests, subscribeLateCount } from './lateCount';

afterEach(() => resetLateCountForTests());

describe('lateCount', () => {
  it('holds the number of late quests and tells listeners when it changes', async () => {
    const heard = vi.fn();
    subscribeLateCount(heard);
    await refreshLateCount(async () => [1, 2, 3]);
    expect(lateCount()).toBe(3);
    expect(heard).toHaveBeenCalledTimes(1);
    await refreshLateCount(async () => [1, 2, 3]);
    expect(heard).toHaveBeenCalledTimes(1); // same number: no news
  });

  it('keeps the last number when a read fails', async () => {
    await refreshLateCount(async () => [1, 2]);
    await refreshLateCount(async () => {
      throw new Error('offline');
    });
    expect(lateCount()).toBe(2);
  });

  it('overlapping reads share one request, then read once more so the number is current', async () => {
    let calls = 0;
    let release!: () => void;
    const first = new Promise<void>((r) => (release = r));
    const read = async () => {
      calls += 1;
      if (calls === 1) {
        await first;
        return [1];
      }
      return [1, 2, 3, 4];
    };
    const a = refreshLateCount(read);
    const b = refreshLateCount(read);
    const c = refreshLateCount(read);
    expect(calls).toBe(1);
    release();
    await Promise.all([a, b, c]);
    await vi.waitFor(() => expect(lateCount()).toBe(4));
    expect(calls).toBe(2);
  });
});
