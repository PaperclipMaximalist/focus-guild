/**
 * The quest manifest, server side: what an import may carry, the rows it
 * becomes, and the same shape read back out for an export.
 *
 * A manifest is a list of quests, each with optional steps, three tiers deep
 * at most. People write it as text (one quest per line, steps indented; the
 * grammar is `client/src/lib/quickAdd.ts` for a line and
 * `client/src/lib/manifest.ts` for the page) and the client sends the parsed
 * tree here, so the preview it showed and what gets created cannot disagree.
 * A program can skip the text and post the tree itself. Both forms are
 * specified in `docs/QUEST_MANIFEST.md`.
 *
 * A quest carries only what was said about it. Whatever is left out is left
 * unset, and the column defaults and the planner's own defaults apply, exactly
 * as for a quest made in the editor. Nothing is inherited from a parent.
 *
 * Capped, and written in one transaction by the route: a half-finished import
 * of 40 quests would be worse than a clean failure. (A bulk import shipped in
 * May once wedged production; this one is all-or-nothing.)
 *
 * Everything here is pure; `routes/manifest.ts` does the reading and writing.
 */

import { z } from 'zod';
import { UNREADABLE, fieldSentence, type FieldRules, type IssueLike } from './humanError.js';
import { RepeatRuleSchema } from './questRules.js';
import { parseRepeat } from './scheduler/repeat.js';

/** Main quest, step, sub-step. The same number as `MAX_QUEST_DEPTH` in `lib/questTree.ts`. */
export const MAX_TIERS = 3;
/** Quests and steps together, in one import. */
export const MAX_IMPORT = 200;
/**
 * An hour log is a quest with no estimate: `estimatedMinutes` is 0 and the
 * running total is `actualMinutes`. `lib/hourLog.ts` owns that convention
 * (`isOpenEnded`); this value must stay equal to its own.
 *
 * Time an hour log arrives with goes into the total and nowhere else. It is
 * not given an entry: an entry has a day, the manifest does not say which, and
 * one stamped with the moment of the import would count as hours done today.
 */
export const OPEN_ENDED_MINUTES = 0;

const fields = {
  title: z.string().trim().min(1).max(280),
  estimatedMinutes: z.number().int().min(1).max(100 * 60).optional(),
  /** An hour log: no estimate, time is written down as it is spent. */
  trackHours: z.boolean().optional(),
  /** Time already put in. On an hour log it is the opening total. */
  loggedMinutes: z.number().int().min(1).max(100_000).optional(),
  deadline: z.string().datetime({ offset: true }).nullable().optional(),
  priorityTier: z.enum(['LOW', 'MED', 'HIGH']).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  mentalLoad: z.number().int().min(1).max(10).optional(),
  impact: z.number().int().min(1).max(10).optional(),
  category: z.enum(['deep_work', 'comms', 'admin', 'creative']).optional(),
  preferredHour: z.number().int().min(0).max(23).optional(),
  minChunkMin: z.number().int().min(5).max(480).optional(),
  maxChunkMin: z.number().int().min(5).max(480).optional(),
  tediousness: z.number().min(0).max(1).optional(),
  setupCost: z.number().min(0).max(1).optional(),
  urgencyMult: z.number().min(0).max(5).optional(),
  isRecurring: z.boolean().optional(),
  /**
   * A routine's days, exactly as POST /quests takes them: weekly on some days
   * (every N weeks), or every N days. Null or left out: every day. A rule
   * makes the quest a routine; `isRecurring: false` with a rule is refused.
   */
  repeat: RepeatRuleSchema.nullable().optional(),
  /** Done in one sitting, never split into pieces. */
  oneSitting: z.boolean().optional(),
  /** The line of the pasted text it came from (1-based), so a problem can name it. Not stored. */
  line: z.number().int().min(1).optional(),
};

// Strict, so a fourth tier (or a misspelt key) is refused rather than dropped without a word.
const Tier3 = z.object(fields).strict();
const Tier2 = z.object({ ...fields, steps: z.array(Tier3).optional() }).strict();
const Tier1 = z.object({ ...fields, steps: z.array(Tier2).optional() }).strict();

export type ManifestQuest = z.infer<typeof Tier3> & { steps?: ManifestQuest[] };

/** A routine: said so, or given repeat days. */
const isRoutine = (q: ManifestQuest) => q.isRecurring ?? (q.repeat !== undefined && q.repeat !== null);

/** Every quest in the tree with where it sits, parents before their steps. */
function walk(
  quests: ManifestQuest[],
  visit: (q: ManifestQuest, at: { path: Array<string | number>; tier: number; parent: ManifestQuest | null }) => void,
  path: Array<string | number> = ['quests'],
  tier = 1,
  parent: ManifestQuest | null = null,
): void {
  quests.forEach((q, i) => {
    const here = [...path, i];
    visit(q, { path: here, tier, parent });
    if (q.steps?.length) walk(q.steps, visit, [...here, 'steps'], tier + 1, q);
  });
}

