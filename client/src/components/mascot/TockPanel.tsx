/**
 * Tock, the guild's courier, with the member's day as three rings: quests
 * sealed, focus minutes, routines (tockDay.ts says how each is counted).
 * Shown on Today, which mounts it; it reads the stores itself and loads
 * nothing (Today loads the lists and the plan).
 *
 * One compact row: the figure (150 px tall on a phone, 200 on a wide
 * screen), then one line from Tock and the three numbers, each with its
 * ring's colour.
 *
 *   - A quest sealed (the store's "fg:departed") or a routine ticked: Tock
 *     stamps for about a second, then looks proud, and the ring eases on.
 *   - All three rings closed: the cheer pose.
 *   - No quests yet: Tock waves, and its line says what to do first.
 *   - Reduced motion: no pose changes, rings jump to their value.
 *   - Mascot off (Settings): only the three rings and the numbers.
 */

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useQuestStore } from '../../store/useQuestStore';
import { useScheduleStore } from '../../store/useScheduleStore';
import { useMascotStore } from '../../store/useMascotStore';
import { panelLine, type PanelState } from '../../lib/mascotLines';
import { Tock } from './Tock';
import { TockRings } from './TockRings';
import { RING_COLORS } from './tockShapes';
import { panelLook, ringWords, routinesTicked, tockDay, type StampPhase, type TockDay } from './tockDay';

/** How long the stamp pose holds, then the proud face after it. */
const STAMP_MS = 1000;
const PROUD_MS = 1600;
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

function stateOf(day: TockDay, hour: number): PanelState {
  if (!day.hasAnything) return 'empty';
  if (day.allClosed) return 'closed';
  if (hour >= 22 || hour < 5) return 'night';
  return day.quests.done + day.routines.done > 0 || day.focus.done > 0 ? 'going' : 'start';
}

/** Days since the epoch on this device's calendar: the line's seed, steady for a day. */
const daySeed = (now: number) => {
  const d = new Date(now);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
};

export default function TockPanel() {
  const quests = useQuestStore((s) => s.quests);
  const completed = useQuestStore((s) => s.completed);
  const recurring = useQuestStore((s) => s.recurring);
  const loaded = useQuestStore((s) => s.loaded);
  const schedule = useScheduleStore((s) => s.schedule);
  const blockQuests = useScheduleStore((s) => s.blockQuests);
  const mascotOn = useMascotStore((s) => s.enabled);
  const wide = useSyncExternalStore(subscribeWide, readWide, () => true);
  const reduce = useSyncExternalStore(subscribeReduce, readReduce, () => false);
  const [now, setNow] = useState(() => Date.now());
  const [phase, setPhase] = useState<StampPhase>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(id);
  }, []);

  // A seal: the stamp, then a proud beat. Under reduced motion only the face changes.
  useEffect(() => {
    if (!mascotOn) return;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const clear = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };
    const stamp = () => {
      clear();
      setNow(Date.now());
      const still = readReduce();
      setPhase(still ? 'proud' : 'stamp');
      if (!still) timers.push(setTimeout(() => setPhase('proud'), STAMP_MS));
      timers.push(setTimeout(() => setPhase(null), (still ? 0 : STAMP_MS) + PROUD_MS));
    };
    window.addEventListener('fg:departed', stamp);
    const offRoutines = useQuestStore.subscribe((s, prev) => {
      if (s.recurring !== prev.recurring && routinesTicked(prev.recurring, s.recurring, prev.recurringLoaded) > 0) stamp();
    });
    return () => {
      window.removeEventListener('fg:departed', stamp);
      offRoutines();
      clear();
    };
  }, [mascotOn]);

  const day = useMemo(
    () => tockDay({ quests, completed, recurring, schedule, blockQuests, now }),
    [quests, completed, recurring, schedule, blockQuests, now],
  );
  const hour = new Date(now).getHours();
  const look = panelLook(day, { phase, hour, reduce });
  const words = ringWords(day);
  const values = [day.quests.value, day.focus.value, day.routines.value] as const;
  const empty = loaded && !day.hasAnything;

  return (
    // A row where there is room for the words beside the figure (a phone's
    // full width), the figure above the words in a narrow column (the desktop's side column).
    <section className="panel @container px-3 py-2 lg:px-4 lg:py-3" aria-label="Your day so far" aria-busy={!loaded || undefined}>
      <div className={`flex items-center gap-3 ${mascotOn ? 'flex-col @min-[20rem]:flex-row' : 'flex-row'}`}>
      {mascotOn ? (
        <Tock size={wide ? 200 : 150} face={look.face} pose={look.pose} rings={values} className="-my-1" />
      ) : (
        <TockRings values={values} size={wide ? 72 : 60} />
      )}
      <div className="min-w-0 flex-1 self-stretch @min-[20rem]:self-center">
        {mascotOn && loaded && (
          <p className="text-sm font-semibold leading-snug lg:text-base">{panelLine(stateOf(day, hour), daySeed(now))}</p>
        )}
        {loaded && !empty && (
          <ul className={`${mascotOn ? 'mt-2' : ''} space-y-1 text-[13px] text-(--color-muted) lg:text-sm`}>
            {words.map((w, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2" style={{ borderColor: RING_COLORS[i] }} aria-hidden />
                <span className="min-w-0">{w}</span>
              </li>
            ))}
          </ul>
        )}
        {!mascotOn && empty && <p className="text-sm text-(--color-muted)">No quests yet. Add one and your day gets planned.</p>}
      </div>
      </div>
    </section>
  );
}
