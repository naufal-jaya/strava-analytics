import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal } from 'lucide-react';
import type { ActivityQueryResult, SortKey, UnitSystem } from '../../lib/types';
import { useUnitSystem } from '../../lib/unitStore';
import {
  formatDistance,
  formatDuration,
  formatElevation,
  formatPaceFromSpeed,
  getUnitLabels,
} from '../../lib/units';
import { getActivitySpeedMps } from '../../lib/analytics';

interface Props {
  initialData: ActivityQueryResult;
  initialUnit: UnitSystem;
}

export default function ActivityHistoryView({ initialData, initialUnit }: Props) {
  const unit = useUnitSystem(initialUnit);
  const labels = getUnitLabels(unit);

  const [data, setData] = useState<ActivityQueryResult>(initialData);
  const [q, setQ] = useState('');
  const [sport, setSport] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [minDist, setMinDist] = useState('');
  const [maxDist, setMaxDist] = useState('');
  const [sort, setSort] = useState<SortKey>('date_desc');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        if (sport !== 'all') params.set('sport', sport);
        if (from) params.set('from', from);
        if (to) params.set('to', to);

        const factor = unit === 'imperial' ? 1.609344 : 1;
        if (minDist !== '' && Number.isFinite(Number(minDist))) {
          params.set('minKm', String(Number(minDist) * factor));
        }
        if (maxDist !== '' && Number.isFinite(Number(maxDist))) {
          params.set('maxKm', String(Number(maxDist) * factor));
        }

        params.set('sort', sort);
        params.set('page', String(page));
        params.set('pageSize', '20');

        const res = await fetch(`/api/activities.json?${params.toString()}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const json = (await res.json()) as ActivityQueryResult;
          setData(json);
        }
      } catch (err) {
        if ((err as { name?: string }).name !== 'AbortError') {
          console.error('Failed to query activities:', err);
        }
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, sport, from, to, minDist, maxDist, sort, page, unit]);

  const resetFilters = () => {
    setQ('');
    setSport('all');
    setFrom('');
    setTo('');
    setMinDist('');
    setMaxDist('');
    setSort('date_desc');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <section className="rounded-2xl border border-gray-800 bg-[#111827] p-4 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search activities by title or description..."
              className="w-full rounded-xl border border-gray-700/80 bg-gray-900 py-2 pl-9 pr-3 text-sm text-white placeholder-gray-500 outline-none focus:border-[#fc4c02]"
            />
          </div>

          <select
            value={sport}
            onChange={(e) => {
              setSport(e.target.value);
              setPage(1);
            }}
            aria-label="Sport type"
            className="rounded-xl border border-gray-700/80 bg-gray-900 px-3 py-2 text-sm text-gray-200 outline-none focus:border-[#fc4c02]"
          >
            <option value="all">All Sports</option>
            {data.sportTypes.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as SortKey);
              setPage(1);
            }}
            aria-label="Sort activities"
            className="rounded-xl border border-gray-700/80 bg-gray-900 px-3 py-2 text-sm text-gray-200 outline-none focus:border-[#fc4c02]"
          >
            <option value="date_desc">Newest First</option>
            <option value="date_asc">Oldest First</option>
            <option value="distance_desc">Longest Distance</option>
            <option value="pace_asc">Fastest Pace</option>
            <option value="elevation_desc">Most Elevation</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-gray-400">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters:
          </span>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
            aria-label="From date"
            className="rounded-lg border border-gray-700/80 bg-gray-900 px-2.5 py-1.5 text-gray-200 outline-none focus:border-[#fc4c02]"
          />
          <span className="text-gray-500">to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
            aria-label="To date"
            className="rounded-lg border border-gray-700/80 bg-gray-900 px-2.5 py-1.5 text-gray-200 outline-none focus:border-[#fc4c02]"
          />
          <input
            type="number"
            min="0"
            step="0.5"
            value={minDist}
            onChange={(e) => {
              setMinDist(e.target.value);
              setPage(1);
            }}
            placeholder={`Min ${labels.distance}`}
            className="w-24 rounded-lg border border-gray-700/80 bg-gray-900 px-2.5 py-1.5 text-gray-200 placeholder-gray-500 outline-none focus:border-[#fc4c02]"
          />
          <input
            type="number"
            min="0"
            step="0.5"
            value={maxDist}
            onChange={(e) => {
              setMaxDist(e.target.value);
              setPage(1);
            }}
            placeholder={`Max ${labels.distance}`}
            className="w-24 rounded-lg border border-gray-700/80 bg-gray-900 px-2.5 py-1.5 text-gray-200 placeholder-gray-500 outline-none focus:border-[#fc4c02]"
          />
          <button
            type="button"
            onClick={resetFilters}
            className="ml-auto text-gray-400 hover:text-white transition-colors cursor-pointer"
          >
            Reset
          </button>
        </div>
      </section>

      {/* Activities Table */}
      <section className="rounded-2xl border border-gray-800 bg-[#111827] overflow-hidden">
        <div className="flex items-center justify-between border-b border-gray-800 px-5 py-3 text-xs text-gray-400">
          <span className="tabular-nums">
            Showing <strong className="text-white">{data.items.length}</strong> of{' '}
            <strong className="text-white">{data.total}</strong> activities
          </span>
          {loading && <span className="text-[#ff7034]">Updating…</span>}
        </div>

        <div className="overflow-x-auto">
          {data.items.length > 0 ? (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-800/80 bg-gray-900/50 text-[11px] uppercase tracking-wider text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Activity</th>
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-5 py-3 font-semibold text-right">Distance</th>
                  <th className="px-5 py-3 font-semibold text-right">Pace</th>
                  <th className="px-5 py-3 font-semibold text-right">Time</th>
                  <th className="px-5 py-3 font-semibold text-right">Elevation</th>
                  <th className="px-5 py-3 font-semibold text-right">Avg HR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60">
                {data.items.map((act) => (
                  <tr key={act.id} className="transition-colors hover:bg-gray-800/40">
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
                    <td className="px-5 py-3 text-right text-gray-400 tabular-nums whitespace-nowrap">
                      {act.average_heartrate ? `${Math.round(act.average_heartrate)} bpm` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="px-5 py-12 text-center text-sm text-gray-500">
              No activities match your current filters.
            </div>
          )}
        </div>

        {/* Pagination */}
        {data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-800 px-5 py-3 text-xs">
            <span className="text-gray-400 tabular-nums">
              Page {data.page} of {data.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-700 bg-gray-900 px-3 py-1.5 font-medium text-gray-200 disabled:opacity-40 hover:bg-gray-800 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={data.page >= data.totalPages}
                onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-700 bg-gray-900 px-3 py-1.5 font-medium text-gray-200 disabled:opacity-40 hover:bg-gray-800 cursor-pointer disabled:cursor-not-allowed"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