export function countQuests(quests: ManifestQuest[]): number {
  let n = 0;
  walk(quests, () => {
    n += 1;
  });
  return n;
}

const Body = z
  .object({
    quests: z.array(Tier1).min(1),
    /** Check the manifest and report what it would make, without making it. */
    dryRun: z.boolean().optional(),
  })
  .superRefine((body, ctx) => {
    const total = countQuests(body.quests);
    if (total > MAX_IMPORT) {
      ctx.addIssue({
        code: 'custom',
        path: [],
        message: `This list has ${total} quests and steps, and one import takes at most ${MAX_IMPORT}. Split it in two.`,
      });
    }
    walk(body.quests, (q, { path, parent }) => {
      const no = (message: string) => ctx.addIssue({ code: 'custom', path, message });
      if (q.minChunkMin !== undefined && q.maxChunkMin !== undefined && q.minChunkMin > q.maxChunkMin) {
        no('Its shortest session is longer than its longest session.');
      }
      // The same rules POST /quests keeps: an hour log and a routine stand alone.
      if (q.isRecurring === false && q.repeat) no('It has repeat days but is set not to repeat.');
      if (q.trackHours) {
        if (q.estimatedMinutes !== undefined) no('An hour log has no length: give it track:hours or a length, not both.');
        if (isRoutine(q)) no('An hour log cannot also repeat.');
        if (parent) no('An hour log cannot be a step of another quest.');
        if (q.steps?.length) no('An hour log cannot have steps.');
      }
      if (isRoutine(q)) {
        if (parent) no('A routine cannot be a step of another quest.');
        if (q.steps?.length) no('A routine cannot have steps.');
      }
    });
  });

/** What a member calls each setting of a quest in the manifest. */
export const MANIFEST_FIELDS: FieldRules = {
  title: { label: 'The title', rule: 'between 1 and 280 characters' },
  estimatedMinutes: { label: 'The length', rule: 'a whole number of minutes between 1 and 6000' },
  trackHours: { label: 'track:hours', rule: 'on or off' },
  loggedMinutes: { label: 'The time already spent', rule: 'a whole number of minutes between 1 and 100000' },
  deadline: { label: 'The deadline', rule: 'a date and time' },
  priorityTier: { label: 'The priority', rule: 'high, medium or low' },
  tags: { label: 'The tags', rule: 'up to 10 words of at most 40 characters' },
  mentalLoad: { label: 'The mental load', rule: 'a whole number from 1 to 10' },
  impact: { label: 'The impact', rule: 'a whole number from 1 to 10' },
  category: { label: 'The category', rule: 'deep work, comms, admin or creative' },
  preferredHour: { label: 'The preferred hour', rule: 'a whole number from 0 to 23' },
  minChunkMin: { label: 'The shortest session', rule: 'a whole number of minutes between 5 and 480' },
  maxChunkMin: { label: 'The longest session', rule: 'a whole number of minutes between 5 and 480' },
  tediousness: { label: 'The tediousness', rule: 'a number from 0 to 1' },
  setupCost: { label: 'The warm-up', rule: 'a number from 0 to 1' },
  urgencyMult: { label: 'The urgency', rule: 'a number from 0 to 5' },
  isRecurring: { label: 'Repeat', rule: 'on or off' },
  repeat: {
    label: 'The repeat days',
    rule: 'some days of the week (every N weeks), or every N days from a date',
  },
  oneSitting: { label: 'One sitting', rule: 'on or off' },
  line: { label: 'The line number', rule: 'a whole number, at least 1' },
};

/** The quest at a path such as ['quests', 0, 'steps', 2], with its place in reading order (1-based). */
function questAt(body: unknown, path: ReadonlyArray<PropertyKey>): { quest: Record<string, unknown> | null; ordinal: number | null; depth: number } {
  const list = (body as { quests?: unknown } | null)?.quests;
  if (!Array.isArray(list) || path[0] !== 'quests' || typeof path[1] !== 'number') return { quest: null, ordinal: null, depth: 0 };
  // Walk the raw tree in reading order (parents before their steps), counting.
  let ordinal = 0;
  let found: { quest: Record<string, unknown>; ordinal: number } | null = null;
  const target = path.slice(1);
  let depth = 0;
  const visit = (items: unknown[], at: PropertyKey[]) => {
    items.forEach((item, i) => {
      ordinal += 1;
      const here = [...at, i];
      const q = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      // The longest prefix of the path that is a quest is the one the problem is on.
      if (here.length <= target.length && here.every((p, k) => p === target[k]) && here.length > depth) {
        found = { quest: q, ordinal };
        depth = here.length;
      }
      if (Array.isArray(q['steps'])) visit(q['steps'] as unknown[], [...here, 'steps']);
    });
  };
  visit(list, []);
  const f = found as { quest: Record<string, unknown>; ordinal: number } | null;
  return { quest: f?.quest ?? null, ordinal: f?.ordinal ?? null, depth };
}

