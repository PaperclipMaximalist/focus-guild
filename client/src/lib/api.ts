// Thin fetch wrapper for the Focus Guild API.
// Server responses use { success, data } or { success: false, error }.
//
// Auth has two modes, picked at runtime by what's injected from the React tree:
//   - Real Clerk: `setAuthTokenGetter()` is called by <AuthBridge> with
//     `useAuth().getToken`; every request sends `Authorization: Bearer <jwt>`.
//   - The iOS app: native/auth.ts sets the getter to return the device token
//     (from POST /devices/token, kept in the Keychain), so it is sent the
//     same way. It also sets an unauthorized handler: a 401 on a request that
//     carried that token means the device was signed out.
//   - Dev fallback: no token getter set; requests send `X-Dev-Clerk-Id`
//     header with the current dev/Clerk-user id. The server's auth.ts
//     middleware understands both.

export const DEV_CLERK_ID = 'dev-member-001';

// Live identity for URL-path and body fields like /users/:clerkId, ?clerkId=.
// Defaults to the dev member; replaced by setCurrentClerkId() after sign-in.
let _currentClerkId: string = DEV_CLERK_ID;
/**
 * `fresh: true` asks for a new token rather than a cached one (Clerk's
 * `getToken({ skipCache: true })`); request() asks that once after a 401.
 * The app's device token getter ignores it.
 */
export type TokenGetter = (opts?: { fresh?: boolean }) => Promise<string | null>;
let _tokenGetter: TokenGetter | null = null;
let _onUnauthorized: ((sentToken: string) => void) | null = null;

/** Set by <AuthBridge> with `useAuth().getToken`, or by native/auth.ts with the device token. Null in dev mode. */
export function setAuthTokenGetter(fn: TokenGetter | null): void {
  _tokenGetter = fn;
  // A new getter is a new sign-in: whatever ended before is over.
  if (fn) _sessionEnded = false;
}

// ─── The web's sign-in ending ─────────────────────────────────────────────────
// A Clerk session can end (expired, signed out in another tab, the laptop
// asleep for days). request() asks Clerk for a fresh token once; when the
// server still answers 401, the sign-in has ended, and the app says so with a
// way to sign in again (App.tsx), rather than blaming the connection.

let _sessionEnded = false;
const _sessionListeners = new Set<() => void>();

/** True once a request has been refused twice with a fresh token. Reset by a new token getter. */
export function isSessionEnded(): boolean {
  return _sessionEnded;
}

/** Called once when the sign-in ends. Returns the function that stops listening. */
export function onSessionEnded(listener: () => void): () => void {
  _sessionListeners.add(listener);
  return () => _sessionListeners.delete(listener);
}

function endSession(): void {
  if (_sessionEnded) return;
  _sessionEnded = true;
  _sessionListeners.forEach((l) => {
    try {
      l();
    } catch {
      // A listener's trouble is its own.
    }
  });
}

/**
 * Called with the bearer token a request carried when the server answered
 * 401. Only the app sets one (native/auth.ts): a device token that gets 401
 * was revoked, and the app goes back to its sign-in screen. The web leaves it
 * unset; Clerk renews its own tokens.
 */
export function setUnauthorizedHandler(fn: ((sentToken: string) => void) | null): void {
  _onUnauthorized = fn;
}

/** Set by <AuthBridge> with the signed-in Clerk user id. */
export function setCurrentClerkId(id: string): void {
  _currentClerkId = id;
}

/** Read elsewhere (e.g. default args, useUserStore) so callers stay in sync. */
export function getCurrentClerkId(): string {
  return _currentClerkId;
}

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

/**
 * Minutes to add to the user's local time to reach UTC (PDT → +420, UTC → 0).
 * Sent on every /schedule/* call so the planner computes day boundaries in
 * the user's timezone, not the server's (UTC on Railway).
 */
function tzOffset(): number {
  return new Date().getTimezoneOffset();
}

/**
 * The quest this device's focus timer is running on, if any (contract 4 of
 * round 4). Registered by the plan store, so this file need not know the
 * timer. Sent with every plan request: the planner then treats that quest's
 * block as worked and keeps its start, instead of moving it whole to now.
 */
let _timingSource: (() => string | null | undefined) | null = null;

export function setTimingSource(fn: (() => string | null | undefined) | null): void {
  _timingSource = fn;
}

function timingQuestId(): string | null {
  try {
    return _timingSource?.() || null;
  } catch {
    return null;
  }
}

/** `{ timingQuestId }` while the timer runs, else nothing: spread into a plan request's body. */
function timingBody(): { timingQuestId?: string } {
  const id = timingQuestId();
  return id ? { timingQuestId: id } : {};
}

/** The energy check's body: `setAvailable: true` only with a value the member chose (PD3). */
export function checkinBody(
  clerkId: string,
  input: { energyLevel: number; availableMinutes: number | null },
): { clerkId: string; energyLevel: number; availableMinutes: number | null; setAvailable?: true } {
  return input.availableMinutes === null
    ? { clerkId, energyLevel: input.energyLevel, availableMinutes: null }
    : { clerkId, energyLevel: input.energyLevel, availableMinutes: input.availableMinutes, setAvailable: true };
}

/** `&timing=<questId>` while the timer runs, for GET /schedule. */
function timingQuery(): string {
  const id = timingQuestId();
  return id ? `&timing=${encodeURIComponent(id)}` : '';
}

interface ApiSuccess<T> { success: true; data: T }
interface ApiError    { success: false; error: { code: string; message: string } }
type ApiResponse<T> = ApiSuccess<T> | ApiError;

/**
 * Carries the server's error code alongside the message, so callers can
 * branch on it (ACTIVE_CAP_REACHED, NEXT_ACTION_REQUIRED, …) instead of
 * matching on prose. The message keeps the old `CODE: message` shape, so
 * anything already rendering `String(err)` is unaffected.
 */
export class ApiRequestError extends Error {
  readonly code: string;
  readonly detail: string;
  constructor(code: string, detail: string) {
    super(`${code}: ${detail}`);
    this.name = 'ApiRequestError';
    this.code = code;
    this.detail = detail;
  }
}

/**
 * The server could not be reached, or answered with something that is not
 * the API (a proxy's error page). Screens show `String(err)`, so it reads as
 * one plain sentence instead of "TypeError: Failed to fetch".
 */
export class ConnectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConnectionError';
  }
  override toString(): string {
    return this.message;
  }
}

/** The sign-in ended (see onSessionEnded). Still an ApiRequestError with code UNAUTHORIZED, so old checks hold. */
export class SessionEndedError extends ApiRequestError {
  constructor() {
    super('UNAUTHORIZED', 'Your sign-in ended. Sign in again to carry on.');
    this.name = 'SessionEndedError';
  }
}

/** A request with no answer after this long is given up on, and reads as a connection problem. */
export const REQUEST_TIMEOUT_MS = 15_000;

export const OFFLINE_TEXT = 'Can’t reach the Guild right now. Check your connection, then try again.';
export const TIMEOUT_TEXT = 'The Guild is taking too long to answer. Check your connection, then try again.';

interface RequestOptions {
  /** Send no identity at all: no bearer, no dev header (POST /devices/token, made before there is one). */
  anonymous?: boolean;
}

/** Ask the token getter; a failure or nothing reads as no token. */
async function readToken(fresh: boolean): Promise<string | null> {
  if (!_tokenGetter) return null;
  try {
    return (await (fresh ? _tokenGetter({ fresh: true }) : _tokenGetter())) ?? null;
  } catch {
    return null;
  }
}

/** fetch, given up on after REQUEST_TIMEOUT_MS. Any failure to get an answer is a ConnectionError. */
async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  // A caller's own signal still cancels the request.
  const outer = init.signal;
  const onOuterAbort = () => controller.abort();
  if (outer) {
    if (outer.aborted) controller.abort();
    else outer.addEventListener('abort', onOuterAbort, { once: true });
  }
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    // The caller cancelled it themselves: let them see their own abort.
    if (outer?.aborted && !timedOut) throw err;
    // No answer at all: offline, the server is down or waking up, or too slow.
    throw new ConnectionError(timedOut ? TIMEOUT_TEXT : OFFLINE_TEXT);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', onOuterAbort);
  }
}

