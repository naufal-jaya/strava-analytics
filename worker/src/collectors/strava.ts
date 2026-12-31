import type { Page } from 'playwright';
import type {
  ActivitySplit,
  BestEffortRecord,
  DistanceKey,
  RunningActivity,
} from '../processors/types.js';
import {
  activitySchema,
  bestEffortSchema,
  isRunningSportType,
  splitSchema,
} from '../processors/validation.js';
import { DEFAULT_MAX_PAGES } from './config.js';
import { assertAuthenticated } from './session.js';

export async function collectActivities(
  rawActivities: unknown[],
): Promise<RunningActivity[]> {
  const activities: RunningActivity[] = [];

  for (const raw of rawActivities) {
    const result = activitySchema.safeParse(raw);

    if (!result.success) {
      console.warn('Skipping invalid activity:', result.error.flatten());
      continue;
    }

    activities.push(result.data);
  }

  return activities;
}

interface RawStravaTrainingModel {
  id?: number;
  name?: string;
  start_date?: string;
  start_time?: number | string;
  distance_raw?: number;
  distance?: number;
  moving_time_raw?: number;
  moving_time?: number;
  elapsed_time_raw?: number;
  elapsed_time?: number;
  elevation_gain_raw?: number;
  total_elevation_gain?: number;
  average_speed?: number;
  max_speed?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  sport_type?: string;
  type?: string;
  description?: string;
}

