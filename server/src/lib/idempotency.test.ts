import { describe, expect, it } from 'vitest';
import { IDEMPOTENCY_WINDOW_MS, IdempotencyKeySchema, firstWithKey, keyData, locksHeld, withKeyLock } from './idempotency.js';

const NOW = new Date('2026-12-03T12:00:00.000Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const row = (id: string, data: unknown, at = NOW) => ({ id, at, data });

describe('the key a client sends', () => {
  it('is optional, any short id', () => {
    expect(IdempotencyKeySchema.safeParse(undefined).success).toBe(true);
    expect(IdempotencyKeySchema.parse(' 3f2a-uuid ')).toBe('3f2a-uuid');
    expect(IdempotencyKeySchema.safeParse('').success).toBe(false);
    expect(IdempotencyKeySchema.safeParse('x'.repeat(101)).success).toBe(false);
    expect(IdempotencyKeySchema.safeParse(42).success).toBe(false);
  });

  it('is kept with the moment it was written, and nothing is kept without one', () => {
    expect(keyData('k1', NOW)).toEqual({ idempotencyKey: 'k1', loggedAt: NOW.toISOString() });
    expect(keyData(undefined, NOW)).toEqual({});
  });
});

describe('firstWithKey', () => {
  it('finds the row an earlier send of the key wrote', () => {
    const rows = [row('a', { minutes: 25 }), row('b', { minutes: 25, ...keyData('k1', ago(60_000)) })];
    expect(firstWithKey(rows, 'k1', NOW)?.id).toBe('b');
  });

  it('another key, or none, is not a match', () => {
    const rows = [row('a', { minutes: 25, ...keyData('k2', ago(1000)) }), row('b', null), row('c', { minutes: 5 })];
    expect(firstWithKey(rows, 'k1', NOW)).toBeNull();
  });

  it('a key older than a day is forgotten (the same key logs again)', () => {
    const rows = [row('a', { ...keyData('k1', ago(IDEMPOTENCY_WINDOW_MS + 1)) })];
    expect(firstWithKey(rows, 'k1', NOW)).toBeNull();
    const fresh = [row('a', { ...keyData('k1', ago(IDEMPOTENCY_WINDOW_MS - 1)) })];
    expect(firstWithKey(fresh, 'k1', NOW)?.id).toBe('a');
  });

  it('a backdated entry counts from when it was written, not the day it is for', () => {
    // An hour-log entry for last Monday sits at that day's noon, but was written a minute ago.
    const rows = [row('a', { ...keyData('k1', ago(60_000)) }, ago(5 * IDEMPOTENCY_WINDOW_MS))];
    expect(firstWithKey(rows, 'k1', NOW)?.id).toBe('a');
  });

  it('of two rows with the key, the first written is the answer', () => {
    const rows = [row('late', { ...keyData('k1', ago(1000)) }), row('early', { ...keyData('k1', ago(5000)) })];
    expect(firstWithKey(rows, 'k1', NOW)?.id).toBe('early');
  });
});

describe('withKeyLock', () => {
  it('runs two calls with the same key one after the other', async () => {
    const order: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const first = withKeyLock('u1:k1', async () => {
      order.push('first start');
      await gate;
      order.push('first end');
      return 1;
    });
    const second = withKeyLock('u1:k1', async () => {
      order.push('second');
      return 2;
    });
    await Promise.resolve();
    expect(order).toEqual(['first start']);
    release();
    expect(await Promise.all([first, second])).toEqual([1, 2]);
    expect(order).toEqual(['first start', 'first end', 'second']);
    expect(locksHeld()).toBe(0);
  });

  it('different keys, and no key, do not wait', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = withKeyLock('u1:k1', () => gate.then(() => 'slow'));
    expect(await withKeyLock('u1:k2', async () => 'other')).toBe('other');
    expect(await withKeyLock(null, async () => 'none')).toBe('none');
    release();
    expect(await slow).toBe('slow');
  });

  it('a call that fails does not block the next, and the error reaches its caller', async () => {
    await expect(withKeyLock('u1:k3', async () => Promise.reject(new Error('db down')))).rejects.toThrow('db down');
    expect(await withKeyLock('u1:k3', async () => 'ok')).toBe('ok');
    expect(locksHeld()).toBe(0);
  });
});
