/**
 * Tock, the guild's courier, with the member's day: today's quests are the
 * worlds that orbit him, lit as they are sealed (worlds.ts), and quests, focus
 * minutes and routines are counted beside him (tockDay.ts says how).
 * Shown on Today, which mounts it; it reads the stores itself and loads
 * nothing (Today loads the lists and the plan).
 *
 * Two shapes (contract 7):
 *   - full (default): the side column on a wide screen. The figure (150 px
 *     tall in a narrow box, 200 on a wide screen), Tock's name and line, and
 *     the three numbers.
 *   - compact: a slim row for the top of Today on a phone, so the seal is
 *     seen where quests are ticked (R3.1). The figure at 126 px, standing
 *     out of the panel's top edge (R4.7), the name, one line and the three
 *     numbers. On a seal it pops up in size for a moment (a transform, never under reduced motion).
 * Both stamp and react the same way:
 *   - A quest sealed (the store's "fg:departed", sent at the tap) or a
 *     routine ticked: Tock lunges and stamps (tock.css). On the stamp's
 *     impact (about 180 ms) the quest counts as sealed and its
 *     world lights up (R4.6), then a proud beat, and the line says something
 *     fresh. A failed completion ("fg:departed-failed") drops back quietly;
 *     an Undo ("fg:quest-uncompleted") takes the seal back and says so (R4.5).
 *   - Everything the day asked is done: the cheer pose, every world lit.
 *   - A brand-new member: Tock waves and says who it is.
 *   - Reduced motion: no pose changes; only the face and the lit worlds change.
 *   - Mascot off (Settings): only the three rings and the numbers.
 * A count that asks nothing today is drawn dim, and its words say so.
 *
 * The panel's resting face is shared with the dock's head (the mascot
 * store's restingFace), so two Tocks on one page agree (R3.10), and so is
 * its line (panelSays), so the dock never says the same words (N5.8).
 *
 * Today places both shapes and shows one by the screen's width; only the
 * one on screen draws (R5.4): compact below 1024 px, full from 1024 px.
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useQuestStore } from '../../store/useQuestStore';
import { useScheduleStore } from '../../store/useScheduleStore';
import { useMascotStore } from '../../store/useMascotStore';
import { useUserStore } from '../../store/useUserStore';
import { useTimerStore } from '../../store/useTimerStore';
import type { TodaySummary } from '../../lib/api';
import { panelLine, pickLine } from '../../lib/mascotLines';
import { Tock } from './Tock';
import { TockRings } from './TockRings';
import { RING_COLORS } from './tockShapes';
import { ALL_LIT, worldsFor } from './worlds';
import {
  panelLook,
  panelState,
  ringsAsked,
  nextPending,
  ringWords,
  routinesTicked,
  shortTitle,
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
/** When the stamp lands (tock.css: the slam's squash, 20% into 340 ms after a 110 ms wind-up): the seal counts then. */
const IMPACT_MS = 180;
/**
 * The compact figure's pop on a phone: a quick swell from its feet (the
 * owner's ask). Played with the Web Animations API on the first frame the
 * page can draw after the tap: the work that follows a tap can hold the page
 * for a moment, and a CSS animation started inside that moment was used up
 * before it was ever drawn.
 */
const POP_FRAMES: Keyframe[] = [
  { transform: 'scale(1)' },
  { transform: 'scale(1.22)', offset: 0.4 },
  { transform: 'scale(1)' },
];
const POP_TIMING: KeyframeAnimationOptions = { duration: 420, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.15)' };

/** The compact figure's height: big enough to carry its detail (R4.7). */
const COMPACT_PX = 126;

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
 * Minutes each quest had planned today, remembered for the day on this
 * device (localStorage, by member and day, so a new tab or a reopen keeps
 * them; R4.2), so a quest sealed and then dropped from the plan by a
 * re-plan keeps its place in the focus goal. Only used when the plan's
 * summary has no doneMin/goalMin.
 */
