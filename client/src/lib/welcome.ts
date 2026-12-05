/**
 * The welcome guide on Today, remembered on this device:
 *
 *   - hidden: the member closed it (for every member on this device, as before);
 *   - started: it was shown to this member as a newcomer, so it stays up
 *     after the first quest, with step 1 ticked (N4.4);
 *   - plan seen: this member opened the Plan or started a block, which ticks
 *     step 3. The guide goes once steps 2 and 3 are both done.
 *
 * A member who never saw the guide as a newcomer (everyone from before
 * round 4) never gets it: `started` is only set while they have nothing yet.
 */
const HIDDEN_KEY = 'fg:welcome-hidden';
const startedKey = (userId: string) => `fg:welcome-started:${userId}`;
const planSeenKey = (userId: string) => `fg:welcome-plan-seen:${userId}`;

function read(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function write(key: string): void {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // A private window: remembered for this visit only.
  }
}

/** Listeners told when step 3 ticks, so Today re-reads it without a reload. */
const listeners = new Set<() => void>();

export function welcomeHidden(): boolean {
  return read(HIDDEN_KEY);
}

export function hideWelcome(): void {
  write(HIDDEN_KEY);
}

export function welcomeStarted(userId: string): boolean {
  return read(startedKey(userId));
}

export function markWelcomeStarted(userId: string): void {
  write(startedKey(userId));
}

export function planSeen(userId: string): boolean {
  return read(planSeenKey(userId));
}

/** The member opened the Plan or started a block: step 3 of the guide is done. */
export function markPlanSeen(userId: string | null | undefined): void {
  if (!userId || planSeen(userId)) return;
  write(planSeenKey(userId));
  for (const l of listeners) l();
}

export function subscribePlanSeen(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * Whether Today shows the guide. `newcomer`: the member has nothing yet (no
 * quests, routines, XP or finished quests). Once started it stays until the
 * energy check is done and the Plan has been seen, or until it is closed.
 * (Not before step 1: a newcomer with nothing jotted still sees it.)
 */
export function showWelcome(input: {
  hidden: boolean;
  newcomer: boolean;
  started: boolean;
  checkedIn: boolean;
  planSeen: boolean;
}): boolean {
  if (input.hidden) return false;
  // Nothing jotted yet: step 1 is still to do.
  if (input.newcomer) return true;
  if (!input.started) return false;
  return !(input.checkedIn && input.planSeen);
}