async function request<T>(path: string, init?: RequestInit, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers ?? {}) as Record<string, string>),
  };
  // The server's "today" (rounds, streaks, the fuel check) is the member's own
  // day; `tz` on every call is how it knows their clock (server lib/memberDay.ts).
  // A query value, not a header: a new header must be allowed by the server's
  // CORS list first, so a client deployed a minute before its server would have
  // every request refused by the browser. A query value needs no permission.
  if (!/[?&]tz=/.test(path)) path += `${path.includes('?') ? '&' : '?'}tz=${tzOffset()}`;
  const url = `${API_URL}${path}`;

  let sentToken: string | null = null;
  const usesToken = !opts.anonymous && Boolean(_tokenGetter);
  if (opts.anonymous) {
    // No identity on purpose.
  } else if (_tokenGetter) {
    // Real Clerk (or the app's device token): send it. The server's auth.ts
    // extracts the clerkId from the verified token, so URL-path ids are advisory only.
    sentToken = await readToken(false);
    // No token (Clerk not ready after the laptop woke): ask once for a fresh one.
    if (!sentToken && !_onUnauthorized) sentToken = await readToken(true);
    if (sentToken) headers['Authorization'] = `Bearer ${sentToken}`;
  } else {
    // Dev fallback (no Clerk publishable key configured).
    headers['X-Dev-Clerk-Id'] = _currentClerkId;
  }

  let res = await fetchWithTimeout(url, { ...init, headers });

  if (res.status === 401 && usesToken) {
    if (_onUnauthorized) {
      // The app: a device token that gets 401 was revoked. Told before the
      // body is read, so a 401 that is not JSON counts too.
      if (sentToken) _onUnauthorized(sentToken);
    } else {
      // The web: Clerk's token may just have expired. A fresh one, once.
      const fresh = await readToken(true);
      if (fresh) {
        res = await fetchWithTimeout(url, { ...init, headers: { ...headers, Authorization: `Bearer ${fresh}` } });
      }
      if (res.status === 401) {
        endSession();
        throw new SessionEndedError();
      }
    }
  }
  let body: ApiResponse<T>;
  try {
    body = (await res.json()) as ApiResponse<T>;
  } catch {
    // An answer that is not ours (a proxy's error page while the server restarts).
    throw new ConnectionError(`The Guild’s server is having trouble (${res.status}). Try again in a moment.`);
  }
  if (!body.success) {
    throw new ApiRequestError(body.error.code, body.error.message);
  }
  return body.data;
}

// ─── Errors in words ──────────────────────────────────────────────────────────

/** What to say for a code when the server's own message cannot be shown. */
const CODE_TEXT: Record<string, string> = {
  UNAUTHORIZED: 'Your sign-in ended. Sign in again to carry on.',
  FORBIDDEN: 'That isn’t yours to change.',
  NOT_FOUND: 'That isn’t there any more. Reload the page to see what is.',
  VALIDATION_ERROR: 'Something in the form isn’t right. Check it and try again.',
  BAD_REQUEST: 'Something in the form isn’t right. Check it and try again.',
  RATE_LIMITED: 'Too many tries at once. Wait a moment, then try again.',
  INTERNAL_ERROR: 'The Guild’s server ran into a problem. Try again in a moment.',
};

export const GENERIC_ERROR_TEXT = 'Something went wrong. Try again in a moment.';

/**
 * True for text a member can read as it is: a sentence, not a code
 * (`NOT_FOUND`), not `CODE: message`, not JSON or a stack, not "Failed to fetch".
 */
function isPlainSentence(text: string): boolean {
  const t = text.trim();
  if (t.length < 3 || t.length > 240) return false;
  if (/[{}[\]<>]/.test(t)) return false; // JSON, HTML
  if (/^[A-Z][A-Z0-9_]{2,}(:|$)/.test(t)) return false; // CODE or CODE: …
  if (/^\w*(Error|Exception)\b/.test(t)) return false; // TypeError: …
  if (/\bat \S+ \(|\n\s+at /.test(t)) return false; // a stack
  if (/^(failed to fetch|load failed|networkerror)/i.test(t)) return false;
  if (/\b(undefined|null|NaN)\b|properties of|is not a function|is not defined|unexpected token/i.test(t)) return false; // a program's own error
  if (/[a-z]+_[a-z_]+/.test(t) || /\b[a-z]{2,}[A-Z][a-zA-Z]*\b/.test(t)) return false; // snake_case or camelCase field names
  return /[A-Za-z]/.test(t);
}

/** Ends a sentence with a full stop if it has none. */
const sentence = (t: string) => (/[.!?…]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);

/**
 * One plain sentence from any error, for a toast or a panel: never a code,
 * JSON or a stack. The server's own message when it is one, else a sentence
 * for its code, else a general one.
 */
export function errorText(err: unknown): string {
  if (err instanceof ConnectionError) return err.message;
  if (err instanceof ApiRequestError) {
    if (err instanceof SessionEndedError) return err.detail;
    if (isPlainSentence(err.detail)) return sentence(err.detail);
    return CODE_TEXT[err.code] ?? GENERIC_ERROR_TEXT;
  }
  if (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'TimeoutError')) return TIMEOUT_TEXT;
  if (err instanceof TypeError && /fetch|network|load failed/i.test(err.message)) return OFFLINE_TEXT;
  const text = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  // `CODE: message` from a String(err) that was kept as text.
  const coded = /^([A-Z][A-Z0-9_]{2,}):\s*([\s\S]*)$/.exec(text.replace(/^\w*Error:\s*/, ''));
  if (coded) {
    const [, code, detail] = coded;
    if (isPlainSentence(detail!)) return sentence(detail!);
    return CODE_TEXT[code!] ?? GENERIC_ERROR_TEXT;
  }
  if (text && isPlainSentence(text)) return sentence(text);
  return GENERIC_ERROR_TEXT;
}

/** True for a failure worth trying again by itself: no answer, or the server's own trouble. */
export function isRetryable(err: unknown): boolean {
  if (err instanceof SessionEndedError) return false;
  if (err instanceof ConnectionError) return true;
  if (err instanceof ApiRequestError) return err.code === 'INTERNAL_ERROR' || err.code === 'RATE_LIMITED';
  return err instanceof TypeError;
}

// ─── Types matching the server schemas ────────────────────────────────────────

export interface User {
  id: string;
  clerkId: string;
  level: number;
  totalXP: number;
  currentStreak: number;
  multiplier: number;
}

export type PriorityTier = 'HIGH' | 'MED' | 'LOW';

export interface Quest {
  id: string;
  userId: string;
  title: string;
  estimatedMinutes: number;
  mentalLoad: number;
  impact: number;
  deadline: string | null;
  status: 'ACTIVE' | 'COMPLETE' | 'NOT_TODAY' | 'RESCUE';
  tags: string[];
  completedAt: string | null;
  createdAt: string;
  priorityScore?: number; // populated by GET /quests

  // Scheduler hints
  tediousness?: number | null;
  category?: string | null;
  preferredHour?: number | null;
  minChunkMin?: number | null;
  maxChunkMin?: number | null;
  setupCost?: number | null;
  urgencyMult?: number | null;
  isRecurring?: boolean;
  /** For a routine: which days it comes round; null = every day (lib/repeat.ts). */
  repeat?: RepeatRule | null;
  /** Done in one sitting, never split into pieces. */
  oneSitting?: boolean;
  priorityTier?: PriorityTier;
  parentQuestId?: string | null;
  doneToday?: boolean; // populated by GET /quests/recurring

  // Sub-quest aggregates populated by GET /quests: the whole subtree, not
  // just the first tier (server/src/lib/questTree.ts).
  subQuestTotal?: number;
  subQuestDone?: number;
  /** Leaf minutes beneath this quest; its own estimate when it has no steps. */
  rolledUpMinutes?: number;

  /** Time written against the quest so far (focus timer and by hand). */
  actualMinutes?: number | null;
  /** `actualMinutes` plus those of all its steps, at any depth (GET /quests, contract 6). */
  rolledUpActualMinutes?: number;

  /** For a step: the title of the quest it is part of. Populated on the plan's own quests. */
  parentTitle?: string | null;
}

