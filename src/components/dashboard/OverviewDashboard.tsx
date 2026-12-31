import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Clock,
  Flame,
  Gauge,
  Mountain,
  Route,
  TrendingUp,
} from 'lucide-react';
import type { ActivityRecord, PeriodKey, UnitSystem } from '../../lib/types';
import { useUnitSystem } from '../../lib/unitStore';
import {
  distanceValue,
  formatDistance,
  formatDuration,
  formatDurationCompact,
  formatElevation,
  formatPaceFromSpeed,
  getUnitLabels,
} from '../../lib/units';
import {
  computeConsistencyHeatmap,
  computeMonthlyMileage,
  computeOverviewStats,
  computeWeeklyMileage,
  filterActivitiesByPeriod,
  getActivitySpeedMps,
} from '../../lib/analytics';

interface Props {
  activities: ActivityRecord[];
  initialUnit: UnitSystem;
}

const PERIOD_OPTIONS: Array<{ key: PeriodKey; label: string }> = [
  { key: 'all', label: 'All Time' },
  { key: 'year', label: 'This Year' },
  { key: '90d', label: '90 Days' },
  { key: '30d', label: '30 Days' },
];

const HEATMAP_COLORS = [
  'bg-gray-800/70',
  'bg-[#fc4c02]/25',
  'bg-[#fc4c02]/50',
  'bg-[#fc4c02]/75',
  'bg-[#fc4c02]',
];

