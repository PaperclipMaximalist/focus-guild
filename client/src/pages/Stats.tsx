import { useEffect, useMemo, useState } from 'react';
import { useUserStore } from '../store/useUserStore';
import { useQuestStore } from '../store/useQuestStore';
import { useAchievementsStore } from '../store/useAchievementsStore';
import { ProgressLevel } from './ProgressLevel';
import { LetterPanel } from '../coach/WeekLetter';
import { StreakHeatmap } from '../components/StreakHeatmap';
import { LEVELS } from '../lib/levels';
import { api, type XPEventDTO } from '../lib/api';
import { ChartColumn, ChartLine, ChartPie, Flame, Medal, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { achievementIcon, achievementName } from '../lib/achievementCatalog';
import { CATEGORY_LABEL, PAGES } from '../lib/names';

const XP_WINDOW_DAYS = 14;

const CATEGORY_COLORS: Record<string, string> = {
  deep_work: 'var(--color-primary)',
  comms: 'var(--color-teal)',
  admin: 'var(--color-gold)',
  creative: 'var(--color-fire)',
  other: 'var(--color-muted)',
};

const CATEGORY_LABELS: Record<string, string> = { ...CATEGORY_LABEL, other: 'Other' };

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function weekdayLabel(d: Date): string {
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]!;
}