const PLANNED_KEY = 'fg:tock-planned';
const plannedKey = (member: string) => `${PLANNED_KEY}:${member}`;
function readPlanned(member: string | null, day: number): Record<string, number> {
  if (!member) return {};
  try {
    const raw = JSON.parse(localStorage.getItem(plannedKey(member)) ?? 'null') as { day: number; byId: Record<string, number> } | null;
    return raw && raw.day === day ? raw.byId : {};
  } catch {
    return {};
  }
}
function rememberPlanned(member: string | null, day: number, byId: Record<string, number>): void {
  if (!member) return;
  const was = readPlanned(member, day);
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
    localStorage.setItem(plannedKey(member), JSON.stringify({ day, byId: next }));
  } catch {
    // Not remembered: the goal may shrink after a re-plan, nothing worse.
  }
}

/** Days since the epoch on this device's calendar: the line's seed, steady for a day. */
const daySeed = (now: number) => {
  const d = new Date(now);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
};

type SummaryRead = { today: TodaySummary } | null;

/** One small ring beside a number, filled as far as the count is (N3.7). */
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
  const summary = useScheduleStore((s) => s.summary ?? null);
  const fromIso = useScheduleStore((s) => s.available?.from ?? null);
  const totalXP = useUserStore((s) => s.user?.totalXP);
  const member = useUserStore((s) => s.user?.id ?? null);
  const timing = useTimerStore((s) => !!s.active && s.active.pausedAt == null);
  const timerQuestId = useTimerStore((s) => (s.active && s.active.pausedAt == null ? s.active.questId : null));
  const mascotOn = useMascotStore((s) => s.enabled);
  const setRestingFace = useMascotStore((s) => s.setRestingFace);
  const setPanelSays = useMascotStore((s) => s.setPanelSays);
  const wide = useSyncExternalStore(subscribeWide, readWide, () => true);
  const reduce = useSyncExternalStore(subscribeReduce, readReduce, () => false);
  const [now, setNow] = useState(() => Date.now());
  const [phase, setPhase] = useState<StampPhase>(null);
  const [sealLine, setSealLine] = useState<string | null>(null);
  const popRef = useRef<HTMLSpanElement>(null);
  // Quests sealed at the tap (counted from the stamp's impact) until the
  // server takes them back; those sealed since the plan was read (R4.6); and
  // those taken back by Undo since the read, which its doneMin still counts (R5.7).
  const [pending, setPending] = useState<string[]>([]);
  const [sealedSince, setSealedSince] = useState<{ base: SummaryRead; ids: string[]; unsealed: string[] }>({
    base: summary,
    ids: [],
    unsealed: [],
  });

  // Minutes focused since the plan was last read (contract 6): the plan's
  // loggedMin already holds everything before that read.
  const [fresh, setFresh] = useState<{ base: SummaryRead; min: number }>({ base: summary, min: 0 });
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

  // A seal: the stamp, then a proud beat. Under reduced motion only the face
  // changes. The quest counts as sealed on the stamp's impact (at once under
  // reduced motion), whether or not Tock is shown.
  useEffect(() => {
    let timers: ReturnType<typeof setTimeout>[] = [];
    // Each seal's impact count runs to its end, even when another seal follows at once.
    const impacts: ReturnType<typeof setTimeout>[] = [];
    // Seals taken back before their impact: not counted when it comes.
    const takenBack = new Set<string>();
    let popFrame = 0;
    let popping: Animation | null = null;
    const stopPop = () => {
      if (popFrame) cancelAnimationFrame(popFrame);
      popFrame = 0;
      popping?.cancel();
      popping = null;
    };
    const startPop = () => {
      stopPop();
      if (typeof requestAnimationFrame !== 'function') return;
      popFrame = requestAnimationFrame(() => {
        popFrame = 0;
        const el = popRef.current;
        if (el && typeof el.animate === 'function') popping = el.animate(POP_FRAMES, POP_TIMING);
      });
    };
    let lineTimer: ReturnType<typeof setTimeout> | null = null;
    const clear = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };
    const idOf = (e: Event) => {
      const id = (e as CustomEvent<{ id?: string; questId?: string } | undefined>).detail;
      return id?.id ?? id?.questId ?? null;
    };
    const count = (id: string | null, still: boolean) => {
      if (!id) return;
      takenBack.delete(id);
      const add = () => {
        if (takenBack.has(id)) return;
        setPending((p) => nextPending(p, { kind: 'sealed', id }));
        // Sealed since this read of the plan: a new read already counts it.
        const base = summaryRef.current;
        setSealedSince((s) => {
          const ids = s.base === base ? s.ids : [];
          const unsealed = s.base === base ? s.unsealed : [];
          // Sealed again after an Undo: the read's doneMin already holds it.
          if (unsealed.includes(id)) return { base, ids, unsealed: unsealed.filter((x) => x !== id) };
          return { base, ids: ids.includes(id) ? ids : [...ids, id], unsealed };
        });
      };
      if (still) add();
      else impacts.push(setTimeout(add, IMPACT_MS));
    };
    // `undo`: the member took a confirmed seal back. Sealed since the read,
    // it only leaves that list; sealed before it, the read's doneMin still
    // counts it, so it is remembered as taken back until the next read (R5.7).
    const drop = (id: string | null, undo = false) => {
      if (!id) return;
      takenBack.add(id);
      setPending((p) => nextPending(p, { kind: 'undone', id }));
      const base = summaryRef.current;
      setSealedSince((s) => {
        const ids = s.base === base ? s.ids : [];
        const unsealed = s.base === base ? s.unsealed : [];
        if (ids.includes(id)) return { base, ids: ids.filter((x) => x !== id), unsealed };
        if (!undo || unsealed.includes(id)) return { base, ids, unsealed };
        return { base, ids, unsealed: [...unsealed, id] };
      });
    };
    const stamp = (id: string | null) => {
      clear();
      setNow(Date.now());
      const still = readReduce();
      count(id, still || !mascotOn);
      if (!mascotOn) return;
      setPhase(still ? 'proud' : 'stamp');
      setSealLine((prev) => pickLine('questDone', undefined, prev));
      if (lineTimer) clearTimeout(lineTimer);
      lineTimer = setTimeout(() => setSealLine(null), SEAL_LINE_MS);
      if (!still) {
        startPop();
        timers.push(setTimeout(() => setPhase('proud'), STAMP_MS));
      }
      timers.push(setTimeout(() => setPhase(null), (still ? 0 : STAMP_MS) + PROUD_MS));
    };
    const onDeparted = (e: Event) => stamp(idOf(e));
    // The server said no: back to how it was, without a fuss.
    const failed = (e: Event) => {
      clear();
      drop(idOf(e));
      if (lineTimer) clearTimeout(lineTimer);
      setPhase(null);
      stopPop();
      setSealLine(null);
    };
    // Undo: the seal is taken back, and Tock says so (R4.5).
    const undone = (e: Event) => {
      clear();
      drop(idOf(e), true);
      setNow(Date.now());
      setPhase(null);
      stopPop();
      if (lineTimer) clearTimeout(lineTimer);
      if (!mascotOn) return;
      setSealLine((prev) => pickLine('undo', undefined, prev));
      lineTimer = setTimeout(() => setSealLine(null), SEAL_LINE_MS);
    };
    window.addEventListener('fg:departed', onDeparted);
    window.addEventListener('fg:departed-failed', failed);
    window.addEventListener('fg:quest-uncompleted', undone);
    const offRoutines = useQuestStore.subscribe((s, prev) => {
      if (s.recurring !== prev.recurring && routinesTicked(prev.recurring, s.recurring, prev.recurringLoaded) > 0) stamp(null);
    });
    return () => {
      window.removeEventListener('fg:departed', onDeparted);
      window.removeEventListener('fg:departed-failed', failed);
      window.removeEventListener('fg:quest-uncompleted', undone);
      offRoutines();
      clear();
      impacts.forEach(clearTimeout);
      stopPop();
      if (lineTimer) clearTimeout(lineTimer);
    };
  }, [mascotOn]);

  const seed = daySeed(now);
  const plannedEarlier = useMemo(() => readPlanned(member, seed), [member, seed]);
  const day = useMemo(
    () =>
      tockDay({
        quests,
        completed,
        recurring,
        schedule,
        blockQuests,
        now,
        loggedMin,
        plannedEarlier,
        pendingSealed: pending,
        plan: summary?.today ?? null,
        freshMin: fresh.base === summary ? fresh.min : 0,
        sealedSinceRead: sealedSince.base === summary ? sealedSince.ids : [],
        unsealedSinceRead: sealedSince.base === summary ? sealedSince.unsealed : [],
        timerQuestId,
      }),
    [quests, completed, recurring, schedule, blockQuests, now, loggedMin, plannedEarlier, pending, summary, fresh, sealedSince, timerQuestId],
  );
  useEffect(() => rememberPlanned(member, seed, day.plannedById), [member, seed, day.plannedById]);
  const hour = new Date(now).getHours();
  const dayOff = !!summary?.today?.dayOff;
  const from = fromIso ? Date.parse(fromIso) : NaN;
  const workStart = Number.isFinite(from) ? from : null;
  const newcomer = totalXP === 0;
  const state = panelState(day, { now, workStart, dayOff, newcomer, timing });
  const look = panelLook(day, { phase, hour, reduce, dayOff });
  const restFace = panelLook(day, { phase: null, hour, reduce, dayOff }).face;
  const words = ringWords(day, { compact });
  const asked = ringsAsked(day);
  const values = [day.quests.value, day.focus.value, day.routines.value] as const;
  const empty = loaded && !day.hasAnything;
  const line =
    sealLine && state !== 'closed'
      ? sealLine
      : panelLine(state, seed, {
          t: workStart != null ? spellStart(new Date(workStart)) : null,
          title: (state === 'blockOn' ? day.nowTitle : day.nextTitle) && shortTitle((state === 'blockOn' ? day.nowTitle : day.nextTitle)!),
          hour,
        });

  // The dock's head rests with this face while no reaction plays.
  useEffect(() => {
    if (!mascotOn || !loaded) return;
    setRestingFace(restFace);
  }, [mascotOn, loaded, restFace, setRestingFace]);
  useEffect(() => () => setRestingFace(null), [setRestingFace]);

  // Only the shape on screen draws (R5.4): Today places both and hides one by width.
  const shown = compact !== wide;
  // The line on screen, for the dock to stay clear of (N5.8).
  const says = shown && mascotOn && loaded ? line : null;
  useEffect(() => {
    if (!shown) return;
    setPanelSays(says);
    return () => setPanelSays(null);
  }, [shown, says, setPanelSays]);
  if (!shown) return null;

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
      size={compact ? COMPACT_PX : wide ? 200 : 150}
      face={look.face}
      pose={look.pose}
      worlds={look.pose === 'cheer' ? ALL_LIT : worldsFor(day.quests.done, day.quests.total)}
      wave={state === 'welcome' && !reduce}
      className={compact ? undefined : '-my-1'}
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
        {/* As tall as with a three-line message, so a shorter one doesn't pull the page up under a tap. */}
        <div className={`flex items-center gap-3 ${mascotOn ? 'min-h-[138px]' : ''}`}>
          {mascotOn ? (
            // Taller than the row: stands out of the panel's top edge, the row keeps its height.
            <span ref={popRef} className="tock-pop -mb-5 -mt-7 shrink-0">
              {figure}
            </span>
          ) : (
            figure
          )}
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