export default function OverviewDashboard({ activities, initialUnit }: Props) {
  const unit = useUnitSystem(initialUnit);
  const labels = getUnitLabels(unit);
  const [period, setPeriod] = useState<PeriodKey>('all');
  const [chartMode, setChartMode] = useState<'weekly' | 'monthly'>('weekly');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const filtered = useMemo(
    () => filterActivitiesByPeriod(activities, period),
    [activities, period],
  );
  const stats = useMemo(() => computeOverviewStats(filtered), [filtered]);
  const weekly = useMemo(() => computeWeeklyMileage(activities, 16), [activities]);
  const monthly = useMemo(() => computeMonthlyMileage(activities, 12), [activities]);
  const consistency = useMemo(() => computeConsistencyHeatmap(activities, 26), [activities]);

  const chartData = useMemo(() => {
    const source = chartMode === 'weekly' ? weekly : monthly;
    return source.map((bucket) => ({
      label: bucket.label,
      distance: Number(distanceValue(bucket.distanceM, unit).toFixed(2)),
      runs: bucket.runs,
      distanceM: bucket.distanceM,
    }));
  }, [chartMode, weekly, monthly, unit]);

  const recentActivities = useMemo(() => activities.slice(0, 8), [activities]);

  if (activities.length === 0) {
    return (
      <div className="rounded-2xl border border-gray-800 bg-[#111827] p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fc4c02]/15 text-[#fc4c02]">
          <Activity className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold text-white">No running activities yet</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-gray-400">
          Connect your Strava session with the Playwright worker to sync your runs into Supabase.
        </p>
        <div className="mx-auto mt-5 max-w-md rounded-xl border border-gray-800 bg-gray-950 p-4 text-left font-mono text-xs text-gray-300">
          <div>cd worker</div>
          <div>npm run auth:login</div>
          <div>npm run sync</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Period Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-gray-800 bg-[#111827] p-1">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setPeriod(opt.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                period === opt.key
                  ? 'bg-[#fc4c02] text-white'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="text-xs text-gray-400 tabular-nums">
          Longest run:{' '}
          <span className="font-semibold text-gray-200">
            {formatDistance(stats.longestRunM, unit)}
          </span>
          {' · '}Avg:{' '}
          <span className="font-semibold text-gray-200">
            {formatDistance(stats.avgDistanceM, unit)}
          </span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <KpiCard
          title="Total Distance"
          value={formatDistance(stats.totalDistanceM, unit, 1)}
          sub={`${stats.activityCount} runs logged`}
          icon={<Route className="h-4 w-4" />}
          accent
        />
        <KpiCard
          title="Moving Time"
          value={formatDurationCompact(stats.totalMovingTimeS)}
          sub={formatDuration(stats.totalMovingTimeS)}
          icon={<Clock className="h-4 w-4" />}
        />
        <KpiCard
          title="Activities"
          value={stats.activityCount.toLocaleString('en-US')}
          sub={`${consistency.activeDaysLast90} active days / 90d`}
          icon={<Activity className="h-4 w-4" />}
        />
        <KpiCard
          title="Avg Pace"
          value={formatPaceFromSpeed(stats.avgPaceSpeedMps, unit)}
          sub="Distance-weighted"
          icon={<Gauge className="h-4 w-4" />}
        />
        <KpiCard
          title="Elevation Gain"
          value={formatElevation(stats.totalElevationM, unit)}
          sub="Total climb"
          icon={<Mountain className="h-4 w-4" />}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {/* Mileage Chart & Heatmap */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="rounded-2xl border border-gray-800 bg-[#111827] p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <TrendingUp className="h-4 w-4 text-[#fc4c02]" />
                {chartMode === 'weekly' ? 'Weekly Mileage' : 'Monthly Mileage'}
              </h2>
              <p className="text-xs text-gray-400">
                {chartMode === 'weekly' ? 'Last 16 weeks' : 'Last 12 months'} ({labels.distance})
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-gray-800 bg-gray-900 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setChartMode('weekly')}
                className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                  chartMode === 'weekly'
                    ? 'bg-gray-800 text-white'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => setChartMode('monthly')}
                className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                  chartMode === 'monthly'
                    ? 'bg-gray-800 text-white'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Monthly
              </button>
            </div>
          </div>

          <div className="h-72 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#9ca3af', fontSize: 11 }}
                    axisLine={{ stroke: '#1f2937' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#9ca3af', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(252, 76, 2, 0.08)' }}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#374151',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                      color: '#f3f4f6',
                    }}
                    formatter={(value: unknown, _name: unknown, item: { payload?: { runs?: number } }) => [
                      `${Number(value).toFixed(2)} ${labels.distance} (${item?.payload?.runs ?? 0} runs)`,
                      'Distance',
                    ]}
                  />
                  <Bar dataKey="distance" fill="#fc4c02" radius={[6, 6, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-xl bg-gray-800/40" />
            )}
          </div>
        </section>

        {/* Consistency Heatmap */}
        <section className="rounded-2xl border border-gray-800 bg-[#111827] p-5">
          <div className="mb-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Flame className="h-4 w-4 text-[#fc4c02]" />
              Consistency
            </h2>
            <p className="text-xs text-gray-400">Daily running activity (last 26 weeks)</p>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-gray-800 bg-gray-900/60 p-3">
              <div className="text-[11px] font-medium text-gray-400">Current Streak</div>
              <div className="mt-1 text-lg font-bold text-white tabular-nums">
                {consistency.currentStreakWeeks}{' '}
                <span className="text-xs font-normal text-gray-400">
                  {consistency.currentStreakWeeks === 1 ? 'wk' : 'wks'}
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-gray-800 bg-gray-900/60 p-3">
              <div className="text-[11px] font-medium text-gray-400">Best Streak</div>
              <div className="mt-1 text-lg font-bold text-white tabular-nums">
                {consistency.longestStreakWeeks}{' '}
                <span className="text-xs font-normal text-gray-400">
                  {consistency.longestStreakWeeks === 1 ? 'wk' : 'wks'}
                </span>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="inline-flex gap-1">
              {consistency.weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-1">
                  {week.map((cell) => (
                    <div
                      key={cell.dateKey}
                      title={`${cell.dateKey}: ${formatDistance(cell.distanceM, unit)} (${cell.runs} runs)`}
                      className={`h-3 w-3 rounded-[3px] ${HEATMAP_COLORS[cell.level]}`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] text-gray-500">
            <span>Less</span>
            {HEATMAP_COLORS.map((cls, idx) => (
              <span key={idx} className={`h-2.5 w-2.5 rounded-[2px] ${cls}`} />
            ))}
            <span>More</span>
          </div>
        </section>
      </div>

      {/* Recent Activities */}
      <section className="rounded-2xl border border-gray-800 bg-[#111827] overflow-hidden">
        <div className="flex items-center justify-between border-b border-gray-800 px-5 py-4">
          <h2 className="text-sm font-bold text-white">Recent Activities</h2>
          <a
            href="/activities"
            className="text-xs font-semibold text-[#ff7034] hover:text-[#fc4c02] transition-colors"
          >
            View all →
          </a>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-800/80 bg-gray-900/50 text-[11px] uppercase tracking-wider text-gray-400">
              <tr>
                <th className="px-5 py-3 font-semibold">Activity</th>
                <th className="px-5 py-3 font-semibold">Date</th>
                <th className="px-5 py-3 font-semibold text-right">Distance</th>
                <th className="px-5 py-3 font-semibold text-right">Pace</th>
                <th className="px-5 py-3 font-semibold text-right">Time</th>
                <th className="px-5 py-3 font-semibold text-right">Elev</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60">
              {recentActivities.map((act) => (
                <tr
                  key={act.id}
                  className="transition-colors hover:bg-gray-800/40"
                >
                  <td className="px-5 py-3">
                    <a
                      href={`/activities/${act.id}`}
                      className="font-medium text-white hover:text-[#ff7034] transition-colors"
                    >
                      {act.name}
                    </a>
                    {act.sport_type && (
                      <span className="ml-2 inline-flex rounded-md bg-gray-800 px-1.5 py-0.5 text-[10px] font-medium text-gray-400">
                        {act.sport_type}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-xs text-gray-400 tabular-nums whitespace-nowrap">
                    {new Date(act.start_date).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-white tabular-nums whitespace-nowrap">
                    {formatDistance(act.distance, unit)}
                  </td>
                  <td className="px-5 py-3 text-right text-gray-300 tabular-nums whitespace-nowrap">
                    {formatPaceFromSpeed(getActivitySpeedMps(act), unit)}
                  </td>
                  <td className="px-5 py-3 text-right text-gray-300 tabular-nums whitespace-nowrap">
                    {formatDuration(act.moving_time)}
                  </td>
                  <td className="px-5 py-3 text-right text-gray-400 tabular-nums whitespace-nowrap">
                    {formatElevation(act.total_elevation_gain, unit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  icon,
  accent,
  className = '',
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 ${
        accent
          ? 'border-[#fc4c02]/30 bg-gradient-to-br from-[#fc4c02]/15 to-[#111827]'
          : 'border-gray-800 bg-[#111827]'
      } ${className}`}
    >
      <div className="flex items-center justify-between text-xs font-medium text-gray-400">
        <span>{title}</span>
        <span className={accent ? 'text-[#fc4c02]' : 'text-gray-500'}>{icon}</span>
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight text-white tabular-nums">
        {value}
      </div>
      <div className="mt-1 text-[11px] text-gray-400 tabular-nums">{sub}</div>
    </div>
  );
}
