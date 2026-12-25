/**
 * Today's bounty: up to three quests that keep being put off, one of them to
 * pick. Folded to one row on Today (`compact`), open on the Journey page.
 * What counts as avoided, and what it pays, is server/src/lib/bounty.ts.
 */

import { useState } from 'react';
import { Check, ChevronDown, DoorOpen, Play, Target, Timer, TriangleAlert } from 'lucide-react';
import { errorText, type BountyDTO, type BountyOfferDTO } from '../lib/api';
import { sfxClick } from '../lib/sfx';
import { useToastStore } from '../components/toastStore';
import { sittingText } from './journeyWords';
import { useCoachStore } from '../store/useCoachStore';
import { useJourneyStore } from '../store/useJourneyStore';
import { useTimerStore } from '../store/useTimerStore';

export function BountyBoard({ bounty, compact = false }: { bounty: BountyDTO; compact?: boolean }) {
  const take = useJourneyStore((s) => s.take);
  const load = useJourneyStore((s) => s.load);
  const openStuck = useCoachStore((s) => s.openStuck);
  const pushToast = useToastStore((s) => s.push);
  const [open, setOpen] = useState(!compact);
  const [busy, setBusy] = useState<string | null>(null);

  const pick = async (id: string) => {
    if (busy) return;
    setBusy(id);
    try {
      await take(id);
      sfxClick();
      if (compact) setOpen(false);
    } catch (e) {
      pushToast({ icon: TriangleAlert, title: 'Couldn’t pick that one', sub: errorText(e), variant: 'error' });
      void load();
    } finally {
      setBusy(null);
    }
  };

  const { state, mark, xp } = bounty;
  if (state === 'claimed' && mark) {
    return (
      <Row icon={Check} tone="var(--color-green)" title={`Bounty claimed: ${mark.title}`} sub="There is a new board tomorrow" />
    );
  }
  if (state === 'empty') {
    // Nothing is being avoided: on Today that needs no row at all.
    return compact ? null : <Row icon={Target} title="Nothing on the board" sub="Quests you put off, or that sit for a few days, turn up here." />;
  }

  const others = bounty.offers.filter((o) => o.id !== mark?.id);
  return (
    <>
      {state === 'taken' && mark ? (
        <Row
          icon={Target}
          tone="var(--color-gold)"
          title={mark.title}
          sub={`Today’s bounty, +${xp} XP ${mark.sitting ? sittingText(mark) : 'when you finish it'}${mark.parentTitle ? `. A step of ${mark.parentTitle}` : ''}`}
        >
          <button type="button" onClick={() => openStuck(mark)} aria-haspopup="dialog" aria-label={`Stuck on ${mark.title}?`} className="icon-btn shrink-0">
            <DoorOpen size={17} aria-hidden />
          </button>
          <StartButton offer={mark} />
          {others.length > 0 && <Fold open={open} onClick={() => setOpen((v) => !v)} label="Swap the bounty for another quest" />}
        </Row>
      ) : (
        <Row icon={Target} title="Bounty board" sub={`Pick one you keep putting off. Do it today for +${xp} XP`}>
          {compact && <Fold open={open} onClick={() => setOpen((v) => !v)} label="Show the bounty board" />}
        </Row>
      )}
      {open &&
        others.map((o) => (
          <div key={o.id} className="flex items-center gap-3 px-3.5 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold leading-snug">{o.title}</p>
              <p className="mt-0.5 text-[13px] text-(--color-muted)">
                {o.why} · {o.sitting ? `just ${o.minutes} min of it` : `${o.minutes} min`}{o.parentTitle ? ` · a step of ${o.parentTitle}` : ''}
              </p>
            </div>
            <button type="button" onClick={() => void pick(o.id)} disabled={!!busy} aria-label={`Pick ${o.title} as today’s bounty`} className="btn-quiet shrink-0 disabled:opacity-50">
              {busy === o.id ? 'Picking…' : state === 'taken' ? 'Swap' : 'Pick'}
            </button>
          </div>
        ))}
    </>
  );
}

export function StartButton({ offer }: { offer: Pick<BountyOfferDTO, 'id' | 'title' | 'minutes'> & { sitting?: boolean; done?: number } }) {
  // One session at a time: with the timer on something else, this opens it rather than ending it.
  const running = useTimerStore((s) => s.active?.questTitle);
  const start = useTimerStore((s) => s.start);
  const show = useTimerStore((s) => s.show);
  return running ? (
    <button type="button" onClick={show} className="btn-quiet shrink-0" aria-label={`Open the timer, running on ${running}`}>
      <Timer size={14} aria-hidden /> Timer
    </button>
  ) : (
    <button
      type="button"
      onClick={() => start({ questId: offer.id, questTitle: offer.title, durationMin: Math.max(5, offer.minutes - (offer.done ?? 0)), sitting: offer.sitting })}
      className="btn-quiet shrink-0"
      aria-label={`Start ${offer.title}`}
    >
      <Play size={14} aria-hidden /> Start
    </button>
  );
}

function Fold({ open, onClick, label }: { open: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={open} aria-label={label} className="icon-btn">
      <ChevronDown size={17} className={`transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
    </button>
  );
}

function Row({ icon: Icon, tone, title, sub, children }: { icon: typeof Target; tone?: string; title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-3.5 py-3">
      <Icon size={18} className="shrink-0 text-(--color-muted)" style={tone ? { color: tone } : undefined} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold leading-snug">{title}</p>
        <p className="mt-0.5 text-[13px] text-(--color-muted)">{sub}</p>
      </div>
      {children}
    </div>
  );
}
