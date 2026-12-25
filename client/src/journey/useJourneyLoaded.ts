import { useEffect } from 'react';
import { onPlanInputsChanged } from '../lib/planEvents';
import { useJourneyStore } from '../store/useJourneyStore';

/** Reads the journey when the page opens, and again a moment after anything the board depends on changes. */
export function useJourneyLoaded(): void {
  const load = useJourneyStore((s) => s.load);
  useEffect(() => {
    void load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onPlanInputsChanged(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void load(), 900);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [load]);
}
