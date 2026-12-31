import type {
  ActivityRecord,
  ActivitySplitRecord,
  DistanceKey,
  PeriodKey,
  PersonalBestCardData,
  PersonalBestEffortRecord,
  PersonalBestEffortSummary,
  PersonalBestProgressionPoint,
  UnitSystem,
} from './types';
import { METERS_PER_KM, METERS_PER_MILE, paceSecondsFromSpeed } from './units';

export const PERSONAL_BEST_TARGETS: Array<{
  key: DistanceKey;
  label: string;
  shortLabel: string;
  meters: number;
}> = [
  { key: '1k', label: '1 Kilometer', shortLabel: '1K', meters: 1000 },
  { key: '5k', label: '5 Kilometers', shortLabel: '5K', meters: 5000 },
  { key: '10k', label: '10 Kilometers', shortLabel: '10K', meters: 10000 },
  { key: 'half_marathon', label: 'Half Marathon', shortLabel: 'HM', meters: 21097.5 },
  { key: 'marathon', label: 'Marathon', shortLabel: 'M', meters: 42195 },
];

export function getActivitySpeedMps(activity: ActivityRecord): number {
  if (
    typeof activity.average_speed === 'number' &&
    Number.isFinite(activity.average_speed) &&
    activity.average_speed > 0
  ) {
    return activity.average_speed;
  }
  if (activity.distance > 0 && activity.moving_time > 0) {
    return activity.distance / activity.moving_time;
  }
  return 0;
}

export function filterActivitiesByPeriod(
  activities: ActivityRecord[],
  period: PeriodKey,
  now: Date = new Date(),
): ActivityRecord[] {
  if (period === 'all') return activities;

  const cutoff = new Date(now);
  if (period === 'year') {
    cutoff.setUTCFullYear(now.getUTCFullYear(), 0, 1);
    cutoff.setUTCHours(0, 0, 0, 0);
  } else if (period === '90d') {
    cutoff.setUTCDate(now.getUTCDate() - 90);
  } else if (period === '30d') {
    cutoff.setUTCDate(now.getUTCDate() - 30);
  } else if (period === '7d') {
    cutoff.setUTCDate(now.getUTCDate() - 7);
  }

  const cutoffMs = cutoff.getTime();
  return activities.filter((a) => new Date(a.start_date).getTime() >= cutoffMs);
}

export interface OverviewStats {
  totalDistanceM: number;
  totalMovingTimeS: number;
  activityCount: number;
  avgPaceSpeedMps: number;
  totalElevationM: number;
  avgDistanceM: number;
  longestRunM: number;
}

export function computeOverviewStats(activities: ActivityRecord[]): OverviewStats {
  let totalDistanceM = 0;
  let totalMovingTimeS = 0;
  let totalElevationM = 0;
  let longestRunM = 0;

  for (const a of activities) {
    totalDistanceM += a.distance || 0;
    totalMovingTimeS += a.moving_time || 0;
    totalElevationM += a.total_elevation_gain || 0;
    if ((a.distance || 0) > longestRunM) {
      longestRunM = a.distance || 0;
    }
  }

  const activityCount = activities.length;
  const avgPaceSpeedMps = totalMovingTimeS > 0 ? totalDistanceM / totalMovingTimeS : 0;
  const avgDistanceM = activityCount > 0 ? totalDistanceM / activityCount : 0;

  return {
    totalDistanceM,
    totalMovingTimeS,
    activityCount,
    avgPaceSpeedMps,
    totalElevationM,
    avgDistanceM,
    longestRunM,
  };
}

function getIsoWeekStartUTC(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7; // Mon = 1 ... Sun = 7
  d.setUTCDate(d.getUTCDate() - (day - 1));
  return d;
}

function formatDateKeyUTC(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export interface WeeklyBucket {
  weekKey: string;
  label: string;
  startDate: string;
  distanceM: number;
  movingTimeS: number;
  runs: number;
  elevationM: number;
}

export function computeWeeklyMileage(
  activities: ActivityRecord[],
  weeks = 16,
  now: Date = new Date(),
): WeeklyBucket[] {
  const currentWeekStart = getIsoWeekStartUTC(now);
  const buckets = new Map<string, WeeklyBucket>();

  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(currentWeekStart);
    start.setUTCDate(start.getUTCDate() - i * 7);
    const key = formatDateKeyUTC(start);
    const label = start.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    buckets.set(key, {
      weekKey: key,
      label,
      startDate: start.toISOString(),
      distanceM: 0,
      movingTimeS: 0,
      runs: 0,
      elevationM: 0,
    });
  }

  for (const a of activities) {
    const start = getIsoWeekStartUTC(new Date(a.start_date));
    const key = formatDateKeyUTC(start);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.distanceM += a.distance || 0;
    bucket.movingTimeS += a.moving_time || 0;
    bucket.runs += 1;
    bucket.elevationM += a.total_elevation_gain || 0;
  }

  return Array.from(buckets.values());
}

