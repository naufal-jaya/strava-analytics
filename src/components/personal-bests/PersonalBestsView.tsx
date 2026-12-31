import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Trophy } from 'lucide-react';
import type {
  DistanceKey,
  PersonalBestCardData,
  UnitSystem,
} from '../../lib/types';
import { useUnitSystem } from '../../lib/unitStore';
import { formatDuration, formatPace } from '../../lib/units';

interface Props {
  cards: PersonalBestCardData[];
  initialUnit: UnitSystem;
}

const SOURCE_LABELS = {
  strava_best_effort: 'Strava Best Effort',
  splits: 'Split Window',
  activity: 'Full Run',
};

export default function PersonalBestsView({ cards, initialUnit }: Props) {
  const unit = useUnitSystem(initialUnit);
  const firstWithData = cards.find((c) => c.best !== null)?.distanceKey ?? '5k';
  const [selectedKey, setSelectedKey] = useState<DistanceKey>(firstWithData);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const selectedCard = useMemo(
    () => cards.find((c) => c.distanceKey === selectedKey) ?? cards[0],
    [cards, selectedKey],
  );

  const chartData = useMemo(() => {
    if (!selectedCard) return [];
    return selectedCard.progression.map((p) => ({
      dateLabel: new Date(p.achievedAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: '2-digit',
      }),
      elapsedTime: p.elapsedTime,
      activityName: p.activityName,
      improvement: p.improvementSeconds,
    }));
  }, [selectedCard]);

  const allHistory = useMemo(() => {
    return cards
      .flatMap((c) =>
        c.progression.map((p) => ({
          ...p,
          distanceLabel: c.shortLabel,
          targetMeters: c.targetMeters,
        })),
      )
      .sort((a, b) => new Date(b.achievedAt).getTime() - new Date(a.achievedAt).getTime());
  }, [cards]);

  return (
    <div className="space-y-6">
      {/* PR Hero Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => {
          const isSelected = card.distanceKey === selectedKey;
          return (
            <button
              key={card.distanceKey}
              type="button"
              onClick={() => setSelectedKey(card.distanceKey)}
              className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                isSelected
                  ? 'border-[#fc4c02] bg-[#fc4c02]/10 ring-1 ring-[#fc4c02]/30'
                  : 'border-gray-800 bg-[#111827] hover:border-gray-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#ff7034]">
                  <Trophy className="h-3.5 w-3.5" />
                  {card.shortLabel}
                </span>
                <span className="text-[11px] text-gray-500">
                  {card.progression.length} {card.progression.length === 1 ? 'PR' : 'PRs'}
                </span>
              </div>

              {card.best ? (
                <>
                  <div className="mt-3 text-2xl font-bold tracking-tight text-white tabular-nums">
                    {formatDuration(card.best.elapsedTime)}
                  </div>
                  <div className="mt-1 text-xs font-medium text-gray-300 tabular-nums">
                    {formatPace(card.targetMeters, card.best.elapsedTime, unit)}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-gray-400">
                    <span>
                      {new Date(card.best.achievedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                    {card.best.improvementSeconds !== null && card.best.improvementSeconds > 0 && (
                      <span className="font-semibold text-emerald-400 tabular-nums">
                        -{formatDuration(card.best.improvementSeconds)}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <div className="mt-4 text-xs text-gray-500">
                  No qualifying run yet
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Progression Chart */}
      <section className="rounded-2xl border border-gray-800 bg-[#111827] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Award className="h-4 w-4 text-[#fc4c02]" />
              {selectedCard?.label} Record Progression
            </h2>
            <p className="text-xs text-gray-400">
              Chronological milestones when a faster time was set (lower is faster)
            </p>
          </div>
          {selectedCard?.best && (
            <a
              href={`/activities/${selectedCard.best.activityId}`}
              className="rounded-lg border border-gray-800 bg-gray-900 px-3 py-1.5 text-xs font-medium text-gray-200 hover:border-[#fc4c02]/50 hover:text-white transition-colors"
            >
              View PR Run: {selectedCard.best.activityName} →
            </a>
          )}
        </div>

        {chartData.length > 0 ? (
          <div className="h-72 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fill: '#9ca3af', fontSize: 11 }}
                    axisLine={{ stroke: '#1f2937' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#9ca3af', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    domain={['auto', 'auto']}
                    tickFormatter={(val: number) => formatDuration(val)}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#374151',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                      color: '#f3f4f6',
                    }}
                    formatter={(val: unknown, _name: unknown, item: { payload?: { activityName?: string; improvement?: number | null } }) => {
                      const sec = Number(val);
                      const imp = item?.payload?.improvement;
                      const extra = imp && imp > 0 ? ` (-${formatDuration(imp)})` : '';
                      return [
                        `${formatDuration(sec)}${extra} · ${item?.payload?.activityName ?? ''}`,
                        selectedCard?.shortLabel ?? 'PR',
                      ];
                    }}
                  />
                  <Line
                    type="stepAfter"
                    dataKey="elapsedTime"
                    stroke="#fc4c02"
                    strokeWidth={2.5}
                    dot={{ r: 5, fill: '#fc4c02', stroke: '#0a0e17', strokeWidth: 2 }}
                    activeDot={{ r: 7, fill: '#ff7034' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-xl bg-gray-800/40" />
            )}
          </div>
        ) : (
          <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-gray-800 text-sm text-gray-500">
            No {selectedCard?.label} records recorded yet. Sync more runs or splits to populate this chart.
          </div>
        )}
      </section>

      {/* Full Record History */}
      <section className="rounded-2xl border border-gray-800 bg-[#111827] overflow-hidden">
        <div className="border-b border-gray-800 px-5 py-4">
          <h2 className="text-sm font-bold text-white">Personal Record History</h2>
        </div>
        <div className="overflow-x-auto">
          {allHistory.length > 0 ? (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-800/80 bg-gray-900/50 text-[11px] uppercase tracking-wider text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Distance</th>
                  <th className="px-5 py-3 font-semibold">Time</th>
                  <th className="px-5 py-3 font-semibold">Pace</th>
                  <th className="px-5 py-3 font-semibold">Improvement</th>
                  <th className="px-5 py-3 font-semibold">Activity</th>
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-5 py-3 font-semibold">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60">
                {allHistory.map((row, idx) => (
                  <tr key={`${row.activityId}-${row.distanceKey}-${idx}`} className="hover:bg-gray-800/40">
                    <td className="px-5 py-3 font-bold text-[#ff7034]">{row.distanceLabel}</td>
                    <td className="px-5 py-3 font-semibold text-white tabular-nums">
                      {formatDuration(row.elapsedTime)}
                    </td>
                    <td className="px-5 py-3 text-gray-300 tabular-nums">
                      {formatPace(row.targetMeters, row.elapsedTime, unit)}
                    </td>
                    <td className="px-5 py-3 tabular-nums">
                      {row.improvementSeconds !== null && row.improvementSeconds > 0 ? (
                        <span className="text-xs font-semibold text-emerald-400">
                          -{formatDuration(row.improvementSeconds)}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-500">Initial</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <a
                        href={`/activities/${row.activityId}`}
                        className="text-gray-200 hover:text-[#ff7034] transition-colors"
                      >
                        {row.activityName}
                      </a>
                    </td>
                    <td className="px-5 py-3 text-xs text-gray-400 tabular-nums whitespace-nowrap">
                      {new Date(row.achievedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-5 py-3">
                      <span className="inline-flex rounded-md bg-gray-800 px-2 py-0.5 text-[10px] font-medium text-gray-400">
                        {SOURCE_LABELS[row.source]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="px-5 py-10 text-center text-sm text-gray-500">
              No personal records found yet.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