function normalizeStartDate(item: RawStravaTrainingModel): string | null {
  if (typeof item.start_date === 'string') {
    const d = new Date(item.start_date);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  if (typeof item.start_time === 'number' && Number.isFinite(item.start_time)) {
    const ms = item.start_time > 1e12 ? item.start_time : item.start_time * 1000;
    return new Date(ms).toISOString();
  }
  if (typeof item.start_time === 'string') {
    const d = new Date(item.start_time);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return null;
}

export function mapTrainingModelToRawActivity(
  item: RawStravaTrainingModel,
): Record<string, unknown> | null {
  const sportType = item.sport_type ?? item.type ?? 'Run';
  if (!isRunningSportType(sportType)) return null;

  const id = Number(item.id);
  const startDate = normalizeStartDate(item);
  if (!Number.isInteger(id) || id <= 0 || !startDate) return null;

  const distance = Number(item.distance_raw ?? item.distance ?? 0);
  const movingTime = Math.round(Number(item.moving_time_raw ?? item.moving_time ?? 0));
  const elapsedTime = Math.round(
    Number(item.elapsed_time_raw ?? item.elapsed_time ?? movingTime),
  );
  const elevationGain = item.elevation_gain_raw ?? item.total_elevation_gain;
  const averageSpeed =
    item.average_speed ?? (distance > 0 && movingTime > 0 ? distance / movingTime : undefined);

  return {
    source_activity_id: id,
    name: (item.name ?? 'Untitled Run').trim() || 'Untitled Run',
    start_date: startDate,
    distance: Number.isFinite(distance) && distance >= 0 ? distance : 0,
    moving_time: Number.isFinite(movingTime) && movingTime >= 0 ? movingTime : 0,
    elapsed_time: Number.isFinite(elapsedTime) && elapsedTime >= 0 ? elapsedTime : 0,
    average_speed:
      typeof averageSpeed === 'number' && Number.isFinite(averageSpeed) && averageSpeed >= 0
        ? averageSpeed
        : undefined,
    max_speed:
      typeof item.max_speed === 'number' && Number.isFinite(item.max_speed) && item.max_speed >= 0
        ? item.max_speed
        : undefined,
    total_elevation_gain:
      typeof elevationGain === 'number' && Number.isFinite(elevationGain)
        ? elevationGain
        : undefined,
    average_heartrate:
      typeof item.average_heartrate === 'number' &&
      Number.isFinite(item.average_heartrate) &&
      item.average_heartrate >= 0
        ? item.average_heartrate
        : undefined,
    max_heartrate:
      typeof item.max_heartrate === 'number' &&
      Number.isFinite(item.max_heartrate) &&
      item.max_heartrate >= 0
        ? item.max_heartrate
        : undefined,
    sport_type: sportType,
    description: typeof item.description === 'string' ? item.description : undefined,
  };
}

export async function fetchStravaActivities(
  page: Page,
  options?: { afterDate?: Date | null; maxPages?: number },
): Promise<RunningActivity[]> {
  const afterMs = options?.afterDate ? options.afterDate.getTime() : null;
  const maxPages = options?.maxPages ?? DEFAULT_MAX_PAGES;

  await page.goto('https://www.strava.com/athlete/training', {
    waitUntil: 'domcontentloaded',
  });
  await assertAuthenticated(page);

  const collectedRaw: Record<string, unknown>[] = [];
  let reachedWatermark = false;

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    const url = `https://www.strava.com/athlete/training_activities?keywords=&activity_type=Run&workout_type=&commute=&private_activities=&trainer=&gear=&search_session_id=&new_activity_only=false&page=${pageNum}&per_page=20`;

    const response = await page.evaluate(async (fetchUrl) => {
      const csrf = document
        .querySelector('meta[name="csrf-token"]')
        ?.getAttribute('content');
      const headers: Record<string, string> = {
        Accept: 'application/json, text/javascript, */*; q=0.01',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (csrf) headers['X-CSRF-Token'] = csrf;

      const res = await fetch(fetchUrl, {
        credentials: 'same-origin',
        headers,
      });
      if (!res.ok) {
        return { ok: false, status: res.status, models: [] as RawStravaTrainingModel[] };
      }
      const data = (await res.json()) as { models?: RawStravaTrainingModel[] };
      return {
        ok: true,
        status: res.status,
        models: Array.isArray(data.models) ? data.models : [],
      };
    }, url);

    if (!response.ok) {
      console.warn(
        `Strava training_activities page ${pageNum} returned HTTP ${response.status}; stopping pagination.`,
      );
      break;
    }

    if (response.models.length === 0) {
      break;
    }

    for (const model of response.models) {
      const mapped = mapTrainingModelToRawActivity(model);
      if (!mapped) continue;

      if (afterMs !== null) {
        const actMs = new Date(String(mapped.start_date)).getTime();
        if (actMs < afterMs) {
          reachedWatermark = true;
          continue;
        }
      }

      collectedRaw.push(mapped);
    }

    if (reachedWatermark || response.models.length < 20) {
      break;
    }
  }

  return collectActivities(collectedRaw);
}

const BEST_EFFORT_NAME_MAP: Record<string, DistanceKey> = {
  '1k': '1k',
  '1 km': '1k',
  '5k': '5k',
  '5 km': '5k',
  '10k': '10k',
  '10 km': '10k',
  'half-marathon': 'half_marathon',
  'half marathon': 'half_marathon',
  marathon: 'marathon',
};

const DISTANCE_KEY_METERS: Record<DistanceKey, number> = {
  '1k': 1000,
  '5k': 5000,
  '10k': 10000,
  half_marathon: 21097.5,
  marathon: 42195,
};

function parseDurationToSeconds(text: string): number | null {
  const parts = text
    .trim()
    .split(':')
    .map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
  return null;
}

export async function fetchStravaActivityDetails(
  page: Page,
  sourceActivityId: number,
  activityStartDate: string,
): Promise<{
  splits: ActivitySplit[];
  bestEfforts: BestEffortRecord[];
}> {
  await page.goto(`https://www.strava.com/activities/${sourceActivityId}`, {
    waitUntil: 'domcontentloaded',
  });
  await assertAuthenticated(page);

  const extracted = await page.evaluate(async (id) => {
    const rawSplits: Array<{
      split_index: number;
      distance: number;
      elapsed_time: number;
      moving_time?: number;
      average_speed?: number;
      elevation_difference?: number;
      average_heartrate?: number;
      max_heartrate?: number;
    }> = [];
    const rawEfforts: Array<{
      name: string;
      timeText: string;
    }> = [];

    // 1. Try authenticated streams JSON to build accurate 1km splits
    try {
      const res = await fetch(
        `/activities/${id}/streams?stream_types[]=time&stream_types[]=distance&stream_types[]=altitude&stream_types[]=heartrate`,
        {
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
        },
      );
      if (res.ok) {
        const streams = (await res.json()) as {
          time?: number[];
          distance?: number[];
          altitude?: number[];
          heartrate?: number[];
        };
        const dist = streams.distance;
        const time = streams.time;
        if (Array.isArray(dist) && Array.isArray(time) && dist.length > 1 && time.length === dist.length) {
          const alt = Array.isArray(streams.altitude) ? streams.altitude : null;
          const hr = Array.isArray(streams.heartrate) ? streams.heartrate : null;

          let splitStartIdx = 0;
          let splitStartDist = dist[0];
          let splitStartTime = time[0];
          let splitIndex = 1;

          const pushSplit = (endIdx: number) => {
            const d = dist[endIdx] - splitStartDist;
            const t = time[endIdx] - splitStartTime;
            if (d <= 10 || t <= 0) return;

            let elevDiff: number | undefined;
            if (alt && alt.length === dist.length) {
              elevDiff = Number((alt[endIdx] - alt[splitStartIdx]).toFixed(1));
            }

            let avgHr: number | undefined;
            let maxHr: number | undefined;
            if (hr && hr.length === dist.length) {
              let sum = 0;
              let count = 0;
              let peak = 0;
              for (let k = splitStartIdx; k <= endIdx; k++) {
                const v = hr[k];
                if (typeof v === 'number' && v > 0) {
                  sum += v;
                  count += 1;
                  if (v > peak) peak = v;
                }
              }
              if (count > 0) {
                avgHr = Math.round(sum / count);
                maxHr = Math.round(peak);
              }
            }

            rawSplits.push({
              split_index: splitIndex++,
              distance: Number(d.toFixed(1)),
              elapsed_time: Math.round(t),
              moving_time: Math.round(t),
              average_speed: Number((d / t).toFixed(3)),
              elevation_difference: elevDiff,
              average_heartrate: avgHr,
              max_heartrate: maxHr,
            });
          };

          for (let i = 1; i < dist.length; i++) {
            if (dist[i] - splitStartDist >= 1000) {
              pushSplit(i);
              splitStartIdx = i;
              splitStartDist = dist[i];
              splitStartTime = time[i];
            }
          }
          if (dist[dist.length - 1] - splitStartDist >= 50) {
            pushSplit(dist.length - 1);
          }
        }
      }
    } catch {
      // Fallback below if streams endpoint unavailable.
    }

    // 2. Scrape Best Efforts table if present on the authenticated page
    const effortRows = document.querySelectorAll(
      '[data-testid="best-efforts"] tr, #best-efforts tr, table.best-efforts tr',
    );
    for (const row of effortRows) {
      const cells = Array.from(row.querySelectorAll('td')).map((c) =>
        (c.textContent || '').trim(),
      );
      if (cells.length >= 2) {
        rawEfforts.push({ name: cells[0], timeText: cells[1] });
      }
    }

    return { rawSplits, rawEfforts };
  }, sourceActivityId);

  const splits: ActivitySplit[] = [];
  for (const raw of extracted.rawSplits) {
    const parsed = splitSchema.safeParse(raw);
    if (parsed.success) splits.push(parsed.data);
  }

  const bestEfforts: BestEffortRecord[] = [];
  for (const effort of extracted.rawEfforts) {
    const key = BEST_EFFORT_NAME_MAP[effort.name.trim().toLowerCase()];
    const sec = parseDurationToSeconds(effort.timeText);
    if (!key || sec === null || sec <= 0) continue;

    const parsed = bestEffortSchema.safeParse({
      distance_key: key,
      distance: DISTANCE_KEY_METERS[key],
      elapsed_time: sec,
      moving_time: sec,
      achieved_at: activityStartDate,
    });
    if (parsed.success) bestEfforts.push(parsed.data);
  }

  return { splits, bestEfforts };
}
