/**
 * Spin the Wheel — picks a random quest (weighted server-side by priority).
 * Visual: animated wheel-shaped reveal that lands on the picked title.
 */

import { useDialog } from '../lib/useDialog';
import { achievementIcon, achievementName } from '../lib/achievementCatalog';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, type Quest, type UnlockedAchievement } from '../lib/api';
import { useToastStore } from './toastStore';
import { useAchievementsStore } from '../store/useAchievementsStore';
import { sfxSpin, sfxAchievement } from '../lib/sfx';
import { Check, Dices, Target } from 'lucide-react';
import { WORDS } from '../lib/names';

interface Props {
  open: boolean;
  onClose: () => void;
  onAccept: (questId: string) => void;
}

export function SpinWheel({ open, onClose, onAccept }: Props) {
  const [spinning, setSpinning] = useState(false);
  const [picked, setPicked] = useState<Quest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pushToast = useToastStore((s) => s.push);
  const addUnlocked = useAchievementsStore((s) => s.addUnlocked);

  const spin = async () => {
    setSpinning(true);
    setPicked(null);
    setError(null);
    sfxSpin();
    try {
      // Build suspense: animate for ~1.2s before revealing.
      const [result] = await Promise.all([
        api.quests.spinWheel(),
        new Promise((r) => setTimeout(r, 1200)),
      ]);
      setPicked(result.picked);
      if (result.newlyUnlocked.length > 0) {
        addUnlocked(
          result.newlyUnlocked.map((a) => ({ ...a, unlockedAt: new Date().toISOString() })),
        );
        result.newlyUnlocked.forEach((a: UnlockedAchievement, idx) => {
          setTimeout(() => {
            sfxAchievement();
            pushToast({
              icon: achievementIcon(a.slug),
              title: `Achievement unlocked: ${achievementName(a)}`,
              sub: `+${a.xpReward} XP — ${a.description}`,
              variant: 'badge',
            });
          }, 600 + idx * 350);
        });
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setSpinning(false);
    }
  };

  const close = () => {
    setPicked(null);
    setSpinning(false);
    setError(null);
    onClose();
  };
  const boxRef = useDialog(open, close);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-5 edge:pt-[calc(1.25rem+var(--safe-top))] edge:pb-[calc(1.25rem+var(--safe-bottom))]"
        >
          <motion.div
            initial={{ scale: 0.9, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            ref={boxRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="spin-title"
            tabIndex={-1}
            className="max-h-[calc(100dvh-2rem)] edge:max-h-[calc(100dvh-2.5rem-var(--safe-top)-var(--safe-bottom))] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border p-6 text-center outline-none"
            style={{
              background: 'var(--color-surface2)',
              borderColor: 'var(--color-border)',
            }}
          >
            <h2 id="spin-title" className="text-lg font-bold mb-1" style={{ color: 'var(--color-text)' }}>
              <span className="inline-flex items-center gap-1.5"><Dices size={20} aria-hidden /> {WORDS.pickOne}</span>
            </h2>
            <p className="text-xs mb-4" style={{ color: 'var(--color-muted)' }}>
              Random quest, weighted by priority. Let the dice decide.
            </p>

            <div
              className="relative mx-auto mb-4 flex items-center justify-center"
              style={{ width: 200, height: 200 }}
            >
              <motion.div
                className="absolute inset-0 rounded-full"
                style={{
                  // Hard-stop segments: a dial, not a colour blur.
                  background:
                    'repeating-conic-gradient(from 0deg, var(--color-primary) 0deg 12deg, var(--color-surface2) 12deg 30deg)',
                }}
                animate={{ rotate: spinning ? 1080 : 0 }}
                transition={{ duration: 1.2, ease: 'easeOut' }}
              />
              <div
                className="absolute rounded-full flex items-center justify-center text-4xl"
                style={{
                  inset: 12,
                  background: 'var(--color-surface)',
                  border: '1.5px solid var(--color-border)',
                }}
              >
                {picked ? <Target size={40} strokeWidth={1.5} aria-hidden /> : <Dices size={40} strokeWidth={1.5} aria-hidden />}
              </div>
            </div>

            {picked && !spinning && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-4"
              >
                <p className="text-xs mb-1" style={{ color: 'var(--color-muted)' }}>
                  Your destiny:
                </p>
                <p className="text-lg font-bold mb-1" style={{ color: 'var(--color-text)' }}>
                  {picked.title}
                </p>
                <p className="text-xs" style={{ color: 'var(--color-muted)' }}>
                  {picked.estimatedMinutes}m
                  {picked.deadline && ` · due ${new Date(picked.deadline).toLocaleDateString()}`}
                </p>
              </motion.div>
            )}

            {error && (
              <p className="text-xs mb-3" style={{ color: 'var(--color-fire)' }}>
                {error}
              </p>
            )}

            <div className="flex justify-center gap-2">
              {!picked && (
                <button
                  onClick={spin}
                  disabled={spinning}
                  className="rounded-md px-5 py-2 text-sm font-semibold text-(--color-on-primary) transition disabled:opacity-40"
                  style={{ background: 'var(--color-primary)' }}
                >
                  {spinning ? 'Spinning…' : <span className="inline-flex items-center gap-1.5"><Dices size={14} aria-hidden /> Spin</span>}
                </button>
              )}
              {picked && (
                <>
                  <button
                    onClick={() => {
                      onAccept(picked.id);
                      close();
                    }}
                    className="rounded-md px-5 py-2 text-sm font-semibold text-(--color-on-primary)"
                    style={{ background: 'var(--color-green)' }}
                  >
                    <span className="inline-flex items-center gap-1.5"><Check size={14} aria-hidden /> Do it</span>
                  </button>
                  <button
                    onClick={() => {
                      setPicked(null);
                      spin();
                    }}
                    className="rounded-md border border-(--color-border) bg-white/5 px-5 py-2 text-sm font-semibold"
                  >
                    Re-spin
                  </button>
                </>
              )}
              <button
                onClick={close}
                className="rounded-md border border-(--color-border) bg-white/5 px-4 py-2 text-sm font-semibold"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
