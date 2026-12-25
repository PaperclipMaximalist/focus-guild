/**
 * "I'm stuck": say what is in the way, pick one of two small ways in, and the
 * timer starts on that deal. The way that has worked for this member before
 * comes first (server lib/stuck.ts).
 */

import { useEffect, useState } from 'react';
import { ArrowLeft, BatteryLow, ChevronRight, Compass, Coffee, Mountain, Play, ShieldQuestion, Timer, TriangleAlert } from 'lucide-react';
import { api, errorText, type Blocker, type StuckDTO, type WayRecordDTO } from '../lib/api';
import { sfxClick, sfxStart } from '../lib/sfx';
import { useToastStore } from '../components/toastStore';
import { useCoachStore, type QuestRef } from '../store/useCoachStore';
import { useQuestStore } from '../store/useQuestStore';
import { useTimerStore } from '../store/useTimerStore';
import { BLOCKER_TEXT, WAY_TEXT, recordText } from './coachWords';
import { Sheet } from './Sheet';

const ICONS: Record<Blocker, typeof Coffee> = { boring: Coffee, big: Mountain, unclear: Compass, worried: ShieldQuestion, tired: BatteryLow };

export function StuckSheet() {
  const quest = useCoachStore((s) => s.stuck);
  const close = useCoachStore((s) => s.closeStuck);
  const [blocker, setBlocker] = useState<Blocker | null>(null);
  // Keyed by quest below, so each opening starts at the question.
  const shut = () => {
    setBlocker(null);
    close();
  };
  return (
    <Sheet open={!!quest} onClose={shut} about={quest?.title} title={blocker ? 'Two small ways in' : 'What’s in the way?'}>
      {quest && <Ways key={quest.id} quest={quest} blocker={blocker} setBlocker={setBlocker} onDone={shut} />}
    </Sheet>
  );
}

function Ways({ quest, blocker, setBlocker, onDone }: { quest: QuestRef; blocker: Blocker | null; setBlocker: (b: Blocker | null) => void; onDone: () => void }) {
  const [data, setData] = useState<StuckDTO | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [first, setFirst] = useState('');
  const [busy, setBusy] = useState(false);
  const running = useTimerStore((s) => s.active);
  const pushToast = useToastStore((s) => s.push);

  useEffect(() => {
    let live = true;
    api.coach
      .stuck(quest.id)
      .then((d) => live && setData(d))
      .catch((e: unknown) => live && setFailed(errorText(e)));
    return () => {
      live = false;
    };
  }, [quest.id]);

  if (running) {
    return (
      <div className="mt-4">
        <p className="text-sm text-(--color-muted)">
          The timer is already running on <span className="font-semibold text-(--color-text)">{running.questTitle}</span>. Stop it first, or carry on with that one.
        </p>
        <button
          type="button"
          className="btn-primary mt-4"
          onClick={() => {
            onDone();
            useTimerStore.getState().show();
          }}
        >
          <Timer size={15} aria-hidden /> Open the timer
        </button>
      </div>
    );
  }

  if (!blocker) {
    return (
      <div className="panel rows mt-4 overflow-hidden">
        {(Object.keys(BLOCKER_TEXT) as Blocker[]).map((b) => {
          const Icon = ICONS[b];
          return (
            <button
              key={b}
              type="button"
              onClick={() => {
                sfxClick();
                setBlocker(b);
              }}
              className="focus-inset flex min-h-12 w-full items-center gap-3 px-3.5 py-2.5 text-left text-[15px] font-semibold transition-colors hover:bg-white/[0.04]"
            >
              <Icon size={18} className="shrink-0 text-(--color-muted)" aria-hidden />
              <span className="flex-1">{BLOCKER_TEXT[b].label}</span>
              <ChevronRight size={16} className="shrink-0 text-(--color-muted)" aria-hidden />
            </button>
          );
        })}
      </div>
    );
  }

  const start = async (r: WayRecordDTO) => {
    if (busy) return;
    setBusy(true);
    const easier = r.way === 'easier' ? data?.easier : null;
    const text = r.way === 'first' ? first.trim() : '';
    try {
      const { minutes } = await api.coach.pickWay(quest.id, { blocker, way: r.way, ...(text ? { first: text } : {}), ...(easier ? { startId: easier.id } : {}) });
      sfxStart();
      const known = useQuestStore.getState();
      const q = known.quests.find((x) => x.id === quest.id) ?? known.recurring.find((x) => x.id === quest.id);
      const left = q && q.estimatedMinutes > 0 ? (q.rolledUpMinutes ?? q.estimatedMinutes) - (q.actualMinutes ?? 0) : Infinity;
      onDone();
      useTimerStore.getState().start(
        easier
          ? { questId: easier.id, questTitle: easier.title, durationMin: Math.max(5, minutes) }
          : {
              questId: quest.id,
              questTitle: quest.title,
              durationMin: minutes,
              daily: q?.isRecurring,
              deal: { line: text ? `First: ${text}` : WAY_TEXT[r.way].line, partial: left > minutes },
            },
      );
    } catch (e) {
      pushToast({ icon: TriangleAlert, title: 'Couldn’t start that', sub: errorText(e), variant: 'error' });
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setBlocker(null)} className="btn-quiet mt-3 h-8 min-h-0 px-2.5 text-xs">
        <ArrowLeft size={14} aria-hidden /> {BLOCKER_TEXT[blocker].label}
      </button>
      {failed ? (
        <p role="alert" className="mt-4 text-sm text-(--color-muted)">Couldn’t load this just now. {failed}</p>
      ) : !data ? (
        <div className="mt-4 space-y-3" aria-busy="true" aria-label="Loading">
          <div className="skeleton h-24" />
          <div className="skeleton h-24" />
        </div>
      ) : (
        <div className="panel rows mt-4 overflow-hidden">
          {data.ways[blocker]
            .filter((r) => r.way !== 'easier' || data.easier)
            .map((r, i) => {
              const t = WAY_TEXT[r.way];
              const easier = r.way === 'easier' ? data.easier : null;
              const record = recordText(r);
              const title = easier ? `Do “${easier.title}” first` : t.title;
              return (
                <div key={r.way} className="px-3.5 py-3.5">
                  {record && <p className="mb-0.5 text-[13px] font-semibold" style={{ color: 'var(--color-green)' }}>{record}</p>}
                  <p className="text-[15px] font-semibold leading-snug">{title}</p>
                  <p className="mt-0.5 text-[13px] text-(--color-muted)">{easier ? `${easier.minutes} min, and something is finished. Then come back to this one.` : t.how}</p>
                  {r.way === 'first' && (
                    <input
                      value={first}
                      onChange={(e) => setFirst(e.target.value)}
                      maxLength={200}
                      aria-label="The first small thing"
                      placeholder="Open the document and write the title"
                      className="form-input mt-2.5 w-full"
                      onKeyDown={(e) => e.key === 'Enter' && first.trim() && void start(r)}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => void start(r)}
                    disabled={busy || (r.way === 'first' && !first.trim())}
                    aria-label={`Start: ${title}`}
                    className={`${i === 0 ? 'btn-primary' : 'btn-quiet'} mt-3 disabled:opacity-50`}
                  >
                    <Play size={14} aria-hidden /> Start
                  </button>
                </div>
              );
            })}
        </div>
      )}
    </>
  );
}
