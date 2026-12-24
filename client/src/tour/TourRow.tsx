/** "Take the tour again", a row at the foot of Settings. It opens over Today, where the tour ends. */

import { useNavigate } from 'react-router-dom';
import { ChevronRight, Compass } from 'lucide-react';
import { PAGES } from '../lib/names';
import { useUserStore } from '../store/useUserStore';
import { useTourStore } from './useTourStore';

export function TourRow() {
  const navigate = useNavigate();
  const userId = useUserStore((s) => s.user?.id ?? null);
  return (
    <button
      type="button"
      onClick={() => {
        if (!userId) return;
        navigate(PAGES.today.path);
        useTourStore.getState().restart(userId);
      }}
      className="panel flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-(--color-surface2)"
    >
      <Compass size={18} aria-hidden style={{ color: 'var(--color-muted)' }} />
      <span className="flex-1">
        <span className="block text-sm font-semibold" style={{ color: 'var(--color-text)' }}>Take the tour again</span>
        <span className="block text-xs" style={{ color: 'var(--color-muted)' }}>A few minutes, with your own quests, and every world to pick from</span>
      </span>
      <ChevronRight size={16} aria-hidden style={{ color: 'var(--color-muted)' }} />
    </button>
  );
}
