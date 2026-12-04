/**
 * Plain sentences for a request the server could not accept.
 *
 * A route used to answer a bad request with zod's own message, which is the
 * whole issue list as JSON, and the client showed it as it came:
 * `BAD_REQUEST: [ { "expected": "int", "format": "safeint", ... } ]`. A member
 * should read what was wrong and what to do instead: "Longest session must be
 * a whole number between 5 and 480." One sentence per field that failed.
 *
 * Each route names its fields: what a member calls the field (its label in
 * the editor) and, where it helps, the rule it has to meet. A field with no
 * rule gets a sentence made from the kind of problem zod found.
 *
 * Pure, so it is tested directly.
 */

/** The parts of a zod issue this reads (zod 4's shape; extra keys are ignored). */
export interface IssueLike {
  code: string;
  path: ReadonlyArray<PropertyKey>;
  expected?: unknown;
  origin?: unknown;
  format?: unknown;
  minimum?: unknown;
  maximum?: unknown;
}

export interface FieldRule {
  /** What the member calls it: "Longest session". */
  label: string;
  /** What it must be, finishing "<label> must be …": "a whole number between 5 and 480". */
  rule?: string;
}

export type FieldRules = Record<string, FieldRule>;

/** The sentence for a body that is not an object at all (or not JSON). */
export const UNREADABLE = 'The request could not be read. Reload the page and try again.';

/** "estimatedMinutes" → "Estimated minutes": a fallback label for a field nobody named. */
export function humanize(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words[0]!.toUpperCase() + words.slice(1) : 'A value';
}

/** A sentence for one issue on a field that has no rule of its own. */
export function sentenceFor(label: string, issue: IssueLike): string {
  const n = (v: unknown) => (typeof v === 'number' || typeof v === 'bigint' ? String(v) : null);
  switch (issue.code) {
    case 'invalid_type':
      if (issue.expected === 'int') return `${label} must be a whole number.`;
      if (issue.expected === 'number') return `${label} must be a number.`;
      if (issue.expected === 'boolean') return `${label} must be on or off.`;
      if (issue.expected === 'string') return `${label} must be text.`;
      if (issue.expected === 'array') return `${label} must be a list.`;
      return `${label} is missing or not the right kind of value.`;
    case 'too_small':
      if (issue.origin === 'string') {
        return n(issue.minimum) === '1' ? `${label} cannot be empty.` : `${label} must be at least ${n(issue.minimum)} characters.`;
      }
      if (issue.origin === 'array') return `${label} needs at least ${n(issue.minimum) ?? 'one'} item${n(issue.minimum) === '1' ? '' : 's'}.`;
      return n(issue.minimum) !== null ? `${label} must be at least ${n(issue.minimum)}.` : `${label} is too small.`;
    case 'too_big':
      if (issue.origin === 'string') return `${label} must be at most ${n(issue.maximum)} characters.`;
      if (issue.origin === 'array') return `${label} can have at most ${n(issue.maximum)} items.`;
      return n(issue.maximum) !== null ? `${label} must be at most ${n(issue.maximum)}.` : `${label} is too big.`;
    case 'invalid_format':
      if (issue.format === 'datetime') return `${label} must be a date and time.`;
      if (issue.format === 'regex') return `${label} is not in the expected form.`;
      return `${label} is not in the expected form.`;
    case 'invalid_value':
    case 'invalid_union':
      return `${label} is not one of the choices.`;
    case 'unrecognized_keys':
      return 'The request had fields this page does not know. Reload the page and try again.';
    default:
      return `${label} is not valid.`;
  }
}

/**
 * The member-facing message for a failed parse: one sentence per field, in
 * the order zod found them. `fields` names the top-level keys. A list of
 * objects under one key (an import's lines) reads "Line 3: Title cannot be
 * empty." when `itemFields` names the item's keys.
 */
export function validationMessage(
  error: { issues: ReadonlyArray<IssueLike> },
  fields: FieldRules,
  itemFields?: FieldRules,
): string {
  const sentences: string[] = [];
  const seen = new Set<string>();
  for (const issue of error.issues) {
    const path = issue.path.map((p) => (typeof p === 'symbol' ? String(p.description ?? '') : p));
    if (path.length === 0) {
      if (!seen.has('')) sentences.push(issue.code === 'unrecognized_keys' ? sentenceFor('', issue) : UNREADABLE);
      seen.add('');
      continue;
    }
    const key = String(path[0]);
    // A field of one item in a list: "quests", 2, "title".
    if (itemFields && typeof path[1] === 'number' && path.length >= 3) {
      const sub = String(path[2]);
      const id = `${key}.${path[1]}.${sub}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const f = itemFields[sub] ?? { label: humanize(sub) };
      const body = f.rule ? `${f.label} must be ${f.rule}.` : sentenceFor(f.label, issue);
      sentences.push(`Line ${path[1] + 1}: ${body}`);
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    const f = fields[key] ?? { label: humanize(key) };
    sentences.push(f.rule ? `${f.label} must be ${f.rule}.` : sentenceFor(f.label, issue));
  }
  // A long list helps nobody: the first few, and a count of the rest.
  if (sentences.length > 3) {
    const rest = sentences.length - 3;
    return `${sentences.slice(0, 3).join(' ')} And ${rest} more thing${rest === 1 ? '' : 's'} to fix.`;
  }
  return sentences.join(' ') || UNREADABLE;
}

/**
 * The sentence for one issue on one named field: "<label> must be <rule>."
 * when the field has a rule, otherwise one made from the kind of problem.
 */
export function fieldSentence(key: string, issue: IssueLike, fields: FieldRules): string {
  const f = fields[key] ?? { label: humanize(key) };
  return f.rule ? `${f.label} must be ${f.rule}.` : sentenceFor(f.label, issue);
}
