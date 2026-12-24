import { TrainFront } from 'lucide-react';

/** The stretch between two stations, with the train on it. */
export function TrackLine({ pct, label }: { pct: number; label: string }) {
  const at = Math.max(0, Math.min(100, pct));
  return (
    <div role="img" aria-label={label} className="relative h-6">
      <div className="absolute inset-x-1 top-1/2 h-[3px] -translate-y-1/2 rounded-[2px] bg-(--color-border-strong)" />
      <div className="absolute left-1 top-1/2 h-[3px] -translate-y-1/2 rounded-[2px] bg-(--color-primary) transition-[width] duration-700" style={{ width: `calc((100% - 0.5rem) * ${at / 100})` }} />
      <span className="absolute left-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-(--color-primary)" />
      <span className="absolute right-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 border-(--color-border-strong) bg-(--color-surface)" />
      <span
        className="absolute top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md bg-(--color-primary) text-(--color-on-primary) transition-[left] duration-700"
        style={{ left: `calc((100% - 1.5rem) * ${at / 100})` }}
      >
        <TrainFront size={15} strokeWidth={2.25} />
      </span>
    </div>
  );
}
