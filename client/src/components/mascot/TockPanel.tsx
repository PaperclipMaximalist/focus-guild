/**
 * Tock, the guild's courier, with the member's day as three rings: quests
 * sealed, focus minutes, routines (tockDay.ts says how each is counted).
 * Shown on Today, which mounts it; it reads the stores itself and loads
 * nothing (Today loads the lists and the plan).
 *
 * Two shapes (contract 7):
 *   - full (default): the side column on a wide screen. The figure (150 px
 *     tall in a narrow box, 200 on a wide screen), Tock's name and line, and
 *     the three numbers.
 *   - compact: a slim row for the top of Today on a phone, so the seal is
 *     seen where quests are ticked (R3.1). The figure at 104 px, the name,
 *     one line and the three numbers.
 * Both stamp and react the same way:
 *   - A quest sealed (the store's "fg:departed", sent at the tap) or a
 *     routine ticked: Tock lunges and stamps (tock.css), the ring that rose
 *     pulses, then a proud beat, and the line says something fresh. A
 *     failed completion ("fg:departed-failed") drops back quietly.
 *   - All three rings closed: the cheer pose.
 *   - A brand-new member: Tock waves and says who it is.
 *   - Reduced motion: no pose changes, rings jump; only the face changes.
 *   - Mascot off (Settings): only the three rings and the numbers.
 * A ring that asks nothing today is drawn dim, and its words say so.
 *
 * The panel's resting face is shared with the dock's head (the mascot
 * store's restingFace), so two Tocks on one page agree (R3.10).
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useQuestStore } from '../../store/useQuestStore';
import { useScheduleStore } from '../../store/useScheduleStore';
import { useMascotStore } from '../../store/useMascotStore';
import { useUserStore } from '../../store/useUserStore';
import { panelLine, pickLine } from '../../lib/mascotLines';
import { Tock } from './Tock';
import { TockRings } from './TockRings';
import { RING_COLORS } from './tockShapes';
import {
  panelLook,
  panelState,
  ringsAsked,
  ringWords,
  routinesTicked,
  spellStart,
  tockDay,
  type StampPhase,
} from './tockDay';

/** How long the stamp pose holds (the lunge and flash play inside it), then the proud face after it. */
const STAMP_MS = 950;
const PROUD_MS = 1600;
/** How long a seal's own line stays before the day's line comes back. */
const SEAL_LINE_MS = 90_000;
const CLOCK_MS = 60_000;

const WIDE = '(min-width: 1024px)';
function subscribeMedia(query: string) {
  return (cb: () => void) => {
    const mq = window.matchMedia?.(query);
    mq?.addEventListener('change', cb);
    return () => mq?.removeEventListener('change', cb);
  };
}
const subscribeWide = subscribeMedia(WIDE);
const readWide = () => !!window.matchMedia?.(WIDE).matches;
const REDUCE = '(prefers-reduced-motion: reduce)';
const subscribeReduce = subscribeMedia(REDUCE);
const readReduce = () => !!window.matchMedia?.(REDUCE).matches;

/**
 * Minutes each quest had planned today, remembered for the day (this tab's
 * session), so a quest sealed and then dropped from the plan by a re-plan
 * keeps its place in the focus goal. Keyed by the day.
 */
const PLANNED_KEY = 'fg:tock-planned';
function readPlanned(day: number): Record<string, number> {
  try {
    const raw = JSON.parse(sessionStorage.getItem(PLANNED_KEY) ?? 'null') as { day: number; byId: Record<string, number> } | null;
    return raw && raw.day === day ? raw.byId : {};
  } catch {
    return {};
  }
}
function rememberPlanned(day: number, byId: Record<string, number>): void {
  const was = readPlanned(day);
  const next = { ...was };
  let changed = false;
  for (const [id, min] of Object.entries(byId)) {
    if (!(next[id]! >= min)) {
      next[id] = min;
      changed = true;
    }
  }
  if (!changed) return;
  try {
    sessionStorage.setItem(PLANNED_KEY, JSON.stringify({ day, byId: next }));
  } catch {
    // Not remembered: the goal may shrink after a re-plan, nothing worse.
  }
}

/** Days since the epoch on this device's calendar: the line's seed, steady for a day. */
const daySeed = (now: number) => {
  const d = new Date(now);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
};

/**
 * What the plan store carries about today (contract 2) and the time window
 * (contract 1). Read loosely, so the panel works before and after the store
 * carries them.
 */
interface TodaySummaryLike {
  today?: { dayOff?: boolean; loggedMin?: number } | null;
}
type ScheduleExtras = { summary?: TodaySummaryLike | null; available?: { from?: string | null } | null };

