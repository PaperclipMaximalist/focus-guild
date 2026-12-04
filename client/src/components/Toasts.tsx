import { AnimatePresence, motion } from 'framer-motion';
import { useToastStore, type ToastVariant } from './toastStore';

/** The icon carries the kind of news; the toast itself stays neutral. */
const TINT: Record<ToastVariant, string> = {
  xp:      'var(--color-primary)',
  streak:  'var(--color-gold)',
  badge:   'var(--color-primary)',
  levelup: 'var(--color-primary)',
  error:   'var(--color-fire)',
};

/**
 * Notices. On a phone: a compact bar just above the bottom navigation, the
 * width of the screen, at most two at once (toastStore's MAX_TOASTS), so the
 * list being worked on stays in view. On a wide screen: bottom right.
 */
export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-[4.5rem] z-[500] mx-auto flex max-w-md flex-col items-stretch gap-1.5 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:mx-0 lg:max-w-none lg:items-end lg:gap-2 edge:max-lg:bottom-[calc(4.5rem+var(--safe-bottom))]"
    >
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
            <t.icon className="shrink-0" size={18} strokeWidth={2} aria-hidden style={{ color: TINT[t.variant] }} />
            <div className="min-w-0 flex-1 leading-tight">
              <strong className="block max-lg:truncate">{t.title}</strong>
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
