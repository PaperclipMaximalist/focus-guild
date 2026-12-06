import { useLayoutEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useToastStore, toastStamp, type Toast, type ToastVariant } from './toastStore';
import { setToastStack } from './fabOwner';
import { tockMark } from './mascot/tockMark';
import { useMascotStore } from '../store/useMascotStore';

/** The icon carries the kind of news; the toast itself stays neutral. */
const TINT: Record<ToastVariant, string> = {
  xp:      'var(--color-primary)',
  streak:  'var(--color-gold)',
  badge:   'var(--color-primary)',
  levelup: 'var(--color-primary)',
  error:   'var(--color-fire)',
};

/**
 * The stamp's one thump on arrival: CSS only, and none at all with reduced
 * motion (it then simply appears).
 */
const STAMP_CSS =
  '@keyframes fg-toast-stamp{0%{transform:scale(1.45) rotate(-10deg);opacity:0}55%{transform:scale(0.9) rotate(3deg);opacity:1}100%{transform:scale(1) rotate(0)}}' +
  '.fg-toast-stamp{animation:fg-toast-stamp 360ms cubic-bezier(0.22,1,0.36,1) both}' +
  '@media (prefers-reduced-motion: reduce){.fg-toast-stamp{animation:none}}';

/**
 * Tock's head, without the neon ears (it shows on Today too), as the XP
 * notice's mark, with the proud face of the reward moment (R5.6).
 */
function TockStamp({ id }: { id: number }) {
  // Pure markup from fixed options: nothing a member typed reaches it.
  const svg = useMemo(() => tockMark({ pid: `toast-${id}`, ears: false, face: 'proud' }), [id]);
  return <span className="fg-toast-stamp block h-[26px] w-[30px] shrink-0 [&>svg]:h-full [&>svg]:w-full" aria-hidden dangerouslySetInnerHTML={{ __html: svg }} />;
}

function ToastIcon({ t, tockOn }: { t: Toast; tockOn: boolean }) {
  if (toastStamp(t, tockOn) === 'tock') return <TockStamp id={t.id} />;
  return <t.icon className="shrink-0" size={18} strokeWidth={2} aria-hidden style={{ color: TINT[t.variant] }} />;
}

/**
 * Notices. On a phone: a compact bar just above the bottom navigation, the
 * width of the screen, at most two at once (toastStore's MAX_TOASTS), so the
 * list being worked on stays in view. On a wide screen: bottom right.
 *
 * The container tells the floating + how tall the notices are, so the + lifts
 * above them on a phone instead of covering one (director's decision 2).
 */
export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);
  // Mascot off (Settings): no Tock stamp, the plain icon (R5.3).
  const tockOn = useMascotStore((s) => s.enabled);
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const report = () => setToastStack(el.getBoundingClientRect().height);
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(report);
    watch.observe(el);
    return () => {
      watch.disconnect();
      setToastStack(0);
    };
  }, []);

  return (
    <div
      ref={box}
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-[4.5rem] z-[500] mx-auto flex max-w-md flex-col items-stretch gap-1.5 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:mx-0 lg:max-w-none lg:items-end lg:gap-2 edge:max-lg:bottom-[calc(4.5rem+var(--safe-bottom))]"
    >
      {toasts.some((t) => toastStamp(t, tockOn) === 'tock') && <style>{STAMP_CSS}</style>}
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ y: 12, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            role={t.variant === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-(--color-border-strong) py-1.5 pl-3 pr-1.5 text-sm font-medium shadow-lg shadow-black/40 lg:min-w-[240px] lg:max-w-[360px] lg:gap-3 lg:py-2.5 lg:pl-3.5 lg:pr-2.5"
            style={{ background: 'var(--color-surface2)' }}
          >
            <ToastIcon t={t} tockOn={tockOn} />
            <div className="min-w-0 flex-1 leading-tight">
              {/* Two lines at most on a phone: a notice that says where a quest went is not cut mid-sentence. */}
              <strong className="block max-lg:line-clamp-2">{t.title}</strong>
              {/* The second line may wrap once, so news is never cut to an ellipsis mid-word (N3.12). */}
              {t.sub && <span className="line-clamp-2 block text-xs text-(--color-muted)">{t.sub}</span>}
            </div>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action!.run();
                  dismiss(t.id);
                }}
                // The name says what it undoes, for a screen reader hearing two notices.
                aria-label={`${t.action.label}: ${t.title}`}
                className="btn-quiet shrink-0 px-3 text-xs font-bold"
              >
                {t.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
