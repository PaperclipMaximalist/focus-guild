import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAchievementsStore } from '../store/useAchievementsStore';
import { ACHIEVEMENT_CATALOG, TOTAL_ACHIEVEMENTS } from '../lib/achievementCatalog';
import { PAGES } from '../lib/names';
import { Trophy } from 'lucide-react';

export function BadgesPanel() {
  const { unlocked, loaded, load } = useAchievementsStore();

  useEffect(() => {
    if (!loaded) load();
  }, [loaded, load]);

  const unlockedSlugs = new Set(unlocked.map((a) => a.slug));

  // Show unlocked first, then locked — capped to a tidy preview grid.
  const ordered = [...ACHIEVEMENT_CATALOG].sort((a, b) => {
    const au = unlockedSlugs.has(a.slug) ? 0 : 1;
    const bu = unlockedSlugs.has(b.slug) ? 0 : 1;
    return au - bu;
  });
  const preview = ordered.slice(0, 9);

  // Not "0 of 14" before the trophies have loaded (S4.10): the grid's shape in grey.
  if (!loaded) {
    return (
      <div className="panel p-4" aria-busy="true" aria-label={`${PAGES.trophies.label}: loading`}>
        <h2 className="section-label">{PAGES.trophies.label}</h2>
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {preview.map((b) => (
            <div key={b.slug} className="skeleton h-[62px] rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between gap-1.5">
        <h2 className="section-label">{PAGES.trophies.label}</h2>
        <span className="tnum text-xs text-(--color-muted)">
          {unlockedSlugs.size} of {TOTAL_ACHIEVEMENTS}
        </span>
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {preview.map((b) => {
          const isUnlocked = unlockedSlugs.has(b.slug);
          return (
            <div
              key={b.slug}
              title={b.desc}
              className={`flex flex-col items-center gap-1.5 rounded-lg px-1 py-2.5 text-center ${
                isUnlocked ? 'bg-(--color-primary)/10 text-(--color-primary)' : 'bg-(--color-surface2) text-(--color-muted)'
              }`}
            >
              {/* A locked trophy dims its picture, never its name: dimmed 11px text could not be read. */}
              <b.icon size={20} strokeWidth={1.75} className={isUnlocked ? undefined : 'opacity-40'} aria-hidden />
              <span
                className={`text-[11px] font-semibold leading-tight ${
                  isUnlocked ? 'text-(--color-text)' : 'text-(--color-muted)'
                }`}
              >
                {b.name}
                <span className="sr-only">{isUnlocked ? ', earned' : `, not yet earned: ${b.desc}`}</span>
              </span>
            </div>
          );
        })}
      </div>
      <Link
        to={PAGES.trophies.path}
        className="btn-quiet mt-3 w-full text-xs"
      >
        <span className="inline-flex items-center gap-1.5"><Trophy size={14} strokeWidth={2} aria-hidden /> All {PAGES.trophies.label.toLowerCase()}</span>
      </Link>
    </div>
  );
}