/** "Line 7 (Write the report)" when the client said which line, else "Quest 3 (Write the report)". */
function whereIs(quest: Record<string, unknown> | null, ordinal: number | null): string {
  const line = quest?.['line'];
  const title = typeof quest?.['title'] === 'string' ? quest['title'].trim().slice(0, 60) : '';
  const name = typeof line === 'number' && Number.isInteger(line) && line > 0 ? `Line ${line}` : `Quest ${ordinal ?? '?'}`;
  return title ? `${name} (${title})` : name;
}

/** One plain sentence for one issue, naming the quest it is on by number. */
function plainIssue(issue: IssueLike & { message?: string; keys?: string[] }, body: unknown): string {
  const path = issue.path;
  if (path.length === 0) return issue.code === 'custom' && issue.message ? issue.message : UNREADABLE;
  if (path[0] === 'dryRun') return 'dryRun must be true or false.';
  if (path[0] !== 'quests') return 'The import had a setting this app does not know. Reload the page and try again.';
  if (path.length === 1) {
    if (issue.code === 'too_small') return 'The list is empty. Write at least one quest.';
    return 'The list of quests could not be read. Reload the page and try again.';
  }
  const { quest, ordinal, depth } = questAt(body, path);
  const where = whereIs(quest, ordinal);
  // Where in the quest: the key just after the quest's own path.
  const rest = path.slice(1 + depth);
  const key = typeof rest[0] === 'string' ? rest[0] : null;
  let sentence: string;
  if (issue.code === 'custom' && issue.message) sentence = issue.message;
  else if (issue.code === 'unrecognized_keys') {
    const keys = issue.keys ?? [];
    // A `steps` key where none is allowed is a fourth tier, and should be called that.
    sentence = keys.includes('steps')
      ? `Steps go ${MAX_TIERS} tiers deep at most, and this one has steps of its own.`
      : `It has a setting this app does not know (${keys.join(', ')}).`;
  } else if (!key) sentence = 'It could not be read as a quest.';
  else sentence = fieldSentence(key, issue, MANIFEST_FIELDS);
  return `${where}: ${sentence}`;
}

/**
 * The manifest as POST /manifest/import takes it. A body it cannot accept
 * fails with issues whose messages are already plain sentences naming the
 * quest by its line (or its place in the list) — see `describeIssues`.
 */
export const ManifestSchema = z.unknown().transform((body, ctx) => {
  const r = Body.safeParse(body);
  if (r.success) return r.data;
  for (const issue of r.error.issues) {
    ctx.addIssue({ code: 'custom', path: [...issue.path] as Array<string | number>, message: plainIssue(issue as IssueLike, body) });
  }
  return z.NEVER;
});

/**
 * The issues as plain sentences a person (or the model that wrote the
 * manifest) can act on, each naming its line: "Line 4 (Read ch. 3): The
 * length must be a whole number of minutes between 1 and 6000." The first
 * few, then a count of the rest.
 */
export function describeIssues(error: z.ZodError): string {
  const seen = new Set<string>();
  const sentences: string[] = [];
  for (const i of error.issues) {
    if (seen.has(i.message)) continue;
    seen.add(i.message);
    sentences.push(i.message);
  }
  if (sentences.length > 5) {
    const more = sentences.length - 5;
    return `${sentences.slice(0, 5).join(' ')} And ${more} more thing${more === 1 ? '' : 's'} to fix.`;
  }
  return sentences.join(' ') || UNREADABLE;
}

export interface ManifestRows {
  /** Quest rows, parents before their steps, so they can be created in order. */
  rows: Array<Record<string, unknown> & { id: string; userId: string; title: string; parentQuestId: string | null }>;
  counts: { quests: number; steps: number; hourLogs: number; routines: number };
}

/**
 * One quest row per quest in the manifest. Only what the manifest said is set.
 *
 * Each row is stamped a millisecond after the one before. Lists are read back
 * oldest first, and rows written in one transaction would otherwise all carry
 * the transaction's single timestamp, leaving the order of steps to chance.
 */
