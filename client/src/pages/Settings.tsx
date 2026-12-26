/**
 * Settings — live tuning of the scheduler.
 *
 * GET /settings returns { defaults, overrides }. We seed every control
 * from defaults, then overlay the member's overrides. Every change saves to
 * the account on its own after a short pause (PUT /settings with only the
 * fields that differ from default), the bar says where that stands, and a
 * saved change re-plans (planInputsChanged('settings')). Leaving the page
 * sends a change still waiting; closing the tab with one asks first. The
 * Experience section saves to this device only. Form logic: ./settingsForm.ts.
 *
 * Exposes exactly the knobs the planner actually reads:
 *   - workingHours + horizonDays + softMaxBlockMin (structure)
 *   - the 8 ScoreWeights (per-decision scoring)
 * The pre-revamp 9-weight set and break policy are gone — the new
 * constructor derives breaks from gaps and reads none of those fields.
 */

import { useCallback, useEffect, useState, useMemo, createContext, useContext, useId } from 'react';
import { Link } from 'react-router-dom';
import {
  api,
  errorText,
  type Chronotype,
  type SchedulerConfigShape,
  type ScoreWeights,
  type WorkingHours,
} from '../lib/api';
import { useToastStore } from '../components/toastStore';
import { InfoTip } from '../components/InfoTip';
import {
  isSfxEnabled, setSfxEnabled, isHapticsEnabled, setHapticsEnabled, subscribeSfx, sfxClick,
} from '../lib/sfx';
import { isRankThemeEnabled, setRankThemeEnabled, subscribeTheme } from '../lib/theme';
import { useMascotStore } from '../store/useMascotStore';
import { Check, ChevronDown, ChevronRight, LogOut, RotateCcw, Trash2, TriangleAlert, Wrench } from 'lucide-react';
import { useClerk } from '@clerk/clerk-react';
import { useArmed } from '../lib/useArmed';
import { isSceneEnabled, setSceneEnabled } from '../lib/scene';
import { LinePicker } from '../lines/LinePicker';
import { currentLine, subscribeLine } from '../lines/current';
import { isNativeApp } from '../native/platform';
import { deleteAccountFromApp, useNativeAuth } from '../native/auth';
import { SignedInIPhones } from '../components/SignedInIPhones';
import { DeleteAccountDialog } from '../components/DeleteAccountDialog';
import { deleteAccountFromWebsite } from '../lib/accountDeletion';
import { LEGAL_PAGES, legalHref } from '../lib/legalLinks';
import { rangeFill } from '../lib/rangeFill';
import { planInputsChanged } from '../lib/planEvents';
import { useScheduleStore } from '../store/useScheduleStore';
import {
  checkWholeNumber,
  createAutosaver,
  diffFromDefault,
  followSettingsSave,
  savedText,
  type PlanFollow,
  hoursAreEmpty,
  knownOverrides,
  mergeConfig,
  normalizeOverrides,
  settingsBody,
  box,
  sameValue,
  toggleDay,
  type PlannerConfig,
  type PlannerOverrides,
  type SaveState,
} from './settingsForm';
import { PAGES } from '../lib/names';
import { TourRow } from '../tour/TourRow';
import { WEEK } from '../store/useBusyStore';

// Clerk is mounted only on the website, and only with a key (main.tsx). Its
// hooks throw without it, so they run only in a component used when this is true.
const CLERK_ON = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY) && !isNativeApp;

/** The pause after the last change before it is sent, so a slider drag is one save. */
const SAVE_PAUSE_MS = 600;

/** What Reset puts back, in the words the page uses for each control. */
const RESET_WHAT = 'working hours, days you plan work, sharpest time, planning horizon, longest block and the eight dials';

