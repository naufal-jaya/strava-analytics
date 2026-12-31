import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, Calendar, Clock, Gauge, Heart, Mountain, Route } from 'lucide-react';
import type { ActivityRecord, ActivitySplitRecord, UnitSystem } from '../../lib/types';
import { useUnitSystem } from '../../lib/unitStore';
import {
  elevationValue,
  formatDistance,
  formatDuration,
  formatElevation,
  formatPaceFromSpeed,
  formatPaceSeconds,
  getUnitLabels,
  paceSecondsFromSpeed,
} from '../../lib/units';
import { decodePolylineToSvgPath, getActivitySpeedMps } from '../../lib/analytics';

interface Props {
  activity: ActivityRecord;
  splits: ActivitySplitRecord[];
  initialUnit: UnitSystem;
}

export default function ActivityDetailView({ activity, splits, initialUnit }: Props) {
  const unit = useUnitSystem(initialUnit);
  const labels = getUnitLabels(unit);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const routePath = useMemo(
    () => decodePolylineToSvgPath(activity.map_summary_polyline, 440, 220, 18),
    [activity.map_summary_polyline],
  );

  const splitChartData = useMemo(() => {
    return splits.map((s) => {
      const speed = s.average_speed && s.average_speed > 0 ? s.average_speed : s.distance / Math.max(1, s.moving_time ?? s.elapsed_time);
      return {
        split: `Split ${s.split_index}`,
        shortSplit: `${s.split_index}`,
        paceSec: paceSecondsFromSpeed(speed, unit),
        elevDiff: Number(elevationValue(s.elevation_difference ?? 0, unit).toFixed(1)),
      };
    });
  }, [splits, unit]);

  const dateLabel = new Date(activity.start_date).toLocaleString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a
          href="/activities"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Activities
        </a>
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <Calendar className="h-3.5 w-3.5" />
          <span>{dateLabel}</span>
          {activity.sport_type && (
            <span className="rounded-md bg-[#fc4c02]/15 px-2 py-0.5 font-semibold text-[#ff7034]">
              {activity.sport_type}
            </span>
          )}
        </div>
      </div>

      {/* Hero Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <MetricBox
          label="Distance"
          value={formatDistance(activity.distance, unit)}
          icon={<Route className="h-4 w-4 text-[#fc4c02]" />}
        />
        <MetricBox
          label="Avg Pace"
          value={formatPaceFromSpeed(getActivitySpeedMps(activity), unit)}
          icon={<Gauge className="h-4 w-4 text-sky-400" />}
        />
        <MetricBox
          label="Moving Time"
          value={formatDuration(activity.moving_time)}
          icon={<Clock className="h-4 w-4 text-emerald-400" />}
        />
        <MetricBox
          label="Elapsed Time"
          value={formatDuration(activity.elapsed_time)}
          icon={<Clock className="h-4 w-4 text-gray-400" />}
        />
        <MetricBox
          label="Elevation Gain"
          value={formatElevation(activity.total_elevation_gain, unit)}
          icon={<Mountain className="h-4 w-4 text-violet-400" />}
        />
        <MetricBox
          label="Avg / Max HR"
          value={
            activity.average_heartrate
              ? `${Math.round(activity.average_heartrate)}${activity.max_heartrate ? ` / ${Math.round(activity.max_heartrate)}` : ''} bpm`
              : '—'
          }
          icon={<Heart className="h-4 w-4 text-rose-400" />}
        />
      </div>

      {activity.description && (
        <div className="rounded-2xl border border-gray-800 bg-[#111827] px-5 py-4 text-sm text-gray-300">
          {activity.description}
        </div>
      )}

      {/* Optional Route Preview */}
      {routePath && (
        <section className="rounded-2xl border border-gray-800 bg-[#111827] p-5">
          <h2 className="mb-3 text-sm font-bold text-white">Route Preview</h2>
          <div className="flex justify-center rounded-xl border border-gray-800/80 bg-[#0a0e17] p-4">
            <svg viewBox="0 0 440 220" className="h-52 w-full max-w-xl">
              <path
                d={routePath}
                fill="none"
                stroke="#fc4c02"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </section>
      )}

      {/* Splits Chart & Table */}
      <section className="rounded-2xl border border-gray-800 bg-[#111827] overflow-hidden">
        <div className="border-b border-gray-800 px-5 py-4">
          <h2 className="text-sm font-bold text-white">Splits Breakdown</h2>
          <p className="text-xs text-gray-400">
            Pace ({labels.pace}) and elevation delta ({labels.elevation}) per recorded split
          </p>
        </div>

        {splits.length > 0 ? (
          <div className="space-y-6 p-5">
            <div className="h-64 w-full">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={splitChartData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                    <XAxis
                      dataKey="shortSplit"
                      tick={{ fill: '#9ca3af', fontSize: 11 }}
                      axisLine={{ stroke: '#1f2937' }}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="pace"
                      reversed
                      domain={['auto', 'auto']}
                      tick={{ fill: '#9ca3af', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => formatPaceSeconds(v)}
                    />
                    <YAxis
                      yAxisId="elev"
                      orientation="right"
                      tick={{ fill: '#6b7280', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => `${v}${labels.elevation}`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#374151',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                        color: '#f3f4f6',
                      }}
                      formatter={(val: unknown, name: unknown) => {
                        if (name === 'Pace') {
                          return [`${formatPaceSeconds(Number(val))} ${labels.pace}`, 'Pace'];
                        }
                        return [`${Number(val).toFixed(1)} ${labels.elevation}`, 'Elev Δ'];
                      }}
                    />
                    <Bar
                      yAxisId="elev"
                      dataKey="elevDiff"
                      name="Elev Δ"
                      fill="#374151"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={24}
                    />
                    <Line
                      yAxisId="pace"
                      type="monotone"
                      dataKey="paceSec"
                      name="Pace"
                      stroke="#fc4c02"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#fc4c02' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full animate-pulse rounded-xl bg-gray-800/40" />
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-800/80 bg-gray-900/50 text-[11px] uppercase tracking-wider text-gray-400">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Split</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Distance</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Pace</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Time</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Elev Δ</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Avg HR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/60">
                  {splits.map((s) => {
                    const speed =
                      s.average_speed && s.average_speed > 0
                        ? s.average_speed
                        : s.distance / Math.max(1, s.moving_time ?? s.elapsed_time);
                    const elev = s.elevation_difference ?? 0;
                    return (
                      <tr key={s.id} className="hover:bg-gray-800/40">
                        <td className="px-4 py-2.5 font-semibold text-white tabular-nums">
                          {s.split_index}
                        </td>
                        <td className="px-4 py-2.5 text-right text-gray-300 tabular-nums">
                          {formatDistance(s.distance, unit)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium text-[#ff7034] tabular-nums">
                          {formatPaceFromSpeed(speed, unit)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-gray-300 tabular-nums">
                          {formatDuration(s.moving_time ?? s.elapsed_time)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-gray-400 tabular-nums">
                          {elev > 0 ? '+' : ''}
                          {formatElevation(elev, unit)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-gray-400 tabular-nums">
                          {s.average_heartrate ? `${Math.round(s.average_heartrate)} bpm` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="px-5 py-10 text-center text-sm text-gray-500">
            No splits recorded for this activity yet. Run the Playwright worker to hydrate split details.
          </div>
        )}
      </section>
    </div>
  );
}

function MetricBox({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-gray-800 bg-[#111827] p-4">
      <div className="flex items-center justify-between text-[11px] font-medium text-gray-400">
        <span>{label}</span>
        {icon}
      </div>
      <div className="mt-2 text-lg font-bold text-white tabular-nums">{value}</div>
    </div>
  );
}