export interface MonthlyBucket {
  monthKey: string;
  label: string;
  distanceM: number;
  movingTimeS: number;
  runs: number;
  elevationM: number;
}

export function computeMonthlyMileage(
  activities: ActivityRecord[],
  months = 12,
  now: Date = new Date(),
): MonthlyBucket[] {
  const buckets = new Map<string, MonthlyBucket>();
  const baseYear = now.getUTCFullYear();
  const baseMonth = now.getUTCMonth();

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(baseYear, baseMonth - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    });
    buckets.set(key, {
      monthKey: key,
      label,
      distanceM: 0,
      movingTimeS: 0,
      runs: 0,
      elevationM: 0,
    });
  }

  for (const a of activities) {
    const d = new Date(a.start_date);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.distanceM += a.distance || 0;
    bucket.movingTimeS += a.moving_time || 0;
    bucket.runs += 1;
    bucket.elevationM += a.total_elevation_gain || 0;
  }

  return Array.from(buckets.values());
}

export interface HeatmapCell {
  dateKey: string;
  distanceM: number;
  runs: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface ConsistencySummary {
  cells: HeatmapCell[];
  weeks: HeatmapCell[][];
  currentStreakWeeks: number;
  longestStreakWeeks: number;
  activeDaysLast90: number;
}

export function computeConsistencyHeatmap(
  activities: ActivityRecord[],
  numWeeks = 26,
  now: Date = new Date(),
): ConsistencySummary {
  const byDay = new Map<string, { distanceM: number; runs: number }>();
  const activeWeekKeys = new Set<string>();

  const ninetyDaysAgo = new Date(now);
  ninetyDaysAgo.setUTCDate(now.getUTCDate() - 90);
  const activeDays90 = new Set<string>();

  for (const a of activities) {
    const d = new Date(a.start_date);
    const dayKey = formatDateKeyUTC(d);
    const existing = byDay.get(dayKey) ?? { distanceM: 0, runs: 0 };
    existing.distanceM += a.distance || 0;
    existing.runs += 1;
    byDay.set(dayKey, existing);

    activeWeekKeys.add(formatDateKeyUTC(getIsoWeekStartUTC(d)));
    if (d.getTime() >= ninetyDaysAgo.getTime()) {
      activeDays90.add(dayKey);
    }
  }

  const todayWeekStart = getIsoWeekStartUTC(now);
  const startDate = new Date(todayWeekStart);
  startDate.setUTCDate(startDate.getUTCDate() - (numWeeks - 1) * 7);

  const cells: HeatmapCell[] = [];
  const weeks: HeatmapCell[][] = [];

  for (let w = 0; w < numWeeks; w++) {
    const weekCells: HeatmapCell[] = [];
    for (let day = 0; day < 7; day++) {
      const d = new Date(startDate);
      d.setUTCDate(startDate.getUTCDate() + w * 7 + day);
      const dateKey = formatDateKeyUTC(d);
      const entry = byDay.get(dateKey);
      const distanceM = entry?.distanceM ?? 0;
      const runs = entry?.runs ?? 0;
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (distanceM > 0) {
        if (distanceM < 4000) level = 1;
        else if (distanceM < 8000) level = 2;
        else if (distanceM < 15000) level = 3;
        else level = 4;
      }
      const cell: HeatmapCell = { dateKey, distanceM, runs, level };
      cells.push(cell);
      weekCells.push(cell);
    }
    weeks.push(weekCells);
  }

  // Compute current consecutive active weeks ending this week or last week
  let currentStreakWeeks = 0;
  const cursor = new Date(todayWeekStart);
  if (!activeWeekKeys.has(formatDateKeyUTC(cursor))) {
    cursor.setUTCDate(cursor.getUTCDate() - 7);
  }
  while (activeWeekKeys.has(formatDateKeyUTC(cursor))) {
    currentStreakWeeks += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 7);
  }

