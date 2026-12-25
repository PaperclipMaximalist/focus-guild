/**
 * On Today after days away: hello, one small quest to begin with, and one tap
 * to give the late pile new dates. Also where a paused streak is picked up
 * again. Put away for the day with its cross; the ready streak stays.
 */

import { useState } from 'react';
import { CalendarClock, Flame, TriangleAlert, X } from 'lucide-react';
import { api, errorText } from '../lib/api';
import { dayKey } from '../lib/date';
import { isLate } from '../lib/questState';
import { planInputsChanged } from '../lib/planEvents';
import { sfxComplete } from '../lib/sfx';
import { StartButton } from '../journey/BountyBoard';
import { useToastStore } from '../components/toastStore';
import { useCoachStore } from '../store/useCoachStore';
import { useQuestStore } from '../store/useQuestStore';
import { useUserStore } from '../store/useUserStore';
import { repairText } from './coachWords';
import { spreadDates } from './spread';
import { useCoachLoaded } from './useCoachLoaded';

const HIDDEN_KEY = 'fg:comeback-hidden';
const hiddenDay = () => {
  try {
    return localStorage.getItem(HIDDEN_KEY);
  } catch {
    return null;
  }
};

export function ComebackCard() {
  useCoachLoaded();
  const today = useCoachStore((s) => s.today);
  const quests = useQuestStore((s) => s.quests);
  const pushToast = useToastStore((s) => s.push);
  const [hidden, setHidden] = useState(hiddenDay);
  const [busy, setBusy] = useState<'dates' | 'streak' | null>(null);
  if (!today) return null;

  const { repair } = today;
  const ready = !!repair && repair.toGo <= 0;
  const away = hidden === dayKey(new Date()) ? 0 : today.away;
  const showRepair = !!repair && (ready || hidden !== dayKey(new Date()));
  if (!away && !showRepair) return null;

  const late = quests.filter((q) => isLate(q));
  const small = today.small && quests.some((q) => q.id === today.small!.id) ? today.small : null;

  const hide = () => {
    const day = dayKey(new Date());
    setHidden(day);
    try {
      localStorage.setItem(HIDDEN_KEY, day);
    } catch {
      // Private mode: hidden for this visit.
    }
  };

  const setDates = async (dates: Array<{ id: string; deadline: string }>) => {
    const results = await Promise.allSettled(dates.map((d) => api.quests.update(d.id, { deadline: d.deadline })));
    await useQuestStore.getState().load();
    planInputsChanged('quest-edited');
    return dates.filter((_, i) => results[i]!.status === 'fulfilled');
  };

  const spread = async () => {
    if (busy) return;
    setBusy('dates');
    const before = late.map((q) => ({ id: q.id, deadline: q.deadline! }));
    try {
      const moved = await setDates(spreadDates(late, new Date()).map((d) => ({ id: d.id, deadline: d.deadline.toISOString() })));
      if (moved.length === 0) throw new Error('Check your connection and try again.');
      const ids = new Set(moved.map((m) => m.id));
      pushToast({
        icon: CalendarClock,
        title: `${moved.length} ${moved.length === 1 ? 'quest has a new date' : 'quests have new dates'}`,
        sub: moved.length < before.length ? `${before.length - moved.length} could not be moved` : 'Over the next week, short ones first',
        variant: 'xp',
        action: { label: 'Undo', run: () => void setDates(before.filter((b) => ids.has(b.id))) },
      });
    } catch (e) {
      pushToast({ icon: TriangleAlert, title: 'Couldn’t move the dates', sub: errorText(e), variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const bringBack = async () => {
    if (busy) return;
    setBusy('streak');
    try {
      const r = await api.coach.repairStreak();
      useUserStore.getState().applyXPGain(r.totalXP, r.currentStreak, r.multiplier);
      sfxComplete();
      pushToast({ icon: Flame, title: `Your streak is ${r.currentStreak} days`, sub: 'Back, and still going', variant: 'streak' });
    } catch (e) {
      pushToast({ icon: TriangleAlert, title: 'Couldn’t bring it back', sub: errorText(e), variant: 'error' });
    } finally {
      setBusy(null);
      void useCoachStore.getState().load();
    }
  };

  const words = repair && repairText(repair);
  return (
    <section className="panel rows mb-3 overflow-hidden" aria-label={away ? 'Welcome back' : 'Your paused streak'}>
      {away > 0 && (
        <div className="flex items-start gap-3 px-3.5 py-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg">Welcome back</h2>
            <p className="mt-0.5 text-sm text-(--color-muted)">
              {away} days away. Your XP, rank and postcards are just as you left them.
            </p>
          </div>
          <Hide onClick={hide} />
        </div>
      )}
      {away > 0 && small && (
        <div className="flex items-center gap-3 px-3.5 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-(--color-muted)">Your smallest quest, to get rolling</p>
            <p className="text-[15px] font-semibold leading-snug">
              {small.title} <span className="font-normal text-(--color-muted)">{small.minutes} min</span>
            </p>
          </div>
          <StartButton offer={small} />
        </div>
      )}
      {away > 0 && late.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-3">
          <p className="w-full min-w-0 text-[15px] font-semibold leading-snug sm:w-auto sm:flex-1">
            {late.length} quests went past their date
          </p>
          <button type="button" onClick={() => void spread()} disabled={!!busy} className="btn-quiet disabled:opacity-60">
            <CalendarClock size={14} aria-hidden /> {busy === 'dates' ? 'Moving…' : 'Spread over the next week'}
          </button>
        </div>
      )}
      {showRepair && words && (
        <div className="flex items-center gap-3 px-3.5 py-3">
          <Flame size={18} className="shrink-0" style={{ color: ready ? 'var(--color-gold)' : 'var(--color-muted)' }} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold leading-snug">{words.title}</p>
            <p className="mt-0.5 text-[13px] text-(--color-muted)">{words.sub}</p>
          </div>
          {ready ? (
            <button type="button" onClick={() => void bringBack()} disabled={!!busy} className="btn-quiet shrink-0 disabled:opacity-60">
              {busy === 'streak' ? 'Bringing…' : 'Bring it back'}
            </button>
          ) : (
            !away && <Hide onClick={hide} />
          )}
        </div>
      )}
    </section>
  );
}

const Hide = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-label="Hide this for today" className="icon-btn -mr-1.5 shrink-0">
    <X size={17} aria-hidden />
  </button>
);
