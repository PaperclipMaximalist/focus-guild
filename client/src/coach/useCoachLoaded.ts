import { useEffect } from 'react';
import { useCoachStore } from '../store/useCoachStore';
import { useUserStore } from '../store/useUserStore';

/** Reads the coach's part of a page when it opens, and again whenever XP moves: a quest finished, or taken back. */
export function useCoachLoaded(): void {
  const load = useCoachStore((s) => s.load);
  const xp = useUserStore((s) => s.user?.totalXP);
  useEffect(() => {
    if (xp !== undefined) void load();
  }, [load, xp]);
}
