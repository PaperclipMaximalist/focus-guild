/**
 * The fetch wrapper's promises to the pages: a hung request ends as a
 * connection problem (PR3), an expired web sign-in is renewed once before
 * anything is said, and a sign-in that really ended says so (PR6), and an
 * error is shown as a plain sentence, never a code or JSON (SV11).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  api,
  ApiRequestError,
  ConnectionError,
  errorText,
  isRetryable,
  isSessionEnded,
  onSessionEnded,
  REQUEST_TIMEOUT_MS,
  SessionEndedError,
  setAuthTokenGetter,
  setTimingSource,
  setUnauthorizedHandler,
  TIMEOUT_TEXT,
  GENERIC_ERROR_TEXT,
} from './api';

const ok = (data: unknown) => new Response(JSON.stringify({ success: true, data }), { status: 200 });
const refused = (status: number, code: string, message: string) =>
  new Response(JSON.stringify({ success: false, error: { code, message } }), { status });

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  setUnauthorizedHandler(null);
  setAuthTokenGetter(null);
});

afterEach(() => {
  vi.useRealTimers();
  setAuthTokenGetter(null);
});

const authOf = (call: number) => (fetchMock.mock.calls[call]![1]!.headers as Record<string, string>)['Authorization'];

describe('request timeout', () => {
  it('gives up on a request with no answer and says it plainly', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init!.signal!.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    );
    const done = api.quests.list().catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS + 10);
    const err = await done;
    expect(err).toBeInstanceOf(ConnectionError);
    expect(errorText(err)).toBe(TIMEOUT_TEXT);
    expect(isRetryable(err)).toBe(true);
  });

  it('a proxy error page reads as the server having trouble', async () => {
    fetchMock.mockResolvedValue(new Response('<html>502 Bad Gateway</html>', { status: 502 }));
    const err = await api.quests.list().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConnectionError);
    expect(errorText(err)).toMatch(/server is having trouble/);
  });
});

describe('the web sign-in', () => {
  it('asks Clerk for a fresh token once after a 401, and carries on', async () => {
    const getter = vi.fn(async (opts?: { fresh?: boolean }) => (opts?.fresh ? 'fresh' : 'stale'));
    setAuthTokenGetter(getter);
    fetchMock.mockResolvedValueOnce(refused(401, 'UNAUTHORIZED', 'Missing or invalid auth')).mockResolvedValueOnce(ok([]));

    await expect(api.quests.list()).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(authOf(0)).toBe('Bearer stale');
    expect(authOf(1)).toBe('Bearer fresh');
    expect(isSessionEnded()).toBe(false);
  });

  it('asks for a fresh token when Clerk has none to hand', async () => {
    setAuthTokenGetter(async (opts) => (opts?.fresh ? 'fresh' : null));
    fetchMock.mockResolvedValueOnce(ok([]));
    await api.quests.list();
    expect(authOf(0)).toBe('Bearer fresh');
  });

  it('says the sign-in ended when even a fresh token is refused', async () => {
    setAuthTokenGetter(async () => 'token');
    const ended = vi.fn();
    const stop = onSessionEnded(ended);
    fetchMock.mockImplementation(async () => refused(401, 'UNAUTHORIZED', 'Missing or invalid auth'));

    const err = await api.quests.list().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SessionEndedError);
    expect((err as ApiRequestError).code).toBe('UNAUTHORIZED');
    expect(errorText(err)).toBe('Your sign-in ended. Sign in again to carry on.');
    expect(isRetryable(err)).toBe(false);
    expect(ended).toHaveBeenCalledTimes(1);
    expect(isSessionEnded()).toBe(true);
    stop();

    // A new sign-in starts afresh.
    setAuthTokenGetter(async () => 'new');
    expect(isSessionEnded()).toBe(false);
  });

  it('leaves the app to its own handler, with no second try', async () => {
    const revoked = vi.fn();
    setAuthTokenGetter(async () => 'fgd_device');
    setUnauthorizedHandler(revoked);
    fetchMock.mockResolvedValue(refused(401, 'UNAUTHORIZED', 'Device signed out'));

    await expect(api.quests.list()).rejects.toBeInstanceOf(ApiRequestError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(revoked).toHaveBeenCalledWith('fgd_device');
    expect(isSessionEnded()).toBe(false);
  });

  it('in development (no Clerk) a 401 is just an error', async () => {
    fetchMock.mockResolvedValue(refused(401, 'UNAUTHORIZED', 'Missing or invalid auth'));
    const err = await api.quests.list().catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(SessionEndedError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('a delete sent as the page closes', () => {
  it('goes with keepalive', async () => {
    fetchMock.mockResolvedValue(ok(null));
    await api.quests.delete('q1', { keepalive: true });
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ method: 'DELETE', keepalive: true });
  });

  it('bring-back posts to its own route', async () => {
    fetchMock.mockResolvedValue(ok({ id: 'q1', status: 'ACTIVE' }));
    await api.quests.bringBack('q1');
    expect(String(fetchMock.mock.calls[0]![0])).toMatch(/\/quests\/q1\/bring-back\?tz=/);
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ method: 'POST' });
  });
});

describe('errorText', () => {
  it('uses the server’s message when it is a sentence', () => {
    expect(errorText(new ApiRequestError('NOT_FOUND', 'Quest not found'))).toBe('Quest not found.');
    expect(errorText(new ApiRequestError('BAD_REQUEST', 'Planning horizon must be a whole number of days.'))).toBe(
      'Planning horizon must be a whole number of days.',
    );
  });

  it('never shows raw validation JSON or a field name', () => {
    const zod = '[ { "expected": "int", "code": "invalid_type", "path": [ "horizonDays" ] } ]';
    expect(errorText(new ApiRequestError('BAD_REQUEST', zod))).toBe('Something in the form isn’t right. Check it and try again.');
    expect(errorText(new ApiRequestError('BAD_REQUEST', 'horizonDays: Expected integer'))).not.toMatch(/horizonDays/);
  });

  it('reads a String(err) that kept the code', () => {
    expect(errorText('ApiRequestError: BAD_REQUEST: [ { "code": "invalid_type" } ]')).not.toMatch(/BAD_REQUEST|\[/);
    expect(errorText(new Error('ACTIVE_CAP_REACHED: You have five active quests already.'))).toBe(
      'You have five active quests already.',
    );
  });

  it('connection trouble says what to do', () => {
    expect(errorText(new ConnectionError('Can’t reach the Guild right now. Check your connection, then try again.'))).toMatch(
      /Check your connection/,
    );
    expect(errorText(new TypeError('Failed to fetch'))).toMatch(/Check your connection/);
  });

  it('falls back to a general sentence for anything else', () => {
    expect(errorText(undefined)).toBe(GENERIC_ERROR_TEXT);
    expect(errorText({ weird: true })).toBe(GENERIC_ERROR_TEXT);
    expect(errorText(new Error('Cannot read properties of undefined (reading \'id\')'))).toBe(GENERIC_ERROR_TEXT);
    expect(errorText(new ApiRequestError('SOMETHING_NEW', 'X_Y_Z'))).toBe(GENERIC_ERROR_TEXT);
  });

  it('keeps an iPhone a word, not a field name', () => {
    expect(errorText(new ApiRequestError('INVALID_LINK', 'Open the link on your iPhone again'))).toBe(
      'Open the link on your iPhone again.',
    );
  });
});

describe('the timing hint (contract 4)', () => {
  const plan = { schedule: [], feasibilityReport: { ok: true, issues: [] }, generatedAt: null };
  const bodyOf = (call: number) => JSON.parse(String(fetchMock.mock.calls[call]![1]!.body)) as Record<string, unknown>;
  const urlOf = (call: number) => String(fetchMock.mock.calls[call]![0]);
  afterEach(() => setTimingSource(null));

  it('says nothing while no timer runs (as the round 3 client did)', async () => {
    fetchMock.mockImplementation(async () => ok(plan));
    setTimingSource(() => null);
    await api.schedule.get('m1');
    await api.schedule.replan({}, 'm1');
    expect(urlOf(0)).not.toMatch(/timing=/);
    expect(bodyOf(1)).not.toHaveProperty('timingQuestId');
  });

  it('names the timed quest on the read and on every request that makes a plan', async () => {
    fetchMock.mockImplementation(async () => ok(plan));
    setTimingSource(() => 'q 1');
    await api.schedule.get('m1');
    expect(urlOf(0)).toMatch(/\/schedule\/m1\?tz=-?\d+&timing=q%201$/);
    await api.schedule.replan({ fillToday: true }, 'm1');
    await api.schedule.generate('m1');
    await api.schedule.insert('q2', 'm1');
    await api.schedule.edit({ kind: 'pin_block', blockId: 'b1' }, 'm1');
    await api.schedule.setAvailable(60, 'm1');
    for (const call of [1, 2, 3, 4, 5]) expect(bodyOf(call)).toMatchObject({ timingQuestId: 'q 1' });
    expect(bodyOf(1)).toMatchObject({ fillToday: true });
  });
});

describe('re-fit (round 5, contract 1)', () => {
  const plan = { schedule: [], feasibilityReport: { ok: true, issues: [] }, generatedAt: null };
  const bodyOf = (call: number) => JSON.parse(String(fetchMock.mock.calls[call]![1]!.body)) as Record<string, unknown>;

  it('sends refit only when asked, beside fillToday and the timing hint', async () => {
    fetchMock.mockImplementation(async () => ok(plan));
    setTimingSource(() => 'q1');
    await api.schedule.replan({}, 'm1');
    await api.schedule.replan({ refit: true }, 'm1');
    await api.schedule.replan({ refit: true, fillToday: true }, 'm1');
    await api.schedule.replan({ refit: false }, 'm1');
    setTimingSource(null);
    expect(bodyOf(0)).not.toHaveProperty('refit');
    expect(bodyOf(1)).toMatchObject({ refit: true, timingQuestId: 'q1' });
    expect(bodyOf(1)).not.toHaveProperty('fillToday');
    expect(bodyOf(2)).toMatchObject({ refit: true, fillToday: true });
    expect(bodyOf(3)).not.toHaveProperty('refit');
  });
});

describe('the energy check (PD3)', () => {
  it('marks only a value the member chose', async () => {
    fetchMock.mockImplementation(async () => ok({ id: 'c', energyLevel: 3, availableMinutes: 0, date: '' }));
    await api.checkin.submit({ energyLevel: 3, availableMinutes: null }, 'm1');
    await api.checkin.submit({ energyLevel: 4, availableMinutes: 120 }, 'm1');
    const b0 = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as Record<string, unknown>;
    const b1 = JSON.parse(String(fetchMock.mock.calls[1]![1]!.body)) as Record<string, unknown>;
    expect(b0).toEqual({ clerkId: 'm1', energyLevel: 3, availableMinutes: null });
    expect(b1).toEqual({ clerkId: 'm1', energyLevel: 4, availableMinutes: 120, setAvailable: true });
  });
});
