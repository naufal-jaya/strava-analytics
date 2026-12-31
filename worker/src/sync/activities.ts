import { supabase } from './supabase.js';
import type {
  ActivitySplit,
  BestEffortRecord,
  RunningActivity,
  SyncLogEntry,
} from '../processors/types.js';

const OWNER_ID = process.env.SUPABASE_OWNER_ID;

if (!OWNER_ID) {
  throw new Error('Missing SUPABASE_OWNER_ID');
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    (error.message?.includes('does not exist') ?? false) ||
    (error.message?.includes('Could not find the table') ?? false)
  );
}

export async function getLatestActivityStartDate(): Promise<Date | null> {
  const { data, error } = await supabase
    .from('activities')
    .select('start_date')
    .eq('owner_id', OWNER_ID)
    .order('start_date', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.warn('Could not fetch watermark date:', error.message);
    return null;
  }

  if (!data?.start_date) return null;
  // 24h overlap buffer catches recently renamed or edited runs
  const d = new Date(data.start_date);
  d.setUTCHours(d.getUTCHours() - 24);
  return d;
}

export interface UpsertedActivityRef {
  id: string;
  source_activity_id: number;
  start_date: string;
}

export async function syncActivities(
  activities: RunningActivity[],
): Promise<UpsertedActivityRef[]> {
  if (activities.length === 0) {
    console.log('No activities to sync.');
    return [];
  }

  const records = activities.map((activity) => ({
    ...activity,
    owner_id: OWNER_ID,
    source: 'strava',
  }));

  const { data, error } = await supabase
    .from('activities')
    .upsert(records, {
      onConflict: 'owner_id,source,source_activity_id',
    })
    .select('id, source_activity_id, start_date');

  if (error) {
    throw new Error(`Activity sync failed: ${error.message}`);
  }

  console.log(`Synced ${data.length} activities.`);
  return (data ?? []) as UpsertedActivityRef[];
}

export async function getActivitiesNeedingDetails(
  limit: number,
): Promise<UpsertedActivityRef[]> {
  const { data: activities, error } = await supabase
    .from('activities')
    .select('id, source_activity_id, start_date')
    .eq('owner_id', OWNER_ID)
    .eq('source', 'strava')
    .order('start_date', { ascending: false })
    .limit(Math.max(limit * 4, 100));

  if (error || !activities || activities.length === 0) {
    if (error) console.warn('Could not query activities for detail sync:', error.message);
    return [];
  }

  const ids = activities.map((a) => a.id as string);
  const { data: existingSplits } = await supabase
    .from('activity_splits')
    .select('activity_id')
    .in('activity_id', ids);

  const hasSplits = new Set((existingSplits ?? []).map((s) => s.activity_id as string));

  return (activities as UpsertedActivityRef[])
    .filter((a) => !hasSplits.has(a.id))
    .slice(0, limit);
}

export async function syncActivitySplits(
  activityId: string,
  splits: ActivitySplit[],
): Promise<number> {
  if (splits.length === 0) return 0;

  // Delete + insert is idempotent even before applying the optional unique index migration.
  const { error: deleteError } = await supabase
    .from('activity_splits')
    .delete()
    .eq('activity_id', activityId);

  if (deleteError) {
    throw new Error(`Failed clearing old splits for ${activityId}: ${deleteError.message}`);
  }

  const rows = splits.map((s) => ({
    ...s,
    activity_id: activityId,
  }));

  const { error: insertError } = await supabase
    .from('activity_splits')
    .insert(rows);

  if (insertError) {
    throw new Error(`Failed inserting splits for ${activityId}: ${insertError.message}`);
  }

  return rows.length;
}

export async function syncBestEfforts(
  activityId: string,
  efforts: BestEffortRecord[],
): Promise<number> {
  if (efforts.length === 0) return 0;

  const rows = efforts.map((e) => ({
    ...e,
    owner_id: OWNER_ID,
    activity_id: activityId,
  }));

  const { error } = await supabase
    .from('personal_best_efforts')
    .upsert(rows, { onConflict: 'activity_id,distance_key' });

  if (error) {
    if (isMissingTableError(error)) {
      return 0;
    }
    throw new Error(`Failed upserting best efforts for ${activityId}: ${error.message}`);
  }

  return rows.length;
}

export async function writeSyncLog(entry: SyncLogEntry): Promise<void> {
  const { error } = await supabase.from('sync_logs').insert({
    ...entry,
    owner_id: OWNER_ID,
  });

  if (error && !isMissingTableError(error)) {
    console.warn('Failed to write sync_logs entry:', error.message);
  }
}
