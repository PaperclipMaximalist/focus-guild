/**
 * Rolled-up logged minutes (round 5, contract 6, the director's decision 4):
 * a quest's own `actualMinutes` plus those of every quest beneath it, at any
 * depth, whatever their status. Quest rows then show the minutes focused on
 * their steps too. Pure: it walks the member's quest rows (one query) in
 * memory, never one query per quest.
 */

export interface ActualRow {
  id: string;
  parentQuestId: string | null;
  actualMinutes: number | null;
}

/** For each of `rootIds`, its own actualMinutes plus all its descendants'. */
export function rolledUpActualMinutes(rows: readonly ActualRow[], rootIds: readonly string[]): Map<string, number> {
  const children = new Map<string, ActualRow[]>();
  const byId = new Map<string, ActualRow>();
  for (const r of rows) {
    byId.set(r.id, r);
    if (!r.parentQuestId) continue;
    const list = children.get(r.parentQuestId);
    if (list) list.push(r);
    else children.set(r.parentQuestId, [r]);
  }
  const own = (r: ActualRow | undefined) => Math.max(0, Number.isFinite(r?.actualMinutes) ? (r!.actualMinutes as number) : 0);
  const out = new Map<string, number>();
  for (const root of rootIds) {
    let total = own(byId.get(root));
    const seen = new Set<string>([root]);
    const stack = [...(children.get(root) ?? [])];
    while (stack.length) {
      const r = stack.pop()!;
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      total += own(r);
      stack.push(...(children.get(r.id) ?? []));
    }
    out.set(root, total);
  }
  return out;
}