  // Compute longest streak across all sorted active weeks
  const sortedWeekTimestamps = Array.from(activeWeekKeys)
    .map((k) => new Date(`${k}T00:00:00Z`).getTime())
    .sort((a, b) => a - b);

  let longestStreakWeeks = 0;
  let runningStreak = 0;
  const oneWeekMs = 7 * 24 * 60 * 60 * 1000;
  for (let i = 0; i < sortedWeekTimestamps.length; i++) {
    if (i === 0 || Math.abs(sortedWeekTimestamps[i] - sortedWeekTimestamps[i - 1] - oneWeekMs) < 3600000) {
      runningStreak += 1;
    } else {
      runningStreak = 1;
    }
    if (runningStreak > longestStreakWeeks) {
      longestStreakWeeks = runningStreak;
    }
  }

  return {
    cells,
    weeks,
    currentStreakWeeks,
    longestStreakWeeks,
    activeDaysLast90: activeDays90.size,
  };
}

function findFastestSplitWindow(
  splits: ActivitySplitRecord[],
  targetMeters: number,
): { elapsedTime: number; movingTime: number; distance: number } | null {
  if (splits.length === 0) return null;
  const sorted = [...splits].sort((a, b) => a.split_index - b.split_index);
  let bestElapsed = Number.POSITIVE_INFINITY;
  let bestMoving = 0;

  let left = 0;
  let windowDist = 0;
  let windowElapsed = 0;
  let windowMoving = 0;

  for (let right = 0; right < sorted.length; right++) {
    const s = sorted[right];
    if (!s.distance || s.distance <= 0 || !s.elapsed_time || s.elapsed_time <= 0) continue;
    windowDist += s.distance;
    windowElapsed += s.elapsed_time;
    windowMoving += s.moving_time ?? s.elapsed_time;

    while (windowDist >= targetMeters && left <= right) {
      const overshoot = windowDist - targetMeters;
      const rightSplit = sorted[right];
      const rightRatio =
        rightSplit.distance > 0 ? Math.min(1, Math.max(0, overshoot / rightSplit.distance)) : 0;
      const interpolatedElapsed = windowElapsed - rightSplit.elapsed_time * rightRatio;
      const interpolatedMoving =
        windowMoving - (rightSplit.moving_time ?? rightSplit.elapsed_time) * rightRatio;

      if (interpolatedElapsed > 0 && interpolatedElapsed < bestElapsed) {
        bestElapsed = interpolatedElapsed;
        bestMoving = interpolatedMoving;
      }

      const leftSplit = sorted[left];
      windowDist -= leftSplit.distance || 0;
      windowElapsed -= leftSplit.elapsed_time || 0;
      windowMoving -= leftSplit.moving_time ?? leftSplit.elapsed_time ?? 0;
      left += 1;
    }
  }

  if (!Number.isFinite(bestElapsed)) return null;
  return {
    elapsedTime: Math.round(bestElapsed),
    movingTime: Math.round(bestMoving),
    distance: targetMeters,
  };
}

