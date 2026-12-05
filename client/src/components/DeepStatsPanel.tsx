import type { LucideIcon } from 'lucide-react';
import { useQuestStore } from '../store/useQuestStore';
import { useUserStore } from '../store/useUserStore';
import { isCurrent } from '../lib/questState';
import { CircleCheck, Flame, Hourglass, ListChecks, Star, Zap } from 'lucide-react';

export function DeepStatsPanel() {
  // On today's list (late ones included); put-off quests wait for tomorrow and are not counted.
  const quests = useQuestStore((s) => s.quests).filter(isCurrent);
  const completed = useQuestStore((s) => s.completed);
  // Never zeros while the lists load (S4.10): a placeholder until both have.
  const ready = useQuestStore((s) => s.loaded && s.completedLoaded);
  const user = useUserStore((s) => s.user);

  if (!ready || !user) return <StatsSkeleton title="All time" rows={6} />;

  const hoursInPipeline = (
    quests.reduce((sum, q) => sum + q.estimatedMinutes, 0) / 60
  ).toFixed(1);

  return (
    <div className="panel p-4">
      <h2 className="section-label">All time</h2>
      <div className="mt-3 flex flex-col gap-2.5">
        <Row icon={ListChecks} label="Active quests"       value={quests.length} />
        <Row icon={Hourglass} label="Hours still to do"    value={`${hoursInPipeline}h`} />
        <Row icon={Star} label="Total XP earned"      value={(user?.totalXP ?? 0).toLocaleString()} />
        <Row icon={Flame} label="Current streak"       value={`${user?.currentStreak ?? 0} ${user?.currentStreak === 1 ? "day" : "days"}`} />
        <Row icon={Zap} label="Streak multiplier"   value={`${(user?.multiplier ?? 1).toFixed(2)}×`} />
        <Row icon={CircleCheck} label="All-time completed"   value={completed.length} />
      </div>
    </div>
  );
}

/** The panel's shape with grey bars, while its numbers load. */
export function StatsSkeleton({ title, rows }: { title: string; rows: number }) {
  return (
    <div className="panel p-4" aria-busy="true" aria-label={`${title}: loading`}>
      <h2 className="section-label">{title}</h2>
      <div className="mt-3 flex flex-col gap-2.5">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center justify-between gap-3">
            <div className="skeleton h-3.5" style={{ width: `${55 - (i % 3) * 8}%` }} />
            <div className="skeleton h-3.5 w-8" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Row({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string | number }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="flex items-center gap-2 text-(--color-muted)"><Icon size={15} aria-hidden /> {label}</span>
      <span className="font-bold">{value}</span>
    </div>
  );
}