export default function Stats() {
  const { user, refresh } = useUserStore();
  const { completed, completedLoaded, loadCompleted } = useQuestStore();
  const { unlocked, load: loadAchievements } = useAchievementsStore();
  const [xpEvents, setXpEvents] = useState<XPEventDTO[] | null>(null);
  // When the page was opened: the start of the 30-day window below.
  const [openedAt] = useState(() => Date.now());

  useEffect(() => {
    refresh();
    loadCompleted();
    loadAchievements();
    api.users.xpEvents().then(setXpEvents).catch(() => setXpEvents([]));
  }, [refresh, loadCompleted, loadAchievements]);

  // ── XP over time (last 14 days: daily bars + cumulative line) ────────────
  const xpTrend = useMemo(() => {
    const days: Array<{ date: Date; key: string; gained: number }> = [];
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (XP_WINDOW_DAYS - 1));
    for (let i = 0; i < XP_WINDOW_DAYS; i += 1) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      days.push({ date: d, key: dayKey(d), gained: 0 });
    }
    const idx = new Map(days.map((d, i) => [d.key, i]));
    const startMs = start.getTime();
    let cumBefore = 0;
    (xpEvents ?? []).forEach((e) => {
      const t = new Date(e.createdAt);
      if (t.getTime() < startMs) {
        cumBefore += e.amount;
        return;
      }
      const i = idx.get(dayKey(t));
      if (i !== undefined) days[i]!.gained += e.amount;
    });
    let running = cumBefore;
    const points = days.map((d) => {
      running += d.gained;
      return { ...d, cumulative: running };
    });
    const maxGained = Math.max(1, ...points.map((p) => p.gained));
    const periodTotal = points.reduce((s, p) => s + p.gained, 0);
    return { points, maxGained, cumBefore, cumNow: running, periodTotal };
  }, [xpEvents]);

  // ── Category breakdown (last 30 days of completions) ────────────────────
  const categoryBreakdown = useMemo(() => {
    const cutoff = openedAt - 30 * 86_400_000;
    const m = new Map<string, number>();
    completed.forEach((q) => {
      if (!q.completedAt) return;
      if (new Date(q.completedAt).getTime() < cutoff) return;
      const c = q.category ?? 'other';
      m.set(c, (m.get(c) ?? 0) + 1);
    });
    const total = [...m.values()].reduce((s, n) => s + n, 0);
    const rows = [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([cat, count]) => ({
        cat,
        count,
        pct: total > 0 ? (count / total) * 100 : 0,
      }));
    return { rows, total };
  }, [completed, openedAt]);

  // ── Last 7 days completion bar ───────────────────────────────────────────
  const last7Days = useMemo(() => {
    const days: Array<{ date: Date; key: string; count: number }> = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      days.push({ date: d, key: dayKey(d), count: 0 });
    }
    const idx = new Map(days.map((d, i) => [d.key, i]));
    completed.forEach((q) => {
      if (!q.completedAt) return;
      const k = dayKey(new Date(q.completedAt));
      const i = idx.get(k);
      if (i !== undefined) days[i]!.count += 1;
    });
    const max = Math.max(1, ...days.map((d) => d.count));
    return { days, max };
  }, [completed]);

  // ── Headline stats ──────────────────────────────────────────────────────
  const last7DaysTotal = last7Days.days.reduce((s, d) => s + d.count, 0);
  const last7DaysAvg = (last7DaysTotal / 7).toFixed(1);

  if (!user) {
    return (
      <div className="page flex flex-col gap-5" aria-busy="true" aria-label="Loading stats">
        <div className="skeleton h-8 w-28" />
        <div className="skeleton h-28" />
        <div className="skeleton h-20" />
      </div>
    );
  }

  return (
    // max-lg:pb-[9.5rem]: the ranks row's last line clears the floating + on a phone, as on Today and the Plan.
    <div className="page flex flex-col gap-5 max-lg:pb-[9.5rem]">
      <header className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h1 className="page-title">{PAGES.progress.label}</h1>
          <p className="mt-1.5 text-sm text-(--color-muted)">{PAGES.progress.sub}</p>
        </div>
        <Link to={PAGES.trophies.path} className="btn-quiet lg:hidden">
          <Trophy size={15} aria-hidden /> {PAGES.trophies.label}
        </Link>
      </header>

      <ProgressLevel
        totalXP={user.totalXP}
        currentStreak={user.currentStreak}
        multiplier={user.multiplier}
      />

      {/* Nothing finished yet: say what fills this page and where to go (N4.13). */}
      {completedLoaded && completed.length === 0 && (
        <div className="panel flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <p className="min-w-0 flex-1 text-sm text-(--color-text)">
            Finish your first quest to start your streak and fill these charts
          </p>
          <Link to={PAGES.today.path} className="btn-quiet min-h-11">
            Go to {PAGES.today.label}
          </Link>
        </div>
      )}

      <LetterPanel />

      {/* Headline stat row */}
      <div className="panel grid grid-cols-2 gap-y-4 py-4 sm:grid-cols-4">
        <StatCard label="Done this week" value={last7DaysTotal} />
        <StatCard label="Daily avg (7d)" value={last7DaysAvg} />
        <StatCard label="Total done" value={completed.length} />
        <StatCard label={PAGES.trophies.label} value={unlocked.length} />
      </div>

      {/* Last 7 days bar chart */}
      <section
        className="rounded-(--radius-card) border p-4"
        style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
      >
        <h2 className="text-base font-semibold mb-3" style={{ color: 'var(--color-text)' }}>
          <span className="inline-flex items-center gap-1.5"><ChartColumn size={16} aria-hidden /> Last 7 days</span>
        </h2>
        <div className="flex items-end justify-between gap-1.5 h-32">
          {last7Days.days.map(({ date, count }, i) => {
            const isToday = i === last7Days.days.length - 1;
            const h = (count / last7Days.max) * 100;
            return (
              // h-full: the column is as tall as the chart, so the bar's share
              // below is a share of something. (Left at its own height, every
              // bar fell back to the 4px minimum whatever its count.)
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[11px] font-bold" style={{ color: 'var(--color-text)' }}>
                  {count > 0 ? count : ''}
                </span>
                <div
                  className="w-full rounded-t-md transition-[height]"
                  style={{
                    // A share of the column less its two lines of text and their gaps.
                    height: `calc((100% - 2.75rem) * ${Math.max(4, h) / 100})`,
                    background: count === 0
                      ? 'rgba(255,255,255,0.06)'
                      : isToday
                      ? 'var(--color-gold)'
                      : 'var(--color-primary)',
                    minHeight: 4,
                  }}
                />
                <span
                  className="text-[11px]"
                  style={{ color: isToday ? 'var(--color-gold)' : 'var(--color-muted)' }}
                >
                  {weekdayLabel(date)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Consistency heatmap */}
      <section
        className="rounded-(--radius-card) border p-4"
        style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
      >
        <h2 className="text-base font-semibold mb-3" style={{ color: 'var(--color-text)' }}>
          <span className="inline-flex items-center gap-1.5"><Flame size={16} aria-hidden /> Consistency</span>
          <span className="ml-2 text-xs font-normal" style={{ color: 'var(--color-muted)' }}>
            (last 12 weeks)
          </span>
        </h2>
        <StreakHeatmap
          completions={completed
            .map((q) => q.completedAt)
            .filter((d): d is string => Boolean(d))}
        />
      </section>

      {/* XP over time */}
      <section
        className="rounded-(--radius-card) border p-4"
        style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
      >
        <h2 className="text-base font-semibold mb-3" style={{ color: 'var(--color-text)' }}>
          <span className="inline-flex items-center gap-1.5"><ChartLine size={16} aria-hidden /> XP over time</span>
          <span className="ml-2 text-xs font-normal" style={{ color: 'var(--color-muted)' }}>
            (last {XP_WINDOW_DAYS} days)
          </span>
        </h2>
        {xpEvents === null ? (
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
            Loading XP history…
          </p>
        ) : xpTrend.periodTotal === 0 ? (
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
            No XP earned in this window — complete a quest to start the climb.
          </p>
        ) : (
          <XPTrendChart trend={xpTrend} />
        )}
      </section>

      {/* Category breakdown */}
      <section
        className="rounded-(--radius-card) border p-4"
        style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
      >
        <h2 className="text-base font-semibold mb-3" style={{ color: 'var(--color-text)' }}>
          <span className="inline-flex items-center gap-1.5"><ChartPie size={16} aria-hidden /> Category mix</span>
          <span className="ml-2 text-xs font-normal" style={{ color: 'var(--color-muted)' }}>
            ({categoryBreakdown.total} quests, last 30 days)
          </span>
        </h2>

        {categoryBreakdown.total === 0 ? (
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
            No completed quests yet — finish a few to see your mix.
          </p>
        ) : (
          <>
            {/* Stacked horizontal bar */}
            <div
              className="flex h-3 rounded-full overflow-hidden mb-3"
              style={{ background: 'rgba(255,255,255,0.06)' }}
            >
              {categoryBreakdown.rows.map((r) => (
                <div
                  key={r.cat}
                  style={{
                    width: `${r.pct}%`,
                    background: CATEGORY_COLORS[r.cat] ?? CATEGORY_COLORS.other,
                  }}
                  title={`${CATEGORY_LABELS[r.cat] ?? r.cat}: ${r.count}`}
                />
              ))}
            </div>
            {/* Legend */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {categoryBreakdown.rows.map((r) => (
                <div
                  key={r.cat}
                  className="flex items-center justify-between text-sm"
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: CATEGORY_COLORS[r.cat] ?? CATEGORY_COLORS.other }}
                    />
                    <span style={{ color: 'var(--color-text)' }}>
                      {CATEGORY_LABELS[r.cat] ?? r.cat}
                    </span>
                  </span>
                  <span style={{ color: 'var(--color-muted)' }}>
                    {r.count} <span className="text-(--color-muted)">· {r.pct.toFixed(0)}%</span>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Achievements recap (clickable) */}
      <section
        className="rounded-(--radius-card) border p-4"
        style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
      >
        <h2 className="text-base font-semibold mb-3" style={{ color: 'var(--color-text)' }}>
          <span className="inline-flex items-center gap-1.5"><Trophy size={16} aria-hidden /> {PAGES.trophies.label}</span>
        </h2>
        {unlocked.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
            None yet. Finish quests and keep a streak to earn them.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {unlocked.map((a) => (
              <span
                key={a.slug}
                title={`${achievementName(a)} — ${a.description}`}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold"
                style={{ background: 'color-mix(in srgb, var(--color-gold) 15%, transparent)', color: 'var(--color-gold)' }}
              >
                {(() => { const I = achievementIcon(a.slug); return <I size={12} aria-hidden />; })()} {achievementName(a)}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Guild ranks */}
      <section
        className="rounded-(--radius-card) border p-4"
        style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}
      >
        <h2 className="text-base font-semibold mb-3" style={{ color: 'var(--color-text)' }}>
          <span className="inline-flex items-center gap-1.5"><Medal size={16} aria-hidden /> Guild Ranks</span>
        </h2>
        <div className="flex flex-col gap-2">
          {LEVELS.map((l) => {
            const reached = user.totalXP >= l.xpRequired;
            return (
              // A rank not reached yet dims its dot, not its words: text at 40% opacity could not be read.
              // The rank's colour is the dot's; some (Foggy Brain's grey) are too dark to set text in.
              <div
                key={l.level}
                className="flex items-center justify-between rounded-lg px-3 py-2"
                style={{ background: reached ? 'rgba(255,255,255,0.04)' : 'transparent' }}
              >
                <div className="flex items-center gap-3">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ background: l.accent, opacity: reached ? 1 : 0.35 }}
                    aria-hidden
                  />
                  <div>
                    <div
                      className="text-sm font-medium"
                      style={{ color: reached ? 'var(--color-text)' : 'var(--color-muted)' }}
                    >
                      {l.title}
                      <span className="sr-only">{reached ? ' (reached)' : ' (not reached yet)'}</span>
                    </div>
                    <div className="text-xs" style={{ color: 'var(--color-muted)' }}>
                      Level {l.level}
                    </div>
                  </div>
                </div>
                <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
                  {l.xpRequired.toLocaleString()} XP
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

interface XPTrend {
  points: Array<{ date: Date; key: string; gained: number; cumulative: number }>;
  maxGained: number;
  cumBefore: number;
  cumNow: number;
  periodTotal: number;
}

function XPTrendChart({ trend }: { trend: XPTrend }) {
  const { points, maxGained, cumBefore, cumNow, periodTotal } = trend;
  const W = 320;
  const H = 150;
  const PAD_L = 6;
  const PAD_R = 6;
  const PAD_T = 10;
  const PAD_B = 18;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const n = points.length;
  const slot = plotW / n;

  const lo = cumBefore;
  const hi = Math.max(cumNow, lo + 1);
  const lineY = (v: number) => PAD_T + plotH - ((v - lo) / (hi - lo)) * plotH;
  const slotCenter = (i: number) => PAD_L + i * slot + slot / 2;

  const linePts = points.map((p, i) => `${slotCenter(i).toFixed(1)},${lineY(p.cumulative).toFixed(1)}`).join(' ');

  return (
    <div>
      <div className="flex items-baseline gap-3 mb-2 text-xs" style={{ color: 'var(--color-muted)' }}>
        <span>
          <span className="font-bold" style={{ color: 'var(--color-gold)' }}>+{periodTotal.toLocaleString()}</span> XP this period
        </span>
        <span>
          {cumBefore.toLocaleString()} → <span className="font-bold" style={{ color: 'var(--color-teal)' }}>{cumNow.toLocaleString()}</span> total
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="XP earned per day with cumulative total">
        {/* daily XP bars */}
        {points.map((p, i) => {
          const isToday = i === n - 1;
          const bh = (p.gained / maxGained) * plotH;
          const bw = slot * 0.55;
          const x = PAD_L + i * slot + (slot - bw) / 2;
          const y = PAD_T + plotH - bh;
          return (
            <rect
              key={p.key}
              x={x}
              y={p.gained > 0 ? y : PAD_T + plotH - 1.5}
              width={bw}
              height={p.gained > 0 ? Math.max(1.5, bh) : 1.5}
              rx={1.5}
              fill={p.gained === 0 ? 'rgba(255,255,255,0.06)' : isToday ? 'var(--color-gold)' : 'var(--color-primary)'}
            >
              <title>{`${dayKey(p.date)}: +${p.gained} XP (total ${p.cumulative.toLocaleString()})`}</title>
            </rect>
          );
        })}
        {/* cumulative line */}
        <polyline
          points={linePts}
          fill="none"
          stroke="var(--color-teal)"
          strokeWidth={1.75}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.map((p, i) => (
          <circle
            key={`d-${p.key}`}
            cx={slotCenter(i)}
            cy={lineY(p.cumulative)}
            r={i === n - 1 ? 3 : 1.6}
            fill={i === n - 1 ? 'var(--color-teal)' : 'var(--color-surface)'}
            stroke="var(--color-teal)"
            strokeWidth={1}
          />
        ))}
        {/* x-axis day labels (every other day + last) */}
        {points.map((p, i) =>
          i % 2 === 0 || i === n - 1 ? (
            <text
              key={`t-${p.key}`}
              x={slotCenter(i)}
              y={H - 6}
              textAnchor="middle"
              fontSize={8}
              fill={i === n - 1 ? 'var(--color-gold)' : 'var(--color-muted)'}
            >
              {p.date.getDate()}
            </text>
          ) : null,
        )}
      </svg>
      <div className="flex items-center gap-4 mt-1 text-[11px]" style={{ color: 'var(--color-muted)' }}>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: 'var(--color-primary)' }} /> daily XP
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-0.5 w-3 rounded" style={{ background: 'var(--color-teal)' }} /> cumulative total
        </span>
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="px-4">
      <p className="tnum text-xl font-bold leading-none">{value}</p>
      <p className="mt-1.5 text-[12px] text-(--color-muted)">{label}</p>
    </div>
  );
}