export function computePersonalBests(
  activities: ActivityRecord[],
  splitsByActivityId: Record<string, ActivitySplitRecord[]>,
  dbBestEfforts: PersonalBestEffortRecord[] = [],
): PersonalBestCardData[] {
  const activityMap = new Map<string, ActivityRecord>();
  for (const a of activities) {
    activityMap.set(a.id, a);
  }

  return PERSONAL_BEST_TARGETS.map((target) => {
    const bestByActivity = new Map<string, PersonalBestEffortSummary>();

    const consider = (candidate: PersonalBestEffortSummary) => {
      if (candidate.elapsedTime <= 0) return;
      const existing = bestByActivity.get(candidate.activityId);
      // Priority: strava_best_effort > splits > activity; within same source pick fastest
      const rank = { strava_best_effort: 3, splits: 2, activity: 1 };
      if (!existing) {
        bestByActivity.set(candidate.activityId, candidate);
        return;
      }
      if (rank[candidate.source] > rank[existing.source]) {
        bestByActivity.set(candidate.activityId, candidate);
      } else if (
        rank[candidate.source] === rank[existing.source] &&
        candidate.elapsedTime < existing.elapsedTime
      ) {
        bestByActivity.set(candidate.activityId, candidate);
      }
    };

    // (a) DB best efforts (highest priority)
    for (const row of dbBestEfforts) {
      if (row.distance_key !== target.key) continue;
      const activity = activityMap.get(row.activity_id);
      consider({
        distanceKey: target.key,
        activityId: row.activity_id,
        activityName: activity?.name ?? 'Run',
        elapsedTime: row.elapsed_time,
        movingTime: row.moving_time,
        distance: row.distance,
        achievedAt: row.achieved_at,
        source: 'strava_best_effort',
      });
    }

    // (b) Splits sliding window & (c) Qualifying full activities
    for (const activity of activities) {
      const splits = splitsByActivityId[activity.id];
      if (splits && splits.length > 0) {
        const splitWindow = findFastestSplitWindow(splits, target.meters);
        if (splitWindow) {
          consider({
            distanceKey: target.key,
            activityId: activity.id,
            activityName: activity.name,
            elapsedTime: splitWindow.elapsedTime,
            movingTime: splitWindow.movingTime,
            distance: splitWindow.distance,
            achievedAt: activity.start_date,
            source: 'splits',
          });
          continue;
        }
      }

      if (
        activity.distance >= target.meters * 0.99 &&
        activity.distance <= target.meters * 1.15 &&
        activity.elapsed_time > 0
      ) {
        const scale = target.meters / activity.distance;
        consider({
          distanceKey: target.key,
          activityId: activity.id,
          activityName: activity.name,
          elapsedTime: Math.round(activity.elapsed_time * scale),
          movingTime: Math.round(activity.moving_time * scale),
          distance: target.meters,
          achievedAt: activity.start_date,
          source: 'activity',
        });
      }
    }

    const chronological = Array.from(bestByActivity.values()).sort(
      (a, b) => new Date(a.achievedAt).getTime() - new Date(b.achievedAt).getTime(),
    );

    const progression: PersonalBestProgressionPoint[] = [];
    let currentBestTime = Number.POSITIVE_INFINITY;

    for (const effort of chronological) {
      if (effort.elapsedTime < currentBestTime) {
        const previousBestTime = Number.isFinite(currentBestTime) ? currentBestTime : null;
        const improvementSeconds =
          previousBestTime !== null ? previousBestTime - effort.elapsedTime : null;
        currentBestTime = effort.elapsedTime;
        progression.push({
          ...effort,
          previousBestTime,
          improvementSeconds,
        });
      }
    }

    return {
      distanceKey: target.key,
      label: target.label,
      shortLabel: target.shortLabel,
      targetMeters: target.meters,
      best: progression.length > 0 ? progression[progression.length - 1] : null,
      progression,
    };
  });
}

export interface PaceTrendPoint {
  activityId: string;
  name: string;
  date: string;
  label: string;
  distanceM: number;
  speedMps: number;
  rolling5SpeedMps: number;
}

export function computePaceTrends(activities: ActivityRecord[]): PaceTrendPoint[] {
  const sorted = [...activities]
    .filter((a) => getActivitySpeedMps(a) > 0 && a.distance >= 500)
    .sort((a, b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime());

  const points: PaceTrendPoint[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const windowSlice = sorted.slice(Math.max(0, i - 4), i + 1);
    let distSum = 0;
    let timeSum = 0;
    for (const w of windowSlice) {
      const sp = getActivitySpeedMps(w);
      if (sp > 0) {
        distSum += w.distance;
        timeSum += w.distance / sp;
      }
    }
    const rolling5SpeedMps = timeSum > 0 ? distSum / timeSum : getActivitySpeedMps(a);
    points.push({
      activityId: a.id,
      name: a.name,
      date: a.start_date,
      label: new Date(a.start_date).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }),
      distanceM: a.distance,
      speedMps: getActivitySpeedMps(a),
      rolling5SpeedMps,
    });
  }
  return points;
}

export interface PaceDistributionBucket {
  label: string;
  count: number;
  distanceM: number;
}

