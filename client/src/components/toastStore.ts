import { create } from 'zustand';
import { Star, type LucideIcon } from 'lucide-react';

export type ToastVariant = 'xp' | 'streak' | 'badge' | 'levelup' | 'error';

export interface Toast {
  id: number;
  title: string;
  /** A second, quieter line. Empty or missing: the notice is one line. */
  sub?: string;
  icon: LucideIcon;
  variant: ToastVariant;
  /** A single inline action, e.g. Undo. Tapping it also dismisses the toast. */
  action?: { label: string; run: () => void };
  /** Draw Tock's head stamp in place of the icon. The XP notice (a star) gets it without asking. */
  stamp?: 'tock';
}

/**
 * Which mark a toast shows in place of its icon: Tock's head for the XP
 * notice after a completion (useCompleteQuest pushes it with the star), or
 * for any toast that asks; otherwise none, and the icon draws. With the
 * mascot off (`tockOn` false, Settings) never Tock: the plain icon (R5.3).
 */
export function toastStamp(t: Pick<Toast, 'icon' | 'variant' | 'stamp'>, tockOn = true): 'tock' | null {
  if (!tockOn) return null;
  if (t.stamp === 'tock') return 'tock';
  return t.icon === Star && t.variant === 'xp' ? 'tock' : null;
}

interface ToastStore {
  toasts: Toast[];
  push: (t: Omit<Toast, 'id'>) => number;
  dismiss: (id: number) => void;
}

let nextId = 1;

/** How long a toast with an action (Undo) stays up; the undo window outlasts it. */
export const TOAST_ACTION_MS = 8000;
/** Errors stay long enough to read. */
export const TOAST_ERROR_MS = 6000;
export const TOAST_MS = 3500;
/**
 * At most this many notices at once. More than two stacked toasts cover the
 * list being worked on (WD10); a third pushes out the oldest.
 */
export const MAX_TOASTS = 2;

const timers = new Map<number, ReturnType<typeof setTimeout>>();

const lifetime = (t: Omit<Toast, 'id'>) => (t.action ? TOAST_ACTION_MS : t.variant === 'error' ? TOAST_ERROR_MS : TOAST_MS);

/**
 * Which toast gives way when a new one would make too many: the oldest one
 * with nothing to tap, so an Undo is not lost to a passing "Saved"; if every
 * toast has an action, the oldest.
 */
export function evictionIndex(toasts: readonly Pick<Toast, 'action'>[]): number {
  const plain = toasts.findIndex((t) => !t.action);
  return plain === -1 ? 0 : plain;
}

export const useToastStore = create<ToastStore>((set, get) => {
  const drop = (id: number) => {
    const timer = timers.get(id);
    if (timer) clearTimeout(timer);
    timers.delete(id);
    set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
  };
  const arm = (id: number, ms: number) => {
    const old = timers.get(id);
    if (old) clearTimeout(old);
    timers.set(id, setTimeout(() => drop(id), ms));
  };

  return {
    toasts: [],
    push: (t) => {
      // The same news again while it shows (a double tap, a retried save):
      // keep the one notice and give it its time again, rather than stack a twin.
      // A toast with an action is never merged: each Undo undoes its own thing.
      if (!t.action) {
        const twin = get().toasts.find(
          (x) => !x.action && x.title === t.title && (x.sub ?? '') === (t.sub ?? '') && x.variant === t.variant,
        );
        if (twin) {
          arm(twin.id, lifetime(t));
          return twin.id;
        }
      }
      const id = nextId++;
      let toasts = [...get().toasts, { id, ...t }];
      while (toasts.length > MAX_TOASTS) {
        const gone = toasts[evictionIndex(toasts.slice(0, -1))]!;
        const timer = timers.get(gone.id);
        if (timer) clearTimeout(timer);
        timers.delete(gone.id);
        toasts = toasts.filter((x) => x.id !== gone.id);
      }
      set({ toasts });
      arm(id, lifetime(t));
      return id;
    },
    dismiss: drop,
  };
});
