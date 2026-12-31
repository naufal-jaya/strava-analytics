export type UnitSystem = 'metric' | 'imperial';

export type DistanceKey = '1k' | '5k' | '10k' | 'half_marathon' | 'marathon';

export type PeriodKey = 'all' | 'year' | '90d' | '30d' | '7d';

export type SortKey =
  | 'date_desc'
  | 'date_asc'
  | 'distance_desc'
  | 'pace_asc'
  | 'elevation_desc';

export interface ActivityRecord {
  id: string;
  owner_id: string;
  source: string;
  source_activity_id: number;
  name: string;
  start_date: string;
  distance: number;
  moving_time: number;
  elapsed_time: number;
  average_speed: number | null;
  max_speed: number | null;
  total_elevation_gain: number | null;
  average_heartrate: number | null;
  max_heartrate: number | null;
  sport_type: string | null;
  description: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  has_detailed_sync?: boolean | null;
  map_summary_polyline?: string | null;
  workout_type?: number | null;
  average_cadence?: number | null;
  calories?: number | null;
}

export interface ActivitySplitRecord {
  id: string;
  activity_id: string;
  split_index: number;
  distance: number;
  elapsed_time: number;
  moving_time: number | null;
  average_speed: number | null;
  elevation_difference: number | null;
  average_heartrate: number | null;
  max_heartrate: number | null;
}

export interface PersonalBestEffortRecord {
  id: string;
  owner_id: string;
  activity_id: string;
  distance_key: DistanceKey;
  distance: number;
  elapsed_time: number;
  moving_time: number | null;
  achieved_at: string;
}

export interface SyncLogRecord {
  id: string;
  owner_id: string;
  started_at: string;
  finished_at: string | null;
  status: 'running' | 'success' | 'auth_expired' | 'error';
  activities_fetched: number;
  activities_upserted: number;
  splits_upserted: number;
  best_efforts_upserted: number;
  error_message: string | null;
}

export interface LastSyncInfo {
  timestamp: string | null;
  status: 'success' | 'auth_expired' | 'error' | 'running' | 'inferred' | 'none';
  source: 'sync_logs' | 'activities' | 'none';
  errorMessage?: string | null;
  activitiesUpserted?: number;
}

export interface PersonalBestEffortSummary {
  distanceKey: DistanceKey;
  activityId: string;
  activityName: string;
  elapsedTime: number;
  movingTime: number | null;
  distance: number;
  achievedAt: string;
  source: 'strava_best_effort' | 'splits' | 'activity';
}

export interface PersonalBestProgressionPoint extends PersonalBestEffortSummary {
  previousBestTime: number | null;
  improvementSeconds: number | null;
}

export interface PersonalBestCardData {
  distanceKey: DistanceKey;
  label: string;
  shortLabel: string;
  targetMeters: number;
  best: PersonalBestProgressionPoint | null;
  progression: PersonalBestProgressionPoint[];
}

export interface ActivityQueryParams {
  q?: string;
  sport?: string;
  from?: string;
  to?: string;
  minKm?: number;
  maxKm?: number;
  sort?: SortKey;
  page?: number;
  pageSize?: number;
}

export interface ActivityQueryResult {
  items: ActivityRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  sportTypes: string[];
}