export function computePaceDistribution(
  activities: ActivityRecord[],
  unit: UnitSystem,
): PaceDistributionBucket[] {
  const bins =
    unit === 'imperial'
      ? [
          { label: '< 7:00', min: 0, max: 420 },
          { label: '7:00–7:45', min: 420, max: 465 },
          { label: '7:45–8:30', min: 465, max: 510 },
          { label: '8:30–9:15', min: 510, max: 555 },
          { label: '9:15–10:00', min: 555, max: 600 },
          { label: '10:00–11:00', min: 600, max: 660 },
          { label: '11:00+', min: 660, max: Number.POSITIVE_INFINITY },
        ]
      : [
          { label: '< 4:30', min: 0, max: 270 },
          { label: '4:30–5:00', min: 270, max: 300 },
          { label: '5:00–5:30', min: 300, max: 330 },
          { label: '5:30–6:00', min: 330, max: 360 },
          { label: '6:00–6:30', min: 360, max: 390 },
          { label: '6:30–7:00', min: 390, max: 420 },
          { label: '7:00+', min: 420, max: Number.POSITIVE_INFINITY },
        ];

  const counts = bins.map((b) => ({ label: b.label, count: 0, distanceM: 0 }));

  for (const a of activities) {
    const speed = getActivitySpeedMps(a);
    const paceSec = paceSecondsFromSpeed(speed, unit);
    if (paceSec === null) continue;
    const idx = bins.findIndex((b) => paceSec >= b.min && paceSec < b.max);
    if (idx >= 0) {
      counts[idx].count += 1;
      counts[idx].distanceM += a.distance || 0;
    }
  }

  return counts;
}

export interface YoYSeriesResult {
  years: number[];
  series: Array<Record<string, number | string>>;
}

export function computeYearOverYearCumulative(
  activities: ActivityRecord[],
  unit: UnitSystem,
): YoYSeriesResult {
  const metersPerUnit = unit === 'imperial' ? METERS_PER_MILE : METERS_PER_KM;
  const yearSet = new Set<number>();
  const byYearMonth = new Map<string, number>();

  for (const a of activities) {
    const d = new Date(a.start_date);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth(); // 0..11
    yearSet.add(year);
    const key = `${year}-${month}`;
    byYearMonth.set(key, (byYearMonth.get(key) ?? 0) + (a.distance || 0));
  }

  const years = Array.from(yearSet).sort((a, b) => a - b);
  const runningTotals = new Map<number, number>();
  const monthLabels = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];

  const series = monthLabels.map((label, monthIdx) => {
    const row: Record<string, number | string> = { month: label };
    for (const year of years) {
      const addM = byYearMonth.get(`${year}-${monthIdx}`) ?? 0;
      const totalM = (runningTotals.get(year) ?? 0) + addM;
      runningTotals.set(year, totalM);
      row[String(year)] = Number((totalM / metersPerUnit).toFixed(1));
    }
    return row;
  });

  return { years, series };
}

export interface TrainingVolumePoint {
  weekKey: string;
  label: string;
  distanceM: number;
  rolling4WeekAvgM: number;
  runs: number;
}

export function computeTrainingVolume(
  activities: ActivityRecord[],
  weeks = 20,
  now: Date = new Date(),
): TrainingVolumePoint[] {
  const weekly = computeWeeklyMileage(activities, weeks, now);
  return weekly.map((w, idx) => {
    const slice = weekly.slice(Math.max(0, idx - 3), idx + 1);
    const sum = slice.reduce((acc, item) => acc + item.distanceM, 0);
    return {
      weekKey: w.weekKey,
      label: w.label,
      distanceM: w.distanceM,
      rolling4WeekAvgM: slice.length > 0 ? sum / slice.length : 0,
      runs: w.runs,
    };
  });
}

export function decodePolylineToSvgPath(
  encoded: string | null | undefined,
  width = 400,
  height = 220,
  padding = 16,
): string | null {
  if (!encoded || encoded.length < 4) return null;

  const coords: Array<[number, number]> = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      if (index >= encoded.length) return null;
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      if (index >= encoded.length) return null;
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    coords.push([lat / 1e5, lng / 1e5]);
  }

  if (coords.length < 2) return null;

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const [la, ln] of coords) {
    if (la < minLat) minLat = la;
    if (la > maxLat) maxLat = la;
    if (ln < minLng) minLng = ln;
    if (ln > maxLng) maxLng = ln;
  }

  const latRange = Math.max(maxLat - minLat, 1e-6);
  const lngRange = Math.max(maxLng - minLng, 1e-6);
  const drawW = width - padding * 2;
  const drawH = height - padding * 2;
  const scale = Math.min(drawW / lngRange, drawH / latRange);
  const offsetX = padding + (drawW - lngRange * scale) / 2;
  const offsetY = padding + (drawH - latRange * scale) / 2;

  return coords
    .map(([la, ln], i) => {
      const x = offsetX + (ln - minLng) * scale;
      const y = offsetY + (maxLat - la) * scale;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}
