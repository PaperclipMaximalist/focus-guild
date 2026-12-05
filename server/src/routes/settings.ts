/**
 * Settings — user-tunable scheduler overrides.
 *
 *   GET  /settings       → { defaults, overrides }
 *   PUT  /settings       → save partial overrides, re-plan → { overrides, replanned }
 *   DELETE /settings     → reset, re-plan → { overrides: {}, replanned }
 *
 * Overrides shape is validated loosely (zod) — anything missing falls
 * back to defaults at scheduler time via `getUserConfig`.
 */

import { Hono } from 'hono';
import { z } from 'zod';
import { defaultConfig } from '../lib/scheduler/index.js';
import { workingHoursProblem } from '../lib/scheduler/tz.js';
import { getOverrides, type SchedulerOverrides } from '../lib/userConfig.js';
import { tzHint } from '../lib/memberDay.js';
import { editSettings } from '../lib/settingsStore.js';
import { replanMember } from './schedule.js';

export const settings = new Hono();

/**
 * Settings keys the Settings page does not own, kept through its save and its
 * reset: what the Plan owns (the "time available" slider, the rests in its
 * menu) and the member's busy times (routes/busy.ts).
 */
export const ROUTE_OWNED_KEYS = ['availableUntil', 'gapMin', 'breakMin', 'breakEveryMin', 'busy'] as const;

/** The Route-owned values in a member's stored settings, to carry through a save or a reset. */
export function routeOwned(stored: unknown): Record<string, unknown> {
  const before = typeof stored === 'object' && stored !== null && !Array.isArray(stored) ? (stored as Record<string, unknown>) : {};
  const kept: Record<string, unknown> = {};
  for (const key of ROUTE_OWNED_KEYS) if (before[key] !== undefined) kept[key] = before[key];
  return kept;
}

// Legacy 9-knob weights — still accepted so persisted overrides from the
// pre-revamp scorer don't 400 on save, but the planner ignores them.
const WeightsSchema = z
  .object({
    urgency: z.number().min(0).max(20).optional(),
    staleness: z.number().min(0).max(20).optional(),
    timeFit: z.number().min(0).max(20).optional(),
    energyFit: z.number().min(0).max(20).optional(),
    chunkFit: z.number().min(0).max(20).optional(),
    adjacency: z.number().min(0).max(20).optional(),
    switch: z.number().min(0).max(20).optional(),
    fragmentation: z.number().min(0).max(20).optional(),
    oversize: z.number().min(0).max(20).optional(),
  })
  .strict();

// Live per-decision scoring weights (see scheduler/config.ts for defaults
// and SCHEDULER_PSEUDOCODE.md for what each term does).
const ScoreWeightsSchema = z
  .object({
    energy: z.number().min(0).max(10).optional(),
    urgency: z.number().min(0).max(10).optional(),
    batch: z.number().min(0).max(10).optional(),
    prefHour: z.number().min(0).max(10).optional(),
    monotony: z.number().min(0).max(10).optional(),
    tedium: z.number().min(0).max(10).optional(),
    cooldown: z.number().min(0).max(10).optional(),
    session: z.number().min(0).max(10).optional(),
  })
  .strict();

const BreakPolicySchema = z
  .object({
    shortBreakAfterMin: z.number().int().min(15).max(240).optional(),
    shortBreakDurationMin: z.number().int().min(1).max(60).optional(),
    longBreakAfterMin: z.number().int().min(30).max(480).optional(),
    longBreakDurationMin: z.number().int().min(5).max(120).optional(),
  })
  .strict();

const WorkingHoursSchema = z
  .object({
    // Half hours allowed: school ends at 15:10, so 15:30 is a real start.
    // An end before the start runs past midnight (22:00–06:00, 14:00–00:30),
    // so the end may be any time of day; start == end is refused below.
    startHour: z.number().min(0).max(23.5).multipleOf(0.5).optional(),
    endHour: z.number().min(0).max(24).multipleOf(0.5).optional(),
  })
  .strict();

