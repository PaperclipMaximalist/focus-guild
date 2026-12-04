/**
 * The words on the Late quests page's bulk button and its notice, kept out of
 * the page so they are tested. With one late quest there is no "all": the
 * button reads "Move to Fri, Dec 11", not "Push all 1 to Fri, Dec 11" (N3.5).
 */

/** The bulk button at rest. `to` is the date label (pushDate.ts pushLabel). */
export function bulkMoveLabel(count: number, to: string): string {
  return count === 1 ? `Move to ${to}` : `Move all ${count} to ${to}`;
}

/** The bulk button once armed, asking for the second tap. */
export function bulkMoveArmed(count: number): string {
  return count === 1 ? 'Tap again to move it' : `Tap again to move all ${count}`;
}

/** The notice after every quest moved. */
export function bulkMovedNotice(count: number, to: string): { title: string; sub: string } {
  return count === 1
    ? { title: `Moved to ${to}`, sub: 'It is back on time.' }
    : { title: `Moved all ${count}`, sub: `All ${count} moved to ${to}.` };
}