/** One small ring beside a number, filled as far as its big ring (N3.7). */
function RingDot({ value, color, dim }: { value: number; color: string; dim: boolean }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className="shrink-0" style={{ opacity: dim ? 0.4 : 1 }}>
      <circle cx="7" cy="7" r="5" fill="none" stroke={color} strokeOpacity={0.3} strokeWidth="2.4" />
      <circle
        cx="7"
        cy="7"
        r="5"
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={`${v * 100} 200`}
        opacity={v === 0 ? 0 : 1}
        transform="rotate(-90 7 7)"
        className="motion-safe:transition-[stroke-dasharray] motion-safe:duration-500"
      />
    </svg>
  );
}

export default function TockPanel({ variant = 'full' }: { variant?: 'full' | 'compact' }) {
  const compact = variant === 'compact';
  const quests = useQuestStore((s) => s.quests);
  const completed = useQuestStore((s) => s.completed);
  const recurring = useQuestStore((s) => s.recurring);
  const loaded = useQuestStore((s) => s.loaded);
  const schedule = useScheduleStore((s) => s.schedule);
  const blockQuests = useScheduleStore((s) => s.blockQuests);
  const summary = useScheduleStore((s) => (s as unknown as ScheduleExtras).summary ?? null);
  const fromIso = useScheduleStore((s) => (s as unknown as ScheduleExtras).available?.from ?? null);
  const totalXP = useUserStore((s) => s.user?.totalXP);
  const mascotOn = useMascotStore((s) => s.enabled);
  const setRestingFace = useMascotStore((s) => s.setRestingFace);
  const wide = useSyncExternalStore(subscribeWide, readWide, () => true);
  const reduce = useSyncExternalStore(subscribeReduce, readReduce, () => false);
  const [now, setNow] = useState(() => Date.now());
  const [phase, setPhase] = useState<StampPhase>(null);
  const [seal, setSeal] = useState(0);
  const [sealLine, setSealLine] = useState<string | null>(null);

  // Minutes focused since the plan was last read (contract 6): the plan's
  // loggedMin already holds everything before that read.
  const [fresh, setFresh] = useState<{ base: TodaySummaryLike | null; min: number }>({ base: summary, min: 0 });
  const summaryRef = useRef(summary);
  useEffect(() => {
    summaryRef.current = summary;
  }, [summary]);
  useEffect(() => {
    const onLogged = (e: Event) => {
      const minutes = Number((e as CustomEvent<{ minutes?: number }>).detail?.minutes);
      if (!Number.isFinite(minutes) || minutes <= 0) return;
      const base = summaryRef.current;
      setFresh((f) => ({ base, min: (f.base === base ? f.min : 0) + minutes }));
    };
    window.addEventListener('fg:focus-logged', onLogged);
    return () => window.removeEventListener('fg:focus-logged', onLogged);
  }, []);
  const loggedMin = (summary?.today?.loggedMin ?? 0) + (fresh.base === summary ? fresh.min : 0);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(id);
  }, []);

  // A seal: the stamp, then a proud beat. Under reduced motion only the face changes.
  useEffect(() => {
    if (!mascotOn) return;
    let timers: ReturnType<typeof setTimeout>[] = [];
    let lineTimer: ReturnType<typeof setTimeout> | null = null;
    const clear = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };
    const stamp = () => {
      clear();
      setNow(Date.now());
      const still = readReduce();
      setPhase(still ? 'proud' : 'stamp');
      setSeal((n) => n + 1);
      setSealLine((prev) => pickLine('questDone', undefined, prev));
      if (lineTimer) clearTimeout(lineTimer);
      lineTimer = setTimeout(() => setSealLine(null), SEAL_LINE_MS);
      if (!still) timers.push(setTimeout(() => setPhase('proud'), STAMP_MS));
      timers.push(setTimeout(() => setPhase(null), (still ? 0 : STAMP_MS) + PROUD_MS));
    };
    // The server said no: back to how it was, without a fuss.
    const failed = () => {
      clear();
      if (lineTimer) clearTimeout(lineTimer);
      setPhase(null);
      setSealLine(null);
    };
    window.addEventListener('fg:departed', stamp);
    window.addEventListener('fg:departed-failed', failed);
    const offRoutines = useQuestStore.subscribe((s, prev) => {
      if (s.recurring !== prev.recurring && routinesTicked(prev.recurring, s.recurring, prev.recurringLoaded) > 0) stamp();
    });
    return () => {
      window.removeEventListener('fg:departed', stamp);
      window.removeEventListener('fg:departed-failed', failed);
      offRoutines();
      clear();
      if (lineTimer) clearTimeout(lineTimer);
    };
  }, [mascotOn]);

  const seed = daySeed(now);
  const day = useMemo(
    () => tockDay({ quests, completed, recurring, schedule, blockQuests, now, loggedMin, plannedEarlier: readPlanned(seed) }),
    [quests, completed, recurring, schedule, blockQuests, now, loggedMin, seed],
  );
  useEffect(() => rememberPlanned(seed, day.plannedById), [seed, day.plannedById]);
  const hour = new Date(now).getHours();
  const dayOff = !!summary?.today?.dayOff;
  const from = fromIso ? Date.parse(fromIso) : NaN;
  const workStart = Number.isFinite(from) ? from : null;
  const newcomer = totalXP === 0;
  const state = panelState(day, { now, workStart, dayOff, newcomer });
  const look = panelLook(day, { phase, hour, reduce, dayOff });
  const restFace = panelLook(day, { phase: null, hour, reduce, dayOff }).face;
  const words = ringWords(day);
  const asked = ringsAsked(day);
  const values = [day.quests.value, day.focus.value, day.routines.value] as const;
  const empty = loaded && !day.hasAnything;
  const line =
    sealLine && state !== 'closed'
      ? sealLine
      : panelLine(state, seed, workStart != null ? spellStart(new Date(workStart)) : null);

  // The dock's head rests with this face while no reaction plays.
  useEffect(() => {
    if (!mascotOn || !loaded) return;
    setRestingFace(restFace);
  }, [mascotOn, loaded, restFace, setRestingFace]);
  useEffect(() => () => setRestingFace(null), [setRestingFace]);

  const numbers = loaded && !empty && (
    <ul className={`${mascotOn ? (compact ? 'mt-1' : 'mt-2') : ''} space-y-0.5 text-(--color-muted) ${compact ? 'text-[12px]' : 'text-[13px] lg:text-sm'}`}>
      {words.map((w, i) => (
        <li key={i} className={`flex items-center gap-2 ${asked[i] ? '' : 'opacity-70'}`}>
          <RingDot value={values[i]} color={RING_COLORS[i]} dim={!asked[i]} />
          <span className="tnum min-w-0">{w}</span>
        </li>
      ))}
    </ul>
  );
  const name = (
    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-(--color-muted)">
      Tock<span className="font-semibold normal-case tracking-normal"> · guild courier</span>
    </p>
  );
  const figure = mascotOn ? (
    <Tock
      size={compact ? 104 : wide ? 200 : 150}
      face={look.face}
      pose={look.pose}
      rings={values}
      dim={loaded && day.hasAnything ? [!asked[0], !asked[1], !asked[2]] : undefined}
      seal={seal}
      wave={state === 'welcome' && !reduce}
      // The main page: no neon ears (the owner, 2026-12-05). Other pages keep them.
      ears={false}
      className="-my-1"
    />
  ) : (
    <TockRings values={values} size={compact ? 52 : wide ? 72 : 60} />
  );

  if (compact) {
    return (
      <section
        className="panel px-3 py-1.5"
        aria-label="Your day so far"
        aria-busy={!loaded || undefined}
        data-tock-panel="compact"
      >
        <div className="flex items-center gap-3">
          {figure}
          <div className="min-w-0 flex-1">
            {mascotOn && name}
            {mascotOn && loaded && <p className="text-[13px] font-semibold leading-snug">{line}</p>}
            {numbers}
            {!mascotOn && empty && <p className="text-sm text-(--color-muted)">No quests yet. Add one and your day gets planned.</p>}
          </div>
        </div>
      </section>
    );
  }

  return (
    // A row where there is room for the words beside the figure (a phone's
    // full width), the figure above the words in a narrow column (the desktop's side column).
    <section
      className="panel @container px-3 py-2 lg:px-4 lg:py-3"
      aria-label="Your day so far"
      aria-busy={!loaded || undefined}
      data-tock-panel="full"
    >
      <div className={`flex items-center gap-3 ${mascotOn ? 'flex-col @min-[20rem]:flex-row' : 'flex-row'}`}>
        {figure}
        <div className="min-w-0 flex-1 self-stretch @min-[20rem]:self-center">
          {mascotOn && name}
          {mascotOn && loaded && <p className="mt-0.5 text-sm font-semibold leading-snug lg:text-base">{line}</p>}
          {numbers}
          {!mascotOn && empty && <p className="text-sm text-(--color-muted)">No quests yet. Add one and your day gets planned.</p>}
        </div>
      </div>
    </section>
  );
}