export function manifestRows(userId: string, quests: ManifestQuest[], newId: () => string, now: Date = new Date()): ManifestRows {
  const out: ManifestRows = { rows: [], counts: { quests: 0, steps: 0, hourLogs: 0, routines: 0 } };
  const ids = new Map<ManifestQuest, string>();
  walk(quests, (q, { parent }) => {
    const id = newId();
    const createdAt = new Date(now.getTime() + out.rows.length);
    ids.set(q, id);
    const { title, estimatedMinutes, trackHours, loggedMinutes, deadline, tags, steps: _steps, isRecurring: _r, repeat, line: _line, ...said } = q;
    const routine = isRoutine(q);
    // Stored the way POST /quests stores it: a rule that means "every day" is none.
    const rule = routine ? parseRepeat(repeat) : null;
    out.rows.push({
      id,
      userId,
      title,
      estimatedMinutes: trackHours ? OPEN_ENDED_MINUTES : (estimatedMinutes ?? 30),
      deadline: deadline ? new Date(deadline) : null,
      tags: tags ?? [],
      status: 'ACTIVE',
      parentQuestId: parent ? ids.get(parent)! : null,
      createdAt,
      ...(loggedMinutes ? { actualMinutes: loggedMinutes } : {}),
      ...(routine ? { isRecurring: true } : {}),
      ...(rule ? { repeat: rule } : {}),
      ...said,
    });
    if (parent) out.counts.steps += 1;
    else if (trackHours) out.counts.hourLogs += 1;
    else if (routine) out.counts.routines += 1;
    else out.counts.quests += 1;
  });
  return out;
}

/** The columns an export reads. */
export interface ExportRow {
  id: string;
  parentQuestId: string | null;
  title: string;
  estimatedMinutes: number;
  actualMinutes: number | null;
  deadline: Date | null;
  priorityTier: 'LOW' | 'MED' | 'HIGH';
  tags: string[];
  mentalLoad: number;
  impact: number;
  category: string | null;
  preferredHour: number | null;
  minChunkMin: number | null;
  maxChunkMin: number | null;
  tediousness: number | null;
  setupCost: number | null;
  urgencyMult: number | null;
  isRecurring: boolean;
  /** A routine's days (lib/scheduler/repeat.ts); null for every day. */
  repeat?: unknown;
  oneSitting?: boolean;
  createdAt: Date;
}

const CATEGORIES = new Set(['deep_work', 'comms', 'admin', 'creative']);

/** A stored quest in the manifest's words: only what differs from a quest made with a bare title. */
function toManifestQuest(r: ExportRow): ManifestQuest {
  const q: ManifestQuest = { title: r.title };
  if (r.estimatedMinutes === OPEN_ENDED_MINUTES) q.trackHours = true;
  else if (r.estimatedMinutes !== 30) q.estimatedMinutes = r.estimatedMinutes;
  if (r.actualMinutes && r.actualMinutes > 0) q.loggedMinutes = r.actualMinutes;
  if (r.deadline) q.deadline = r.deadline.toISOString();
  if (r.priorityTier !== 'MED') q.priorityTier = r.priorityTier;
  if (r.tags.length) q.tags = [...r.tags];
  if (r.mentalLoad !== 5) q.mentalLoad = r.mentalLoad;
  if (r.impact !== 5) q.impact = r.impact;
  if (r.category && CATEGORIES.has(r.category)) q.category = r.category as ManifestQuest['category'];
  if (r.preferredHour !== null) q.preferredHour = r.preferredHour;
  if (r.minChunkMin !== null) q.minChunkMin = r.minChunkMin;
  if (r.maxChunkMin !== null) q.maxChunkMin = r.maxChunkMin;
  if (r.tediousness !== null) q.tediousness = r.tediousness;
  if (r.setupCost !== null) q.setupCost = r.setupCost;
  if (r.urgencyMult !== null && r.urgencyMult !== 1) q.urgencyMult = r.urgencyMult;
  if (r.isRecurring) {
    q.isRecurring = true;
    const rule = parseRepeat(r.repeat);
    if (rule) q.repeat = rule;
  }
  if (r.oneSitting) q.oneSitting = true;
  return q;
}

/**
 * Unfinished quests as a manifest tree, oldest first. Pass only the rows to
 * carry (the route leaves finished ones out): a step whose parent is not among
 * them goes with its parent, and anything below the third tier is left behind.
 */
export function exportTree(rows: ExportRow[]): ManifestQuest[] {
  const sorted = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const byParent = new Map<string | null, ExportRow[]>();
  for (const r of sorted) {
    const list = byParent.get(r.parentQuestId) ?? [];
    list.push(r);
    byParent.set(r.parentQuestId, list);
  }
  const build = (parent: string | null, tier: number): ManifestQuest[] =>
    (byParent.get(parent) ?? []).map((r) => {
      const q = toManifestQuest(r);
      const steps = tier < MAX_TIERS ? build(r.id, tier + 1) : [];
      // A round and an hour log stand alone, on the way out as on the way in.
      if (steps.length && !q.isRecurring && !q.trackHours) q.steps = steps;
      return q;
    });
  return build(null, 1);
}
