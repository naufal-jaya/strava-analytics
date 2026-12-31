export type DistanceKey = '1k' | '5k' | '10k' | 'half_marathon' | 'marathon';

export interface RunningActivity {
  source_activity_id: number;
  name: string;
  start_date: string;

  distance: number;
  moving_time: number;
  elapsed_time: number;

  average_speed?: number;
  max_speed?: number;

  total_elevation_gain?: number;

  average_heartrate?: number;
  max_heartrate?: number;

  sport_type?: string;
  description?: string;
}

export interface ActivitySplit {
  split_index: number;
  distance: number;
  elapsed_time: number;
  moving_time?: number;
  average_speed?: number;
  elevation_difference?: number;
  average_heartrate?: number;
  max_heartrate?: number;
}

export interface BestEffortRecord {
  distance_key: DistanceKey;
  distance: number;
  elapsed_time: number;
  moving_time?: number;
  achieved_at: string;
}

export interface SyncLogEntry {
  status: 'running' | 'success' | 'auth_expired' | 'error';
  activities_fetched: number;
  activities_upserted: number;
  splits_upserted: number;
  best_efforts_upserted: number;
  error_message?: string | null;
  started_at?: string;
  finished_at?: string;
}