const OverridesSchema = z
  .object({
    weights: WeightsSchema.optional(),       // legacy, ignored by planner
    breakPolicy: BreakPolicySchema.optional(), // legacy, ignored by planner
    scoreWeights: ScoreWeightsSchema.optional(),
    workingHours: WorkingHoursSchema.optional(),
    horizonDays: z.number().int().min(1).max(30).optional(),
    softMaxBlockMin: z.number().int().min(15).max(480).optional(),
    chronotype: z.enum(['standard', 'lark', 'afternoon', 'owl']).optional(),
    /** The days work is planned on, 0 = Sunday to 6 = Saturday (days off). Default all seven. */
    workDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    /** Busy times are routes/busy.ts's: accepted here so a form that sends them back still saves, and ignored. */
    busy: z.unknown().optional(),
  })
  .strict();

/** Every day of the week: work is planned on all of them unless the member says otherwise. */
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

/** The Settings page's own values: not the busy times, which have their own route. */
function settingsOverrides(user: { schedulerSettings?: unknown }): SchedulerOverrides {
  const { busy: _busy, ...overrides } = getOverrides(user) as SchedulerOverrides & { busy?: unknown };
  return overrides;
}

settings.get('/', (c) => {
  const user = c.get('user');
  const defaults = defaultConfig();
  return c.json({
    success: true,
    data: {
      defaults: {
        scoreWeights: defaults.scoreWeights,
        workingHours: defaults.workingHours,
        horizonDays: defaults.horizonDays,
        softMaxBlockMin: defaults.softMaxBlockMin,
        chronotype: 'standard',
        workDays: ALL_DAYS,
      },
      overrides: settingsOverrides(user),
    },
  });
});

settings.put('/', async (c) => {
  const user = c.get('user');
  const body: unknown = await c.req.json().catch(() => null);
  const parsed = OverridesSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { success: false, error: { code: 'BAD_REQUEST', message: 'Some settings could not be saved: a value is out of range. Check the fields and try again.' } },
      400,
    );
  }
  const { busy: _ignored, ...rest } = parsed.data;
  const overrides: SchedulerOverrides & { workDays?: number[] } = rest;
  if (overrides.workDays) {
    if (!overrides.workDays.length) {
      return c.json(
        { success: false, error: { code: 'BAD_REQUEST', message: 'Pick at least one day to plan work on.' } },
        400,
      );
    }
    overrides.workDays = [...new Set(overrides.workDays)].sort();
  }
  // Only the changed hour is sent, so judge the pair the planner will use:
  // a start of 18:00 alone meets the default 18:00 end. Hours like that used
  // to save fine and then plan nothing, with no error anywhere.
  const problem = workingHoursProblem({ ...defaultConfig().workingHours, ...(overrides.workingHours ?? {}) });
  if (problem) {
    return c.json({ success: false, error: { code: 'BAD_REQUEST', message: problem } }, 400);
  }
  // In the member's turn for settings writes (PD6), from the value stored
  // now: what the Route owns (the "time available" slider, the rests in its
  // menu, the busy times) keeps its value through a Settings save. A body
  // with no workDays key (a tab opened before days off existed) keeps the
  // stored days off (PD1); the current page always sends them.
  const sentDays = typeof body === 'object' && body !== null && 'workDays' in body;
  const { result: saved } = await editSettings(user.id, user.schedulerSettings, (stored) => {
    const kept = routeOwned(stored);
    const days = !sentDays && Array.isArray(stored.workDays) ? { workDays: stored.workDays as number[] } : {};
    const next: SchedulerOverrides & { workDays?: number[] } = { ...overrides, ...days };
    return { save: { ...next, ...kept }, result: next };
  });
  // The plan follows the new settings on the server, as busy times do, so a
  // tab that never loaded the plan still gets one that knows (S3.3). After
  // the write, not inside it. `replanned` says whether it happened: the page
  // says "Plan updated" only then.
  const replanned = await replanMember(user.id, tzHint(c));
  return c.json({ success: true, data: { overrides: saved, replanned } });
});

// DELETE /settings: "Reset all" puts the Settings page's own values back to
// the defaults. What the Route owns (the slider, the rests) is not the
// Settings page's to reset, as with PUT (SV10).
settings.delete('/', async (c) => {
  const user = c.get('user');
  await editSettings(user.id, user.schedulerSettings, (stored) => ({ save: routeOwned(stored), result: null }), { nullWhenEmpty: true });
  const replanned = await replanMember(user.id, tzHint(c));
  return c.json({ success: true, data: { overrides: {}, replanned } });
});
