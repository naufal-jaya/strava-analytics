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
import {
  ArrowLeft,
  Calendar,
  Clock,
  Gauge,
  Heart,
  MapPin,
  Mountain,
  Pencil,
  Route,
  Trash2,
} from 'lucide-react';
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

function getPathEndpoints(pathD: string | null): {
  start: [number, number] | null;
  end: [number, number] | null;
} {
  if (!pathD) return { start: null, end: null };
  const matches = [...pathD.matchAll(/[ML](-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)];
  if (matches.length === 0) return { start: null, end: null };
  const first = matches[0];
  const last = matches[matches.length - 1];
  return {
    start: [Number(first[1]), Number(first[2])],
    end: [Number(last[1]), Number(last[2])],
  };
}

export default function ActivityDetailView({
  activity: initialActivity,
  splits,
  initialUnit,
}: Props) {
  const unit = useUnitSystem(initialUnit);
  const labels = getUnitLabels(unit);
  const [activity, setActivity] = useState<ActivityRecord>(initialActivity);
  const [mounted, setMounted] = useState(false);

  // Edit state
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(initialActivity.name);
  const [sportInput, setSportInput] = useState(initialActivity.sport_type ?? 'Run');
  const [elevInput, setElevInput] = useState(
    initialActivity.total_elevation_gain !== null &&
      initialActivity.total_elevation_gain !== undefined
      ? String(initialActivity.total_elevation_gain)
      : '',
  );
  const [descInput, setDescInput] = useState(initialActivity.description ?? '');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const routePath = useMemo(
    () => decodePolylineToSvgPath(activity.map_summary_polyline, 440, 220, 20),
    [activity.map_summary_polyline],
  );
  const endpoints = useMemo(() => getPathEndpoints(routePath), [routePath]);

  const splitChartData = useMemo(() => {
    return splits.map((s) => {
      const speed =
        s.average_speed && s.average_speed > 0
          ? s.average_speed
          : s.distance / Math.max(1, s.moving_time ?? s.elapsed_time);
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/activities/${activity.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameInput.trim(),
          sport_type: sportInput,
          total_elevation_gain: elevInput.trim() === '' ? null : Number(elevInput),
          description: descInput.trim() || null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; activity?: ActivityRecord; error?: string };
      if (!res.ok || !json.activity) {
        setFeedback(json.error ?? 'Failed to save changes.');
      } else {
        setActivity(json.activity);
        setEditing(false);
        setFeedback('Activity updated.');
      }
    } catch {
      setFeedback('Network error saving changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${activity.name}" permanently?`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/activities/${activity.id}`, { method: 'DELETE' });
      if (res.ok) {
        window.location.href = '/activities';
      } else {
        setFeedback('Failed to delete activity.');
        setDeleting(false);
      }
    } catch {
      setFeedback('Network error deleting activity.');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a
          href="/activities"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Activities
        </a>

        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
          <Calendar className="h-3.5 w-3.5" />
          <span>{dateLabel}</span>
          {activity.sport_type && (
            <span className="rounded-md bg-[#fc4c02]/15 px-2 py-0.5 font-semibold text-[#ff7034]">
              {activity.sport_type}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setEditing((prev) => !prev);
              setFeedback(null);
            }}
            className="ml-1 inline-flex items-center gap-1 rounded-lg border border-gray-700 bg-gray-900 px-2.5 py-1 text-xs font-medium text-gray-200 hover:bg-gray-800 cursor-pointer"
          >
            <Pencil className="h-3 w-3" />
            {editing ? 'Cancel' : 'Edit'}
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleDelete()}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="h-3 w-3" />
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-gray-800 bg-[#111827] px-4 py-2.5 text-xs text-gray-200">
          {feedback}
        </div>
      )}

      {/* Inline Edit Form */}
      {editing && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-2xl border border-[#fc4c02]/40 bg-[#111827] p-5 space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Activity Name
              </label>
              <input
                type="text"
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full rounded-xl border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-white outline-none focus:border-[#fc4c02]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Sport Type
              </label>
              <select
                value={sportInput}
                onChange={(e) => setSportInput(e.target.value)}
                className="w-full rounded-xl border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-white outline-none focus:border-[#fc4c02]"
              >
                <option value="Run">Run</option>
                <option value="TrailRun">TrailRun</option>
                <option value="VirtualRun">VirtualRun</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Elevation Gain (meters)
              </label>
              <input
                type="number"
                min="0"
                step="0.1"
                value={elevInput}
                onChange={(e) => setElevInput(e.target.value)}
                placeholder="e.g. 42"
                className="w-full rounded-xl border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-white outline-none focus:border-[#fc4c02]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-gray-400">
                Notes / Description
              </label>
              <input
                type="text"
                value={descInput}
                onChange={(e) => setDescInput(e.target.value)}
                placeholder="Optional notes about the run..."
                className="w-full rounded-xl border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-white outline-none focus:border-[#fc4c02]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-xl border border-gray-700 bg-gray-900 px-4 py-2 text-xs font-semibold text-gray-300 hover:bg-gray-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#fc4c02] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e34402] cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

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

      {/* Route Preview */}
      <section className="rounded-2xl border border-gray-800 bg-[#111827] p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <MapPin className="h-4 w-4 text-[#fc4c02]" />
            Route Map
          </h2>
          {routePath && (
            <div className="flex items-center gap-3 text-[11px] text-gray-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Start
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#fc4c02]" />
                Finish
              </span>
            </div>
          )}
        </div>

        {routePath ? (
          <div className="flex justify-center rounded-xl border border-gray-800/80 bg-[#0a0e17] p-4">
            <svg viewBox="0 0 440 220" className="h-56 w-full max-w-2xl">
              <line x1="0" y1="55" x2="440" y2="55" stroke="#1f2937" strokeDasharray="3 3" strokeWidth="0.7" />
              <line x1="0" y1="110" x2="440" y2="110" stroke="#1f2937" strokeDasharray="3 3" strokeWidth="0.7" />
              <line x1="0" y1="165" x2="440" y2="165" stroke="#1f2937" strokeDasharray="3 3" strokeWidth="0.7" />
              <path
                d={routePath}
                fill="none"
                stroke="#fc4c02"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {endpoints.start && (
                <circle
                  cx={endpoints.start[0]}
                  cy={endpoints.start[1]}
                  r="5"
                  fill="#34d399"
                  stroke="#0a0e17"
                  strokeWidth="2"
                />
              )}
              {endpoints.end && (
                <circle
                  cx={endpoints.end[0]}
                  cy={endpoints.end[1]}
                  r="5"
                  fill="#fc4c02"
                  stroke="#0a0e17"
                  strokeWidth="2"
                />
              )}
            </svg>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-gray-800 bg-[#0a0e17]/60 px-5 py-8 text-center text-xs text-gray-400">
            No GPS route stored for this run yet. Basic Apple Shortcuts only sends summary numbers — upload a{' '}
            <code className="text-gray-300">.gpx</code>, <code className="text-gray-300">.fit</code>, or Strava archive{' '}
            <code className="text-gray-300">.zip</code> on{' '}
            <a href="/import" className="font-semibold text-[#ff7034] hover:underline">
              Sync & Import
            </a>{' '}
            to enrich this run with its map, elevation, and splits.
          </div>
        )}
      </section>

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
          <div className="px-5 py-10 text-center text-xs text-gray-400">
            No splits recorded for this activity yet. Upload a <code className="text-gray-300">.gpx</code>,{' '}
            <code className="text-gray-300">.fit</code>, or Strava archive <code className="text-gray-300">.zip</code> on{' '}
            <a href="/import" className="font-semibold text-[#ff7034] hover:underline">
              Sync & Import
            </a>{' '}
            to compute exact 1 km splits automatically.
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