/** Main quest, step, sub-step. Matches MAX_QUEST_DEPTH on the server. */
export const MAX_QUEST_DEPTH = 3;

/** An hour log: no estimate, time is written down as it is spent. */
export const isHourLog = (q: Pick<Quest, 'estimatedMinutes'>): boolean => q.estimatedMinutes === 0;

export interface QuestRollup {
  /** Sub-quests anywhere beneath this one, and how many are complete. */
  total: number;
  done: number;
  /** Direct children only. */
  childCount: number;
  /** Leaf minutes beneath this quest, or its own estimate when it has none. */
  estimatedMinutes: number;
  doneMinutes: number;
  /** 1 for a main quest, up to MAX_QUEST_DEPTH. */
  depth: number;
  /** False at the deepest tier: no "add a step" there. */
  canNest: boolean;
}

/** One node of the tree returned by GET /quests/:id/subquests. */
export interface QuestNode extends Quest {
  subQuests: QuestNode[];
  rollup: QuestRollup;
}

export interface SubQuestTree {
  subQuests: QuestNode[];
  /** Totals for the quest the tree hangs from. */
  rollup?: QuestRollup;
}

/** A quest another can be filed under, for the "Part of" menu. */
export interface ParentChoice {
  id: string;
  title: string;
  /** 1 for a main quest, 2 for a step. */
  depth: number;
}

/** An hour log with what has been written against it. */
export interface HourLog extends Quest {
  loggedMinutes: number;
  todayMinutes: number;
  /** Since Monday. */
  weekMinutes: number;
  lastLoggedAt: string | null;
}

export interface TimeEntry {
  id: string;
  at: string;
  minutes: number;
  note: string | null;
  /** Written by hand, or left by the focus timer. */
  source: 'hand' | 'timer';
}

export interface LogHoursResult {
  entry: TimeEntry;
  loggedMinutes: number;
  xpAwarded: number;
  totalXP: number;
  newStreak: number;
  newMultiplier: number;
}

/** One thing written by hand, as the Journal shows it. */
export interface JournalItem {
  id: string;
  at: string;
  /** `note`: something written. `hours`: time written against an hour log. */
  kind: 'note' | 'hours';
  text: string;
  rating: number | null;
  minutes: number | null;
  questId: string | null;
  questTitle: string | null;
}

export interface XPEventDTO {
  id: string;
  amount: number;
  reason: string;
  createdAt: string;
}

export interface QuestSchedulerHints {
  tediousness?: number | null;
  category?: string | null;
  preferredHour?: number | null;
  minChunkMin?: number | null;
  maxChunkMin?: number | null;
  setupCost?: number | null;
  urgencyMult?: number | null;
  isRecurring?: boolean;
  repeat?: RepeatRule | null;
  oneSitting?: boolean;
  priorityTier?: PriorityTier;
}

export interface CheckIn {
  id: string;
  date: string;
  energyLevel: number;
  availableMinutes: number;
}

export interface UnlockedAchievement {
  slug: string;
  title: string;
  icon: string;
  description: string;
  xpReward: number;
}

export interface CompleteQuestResult {
  quest: Quest;
  xpAwarded: number;
  /** Open sub-quests closed out alongside this one. */
  closedSubQuests?: number;
  streakEvent: 'extended' | 'started' | 'paused' | 'unchanged';
  newStreak: number;
  newMultiplier: number;
  totalXP: number;
  newlyUnlocked?: UnlockedAchievement[];
  /** Part of xpAwarded: today's bounty, when this quest was the one picked for it. */
  bounty?: number;
  /** How the member's time call went, when they made one; its XP is part of xpAwarded. */
  call?: TimeCallResult | null;
  /** Stations of the journey this XP reached. */
  arrived?: number[];
}

/** What the member said a quest would take, and what the timer says it took (server lib/timeCall.ts). */
export interface TimeCall {
  called: number;
  actual: number;
}
export interface TimeCallResult extends TimeCall {
  tier: 'dead-on' | 'close' | 'off';
  xp: number;
}
export interface CallHabitDTO {
  calls: number;
  landed: number;
  /** Actual over called, the middle one; null until there are five calls. */
  ratio: number | null;
}

/** The railway line quests move the train along (server lib/journey.ts). 1 km is 1 XP. */
export interface JourneyDTO {
  startedAt: string;
  km: number;
  stops: Array<{ index: number; km: number; arrivedAt: string; quests: Array<{ title: string; xp: number }>; more: number }>;
  next: { index: number; km: number; toGo: number; fromKm: number };
  /** Open quests any one of which would reach the next station, shortest first. */
  reach: Array<{ id: string; title: string; minutes: number; xp: number }>;
  typicalXP: number | null;
  totals: { finished: number; first: { title: string; at: string } | null };
  calls: CallHabitDTO;
}

export interface BountyOfferDTO {
  id: string;
  title: string;
  /** What it asks for: the whole quest, or the length of the sitting. */
  minutes: number;
  /** Too long for one day: `minutes` of focus on it claim the bounty, finished or not. */
  sitting: boolean;
  parentTitle: string | null;
  why: string;
}
/** Paid when logged focus time brought a sitting's bounty home. */
export interface SittingClaimDTO {
  xp: number;
  totalXP: number;
  newStreak: number;
  newMultiplier: number;
  arrived: number[];
}
export interface BountyDTO {
  state: 'open' | 'taken' | 'claimed' | 'empty';
  xp: number;
  /** `done`: minutes focused on a sitting so far. */
  mark: (BountyOfferDTO & { done: number }) | null;
  offers: BountyOfferDTO[];
}

/** What is in the way of a quest, and the small ways in (server lib/stuck.ts). */
export type Blocker = 'boring' | 'big' | 'unclear' | 'worried' | 'tired';
export type Way = 'pair' | 'race' | 'sliver' | 'first' | 'look' | 'rough' | 'five' | 'easier';
export interface WayRecordDTO {
  way: Way;
  tried: number;
  /** Times it got them going: five focused minutes or finishing it, within a day. */
  worked: number;
}
export interface SmallQuestDTO {
  id: string;
  title: string;
  minutes: number;
}
export interface StuckDTO {
  /** Best first, by the member's own record. */
  ways: Record<Blocker, WayRecordDTO[]>;
  easier: SmallQuestDTO | null;
}
export interface CoachTodayDTO {
  /** Whole days since anything was done here; 0 unless it is worth a welcome back. */
  away: number;
  small: SmallQuestDTO | null;
  /** A paused streak: its days, the days still to go before it comes back, and whether today is counted already. */
  repair: { was: number; toGo: number; today: boolean } | null;
}
export interface LetterDTO {
  /** The Monday it starts on, YYYY-MM-DD. */
  week: string;
  finished: number;
  moreThanLastWeek: number;
  minutes: number;
  days: number;
  km: number;
  stations: number[];
  longWait: { title: string; days: number; putOff: number; finishedAt: number } | null;
  noticed: {
    hours: { from: number; to: number; count: number; of: number } | null;
    way: (WayRecordDTO & { blocker: Blocker }) | null;
    calls: CallHabitDTO | null;
  };
}

/** A completion taken back (server lib/undoCompletion.ts): the quest and totals as they are again. */
export interface UncompleteQuestResult {
  quest: Quest;
  totalXP: number;
  currentStreak: number;
  multiplier: number;
  /** Slugs of the trophies the completion had unlocked, locked again. */
  relockedAchievements: string[];
  /** No receipt was found: status and XP were put back, streak and trophies left as they are. */
  partial?: true;
}

export interface AchievementSummary extends UnlockedAchievement {
  unlockedAt: string;
}

// ─── Endpoints ────────────────────────────────────────────────────────────────

