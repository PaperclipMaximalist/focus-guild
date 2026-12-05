/**
 * A finished quest on the Quests page: when it was finished, the time it
 * really took when that is known ("40m focused", else "45m estimated"), and
 * Not done to reopen it (S3.5). Its title opens the finished quest's sheet
 * (S4.4), which says the same and offers Not done too.
 */

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { Quest } from '../lib/api';
import { doneMinutesLabel } from './questGroups';
import { Check, RotateCcw } from 'lucide-react';

export function QuestsDoneRow({ quest, onNotDone, onOpen }: { quest: Quest; onNotDone: () => Promise<unknown>; onOpen?: () => void }) {
  const [busy, setBusy] = useState(false);
  const at = quest.completedAt ? new Date(quest.completedAt) : null;
  const minutes = doneMinutesLabel(quest);
  const reopen = () => {
    if (busy) return;
    setBusy(true);
    onNotDone().catch(() => undefined).finally(() => setBusy(false));
  };
  return (
    <motion.div layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
      <div className="group flex items-start gap-3 px-3.5 py-3">
        <span
          className="mt-px grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2"
          style={{ borderColor: 'var(--color-green)', background: 'var(--color-green)', color: 'var(--color-on-primary)' }}
          aria-hidden
        >
          <Check size={13} strokeWidth={3} />
        </span>
        <div className="min-w-0 flex-1">
          {onOpen ? (
            <button
              type="button"
              onClick={onOpen}
              aria-haspopup="dialog"
              className="block w-full text-left text-[15px] font-semibold leading-snug text-(--color-muted)"
            >
              <span className="sr-only">Done: </span>
              {quest.title}
            </button>
          ) : (
            <div className="text-[15px] font-semibold leading-snug text-(--color-muted)">
              <span className="sr-only">Done: </span>
              {quest.title}
            </div>
          )}
          <div className="tnum mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] text-(--color-muted)">
            {at && <span>Finished {at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>}
            {minutes && <span>{minutes}</span>}
            {quest.tags?.map((t) => (
              <span key={t} className="opacity-80">
                #{t}
              </span>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={reopen}
          disabled={busy}
          aria-label={`Mark ${quest.title} as not done`}
          className="btn-quiet h-8 min-h-0 shrink-0 px-2.5 text-xs disabled:opacity-50"
        >
          <RotateCcw size={13} aria-hidden /> Not done
        </button>
      </div>
    </motion.div>
  );
}
