/**
 * Fetch ICS feeds and store their busy events.
 *
 * Each sync replaces a source's events wholesale for the window, so a moved
 * or deleted meeting simply stops existing. Sync runs on a 15-minute timer
 * (Railway keeps the process alive) and again before a schedule is built if
 * the data is stale, capped so a slow feed can't hold up planning.
 */

import { db } from '../../db/client.js';
import { normaliseFeedUrl, parseBusyEvents } from './ics.js';

const WINDOW_BACK_MS = 86_400_000; // keep yesterday so "today" stays whole
const WINDOW_AHEAD_MS = 35 * 86_400_000; // beyond any scheduler horizon
const FETCH_TIMEOUT_MS = 15_000;
const MAX_BYTES = 5 * 1024 * 1024;
export const STALE_MS = 15 * 60_000;

/** What a member reads when a calendar address is refused: what happened and what to do, no status codes. */
export function friendlyStatus(status: number, url: string): string {
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    /* keep it empty */
  }
  if (status === 404 || status === 403 || status === 410 || status === 401) {
    return /(^|\.)google\.com$/i.test(host)
      ? 'Google did not recognise this address. It may have been reset: copy the secret address in iCal format again.'
      : 'The calendar did not accept this address. It may have been reset or made private: copy its secret iCal address again.';
  }
  if (status === 429) return 'The calendar asked us to slow down. Try again in a few minutes.';
  return 'The calendar could not be reached right now. Try again in a few minutes.';
}

export async function fetchFeed(url: string): Promise<string> {
  // Follow redirects by hand so every hop passes the same private-address check.
  let target = url;
  let res: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    res = await fetch(target, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      redirect: 'manual',
      headers: { Accept: 'text/calendar, text/plain;q=0.9, */*;q=0.1', 'User-Agent': 'FocusGuild/1.0 (calendar sync)' },
    });
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!location) break;
    const next = normaliseFeedUrl(new URL(location, target).toString());
    if ('error' in next) throw new Error(`The calendar link redirected somewhere unsafe. ${next.error}`);
    target = next.url;
    res = null;
  }
  if (!res) throw new Error('The calendar link redirected too many times.');
  if (!res.ok) throw new Error(friendlyStatus(res.status, target));
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > MAX_BYTES) throw new Error('That calendar is too large (over 5 MB).');
  const body = await res.text();
  if (body.length > MAX_BYTES) throw new Error('That calendar is too large (over 5 MB).');
  if (!body.includes('BEGIN:VCALENDAR')) throw new Error('That link did not return a calendar (.ics) file.');
  return body;
}

/** Readable message for anything that goes wrong while reading a calendar. */
export function syncErrorText(err: unknown): string {
  if (err instanceof Error && err.name === 'TimeoutError') return 'The calendar took too long to respond.';
  if (err instanceof Error && err.name === 'TypeError') return 'The calendar could not be reached. Check the address and try again.';
  return err instanceof Error ? err.message : String(err);
}

export type SyncResult = { count: number; changed: boolean } | { error: string };

/**
 * Read a feed and store its events. `body` is a feed that was already fetched
 * (the add route reads it first, so a bad address is never saved). `changed`
 * says whether the events differ from what was stored, so callers know whether
 * the plan has to take them in.
 */
export async function syncSource(source: { id: string; userId: string; url: string }, body?: string): Promise<SyncResult> {
  const now = Date.now();
  try {
    const text = body ?? (await fetchFeed(source.url));
    const events = parseBusyEvents(text, new Date(now - WINDOW_BACK_MS), new Date(now + WINDOW_AHEAD_MS));
    // Feeds occasionally repeat a UID/instance; the unique index would reject it.
    const unique = [...new Map(events.map((e) => [e.uid, e])).values()];
    const before = await db.externalEvent.findMany({ where: { sourceId: source.id }, select: { uid: true, start: true, end: true } });
    const sig = (xs: Array<{ uid: string; start: Date; end: Date }>) =>
      xs.map((e) => `${e.uid.slice(0, 500)}|${e.start.getTime()}|${e.end.getTime()}`).sort().join('\n');
    const changed = sig(before) !== sig(unique);
    await db.$transaction([
      db.externalEvent.deleteMany({ where: { sourceId: source.id } }),
      db.externalEvent.createMany({
        data: unique.map((e) => ({
          userId: source.userId,
          sourceId: source.id,
          uid: e.uid.slice(0, 500),
          title: e.title.slice(0, 280),
          start: e.start,
          end: e.end,
        })),
      }),
      db.calendarSource.update({
        where: { id: source.id },
        data: { lastSyncAt: new Date(now), lastError: null, eventCount: unique.length },
      }),
    ]);
    return { count: unique.length, changed };
  } catch (err) {
    const message = syncErrorText(err);
    // Keep the old events: a flaky feed shouldn't wipe a known schedule.
    await db.calendarSource
      .update({ where: { id: source.id }, data: { lastSyncAt: new Date(now), lastError: message.slice(0, 300) } })
      .catch(() => {});
    return { error: message };
  }
}

/**
 * Let the plan take in changed calendar events. The planner exports
 * replanMember(userId); it is looked up when needed and guarded, so a missing
 * or failing planner can never break a calendar sync.
 */
export async function replanAfterCalendarChange(userId: string): Promise<void> {
  try {
    // The planner's re-plan lives with the schedule routes (routes/schedule.ts exports replanMember).
    const mod = (await import('../../routes/schedule.js')) as Record<string, unknown>;
    const fn = mod['replanMember'];
    if (typeof fn === 'function') await (fn as (id: string) => Promise<void>)(userId);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[calendar] replan after sync failed:', err instanceof Error ? err.message : err);
  }
}

/** Sync a user's stale sources, giving up waiting after `maxWaitMs`. */
export async function syncStaleForUser(userId: string, maxWaitMs = 4000): Promise<void> {
  const sources = await db.calendarSource.findMany({
    where: { userId, OR: [{ lastSyncAt: null }, { lastSyncAt: { lt: new Date(Date.now() - STALE_MS) } }] },
  });
  if (sources.length === 0) return;
  const all = Promise.all(sources.map((s) => syncSource(s)));
  await Promise.race([all, new Promise((r) => setTimeout(r, maxWaitMs))]);
}

/** Busy events for the scheduler, from now to the end of the horizon. */
export function upcomingEvents(userId: string, horizonDays: number) {
  const now = Date.now();
  return db.externalEvent.findMany({
    where: {
      userId,
      end: { gt: new Date(now) },
      start: { lt: new Date(now + (horizonDays + 1) * 86_400_000) },
    },
    select: { id: true, title: true, start: true, end: true },
    orderBy: { start: 'asc' },
  });
}

let timer: NodeJS.Timeout | null = null;

/** Background sync of every stale feed, one at a time to stay gentle. */
export function startCalendarSyncLoop(): void {
  if (timer || process.env['NODE_ENV'] === 'test') return;
  const tick = async () => {
    try {
      const stale = await db.calendarSource.findMany({
        where: { OR: [{ lastSyncAt: null }, { lastSyncAt: { lt: new Date(Date.now() - STALE_MS) } }] },
        take: 50,
      });
      for (const s of stale) {
        const r = await syncSource(s);
        if ('changed' in r && r.changed) await replanAfterCalendarChange(s.userId);
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('[calendar] sync loop failed:', err instanceof Error ? err.message : err);
    }
  };
  timer = setInterval(tick, STALE_MS);
  timer.unref();
  // Do not wait 15 minutes after a deploy for the first read.
  setTimeout(() => void tick(), 10_000).unref();
}