export const api = {
  users: {
    upsert: (clerkId = getCurrentClerkId()) =>
      request<User>('/users', { method: 'POST', body: JSON.stringify({ clerkId }) }),
    get: (clerkId = getCurrentClerkId()) =>
      request<User>(`/users/${clerkId}`),
    stats: (clerkId = getCurrentClerkId()) =>
      request<User & { _count: { quests: number } }>(`/users/${clerkId}/stats`),
    achievements: (clerkId = getCurrentClerkId()) =>
      request<AchievementSummary[]>(`/users/${clerkId}/achievements`),
    xpEvents: (clerkId = getCurrentClerkId()) =>
      request<XPEventDTO[]>(`/users/${clerkId}/xp-events`),
    /**
     * Erase the account: every row, then the sign-in. `identityRemoved` is
     * false when the server has no Clerk (local dev) or Clerk's delete failed;
     * the data is gone either way.
     */
    deleteMe: () =>
      request<{ deleted: true; identityRemoved: boolean }>('/users/me', {
        method: 'DELETE',
        body: JSON.stringify({ confirm: 'DELETE' }),
      }),
  },
  journey: {
    get: () => request<JourneyDTO>('/journey'),
    /** Today's bounty board: quests that keep being put off, and the one picked, if any. */
    bounty: () => request<BountyDTO>('/journey/bounty'),
    takeBounty: (questId: string) => request<BountyDTO>('/journey/bounty', { method: 'POST', body: JSON.stringify({ questId }) }),
  },
  coach: {
    today: () => request<CoachTodayDTO>('/coach/today'),
    repairStreak: () => request<{ totalXP: number; currentStreak: number; multiplier: number }>('/coach/streak', { method: 'POST' }),
    letter: () => request<LetterDTO | null>('/coach/letter'),
    stuck: (questId: string) => request<StuckDTO>(`/coach/quests/${questId}/stuck`),
    pickWay: (questId: string, body: { blocker: Blocker; way: Way; first?: string; startId?: string }) =>
      request<{ minutes: number }>(`/coach/quests/${questId}/stuck`, { method: 'POST', body: JSON.stringify(body) }),
    note: (questId: string) => request<{ text: string; at: string } | null>(`/coach/quests/${questId}/note`),
    leaveNote: (questId: string, text: string) =>
      request<{ text: string; at: string } | null>(`/coach/quests/${questId}/note`, { method: 'PUT', body: JSON.stringify({ text }) }),
  },
  quests: {
    list: (clerkId = getCurrentClerkId()) =>
      // tz lets the server end a "Not Today" at the user's own midnight.
      request<Quest[]>(`/quests?clerkId=${clerkId}&tz=${new Date().getTimezoneOffset()}`),
    completed: (clerkId = getCurrentClerkId()) =>
      request<Quest[]>(`/quests/completed?clerkId=${clerkId}`),
    recurring: (clerkId = getCurrentClerkId()) =>
      request<Quest[]>(`/quests/recurring?clerkId=${clerkId}`),
    rescue: (clerkId = getCurrentClerkId()) =>
      request<Quest[]>(`/quests/rescue?clerkId=${clerkId}`),
    extendDeadline: (id: string, days: number) =>
      request<Quest>(`/quests/${id}/extend-deadline`, {
        method: 'POST',
        body: JSON.stringify({ days }),
      }),
    spinWheel: () =>
      request<{ picked: Quest; newlyUnlocked: UnlockedAchievement[] }>(
        `/quests/spin-wheel?tz=${tzOffset()}`,
        { method: 'POST', body: '{}' },
      ),
    /** The nested sub-quest tree beneath a quest, MAX_QUEST_DEPTH tiers in all. */
    subquests: (id: string) =>
      request<SubQuestTree>(`/quests/${id}/subquests`),
    /** Quests a quest can be filed under; pass `forId` when re-filing an existing one. */
    parents: (forId?: string) =>
      request<ParentChoice[]>(`/quests/parents${forId ? `?for=${forId}` : ''}`),
    hourLogs: () =>
      request<HourLog[]>(`/quests/hours?tz=${new Date().getTimezoneOffset()}`),
    hours: (id: string) =>
      request<{ loggedMinutes: number; entries: TimeEntry[] }>(`/quests/${id}/hours`),
    /** Write down time spent. `date` is a local `YYYY-MM-DD`; leave it out for now. */
    /** `idempotencyKey`: one per entry, so a retried send is not counted twice. */
    logHours: (id: string, input: { minutes: number; note?: string; date?: string; idempotencyKey?: string }) =>
      request<LogHoursResult>(`/quests/${id}/hours`, {
        method: 'POST',
        body: JSON.stringify({ ...input, tz: new Date().getTimezoneOffset() }),
      }),
    removeHours: (id: string, entryId: string) =>
      request<{ loggedMinutes: number; totalXP: number }>(`/quests/${id}/hours/${entryId}`, { method: 'DELETE' }),
    xpEvents: (id: string) =>
      request<XPEventDTO[]>(`/quests/${id}/xp-events`),
    // Break down (POST /quests/:id/decompose) is aiFeatures.breakDown: it asks first.
    /** Bulk import; the server writes them in one transaction. */
    import: (
      quests: Array<{
        title: string;
        estimatedMinutes?: number;
        deadline?: string;
        priorityTier?: PriorityTier;
        tags?: string[];
      }>,
    ) =>
      request<{ created: number; quests: Quest[] }>('/quests/import', {
        method: 'POST',
        body: JSON.stringify({ quests }),
      }),

    create: (
      input: {
        title: string;
        estimatedMinutes?: number;
        mentalLoad?: number;
        impact?: number;
        deadline?: string | null;
        parentQuestId?: string;
        /** An hour log: no estimate. */
        openEnded?: boolean;
        tags?: string[];
      } & QuestSchedulerHints,
      clerkId = getCurrentClerkId(),
    ) =>
      request<Quest>('/quests', { method: 'POST', body: JSON.stringify({ clerkId, ...input }) }),
    update: (
      id: string,
      fields: Partial<Pick<Quest, 'title' | 'estimatedMinutes' | 'mentalLoad' | 'impact' | 'deadline' | 'tags'>> &
        QuestSchedulerHints & { parentQuestId?: string | null; openEnded?: boolean },
    ) => request<Quest>(`/quests/${id}`, { method: 'PATCH', body: JSON.stringify(fields) }),
    // `tz`: trophies like Night Owl are judged on the member's clock, not the server's.
    complete: (id: string, call?: TimeCall) =>
      request<CompleteQuestResult>(`/quests/${id}/complete?tz=${tzOffset()}`, { method: 'POST', ...(call ? { body: JSON.stringify({ call }) } : {}) }),
    completeDaily: (id: string, call?: TimeCall) =>
      request<CompleteQuestResult>(`/quests/${id}/complete-daily?tz=${tzOffset()}`, { method: 'POST', ...(call ? { body: JSON.stringify({ call }) } : {}) }),
    /** Take back a completion made in the last few minutes (a mis-tap). */
    uncomplete: (id: string) =>
      request<UncompleteQuestResult>(`/quests/${id}/uncomplete?tz=${tzOffset()}`, { method: 'POST' }),
    /** Take back today's tick of a round. */
    uncompleteDaily: (id: string) =>
      request<UncompleteQuestResult>(`/quests/${id}/uncomplete-daily?tz=${tzOffset()}`, { method: 'POST' }),
    /** Log focused minutes against a quest (feeds progress and estimate calibration). */
    /** `idempotencyKey`: one per session (crypto.randomUUID()), so a retried send is not counted twice. */
    focus: (id: string, minutes: number, idempotencyKey?: string) =>
      request<Quest & { bountyClaim?: SittingClaimDTO | null }>(`/quests/${id}/focus`, {
        method: 'POST',
        body: JSON.stringify(idempotencyKey ? { minutes, idempotencyKey } : { minutes }),
      }),
    notToday: (id: string) =>
      request<Quest>(`/quests/${id}/not-today`, { method: 'POST' }),
    /** Undo a "Not today": the quest is current again. */
    bringBack: (id: string) =>
      request<Quest>(`/quests/${id}/bring-back`, { method: 'POST' }),
    /** `keepalive`: sent even as the page closes (the pending deletes behind Undo). */
    delete: (id: string, opts: { keepalive?: boolean } = {}) =>
      request<null>(`/quests/${id}`, { method: 'DELETE', ...(opts.keepalive ? { keepalive: true } : {}) }),
  },
  /** Busy times: meetings, classes, shifts. The planner plans nothing over them (round2-plan.md). */
  busy: {
    list: () => request<{ entries: BusyEntry[] }>('/busy'),
    add: (entry: BusyEntryInput) =>
      // The timing hint rides along: the busy add re-plans (round 4, contract 4).
      request<BusyEntry>('/busy', { method: 'POST', body: JSON.stringify({ ...entry, ...timingBody() }) }),
    remove: (id: string) => request<null>(`/busy/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  checkin: {
    today: (clerkId = getCurrentClerkId()) =>
      request<CheckIn | null>(`/checkin/today/${clerkId}`),
    /**
     * `availableMinutes: null` saves the energy level only: the time available
     * stays as it is. A number is a value the member chose on the slider, so it
     * goes with `setAvailable: true` (PD3): only then does the server move
     * today's end of work.
     */
    submit: (input: { energyLevel: number; availableMinutes: number | null }, clerkId = getCurrentClerkId()) =>
      request<CheckIn>('/checkin', { method: 'POST', body: JSON.stringify(checkinBody(clerkId, input)) }),
  },
  schedule: {
    generate: (clerkId = getCurrentClerkId()) =>
      request<ScheduleResponse>('/schedule/generate', {
        method: 'POST',
        body: JSON.stringify({ clerkId, tzOffsetMin: tzOffset(), ...timingBody() }),
      }),
    get: (clerkId = getCurrentClerkId()) =>
      request<ScheduleResponse>(`/schedule/${clerkId}?tz=${tzOffset()}${timingQuery()}`),
    /** The gap between quests and the long break, from the Route's menu. Reroutes. */
    setRests: (rests: Partial<PlanRests>, clerkId = getCurrentClerkId()) =>
      request<ScheduleResponse>(`/schedule/${clerkId}/rests`, {
        method: 'POST',
        body: JSON.stringify({ ...rests, tzOffsetMin: tzOffset() }),
      }),
    /** The "time available" slider: minutes from now, or null for the working hours. Reroutes. */
    setAvailable: (minutes: number | null, clerkId = getCurrentClerkId()) =>
      request<ScheduleResponse>(`/schedule/${clerkId}/available`, {
        method: 'POST',
        body: JSON.stringify({ minutes, tzOffsetMin: tzOffset(), ...timingBody() }),
      }),
    /**
     * `fillToday`: also fill today's free time ("Fill the rest of today").
     * `refit`: also move a begun block nobody worked on whole to now ("Re-fit", contract 1).
     */
    replan: (opts: { fillToday?: boolean; refit?: boolean } = {}, clerkId = getCurrentClerkId()) =>
      request<ScheduleResponse>(`/schedule/${clerkId}/replan`, {
        method: 'POST',
        body: JSON.stringify({
          tzOffsetMin: tzOffset(),
          ...(opts.fillToday ? { fillToday: true } : {}),
          ...(opts.refit ? { refit: true } : {}),
          ...timingBody(),
        }),
      }),
    edit: (edit: ScheduleEdit, clerkId = getCurrentClerkId()) =>
      request<ScheduleResponse>(`/schedule/${clerkId}/edit`, {
        method: 'POST',
        body: JSON.stringify({ edit, tzOffsetMin: tzOffset(), ...timingBody() }),
      }),
    /** Place one quest into the schedule incrementally. */
    insert: (questId: string, clerkId = getCurrentClerkId()) =>
      request<ScheduleResponse>(`/schedule/${clerkId}/insert/${questId}`, {
        method: 'POST',
        body: JSON.stringify({ tzOffsetMin: tzOffset(), ...timingBody() }),
      }),
    /** Sampled energy-meter trace across today's working hours. */
    energy: (clerkId = getCurrentClerkId()) =>
      request<{ trace: EnergyTracePoint[] }>(`/schedule/${clerkId}/energy?tzOffsetMin=${tzOffset()}`),
    explain: (blockId: string, clerkId = getCurrentClerkId()) =>
      request<{ explanation: string }>(`/schedule/${clerkId}/explain?blockId=${blockId}`),
    getFillers: (clerkId = getCurrentClerkId()) =>
      request<{ fillers: DailyFiller[] }>(`/schedule/${clerkId}/fillers`),
    setFillers: (fillers: DailyFiller[], clerkId = getCurrentClerkId()) =>
      request<{ fillers: DailyFiller[] }>(`/schedule/${clerkId}/fillers`, {
        method: 'POST',
        body: JSON.stringify({ fillers }),
      }),
  },
  settings: {
    get: () =>
      request<{ defaults: SchedulerConfigShape; overrides: Partial<SchedulerConfigShape> }>(
        '/settings',
      ),
    /** `replanned`: the server re-made the plan with the new settings. */
    save: (overrides: Partial<SchedulerConfigShape>) =>
      request<{ overrides: Partial<SchedulerConfigShape>; replanned?: boolean }>('/settings', {
        method: 'PUT',
        body: JSON.stringify(overrides),
      }),
    reset: () =>
      request<{ overrides: Record<string, never>; replanned?: boolean }>('/settings', { method: 'DELETE' }),
  },
  tracker: {
    /** One call for everything the tracker page renders. */
    bootstrap: () => request<TrackerBootstrap>('/tracker'),

    createItem: (input: TrackerItemCreate) =>
      request<TrackerItem>('/tracker/items', { method: 'POST', body: JSON.stringify(input) }),
    updateItem: (id: string, fields: TrackerItemUpdate) =>
      request<TrackerItem>(`/tracker/items/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(fields),
      }),
    /** One tap, no confirmation — dropping is meant to be cheap. */
    dropItem: (id: string) =>
      request<TrackerItem>(`/tracker/items/${id}/drop`, { method: 'POST', body: '{}' }),
    deleteItem: (id: string) =>
      request<{ id: string }>(`/tracker/items/${id}`, { method: 'DELETE' }),

    /** Materialise the item's next action as a Quest the scheduler plans. */
    schedule: (id: string, estimatedMinutes?: number) =>
      request<{ item: TrackerItem; quest: Quest }>(`/tracker/items/${id}/schedule`, {
        method: 'POST',
        body: JSON.stringify(estimatedMinutes ? { estimatedMinutes } : {}),
      }),
    unschedule: (id: string) =>
      request<TrackerItem>(`/tracker/items/${id}/schedule`, { method: 'DELETE' }),

    addReflection: (itemId: string, input: ReflectionCreate) =>
      request<TrackerReflection>(`/tracker/items/${itemId}/reflections`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    deleteReflection: (id: string) =>
      request<{ id: string }>(`/tracker/reflections/${id}`, { method: 'DELETE' }),

    createDomain: (input: { name: string; color?: string }) =>
      request<TrackerDomain>('/tracker/domains', { method: 'POST', body: JSON.stringify(input) }),
    updateDomain: (id: string, fields: { name?: string; color?: string }) =>
      request<TrackerDomain>(`/tracker/domains/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(fields),
      }),
    /** Whole new order in one call, so a reorder isn't N requests. */
    reorderDomains: (ids: string[]) =>
      request<TrackerDomain[]>('/tracker/domains/order', {
        method: 'PUT',
        body: JSON.stringify({ ids }),
      }),
    /** Items survive — their domain is nulled and they land in Unsorted. */
    deleteDomain: (id: string) =>
      request<{ id: string }>(`/tracker/domains/${id}`, { method: 'DELETE' }),

    addParkingLot: (text: string) =>
      request<ParkingLotEntry>('/tracker/parking-lot', {
        method: 'POST',
        body: JSON.stringify({ text }),
      }),
    deleteParkingLot: (id: string) =>
      request<{ id: string }>(`/tracker/parking-lot/${id}`, { method: 'DELETE' }),
    promoteParkingLot: (id: string, input: { domainId?: string | null } = {}) =>
      request<TrackerItem>(`/tracker/parking-lot/${id}/promote`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),

    /** Append-only by design: there is no update or delete. */
    addDecision: (text: string) =>
      request<DecisionLogEntry>('/tracker/decisions', {
        method: 'POST',
        body: JSON.stringify({ text }),
      }),

    updateInterview: (ordinal: 1 | 2 | 3, fields: { date?: string | null; notes?: string | null }) =>
      request<CasInterview>(`/tracker/interviews/${ordinal}`, {
        method: 'PATCH',
        body: JSON.stringify(fields),
      }),

    cas: () => request<CasProjection>('/tracker/cas'),

    getConfig: () =>
      request<{ config: TrackerConfigShape; overrides: TrackerOverrides }>('/tracker/config'),
    /** Takes a whole preset set — which is also what preset import posts. */
    saveConfig: (overrides: TrackerOverrides) =>
      request<{ config: TrackerConfigShape; overrides: TrackerOverrides }>('/tracker/config', {
        method: 'PUT',
        body: JSON.stringify(overrides),
      }),
    resetConfig: () =>
      request<{ config: TrackerConfigShape; overrides: TrackerOverrides }>('/tracker/config', {
        method: 'DELETE',
      }),

    export: (tier: ExportTier, since?: string | null) =>
      request<{ tier: ExportTier; markdown: string; chars: number }>(
        `/tracker/export?tier=${tier}${since ? `&since=${encodeURIComponent(since)}` : ''}`,
      ),
    /** All four tier sizes in one call, so the buttons can show them upfront. */
    exportSizes: () =>
      request<{ sizes: Record<ExportTier, number> }>('/tracker/export/sizes'),
    importPreview: (markdown: string) =>
      request<{ diff: ImportDiff; schema: number | null; tier: ExportTier | null }>(
        '/tracker/import/preview',
        { method: 'POST', body: JSON.stringify({ markdown }) },
      ),
    importApply: (markdown: string) =>
      request<ImportApplyResult>('/tracker/import/apply', {
        method: 'POST',
        body: JSON.stringify({ markdown }),
      }),
  },

  /**
   * Calendars the planner reads, and the two tokens a member can make. They
   * are separate on purpose: the personal token opens the whole account (the
   * inbox, the API, the connector); the feed token only shows the plan as a
   * calendar. Each is returned once, when made, and replacing one leaves the
   * other alone.
   */
  integrations: {
    get: () => request<IntegrationsState>('/integrations'),
    addCalendar: (name: string, url: string) =>
      request<CalendarSyncResult>('/integrations/calendars', { method: 'POST', body: JSON.stringify({ name, url }) }),
    syncCalendar: (id: string) =>
      request<CalendarSyncResult>(`/integrations/calendars/${id}/sync`, { method: 'POST', body: '{}' }),
    removeCalendar: (id: string) => request<{ id: string }>(`/integrations/calendars/${id}`, { method: 'DELETE' }),
    /** The personal access token (`fgpat_…`): create or replace. */
    createToken: () => request<{ token: string }>('/integrations/token', { method: 'POST', body: '{}' }),
    revokeToken: () => request<{ revoked: boolean }>('/integrations/token', { method: 'DELETE' }),
    /** The plan feed's token (`fgcal_…`): create or replace. Build the link with `planFeedUrl`. */
    createFeedToken: () => request<{ token: string }>('/integrations/feed-token', { method: 'POST', body: '{}' }),
    revokeFeedToken: () => request<{ revoked: boolean }>('/integrations/feed-token', { method: 'DELETE' }),
  },

  /** Activity log, permafile and AI bundle. `tz` is getTimezoneOffset(). */
  chronicle: {
    log: (days = 7) => request<ActivityEntry[]>(`/chronicle/log?days=${days}`),
    journal: (text: string, rating?: number) =>
      request<ActivityEntry>('/chronicle/journal', { method: 'POST', body: JSON.stringify({ text, rating }) }),
    /** What was written by hand, newest first. `before` pages back from the oldest entry shown. */
    journalPage: (before?: string) =>
      request<{ entries: JournalItem[]; hasMore: boolean }>(
        `/chronicle/journal${before ? `?before=${encodeURIComponent(before)}` : ''}`,
      ),
    editJournal: (id: string, text: string) =>
      request<JournalItem>(`/chronicle/journal/${id}`, { method: 'PATCH', body: JSON.stringify({ text }) }),
    deleteJournal: (id: string) => request<null>(`/chronicle/journal/${id}`, { method: 'DELETE' }),
    permafile: () => request<PermafileState>('/chronicle/permafile'),
    savePermafile: (body: string) =>
      request<{ changed: boolean; id?: string }>('/chronicle/permafile', { method: 'PUT', body: JSON.stringify({ body }) }),
    restorePermafile: (id: string) =>
      request<{ id: string }>(`/chronicle/permafile/restore/${id}`, { method: 'POST', body: '{}' }),
    // Ask the Guild (POST /chronicle/ask) is aiFeatures.askGuild: it asks first.
    bundle: (days = 7) =>
      request<{ markdown: string; chars: number; entries: number }>(
        `/chronicle/bundle?days=${days}&tz=${new Date().getTimezoneOffset()}`,
      ),
  },
};

// ─── Ask the Guild types ──────────────────────────────────────────────────────

/** Mirrors server lib/chronicle.ts. Actions are suggestions, never applied for you. */
export type GuildActionKind = 'park' | 'journal' | 'decision' | 'drop' | 'schedule';

export interface GuildAction {
  kind: GuildActionKind;
  label: string;
  text?: string;
  code?: string;
}

export interface GuildReply {
  answer: string;
  actions: GuildAction[];
  contextChars: number;
  days: number;
}

export const WEEKLY_REVIEW_QUESTION =
  'Write my weekly review. What actually moved, what stalled and why, what I should let go of, ' +
  'and the three things that matter most next week. Be concrete and use my item codes.';

// ─── Integration types ────────────────────────────────────────────────────────

export interface CalendarSourceInfo {
  id: string;
  name: string;
  /** Masked: host plus the tail of the path, never the secret URL. */
  host: string;
  lastSyncAt: string | null;
  lastError: string | null;
  eventCount: number;
}

export interface IntegrationsState {
  calendars: CalendarSourceInfo[];
  /** A personal access token exists. It powers the inbox, the API and the connector, and can change the whole account. */
  tokenEnabled: boolean;
  /** A plan feed link exists. Its token can read the plan as a calendar and nothing else. */
  feedEnabled: boolean;
  /**
   * When a calendar last asked for the plan with a link from before the feed
   * had its own token. Those links held the personal token and no longer
   * work. Null once the personal token has been replaced or turned off.
   */
  oldFeedLinkSeenAt: string | null;
}

export type CalendarSyncResult = { calendar: CalendarSourceInfo; count?: number; error?: string };

// ─── Chronicle types ──────────────────────────────────────────────────────────

export interface ActivityEntry {
  id: string;
  at: string;
  kind: string;
  line: string;
  subjectId: string | null;
}

export interface PermafileState {
  body: string;
  /** True when nothing has been saved yet and `body` is the starter template. */
  isTemplate: boolean;
  versions: Array<{ id: string; source: string; createdAt: string; chars: number }>;
}

// ─── Settings types ───────────────────────────────────────────────────────────

/**
 * Per-decision scoring weights for the timeline constructor. Each term is
 * normalized to [0,1] before weighting, so these are importance ratios.
 * Mirrors server scheduler/types.ts ScoreWeights.
 */
export interface ScoreWeights {
  energy: number;
  urgency: number;
  batch: number;
  prefHour: number;
  monotony: number;
  tedium: number;
  cooldown: number;
  session: number;
}

export interface WorkingHours {
  startHour: number;
  endHour: number;
}

/** When in the day the user is sharpest; picks the planner's energy curve. */
export type Chronotype = 'standard' | 'lark' | 'afternoon' | 'owl';

export interface SchedulerConfigShape {
  scoreWeights: ScoreWeights;
  workingHours: WorkingHours;
  horizonDays: number;
  softMaxBlockMin: number;
  chronotype: Chronotype;
}

// ─── Schedule types ───────────────────────────────────────────────────────────

/**
 * A time the member is busy: once on `date` ('YYYY-MM-DD'), or every week on
 * `days` (0 = Sunday to 6 = Saturday). Minutes from the member's local midnight.
 */
export interface BusyEntry {
  id: string;
  title: string;
  startMin: number;
  endMin: number;
  date?: string;
  days?: number[];
}

export type BusyEntryInput =
  | { title: string; startMin: number; endMin: number; date: string }
  | { title: string; startMin: number; endMin: number; days: number[] };

export interface ScheduleBlock {
  id: string;
  start: string;
  end: string;
  durationMin: number;
  /** `calendar`: a fixed time from a calendar or a busy entry (see `source`). */
  type: 'work' | 'break' | 'fixed' | 'buffer' | 'calendar';
  /** Where a fixed time came from: 'busy' for a busy entry the member made. */
  source?: string;
  /** The busy entry a `source: 'busy'` block shows. */
  busyId?: string;
  taskId: string | null;
  locked: boolean;
  note: string | null;
  /** Plain-language "why now" for work blocks, e.g. "Due tomorrow · this finishes it" (48 characters at most). */
  reason?: string | null;
  /** Minutes of its quest's logged or timed work inside this block, for past and under-way work blocks (round 4). */
  workedMin?: number;
}

export interface FeasibilityIssue {
  taskId: string;
  shortfallMin: number;
  suggestions: string[];
}

/** The gap between two quests, and the long break: its length (0 = none) and the work that earns one. Minutes. */
export interface PlanRests {
  gapMin: number;
  breakMin: number;
  breakEveryMin: number;
}

export interface AvailableTime {
  minutes: number;
  until: string | null;
  set: boolean;
  /** When the window starts (ISO): the work start while it is still ahead, else now. */
  from?: string;
  /** Busy, calendar and fixed minutes inside the window. `minutes` still counts the whole window. */
  busyMin?: number;
}

/** The server's own count of today (todaySummary.ts): what the Plan's free-time card reads. */
export interface TodaySummary {
  dayOff: boolean;
  availableMin: number;
  plannedMin: number;
  openMin: number;
  usedShare: number;
  waitingMin: number;
  canFill: boolean;
  /** Minutes of focus and hours logged today, in the member's day. */
  loggedMin?: number;
  /** Busy, calendar and fixed minutes inside today's window. */
  busyMin?: number;
  /** Quests finished today (at their estimate, or their logged minutes if more) plus minutes logged on open quests. Passed time never counts. */
  doneMin?: number;
  /** `doneMin` plus the work planned ahead today: "N% done" is doneMin / goalMin. */
  goalMin?: number;
  /** Why today holds fewer minutes than its free time: the energy cap, or a held day. */
  limit?: 'energy' | 'held' | null;
}

export interface PlanDay {
  /** Local `YYYY-MM-DD`. */
  date: string;
  dayOff: boolean;
  /** The meal break the planner keeps free that day (ISO), if any. */
  meal?: { start: string; end: string } | null;
}

export interface ScheduleResponse {
  schedule: ScheduleBlock[];
  /** Every quest a block belongs to, steps and stragglers included (GET /quests has only open main quests). */
  quests?: Quest[];
  /** The time today's quests may run for, from now. `set` when the slider chose it rather than the working hours. */
  available?: AvailableTime;
  /** The rests the plan was made with; set from the Route's menu. */
  rests?: PlanRests;
  feasibilityReport: { ok: boolean; issues: FeasibilityIssue[] };
  generatedAt: string | null;
  insights?: PlanInsights | null;
  summary?: { today: TodaySummary };
  /** The plan's days, with the days off marked. */
  days?: PlanDay[];
}

/** Mirrors server lib/scheduler/insights.ts: what the plan can't say by itself. */
export interface PlanInsights {
  overdue: Array<{ id: string; title: string; daysOverdue: number }>;
  capacity: { working: number; routines: number; calendar: number; quests: number };
  backlog: { undatedMin: number; plannedThisWeekMin: number; weeksToClear: number | null } | null;
  hoursSuggestion: { startHour: number; endHour: number; reason: string } | null;
  calibration: { global: number; byCategory: Record<string, number>; sample: number } | null;
  notes: string[];
}

export interface EnergyTracePoint {
  time: string;
  meter: number;
}

export type ScheduleEdit =
  | { kind: 'move_block'; blockId: string; newStart: string }
  | { kind: 'swap_blocks'; aId: string; bId: string }
  /** A drag to a new place in the order: just before one block, or just after another. */
  | { kind: 'reorder_block'; blockId: string; beforeId?: string; afterId?: string }
  | { kind: 'delete_block'; blockId: string }
  | { kind: 'pin_block'; blockId: string }
  | { kind: 'unpin_block'; blockId: string };

export interface DailyFiller {
  id: string;
  name: string;
  durationMin: number;
  preferredHour: number | null;
  enabled?: boolean;
}

// ─── Tracker types ────────────────────────────────────────────────────────────
//
// Mirrors server/src/lib/tracker/*. The five statuses are a fixed DB enum
// because behaviour depends on them (active cap, export exclusions); only
// their labels are user-editable, which is what `statusLabels` carries.

export const TRACKER_STATUSES = ['TODO', 'ACTIVE', 'BLOCKED', 'DONE', 'DROPPED'] as const;
export type TrackerStatus = (typeof TRACKER_STATUSES)[number];

export const CAS_STRANDS = ['creativity', 'activity', 'service'] as const;
export type CasStrand = (typeof CAS_STRANDS)[number];

/** IB learning outcomes are numbered 1..7. */
export const LEARNING_OUTCOMES = [1, 2, 3, 4, 5, 6, 7] as const;

export type ExportTier = 'compact' | 'working' | 'full' | 'archive';

export interface TrackerReflection {
  id: string;
  itemId: string;
  text: string;
  date: string;
  loTags: number[];
  mediaUrl: string | null;
  createdAt: string;
}

export interface TrackerDomain {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
}

export interface TrackerItem {
  id: string;
  code: string;
  domainId: string | null;
  title: string;
  status: TrackerStatus;
  /** Physical first step, not a topic. Shown more prominently than the title. */
  nextAction: string | null;
  notes: string | null;
  dueDate: string | null;
  /** Set once the next action has been materialised as a Quest. */
  questId: string | null;
  /** Non-empty ⇒ CAS-tagged, which is also what exempts it from the cap. */
  casStrands: CasStrand[];
  learningOutcomes: number[];
  isCourseworkLinked: boolean;
  casStartDate: string | null;
  casEndDate: string | null;
  isCasProject: boolean;
  hours: number | null;
  completedAt: string | null;
  droppedAt: string | null;
  createdAt: string;
  updatedAt: string;
  domain: { name: string } | null;
  reflections: TrackerReflection[];
}

export interface ParkingLotEntry {
  id: string;
  text: string;
  promotedToCode: string | null;
  createdAt: string;
}

export interface DecisionLogEntry {
  id: string;
  text: string;
  decidedAt: string;
  createdAt: string;
}

export interface CasInterview {
  id: string;
  ordinal: number;
  date: string | null;
  notes: string | null;
}

export interface TrackerRequiredFields {
  nextActionForActive: boolean;
  domain: boolean;
  dueDate: boolean;
}

export interface TrackerConfigShape {
  activeCap: number;
  statusLabels: Record<TrackerStatus, string>;
  codePrefixes: string[];
  requiredFields: TrackerRequiredFields;
  reviewCadenceDays: number;
  reviewPrompts: string[];
  showHours: boolean;
}

/** Only the fields the user actually changed; everything else falls back. */
export type TrackerOverrides = Partial<{
  activeCap: number;
  statusLabels: Partial<Record<TrackerStatus, string>>;
  codePrefixes: string[];
  requiredFields: Partial<TrackerRequiredFields>;
  reviewCadenceDays: number;
  reviewPrompts: string[];
  showHours: boolean;
}>;

export interface TrackerBootstrap {
  config: TrackerConfigShape;
  domains: TrackerDomain[];
  items: TrackerItem[];
  parkingLot: ParkingLotEntry[];
  decisions: DecisionLogEntry[];
  interviews: CasInterview[];
  /** Resolved quests for items that have been scheduled; may be shorter
   *  than the set of linked ids if a quest was deleted from the feed. */
  linkedQuests: Array<{ id: string; title: string; status: string }>;
  /** ACTIVE items counting against the cap — CAS-tagged ones are exempt. */
  activeUsed: number;
}

export interface TrackerItemCreate {
  title: string;
  domainId?: string | null;
  status?: TrackerStatus;
  nextAction?: string | null;
  notes?: string | null;
  dueDate?: string | null;
  codePrefix?: string;
  casStrands?: CasStrand[];
  learningOutcomes?: number[];
  isCourseworkLinked?: boolean;
  casStartDate?: string | null;
  casEndDate?: string | null;
  isCasProject?: boolean;
  hours?: number | null;
}

/** Every field optional: PATCH asserts only what it sends. */
export type TrackerItemUpdate = Partial<Omit<TrackerItemCreate, 'codePrefix'>>;

export interface ReflectionCreate {
  text: string;
  date?: string;
  loTags?: number[];
  mediaUrl?: string | null;
}

// ─── CAS projections ──────────────────────────────────────────────────────────

export interface MatrixCell {
  outcome: number;
  strand: CasStrand;
  /** Item codes supplying evidence for this pairing. */
  codes: string[];
}

export interface CoverageMatrix {
  outcomes: number[];
  strands: CasStrand[];
  cells: MatrixCell[];
  /** Outcomes with no evidence in any strand — the gaps worth acting on. */
  uncoveredOutcomes: number[];
  coveredCount: number;
  totalCells: number;
}

export interface StrandBalance {
  strand: CasStrand;
  itemCount: number;
  daysSinceLastActivity: number | null;
  totalDurationDays: number;
  /** Only present when the optional hours field is switched on. */
  totalHours?: number;
}

export interface CasProjection {
  matrix: CoverageMatrix;
  balance: StrandBalance[];
  conflicts: Array<{ code: string; title: string }>;
  interviews: CasInterview[];
}

// ─── Markdown import ──────────────────────────────────────────────────────────

export interface FieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

/** Incoming item as parsed from markdown — every field may be unasserted. */
export interface MdItem {
  code: string;
  title: string;
  status: TrackerStatus;
  domain?: string | null;
  nextAction?: string | null;
  dueDate?: string | null;
  casStrands?: CasStrand[];
}

export interface ImportDiff {
  creates: MdItem[];
  updates: Array<{ code: string; changes: FieldChange[]; incoming: MdItem }>;
  /** In the import and identical — nothing to do. */
  unchanged: string[];
  /** In the app but absent from the import. Reported, never deleted. */
  untouched: string[];
  warnings: string[];
}

export interface ImportApplyResult {
  created: number;
  updated: number;
  unchanged: number;
  untouched: number;
  warnings: string[];
}

// ─── Quest manifest (bulk import and export) ──────────────────────────────────
// The tree is `ManifestQuest` in lib/manifest.ts; the server's copy of the
// shape is server/src/lib/questImport.ts.

import type { ManifestQuest } from './manifest';
import type { RepeatRule } from './repeat';
import { ASK_DAYS, answererFrom, withAiConsent } from './aiConsent';

export interface ManifestCounts {
  quests: number;
  steps: number;
  hourLogs: number;
  routines: number;
}

export const manifestApi = {
  /** All of it or none of it: one transaction on the server. */
  import: (quests: ManifestQuest[]) =>
    request<ManifestCounts & { created: number }>('/manifest/import', { method: 'POST', body: JSON.stringify({ quests }) }),
  /** Every unfinished quest, with its steps. */
  export: () => request<{ quests: ManifestQuest[]; count: number }>('/manifest/export'),
};

// ─── Your AI (providers connected with the person's own API key) ──────────────
// Server: routes/ai.ts. A key goes up once and never comes back: a connection
// is known by its provider, its model and the last four characters of the key.

export interface AiProvider {
  id: string;
  /** What people call it: Claude, ChatGPT, Gemini. */
  name: string;
  /** Who bills for it. */
  company: string;
  /** The line under the name in the list. */
  tagline: string;
  /** Where a key is made; empty for "Another provider". */
  keyUrl: string;
  note: string;
  needsBaseUrl: boolean;
}

export interface AiConnection {
  provider: string;
  model: string;
  keyHint: string;
  baseUrl: string | null;
  /** The one the Guild's AI features run on. */
  inUse: boolean;
  lastUsedAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface AiState {
  providers: AiProvider[];
  connections: AiConnection[];
  /** Set when the server has a Claude key of its own. */
  builtIn: string | null;
  /** Who answers right now, in words; null when no AI feature can run. */
  inUse: string | null;
  /** False when the server cannot keep a key safely (no secret to seal it with): connecting is refused. */
  canStore: boolean;
}

export type AiTestResult = { ok: true; reply: string; ms: number; via: string } | { ok: false; error: string; code: string; ms: number };

export const aiApi = {
  get: () => request<AiState>('/ai'),
  connect: (provider: string, apiKey: string, baseUrl?: string) =>
    request<AiState & { models: string[]; provider: string }>('/ai/connections', {
      method: 'POST',
      body: JSON.stringify({ provider, apiKey, ...(baseUrl ? { baseUrl } : {}) }),
    }),
  models: (provider: string) => request<{ models: string[] }>(`/ai/connections/${provider}/models`),
  update: (provider: string, change: { model?: string; isDefault?: true }) =>
    request<AiState>(`/ai/connections/${provider}`, { method: 'PATCH', body: JSON.stringify(change) }),
  remove: (provider: string) => request<AiState>(`/ai/connections/${provider}`, { method: 'DELETE' }),
  test: (provider: string) => request<AiTestResult>(`/ai/connections/${provider}/test`, { method: 'POST', body: '{}' }),
  // The list writer (POST /ai/manifest) is aiFeatures.writeQuestList: it asks first.
};

// ─── The AI features: the member's text to a third-party AI ───────────────────
// Each one passes the consent gate (lib/aiConsent.ts) before its request is
// made. The requests are written only here, inside the gate, and nothing
// else in this file reaches those three routes (aiConsent.test.ts checks).

export type BreakDownResult = { suggestions: Array<{ title: string; estimatedMinutes: number; rationale: string }> };

/** Who would answer, read fresh each time: the member may have changed their AI since. */
const currentAnswerer = async () => answererFrom(await request<AiState>('/ai'));

export const aiFeatures = {
  /** Steps for a quest, suggested by the AI in use. Throws AiConsentDeclined on Not now. */
  breakDown: (questId: string) =>
    withAiConsent('breakDown', currentAnswerer, () =>
      request<BreakDownResult>(`/quests/${encodeURIComponent(questId)}/decompose`, { method: 'POST', body: '{}' }),
    ),
  /** Ask the Guild, over the last ASK_DAYS days (the prompt says how many). Throws AiConsentDeclined on Not now. */
  askGuild: (question: string) =>
    withAiConsent('askGuild', currentAnswerer, () =>
      request<GuildReply>('/chronicle/ask', {
        method: 'POST',
        body: JSON.stringify({ question, days: ASK_DAYS, tz: new Date().getTimezoneOffset() }),
      }),
    ),
  /** Notes in, a quest manifest out, written by the AI in use. Throws AiConsentDeclined on Not now. */
  writeQuestList: (notes: string, guide: string) =>
    withAiConsent('questList', currentAnswerer, () =>
      request<{ text: string; via: string }>('/ai/manifest', { method: 'POST', body: JSON.stringify({ notes, guide }) }),
    ),
};

// ─── Devices (the iOS app's sign-in) ──────────────────────────────────────────
// The website asks for a one-time code for a PKCE challenge (link); the app
// trades code + verifier for a long-lived device token (token) and sends it
// as its bearer from then on. Server: routes/devices.ts.

export interface DeviceLinkCode {
  code: string;
  expiresInSec: number;
  /**
   * How to hand the code to the app: its `focusguild://` scheme, or the
   * Universal Link on the API's host. An older server does not send it;
   * absent means `scheme`.
   */
  via?: 'universal' | 'scheme';
}

export interface DeviceToken {
  /** `fgd_…`; the app's bearer token. */
  token: string;
  deviceId: string;
  clerkId: string;
}

export interface Device {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  /** The device this request came from. */
  current: boolean;
}

export const devicesApi = {
  /** The website, signed in: a code for the app that sent this challenge. */
  link: (challenge: string, name = 'iPhone') =>
    request<DeviceLinkCode>('/devices/link', { method: 'POST', body: JSON.stringify({ challenge, name }) }),
  /** The app, before it has any identity: code + verifier for a device token. Fails with INVALID_LINK. */
  token: (code: string, verifier: string) =>
    request<DeviceToken>('/devices/token', { method: 'POST', body: JSON.stringify({ code, verifier }) }, { anonymous: true }),
  list: () => request<Device[]>('/devices'),
  /** Sign out: revokes the token this request carries. */
  revokeCurrent: () => request<{ revoked: true }>('/devices/current', { method: 'DELETE' }),
  revoke: (id: string) => request<{ revoked: true }>(`/devices/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
