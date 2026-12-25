/** The frame the coach's sheets share: from the bottom on a phone, a box in the middle on a wide screen. */

import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useDialog } from '../lib/useDialog';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Above the title: what it is about. */
  about?: string;
  closeLabel?: string;
  children: ReactNode;
}

export function Sheet({ open, onClose, title, about, closeLabel = 'Close', children }: Props) {
  const ref = useDialog(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[210] flex items-end justify-center bg-black/70 sm:items-center sm:p-5"
        >
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            initial={{ y: 40 }}
            animate={{ y: 0 }}
            exit={{ y: 40 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-(--color-border) p-5 outline-none sm:rounded-2xl edge:pb-[calc(1.25rem+var(--safe-bottom))]"
            style={{ background: 'var(--color-surface2)' }}
          >
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                {about && <p className="truncate text-[13px] text-(--color-muted)">{about}</p>}
                <h2 className="text-xl">{title}</h2>
              </div>
              <button type="button" onClick={onClose} aria-label={closeLabel} className="icon-btn -mr-2 -mt-1">
                <X size={18} aria-hidden />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
