/**
 * The day's three rings without Tock: for a member who turned the mascot
 * off. Three plain concentric rings in the rings' own colours, outermost
 * first (quests, focus, routines). No filters, no motion beyond the fill
 * easing (CSS, so reduced motion makes it jump).
 */

import { RING_COLORS } from './tockShapes';

const RADII = [26, 19, 12] as const;

export function TockRings({ values, size = 60 }: { values: readonly [number, number, number]; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      {RADII.map((r, i) => {
        const v = Math.max(0, Math.min(1, values[i] ?? 0));
        return (
          <g key={r} transform="rotate(-90 32 32)">
            <circle cx="32" cy="32" r={r} fill="none" stroke={RING_COLORS[i]} strokeOpacity={0.22} strokeWidth={5} />
            <circle
              cx="32"
              cy="32"
              r={r}
              fill="none"
              stroke={RING_COLORS[i]}
              strokeWidth={5}
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${v * 100} 200`}
              opacity={v === 0 ? 0 : 1}
              style={{ transition: 'stroke-dasharray 600ms ease-out' }}
            />
          </g>
        );
      })}
    </svg>
  );
}
