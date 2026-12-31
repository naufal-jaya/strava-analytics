import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ActivityRecord, UnitSystem } from '../../lib/types';
import { useUnitSystem } from '../../lib/unitStore';
import {
  distanceValue,
  formatPaceSeconds,
  getUnitLabels,
  paceSecondsFromSpeed,
} from '../../lib/units';
import {
  computeMonthlyMileage,
  computePaceDistribution,
  computePaceTrends,
  computeTrainingVolume,
  computeYearOverYearCumulative,
} from '../../lib/analytics';

interface Props {
  activities: ActivityRecord[];
  initialUnit: UnitSystem;
}

const YEAR_COLORS = ['#60a5fa', '#a78bfa', '#34d399', '#fbbf24', '#fc4c02'];

export default function AnalyticsView({ activities, initialUnit }: Props) {
  const unit = useUnitSystem(initialUnit);
  const labels = getUnitLabels(unit);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const paceTrends = useMemo(() => {
    return computePaceTrends(activities).map((pt) => ({
      label: pt.label,
      name: pt.name,
      pace: paceSecondsFromSpeed(pt.speedMps, unit),
      rollingPace: paceSecondsFromSpeed(pt.rolling5SpeedMps, unit),
    }));
  }, [activities, unit]);

  const paceDistribution = useMemo(() => {
    return computePaceDistribution(activities, unit).map((b) => ({
      label: b.label,
      count: b.count,
      distance: Number(distanceValue(b.distanceM, unit).toFixed(1)),
    }));
  }, [activities, unit]);

  const yoy = useMemo(
    () => computeYearOverYearCumulative(activities, unit),
    [activities, unit],
  );

  const trainingVolume = useMemo(() => {
    return computeTrainingVolume(activities, 20).map((w) => ({
      label: w.label,
      distance: Number(distanceValue(w.distanceM, unit).toFixed(2)),
      rollingAvg: Number(distanceValue(w.rolling4WeekAvgM, unit).toFixed(2)),
      runs: w.runs,
    }));
  }, [activities, unit]);

  const monthlyProgression = useMemo(() => {
    return computeMonthlyMileage(activities, 12).map((m) => ({
      label: m.label,
      distance: Number(distanceValue(m.distanceM, unit).toFixed(1)),
      runs: m.runs,
    }));
  }, [activities, unit]);

  if (activities.length === 0) {
    return (
      <div className="rounded-2xl border border-gray-800 bg-[#111827] p-10 text-center text-sm text-gray-400">
        Sync at least one running activity to unlock performance analytics and comparisons.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* Pace Trend */}
      <ChartCard
        title="Pace Trend & 5-Run Rolling Average"
        subtitle={`Lower is faster (${labels.pace})`}
      >
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={paceTrends} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                axisLine={{ stroke: '#1f2937' }}
                tickLine={false}
              />
              <YAxis
                reversed
                domain={['auto', 'auto']}
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => formatPaceSeconds(v)}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown, name: unknown) => [
                  `${formatPaceSeconds(Number(val))} ${labels.pace}`,
                  name === 'pace' ? 'Run Pace' : '5-Run Avg',
                ]}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line
                type="monotone"
                dataKey="pace"
                name="Run Pace"
                stroke="#64748b"
                strokeWidth={1.5}
                dot={{ r: 2.5, fill: '#94a3b8' }}
              />
              <Line
                type="monotone"
                dataKey="rollingPace"
                name="5-Run Avg"
                stroke="#fc4c02"
                strokeWidth={2.5}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <ChartSkeleton />
        )}
      </ChartCard>

      {/* Pace Distribution */}
      <ChartCard
        title="Pace Distribution"
        subtitle={`Number of runs per pace zone (${labels.pace})`}
      >
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={paceDistribution} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                axisLine={{ stroke: '#1f2937' }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown, _name: unknown, item: { payload?: { distance?: number } }) => [
                  `${val} runs (${item?.payload?.distance ?? 0} ${labels.distance})`,
                  'Volume',
                ]}
              />
              <Bar dataKey="count" fill="#38bdf8" radius={[6, 6, 0, 0]} maxBarSize={42} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <ChartSkeleton />
        )}
      </ChartCard>

      {/* Weekly Training Volume */}
      <ChartCard
        title="Weekly Training Volume & 4-Week Average"
        subtitle={`Last 20 weeks (${labels.distance})`}
        className="xl:col-span-2"
      >
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={trainingVolume} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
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
                contentStyle={tooltipStyle}
                formatter={(val: unknown, name: unknown) => [
                  `${Number(val).toFixed(2)} ${labels.distance}`,
                  String(name),
                ]}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                dataKey="distance"
                name={`Weekly ${labels.distance}`}
                fill="#fc4c02"
                fillOpacity={0.7}
                radius={[5, 5, 0, 0]}
                maxBarSize={32}
              />
              <Line
                type="monotone"
                dataKey="rollingAvg"
                name="4-Week Avg"
                stroke="#34d399"
                strokeWidth={2.5}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <ChartSkeleton />
        )}
      </ChartCard>

      {/* Year-over-Year Cumulative Comparison */}
      <ChartCard
        title="Year-over-Year Cumulative Distance"
        subtitle={`Cumulative ${labels.distanceLong} through the calendar year`}
      >
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={yoy.series} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
              <XAxis
                dataKey="month"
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
                contentStyle={tooltipStyle}
                formatter={(val: unknown, name: unknown) => [
                  `${Number(val).toFixed(1)} ${labels.distance}`,
                  String(name),
                ]}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              {yoy.years.map((year, idx) => (
                <Line
                  key={year}
                  type="monotone"
                  dataKey={String(year)}
                  stroke={YEAR_COLORS[(YEAR_COLORS.length - yoy.years.length + idx + YEAR_COLORS.length) % YEAR_COLORS.length]}
                  strokeWidth={idx === yoy.years.length - 1 ? 2.8 : 1.8}
                  dot={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <ChartSkeleton />
        )}
      </ChartCard>

      {/* Monthly Distance Progression */}
      <ChartCard
        title="Monthly Distance Progression"
        subtitle={`Trailing 12 months (${labels.distance})`}
      >
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyProgression} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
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
                contentStyle={tooltipStyle}
                formatter={(val: unknown, _name: unknown, item: { payload?: { runs?: number } }) => [
                  `${Number(val).toFixed(1)} ${labels.distance} (${item?.payload?.runs ?? 0} runs)`,
                  'Total',
                ]}
              />
              <Bar dataKey="distance" fill="#a78bfa" radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <ChartSkeleton />
        )}
      </ChartCard>
    </div>
  );
}

const tooltipStyle = {
  backgroundColor: '#0f172a',
  borderColor: '#374151',
  borderRadius: '0.75rem',
  fontSize: '12px',
  color: '#f3f4f6',
};

function ChartCard({
  title,
  subtitle,
  children,
  className = '',
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-gray-800 bg-[#111827] p-5 ${className}`}>
      <div className="mb-4">
        <h2 className="text-sm font-bold text-white">{title}</h2>
        <p className="text-xs text-gray-400">{subtitle}</p>
      </div>
      <div className="h-72 w-full">{children}</div>
    </section>
  );
}

function ChartSkeleton() {
  return <div className="h-full w-full animate-pulse rounded-xl bg-gray-800/40" />;
}