const WEIGHT_INFO: Record<keyof ScoreWeights, { label: string; help: string }> = {
  energy: {
    label: 'Energy match',
    help: 'How strongly hard tasks are pulled into your high-capacity hours (morning peak, late-afternoon recovery) and easy ones into the post-lunch dip. Raise = stricter time-of-day matching.',
  },
  urgency: {
    label: 'Deadline pressure',
    help: 'How much a closing deadline pulls a quest earlier. Only kicks in when slack is genuinely tight — a quest with days of buffer is not rushed. Raise if deadline work feels late; lower if everything stampedes to the front.',
  },
  monotony: {
    label: 'Variety',
    help: 'Penalty for runs of same-flavor work (same category + difficulty + tedium). The variety floor hard-caps runs at 2 in a row; this weight shapes how hard the scheduler avoids even getting close. Raise for more interleaving.',
  },
  batch: {
    label: 'Batch small admin',
    help: 'Small bonus for chaining short admin/comms tasks back-to-back so you stay in shallow-work mode and knock them out together. Only applies to chunks ≤ 30min.',
  },
  tedium: {
    label: 'Spread the boring',
    help: 'Penalty for two high-tedium blocks back-to-back. Raise if you keep getting boring-then-boring; the scheduler will sandwich tedious work between engaging blocks.',
  },
  cooldown: {
    label: 'Mental cooldown',
    help: 'Penalty for two high-difficulty blocks back-to-back. Raise to force a lighter task (or a gap) between brain-melters.',
  },
  session: {
    label: 'Session sizing',
    help: 'How strictly chunks stick to their ideal size (big tasks: 30–90min sessions, medium: 20–60, small: one sitting). Raise = more uniform sessions; lower = scheduler freely uses odd-sized gaps.',
  },
  prefHour: {
    label: 'Preferred time',
    help: 'How strongly a quest\'s "preferred hour" pulls it toward that time of day (σ≈2h). Only affects quests where you set one. Raise for stricter honoring; 0 to ignore preferences.',
  },
};

const CHRONOTYPES: Array<{ id: Chronotype; label: string; peak: string }> = [
  { id: 'lark', label: 'Morning', peak: '7–11' },
  { id: 'standard', label: 'Standard', peak: '9–11, 16–17' },
  { id: 'afternoon', label: 'Afternoon', peak: '13–17' },
  { id: 'owl', label: 'Night owl', peak: '19–24' },
];

/** How this page follows the plan after a save (settingsForm.followSettingsSave). */
const PLAN_FOLLOW: PlanFollow = {
  fetch: () => useScheduleStore.getState().fetch(),
  notify: () => planInputsChanged('settings'),
  whenPlanned: () => useScheduleStore.getState().whenPlanned(),
  stamp: () => {
    const s = useScheduleStore.getState();
    return { generatedAt: s.generatedAt, error: s.error };
  },
};

// Display order: the two main forces, then variety, then the fine-tuners.
const WEIGHT_ORDER: Array<keyof ScoreWeights> = [
  'energy', 'urgency', 'monotony', 'prefHour', 'batch', 'tedium', 'cooldown', 'session',
];

