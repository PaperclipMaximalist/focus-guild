/**
 * What the Guild does, in one move: a pile of slips lifts, sorts itself and
 * lands as a day with times. An example, not the member's own quests (those
 * come two screens on), and it can be messed up again for the fun of it.
 */

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Shuffle } from 'lucide-react';
import { sfxClick } from '../lib/sfx';

const ROW = 46;
/** In the order of the day; `pile` is where the slip lies before that. */
const SLIPS = [
  { title: 'Essay draft', time: '4:00', note: 'due Friday', pile: { x: 24, y: 104, rotate: -13 } },
  { title: 'Reply to Sam', time: '4:50', note: '10m', pile: { x: -18, y: 38, rotate: 9 } },
  { title: 'Break', time: '5:00', note: '30m', pile: { x: 26, y: 156, rotate: 14 } },
  { title: 'Study math', time: '5:30', note: '45m', pile: { x: -26, y: 138, rotate: -7 } },
  { title: 'Laundry', time: '6:20', note: '15m', pile: { x: 16, y: 70, rotate: 18 } },
] as const;
const HOLD_MS = 1300;

export function PileToPlan() {
  const [sorted, setSorted] = useState(false);
  useEffect(() => {
    if (sorted) return;
    const t = setTimeout(() => setSorted(true), HOLD_MS);
    return () => clearTimeout(t);
  }, [sorted]);

  return (
    <div className="w-full max-w-[26rem]">
      <div className="relative" style={{ height: ROW * SLIPS.length, perspective: 900 }} aria-hidden>
        {SLIPS.map((s, i) => (
          <motion.div
            key={s.title}
            className="absolute inset-x-0 top-0"
            style={{ zIndex: sorted ? i : SLIPS.length - i }}
            initial={{ ...s.pile, scale: 0.78, rotateX: 28, rotateY: i % 2 ? 14 : -14, opacity: 0 }}
            animate={
              sorted
                ? { x: 0, y: i * ROW, rotate: 0, scale: 1, rotateX: 0, rotateY: 0, opacity: 1 }
                : { ...s.pile, scale: 0.78, rotateX: 28, rotateY: i % 2 ? 14 : -14, opacity: 1 }
            }
            transition={{ type: 'spring', stiffness: 170, damping: 19, delay: i * 0.07 }}
          >
            <div className={sorted ? '' : 'tour-float'} style={{ animationDelay: `${i * -0.7}s` }}>
              <div className="flex h-10 items-center gap-3 rounded-(--radius-card) border border-(--color-border-strong) bg-(--color-surface2) px-3">
                <span className={`tnum w-10 text-[15px] transition-opacity duration-300 ${sorted ? 'opacity-100' : 'opacity-0'} ${i === 0 ? 'text-(--color-primary)' : ''}`}>
                  {s.time}
                </span>
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{s.title}</span>
                <span className={`text-xs text-(--color-muted) transition-opacity duration-300 ${sorted ? 'opacity-100' : 'opacity-0'}`}>{s.note}</span>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
      <button
        type="button"
        disabled={!sorted}
        onClick={() => {
          sfxClick();
          setSorted(false);
        }}
        className="btn-quiet mt-2 min-h-11 bg-transparent px-3 text-(--color-muted)"
      >
        <Shuffle size={15} aria-hidden /> Mess it up again
      </button>
    </div>
  );
}