export default function Settings() {
  const pushToast = useToastStore((s) => s.push);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [defaults, setDefaults] = useState<SchedulerConfigShape | null>(null);
  // The form: what the member sees. The autosaver knows what the server holds.
  const [overrides, setOverrides] = useState<PlannerOverrides>({});
  const [saveState, setSaveState] = useState<SaveState>({ kind: 'idle' });
  const [numberProblems, setNumberProblems] = useState<Partial<Record<'horizonDays' | 'softMaxBlockMin', string>>>({});
  const [resetting, setResetting] = useState(false);
  const { armed, fire } = useArmed();
  const [dialsOpen, setDialsOpen] = useState(false);
  const dialsId = useId();
  // Outside React's render: whether the page is still open, and why the form
  // cannot be saved as it stands (hours that leave no time, a bad number), if it cannot.
  const [mounted] = useState(() => box(true));
  const [unsavable] = useState(() => box<string | null>(null));
  // Whether the server re-made the plan with the last save (PUT /settings answers `replanned`).
  const [serverReplanned] = useState(() => box(false));
  // Counts saves, so the answer for an older save cannot speak for a newer one.
  const [saveSeq] = useState(() => box(0));
  // The defaults, for the save: it always sends workDays (PD1).
  const [defaultsBox] = useState(() => box<SchedulerConfigShape | null>(null));
  // "Plan updated" only once a re-plan has answered (S3.3).
  const [planUpdated, setPlanUpdated] = useState(false);

  const [saver] = useState(() =>
    createAutosaver<PlannerOverrides>({
      initial: {},
      save: async (v) => {
        saveSeq.set(saveSeq.get() + 1);
        // Always with workDays, all seven when none is off (PD1).
        const r = await api.settings.save(settingsBody(defaultsBox.get(), v));
        serverReplanned.set(r?.replanned === true);
      },
      same: sameValue,
      delayMs: SAVE_PAUSE_MS,
      onState: (s) => {
        if (mounted.get()) {
          setSaveState(s);
          if (s.kind !== 'saved') setPlanUpdated(false);
        }
        // A save sent on the way out that fails must not fail silently.
        else if (s.kind === 'error') pushToast({ icon: TriangleAlert, title: 'Settings not saved', sub: s.message, variant: 'error' });
      },
      onSaved: () => {
        const seq = saveSeq.get();
        void followSettingsSave(serverReplanned.get(), PLAN_FOLLOW).then((updated) => {
          if (mounted.get() && seq === saveSeq.get()) setPlanUpdated(updated);
        });
      },
    }),
  );

  // State is only set once the request settles, so the first run can live in an effect.
  const load = useCallback(() => {
    api.settings
      .get()
      .then(({ defaults, overrides }) => {
        setDefaults(defaults);
        defaultsBox.set(defaults);
        // Old persisted overrides may carry legacy keys (weights, breakPolicy)
        // — keep only the fields this UI knows so we never re-save dead knobs.
        const known = knownOverrides(overrides);
        setOverrides(known);
        saver.reset(normalizeOverrides(defaults, known));
      })
      .catch((e: unknown) => setLoadError(errorText(e)))
      .finally(() => setLoaded(true));
  }, [saver, defaultsBox]);

  useEffect(() => {
    load();
  }, [load]);

  // Merge defaults + overrides for display.
  const current = useMemo<PlannerConfig | null>(
    () => (defaults ? mergeConfig(defaults, overrides) : null),
    [defaults, overrides],
  );

  const hoursProblem = current && hoursAreEmpty(current.workingHours)
    ? 'Working hours are not saved: the day starts and ends at the same time.'
    : null;
  const numberProblem = numberProblems.horizonDays ?? numberProblems.softMaxBlockMin ?? null;

  // Every change to the form goes to the autosaver; hours that leave no time are held back.
  useEffect(() => {
    if (!defaults || !current) return;
    unsavable.set(hoursProblem ?? (numberProblem ? `Not saved: ${numberProblem}` : null));
    if (hoursProblem) saver.cancel();
    else saver.change(diffFromDefault(defaults, current));
  }, [defaults, current, hoursProblem, numberProblem, saver, unsavable]);

  // Leaving the page (another tab of the app): send a change still waiting, and
  // say so if something could not be saved.
  useEffect(() => {
    mounted.set(true);
    return () => {
      mounted.set(false);
      const why = unsavable.get();
      if (why) pushToast({ icon: TriangleAlert, title: 'Some settings not saved', sub: why, variant: 'error' });
      void saver.flush();
    };
  }, [saver, pushToast, mounted, unsavable]);

  // Closing or reloading the tab: send it too, and let the browser ask first.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!saver.dirty() && !unsavable.get()) return;
      void saver.flush();
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [saver, unsavable]);

  const handleReset = async () => {
    setResetting(true);
    // Nothing waiting may land after the reset.
    saver.cancel();
    await saver.flush();
    try {
      const r = await api.settings.reset();
      saver.reset({});
      setOverrides({});
      setNumberProblems({});
      const updated = await followSettingsSave(r?.replanned === true, PLAN_FOLLOW);
      pushToast({
        icon: RotateCcw,
        title: 'Planner settings reset',
        sub: `Your ${RESET_WHAT} are back to their defaults.${updated ? ' Plan updated.' : ''}`,
        variant: 'xp',
      });
    } catch (e) {
      pushToast({
        icon: TriangleAlert,
        title: 'Nothing was reset',
        sub: errorText(e),
        variant: 'error',
      });
      // Pick up saving where it was.
      if (defaults && current && !hoursAreEmpty(current.workingHours)) saver.change(diffFromDefault(defaults, current));
    } finally {
      setResetting(false);
    }
  };

  if (loaded && loadError) {
    return (
      <div className="page flex flex-col gap-5">
        <header>
          <h1 className="page-title">{PAGES.settings.label}</h1>
        </header>
        <div className="panel p-5" role="alert">
          <p className="font-semibold">Your settings didn’t load.</p>
          <p className="mt-1 text-sm text-(--color-muted)">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoaded(false);
              setLoadError(null);
              load();
            }}
            className="btn-primary mt-4"
          >
            Try again
          </button>
        </div>
        {/* Signing out and deleting the account must not depend on the settings loading. */}
        <AccountSection />
      </div>
    );
  }

  if (!loaded || !defaults || !current) {
    return (
      <div className="page flex flex-col gap-5" aria-busy="true" aria-label="Loading settings">
        <div className="skeleton h-8 w-36" />
        <div className="skeleton h-16" />
        <div className="skeleton h-72" />
      </div>
    );
  }

  const changedDials = WEIGHT_ORDER.filter(
    (k) => current.scoreWeights[k] !== defaults.scoreWeights[k],
  ).length;

  // What the bar says. A form that cannot be saved as it stands outranks the save itself.
  const problem = hoursProblem ?? (numberProblem ? `Not saved: ${numberProblem}` : null);
  const statusText =
    problem ??
    (saveState.kind === 'pending' || saveState.kind === 'saving'
      ? 'Saving…'
      : saveState.kind === 'saved'
        ? savedText(planUpdated)
        : saveState.kind === 'error'
          ? `Not saved. ${saveState.message}`
          : 'Everything saved');
  const inSync = !problem && (saveState.kind === 'idle' || saveState.kind === 'saved');
  const statusColor = problem || saveState.kind === 'error' ? 'var(--color-fire)' : 'var(--color-muted)';

  const updateWeight = (k: keyof ScoreWeights, v: number) => {
    setOverrides((prev) => ({ ...prev, scoreWeights: { ...(prev.scoreWeights ?? {}), [k]: v } as ScoreWeights }));
  };
  const updateHours = (k: keyof WorkingHours, v: number) => {
    setOverrides((prev) => ({ ...prev, workingHours: { ...(prev.workingHours ?? {}), [k]: v } as WorkingHours }));
  };

  return (
    // The bottom padding leaves room for the sticky bar (about 3.5rem tall), so it never sits over the last card (X3.9).
    <div className="page flex flex-col gap-5 pb-32 lg:pb-30">
      <header>
        <h1 className="page-title">{PAGES.settings.label}</h1>
        <p className="mt-1.5 text-sm text-(--color-muted)">
          How the planner builds your day. Changes save to your account as you make them, and your plan updates
          to match. The defaults are good; only move what bothers you.
        </p>
      </header>

      {/* Working hours */}
      <Section title="Working hours">
        <Row label="Day starts at" hint="When the scheduler starts placing work blocks (your local time).">
          {/* A day can't start at 24:00; the server takes 00:00–23:30. */}
          <HourInput value={current.workingHours.startHour} onChange={(v) => updateHours('startHour', v)} last={23.5} />
        </Row>
        <Row label="Day ends at" hint="When the scheduler stops placing work blocks (your local time). An end earlier than the start means the next day: 22:00 to 06:00 is a night shift.">
          <HourInput value={current.workingHours.endHour} onChange={(v) => updateHours('endHour', v)} />
        </Row>
        <HoursNote hours={current.workingHours} />
        <WorkDaysRow days={current.workDays} onChange={(workDays) => setOverrides((p) => ({ ...p, workDays }))} />
        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <span className="text-sm" style={{ color: 'var(--color-text)' }}>Sharpest time of day</span>
            <InfoTip about="Sharpest time of day">Where the planner puts your heaviest quests. Standard is an office day (peak mid-morning, second wind late afternoon); pick the one that matches when hard thinking actually works for you.</InfoTip>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Sharpest time of day">
            {CHRONOTYPES.map((c) => {
              const on = current.chronotype === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setOverrides((p) => ({ ...p, chronotype: c.id }))}
                  className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                    on
                      ? 'border-(--color-primary) bg-(--color-primary)/15 text-(--color-text)'
                      : 'border-(--color-border) text-(--color-muted) hover:border-(--color-muted)'
                  }`}
                >
                  <span className="block text-sm font-semibold">{c.label}</span>
                  <span className="block text-xs font-mono" style={{ color: 'var(--color-muted)' }}>{c.peak}</span>
                </button>
              );
            })}
          </div>
        </div>
        <Row label="Planning horizon" hint="How many days the scheduler plans ahead. Big tasks spread toward their deadline across this window." problem={numberProblems.horizonDays}>
          <NumberInput
            what="Planning horizon"
            unit="days"
            min={1}
            max={30}
            value={current.horizonDays}
            onChange={(v) => setOverrides((p) => ({ ...p, horizonDays: v }))}
            onProblem={(m) => setNumberProblems((p) => ({ ...p, horizonDays: m ?? undefined }))}
            suffix="days"
          />
        </Row>
        <Row label="Longest single block" hint="Soft cap on one sitting. Lifted automatically for tasks with heavy setup cost or a rushed deadline." problem={numberProblems.softMaxBlockMin}>
          <NumberInput
            what="Longest single block"
            unit="minutes"
            min={15}
            max={480}
            step={15}
            value={current.softMaxBlockMin}
            onChange={(v) => setOverrides((p) => ({ ...p, softMaxBlockMin: v }))}
            onProblem={(m) => setNumberProblems((p) => ({ ...p, softMaxBlockMin: m ?? undefined }))}
            suffix="min"
          />
        </Row>
      </Section>

      {/* Scoring weights */}
      <Section title="Fine-tune the planner">
        <p className="text-xs px-1" style={{ color: 'var(--color-muted)' }}>
          Eight dials for how the planner weighs things. The defaults suit most people.{' '}
          <span className="font-semibold" style={{ color: changedDials ? 'var(--color-gold)' : undefined }}>
            {changedDials ? `${changedDials} changed` : 'All at their defaults'}
          </span>
        </p>
        <button
          type="button"
          onClick={() => setDialsOpen((o) => !o)}
          aria-expanded={dialsOpen}
          aria-controls={dialsId}
          className="btn-quiet h-8 min-h-0 px-2.5 text-xs"
        >
          {dialsOpen ? 'Hide the dials' : 'Show the dials'}
          <ChevronDown
            size={14}
            aria-hidden
            className={`transition-transform ${dialsOpen ? 'rotate-180' : ''}`}
          />
        </button>
        <div id={dialsId}>
          {dialsOpen && (
            <div className="space-y-3">
              <p className="text-xs mb-2 px-1" style={{ color: 'var(--color-muted)' }}>
                Each slider sets how much that force matters when the scheduler picks what goes
                in each slot. They're relative to each other — doubling everything changes nothing.
              </p>
              {WEIGHT_ORDER.map((k) => (
                <SliderRow
                  key={k}
                  label={WEIGHT_INFO[k].label}
                  help={WEIGHT_INFO[k].help}
                  value={current.scoreWeights[k]}
                  defaultValue={defaults.scoreWeights[k]}
                  min={0}
                  max={4}
                  step={0.1}
                  onChange={(v) => updateWeight(k, v)}
                />
              ))}
            </div>
          )}
        </div>
      </Section>

      {/* Experience (client-side, saved instantly to this device) */}
      <ExperienceSection />

      <TourRow />

      {/* Set up once and left alone, so it sits last and stays quiet. */}
      <Link
        to={PAGES.advanced.path}
        className="panel flex items-center gap-3 px-4 py-3 transition-colors hover:bg-(--color-surface2)"
      >
        <Wrench size={18} aria-hidden style={{ color: 'var(--color-muted)' }} />
        <span className="flex-1">
          <span className="block text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{PAGES.advanced.label}</span>
          <span className="block text-xs" style={{ color: 'var(--color-muted)' }}>
            {PAGES.advanced.sub}
          </span>
        </span>
        <ChevronRight size={16} aria-hidden style={{ color: 'var(--color-muted)' }} />
      </Link>

      {/* Signed-in iPhones, Sign out (app), the public pages and Delete account, on the website and in the app. */}
      <AccountSection />

      {/* Action bar: where saving stands, and Reset. Above the tab bar on a phone (taller in the app by the
          home indicator); a laptop has no tab bar, so it sits near the window's edge there. */}
      <div className="sticky bottom-20 lg:bottom-4 edge:max-lg:bottom-[calc(5rem+var(--safe-bottom))] z-40 flex items-center justify-between gap-2 rounded-md border px-4 py-2.5 shadow-xl"
        style={{
          background: 'var(--color-surface)',
          borderColor: inSync ? 'var(--color-border)' : 'color-mix(in srgb, var(--color-gold) 50%, transparent)',
        }}
      >
        <span className="min-w-0 text-xs" role="status" aria-live="polite" style={{ color: statusColor }}>
          {armed === 'reset' ? (
            <>Tap again to put your {RESET_WHAT} back to their defaults.</>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              {saveState.kind === 'saved' && !problem && <Check size={12} aria-hidden />}
              {statusText}
            </span>
          )}
        </span>
        <div className="flex shrink-0 gap-2">
          {saveState.kind === 'error' && !problem && armed !== 'reset' && (
            <button
              type="button"
              onClick={() => void saver.retry()}
              className="text-xs rounded-md px-4 py-1.5 font-semibold text-(--color-on-primary)"
              style={{ background: 'var(--color-primary)' }}
            >
              Try again
            </button>
          )}
          <button
            type="button"
            onClick={() => fire('reset', handleReset)}
            disabled={resetting}
            aria-label={armed === 'reset' ? `Tap again to reset your ${RESET_WHAT}` : `Reset planner settings: ${RESET_WHAT}`}
            className="text-xs rounded-md border px-3 py-1.5 font-semibold disabled:opacity-40"
            style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
          >
            {resetting ? '…' : <span className="inline-flex items-center gap-1.5"><RotateCcw size={12} aria-hidden /> {armed === 'reset' ? 'Tap again' : 'Reset planner'}</span>}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Experience section (client-only toggles, persisted to localStorage) ──────

function ExperienceSection() {
  const tock = useMascotStore((s) => s.enabled);
  const setTock = useMascotStore((s) => s.setEnabled);
  const [sfx, setSfx] = useState(isSfxEnabled());
  const [haptics, setHaptics] = useState(isHapticsEnabled());
  const [rankTheme, setRankTheme] = useState(isRankThemeEnabled());
  const [scene, setScene] = useState(isSceneEnabled());
  const [line, setLine] = useState(currentLine());
  useEffect(() => subscribeLine(() => setLine(currentLine())), []);

  useEffect(() => {
    const unsubSfx = subscribeSfx(() => { setSfx(isSfxEnabled()); setHaptics(isHapticsEnabled()); });
    const unsubTheme = subscribeTheme(() => setRankTheme(isRankThemeEnabled()));
    return () => { unsubSfx(); unsubTheme(); };
  }, []);

  return (
    <Section title="Experience">
      <p className="text-xs mb-2 px-1" style={{ color: 'var(--color-muted)' }}>
        Saved instantly, on this device only.
      </p>
      {/* The looks are called Lines (Night Line, Ring Line…): say plainly that they are themes (N4.11). */}
      <div className="px-1">
        <h3 className="text-sm font-semibold text-(--color-text)">Look (theme)</h3>
        <p className="text-xs text-(--color-muted)">The colours and style of the whole app.</p>
      </div>
      <LinePicker />
      <Toggle
        label="Scenery"
        hint={`The window on Today, the object in the sidebar and the specks drifting behind the page. ${line.windowHint} Off removes all of it and its motion.`}
        on={scene}
        onChange={(v) => { setSceneEnabled(v); setScene(v); }}
      />
      <Toggle
        label="Sound effects"
        hint="Plays a little chime when you finish a quest, level up, or unlock an achievement."
        on={sfx}
        onChange={(v) => { setSfxEnabled(v); if (v) sfxClick(); }}
      />
      <Toggle
        label="Haptics"
        hint="Subtle vibration feedback on supported phones."
        on={haptics}
        onChange={(v) => setHapticsEnabled(v)}
      />
      <Toggle
        label="Tock and Latch"
        hint="Tock, the guild's courier robot, in the top bar and on Today: tap him for a word of encouragement. Latch, the chest that eats completed quests. Off hides them both; Today still shows your day's numbers."
        on={tock}
        onChange={(v) => setTock(v)}
      />
      <Toggle
        label="Rank theming"
        hint="Colours your rank badge and XP bar by guild rank, so levelling up shows."
        on={rankTheme}
        onChange={(v) => setRankThemeEnabled(v)}
      />
    </Section>
  );
}

function Toggle({
  label, hint, on, onChange,
}: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="text-sm" style={{ color: 'var(--color-text)' }}>{label}</span>
        <InfoTip about={label}>{hint}</InfoTip>
      </div>
      <button
        type="button"
        onClick={() => onChange(!on)}
        role="switch"
        aria-checked={on}
        aria-label={label}
        className="relative h-6 w-11 shrink-0 rounded-full transition-colors"
        style={{ background: on ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)' }}
      >
        <span
          className="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-[left,transform]"
          style={{ left: on ? '22px' : '2px' }}
        />
      </button>
    </div>
  );
}

// ─── Account (the website and the app) ───────────────────────────────────────
// One block for everything about the account itself, in this order: the
// signed-in iPhones, Sign out (the app only), the public pages, and Delete
// account last, set apart. On the website the email and Clerk's own sign-out
// stay in Clerk's menu.

function AccountSection() {
  return (
    <Section title="Account">
      <SignedInIPhones />
      {isNativeApp && <SignOutRow />}
      <LegalLinks />
      <div className="border-t pt-3" style={{ borderColor: 'var(--color-border)' }}>
        {CLERK_ON ? <DeleteAccountWithClerk /> : <DeleteAccountRow remove={isNativeApp ? deleteAccountFromApp : () => deleteAccountFromWebsite(null)} />}
      </div>
    </Section>
  );
}

/** Privacy policy, Terms, Support: the site's own pages on the website, the website's copies (in the browser sheet) in the app. */
function LegalLinks() {
  return (
    <nav aria-label="Focus Guild’s public pages">
      <ul className="flex flex-wrap gap-x-4">
        {LEGAL_PAGES.map(({ page, label }) => (
          <li key={page}>
            <a
              href={legalHref(page)}
              className="inline-flex min-h-11 items-center text-sm underline underline-offset-2"
              style={{ color: 'var(--color-text)' }}
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The website with Clerk on: after the server has erased the account, sign out of Clerk too. */
function DeleteAccountWithClerk() {
  const { signOut } = useClerk();
  return <DeleteAccountRow remove={() => deleteAccountFromWebsite(() => signOut())} />;
}

function DeleteAccountRow({ remove }: { remove: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <span className="block text-sm" style={{ color: 'var(--color-text)' }}>Delete account</span>
        <span className="block text-xs" style={{ color: 'var(--color-muted)' }}>
          Your account and everything in it, at once. This cannot be undone.
        </span>
      </div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label="Delete your Focus Guild account"
        className="btn-quiet min-h-11 shrink-0"
        style={{ color: 'var(--color-fire)' }}
      >
        <Trash2 size={16} aria-hidden />
        Delete account
      </button>
      <DeleteAccountDialog open={open} onClose={() => setOpen(false)} remove={remove} />
    </div>
  );
}

/** The app's own Sign out: revokes this iPhone, forgets the Keychain and reloads. */
function SignOutRow() {
  const signOut = useNativeAuth((s) => s.signOut);
  const { armed, fire } = useArmed();
  const [leaving, setLeaving] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <span className="block text-sm" style={{ color: 'var(--color-text)' }}>Sign out</span>
        <span className="block text-xs" style={{ color: 'var(--color-muted)' }}>
          Your quests stay in your account. Sign in again to pick up where you left off.
        </span>
      </div>
      <button
        type="button"
        onClick={() =>
          fire('signOut', () => {
            setLeaving(true);
            void signOut();
          })
        }
        disabled={leaving}
        aria-label={armed === 'signOut' ? 'Tap again to sign out of Focus Guild on this iPhone' : 'Sign out of Focus Guild on this iPhone'}
        className="btn-quiet min-h-11 shrink-0 disabled:opacity-40"
      >
        <LogOut size={16} aria-hidden />
        {leaving ? 'Signing out…' : armed === 'signOut' ? 'Tap again' : 'Sign out'}
      </button>
    </div>
  );
}

// ─── UI primitives ───────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      className="rounded-(--radius-card) border p-4"
      style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
    >
      <h2 className="text-base font-semibold mb-3" style={{ color: 'var(--color-text)' }}>
        {title}
      </h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/** The id of the label of the Row a control sits in, so the control is named by it. */
const RowLabel = createContext<string | undefined>(undefined);
/** The id of the Row's problem sentence while there is one, so the control is described by it. */
const RowProblem = createContext<string | undefined>(undefined);

function Row({
  label, hint, problem, children,
}: { label: string; hint?: string; problem?: string; children: React.ReactNode }) {
  const labelId = useId();
  const problemId = useId();
  // One shape with or without a problem, so the control keeps its state (and focus) when one appears.
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 min-w-0">
          <span id={labelId} className="text-sm" style={{ color: 'var(--color-text)' }}>{label}</span>
          {hint && <InfoTip about={label}>{hint}</InfoTip>}
        </div>
        <div className="shrink-0">
          <RowLabel.Provider value={labelId}>
            <RowProblem.Provider value={problem ? problemId : undefined}>{children}</RowProblem.Provider>
          </RowLabel.Provider>
        </div>
      </div>
      {problem && (
        <p id={problemId} role="alert" className="mt-1 text-xs px-1 text-right" style={{ color: 'var(--color-fire)' }}>
          {problem}
        </p>
      )}
    </div>
  );
}

function SliderRow({
  label, help, value, defaultValue, min, max, step, onChange,
}: {
  label: string; help: string; value: number; defaultValue: number;
  min: number; max: number; step: number; onChange: (v: number) => void;
}) {
  const isDefault = value === defaultValue;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm" style={{ color: 'var(--color-text)' }}>{label}</span>
          <InfoTip about={label}>{help}</InfoTip>
          <span className="text-[12px]" style={{ color: 'var(--color-muted)' }}>
            (default {defaultValue})
          </span>
        </div>
        <span
          className="text-xs font-mono font-bold tabular-nums"
          style={{ color: isDefault ? 'var(--color-muted)' : 'var(--color-gold)' }}
        >
          {value.toFixed(1)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
        style={{ accentColor: 'var(--color-primary)', ...rangeFill(value, min, max) }}
      />
    </div>
  );
}

/**
 * A whole number from min to max, as the server takes it. What is typed is
 * kept as typed; only a valid number reaches the form (and so the server), and
 * anything else is named in a sentence under the row.
 */
function NumberInput({
  value, onChange, onProblem, min, max, step = 1, suffix, what, unit,
}: {
  value: number; onChange: (v: number) => void; onProblem: (message: string | null) => void;
  min: number; max: number; step?: number; suffix?: string; what: string; unit: string;
}) {
  const labelledBy = useContext(RowLabel);
  const describedBy = useContext(RowProblem);
  const [text, setText] = useState(String(value));
  const [shown, setShown] = useState(value);
  // The value changed from outside (a reset, the first load): show it.
  if (value !== shown) {
    setShown(value);
    setText(String(value));
  }
  return (
    <div className="flex items-center gap-1.5">
      <input
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-invalid={describedBy ? true : undefined}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={step}
        value={text}
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          const check = checkWholeNumber(t, min, max, what, unit);
          if (check.ok) {
            onProblem(null);
            setShown(check.value);
            onChange(check.value);
          } else {
            onProblem(check.message);
          }
        }}
        className="w-20 rounded-md border bg-white/5 px-2 py-1 text-sm text-right outline-none"
        style={{ borderColor: describedBy ? 'var(--color-fire)' : 'var(--color-border)', color: 'var(--color-text)' }}
      />
      {suffix && <span className="text-xs" style={{ color: 'var(--color-muted)' }}>{suffix}</span>}
    </div>
  );
}

/** An hour (0 to 24, halves allowed) written the way the member's locale writes times. */
const fmtHour = (h: number) =>
  new Date(2000, 0, 1, Math.floor(h), h % 1 ? 30 : 0).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

/**
 * What the two hour pickers add up to when it isn't obvious. 22:00–06:00 used
 * to save without a word and then plan nothing at all; now it is a night
 * shift, and the page says so before the Save.
 */
function HoursNote({ hours }: { hours: WorkingHours }) {
  const { startHour, endHour } = hours;
  if (hoursAreEmpty(hours)) {
    return (
      <p role="alert" className="text-xs px-1" style={{ color: 'var(--color-fire)' }}>
        The day starts and ends at {fmtHour(startHour)}, which leaves no time to plan. Pick a later end,
        or an earlier one for hours that run past midnight.
      </p>
    );
  }
  if (endHour > startHour) return null;
  const span = endHour + 24 - startHour;
  return (
    <p className="text-xs px-1" style={{ color: 'var(--color-muted)' }}>
      Runs past midnight: {fmtHour(startHour)} to {fmtHour(endHour)} the next day ({span} h).
      {endHour > 0 && <> Your day turns over at {fmtHour(endHour)} instead of midnight, so Not Today lasts until then.</>}
    </p>
  );
}

/**
 * "Days I plan work": seven toggles, Monday first, all on by default (WD12).
 * The planner plans no work on a day that is off; the Plan page says so.
 * The last day on cannot be turned off.
 */
function WorkDaysRow({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  const labelId = useId();
  const off = WEEK.filter((w) => !days.includes(w.day)).map((w) => w.long);
  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5">
        <span id={labelId} className="text-sm" style={{ color: 'var(--color-text)' }}>Days I plan work</span>
        <InfoTip about="Days I plan work">The planner plans no work on a day that is off. Routines set to every day still show on their list.</InfoTip>
      </div>
      <div className="grid grid-cols-7 gap-1.5" role="group" aria-labelledby={labelId}>
        {WEEK.map((w) => {
          const on = days.includes(w.day);
          const last = on && days.length === 1;
          return (
            <button
              key={w.day}
              type="button"
              aria-pressed={on}
              aria-label={last ? `${w.long} (the last day on)` : w.long}
              title={last ? 'At least one day stays on' : undefined}
              onClick={() => onChange(toggleDay(days, w.day))}
              className={`min-h-11 rounded-lg border text-xs font-semibold transition-colors ${
                on
                  ? 'border-(--color-primary) bg-(--color-primary)/15 text-(--color-text)'
                  : 'border-(--color-border) text-(--color-muted) hover:border-(--color-muted)'
              }`}
            >
              {w.short}
            </button>
          );
        })}
      </div>
      {off.length > 0 && (
        <p className="mt-1.5 px-1 text-xs" style={{ color: 'var(--color-muted)' }}>
          Days off: {off.join(', ')}. Nothing is planned on them.
        </p>
      )}
    </div>
  );
}

function HourInput({ value, onChange, last = 24 }: { value: number; onChange: (v: number) => void; last?: number }) {
  const labelledBy = useContext(RowLabel);
  return (
    <select
      aria-labelledby={labelledBy}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="rounded-md border bg-white/5 px-2 py-1 text-sm outline-none"
      style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
    >
      {Array.from({ length: last * 2 + 1 }, (_, i) => i / 2).map((h) => (
        <option key={h} value={h}>
          {h === 24 ? `${fmtHour(h)} (midnight)` : fmtHour(h)}
        </option>
      ))}
    </select>
  );
}
