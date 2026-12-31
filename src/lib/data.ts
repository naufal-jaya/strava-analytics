import { getOwnerId, supabase } from './supabase';
import type {
  ActivityQueryParams,
  ActivityQueryResult,
  ActivityRecord,
  ActivitySplitRecord,
  LastSyncInfo,
  PersonalBestEffortRecord,
} from './types';
import { getActivitySpeedMps } from './analytics';

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    (error.message?.includes('does not exist') ?? false) ||
    (error.message?.includes('Could not find the table') ?? false)
  );
}

export async function getAllActivities(): Promise<ActivityRecord[]> {
  let query = supabase
    .from('activities')
    .select('*')
    .order('start_date', { ascending: false });

  const ownerId = getOwnerId();
  if (ownerId) {
    query = query.eq('owner_id', ownerId);
  }

  const { data, error } = await query;
  if (error) {
    console.error('Failed to fetch activities:', error.message);
    return [];
  }
  return (data ?? []) as ActivityRecord[];
}

export async function getActivityById(id: string): Promise<{
  activity: ActivityRecord | null;
  splits: ActivitySplitRecord[];
}> {
  let query = supabase.from('activities').select('*').eq('id', id);
  const ownerId = getOwnerId();
  if (ownerId) {
    query = query.eq('owner_id', ownerId);
  }

  const { data: activity, error } = await query.maybeSingle();
  if (error || !activity) {
    return { activity: null, splits: [] };
  }

  const { data: splits, error: splitError } = await supabase
    .from('activity_splits')
    .select('*')
    .eq('activity_id', id)
    .order('split_index', { ascending: true });

  if (splitError) {
    console.error('Failed to fetch activity splits:', splitError.message);
    return { activity: activity as ActivityRecord, splits: [] };
  }

  return {
    activity: activity as ActivityRecord,
    splits: (splits ?? []) as ActivitySplitRecord[],
  };
}

export async function getAllSplits(): Promise<Record<string, ActivitySplitRecord[]>> {
  const { data, error } = await supabase
    .from('activity_splits')
    .select('*')
    .order('split_index', { ascending: true });

  if (error) {
    console.error('Failed to fetch splits:', error.message);
    return {};
  }

  const grouped: Record<string, ActivitySplitRecord[]> = {};
  for (const row of (data ?? []) as ActivitySplitRecord[]) {
    if (!grouped[row.activity_id]) {
      grouped[row.activity_id] = [];
    }
    grouped[row.activity_id].push(row);
  }
  return grouped;
}

export async function getBestEfforts(): Promise<PersonalBestEffortRecord[]> {
  let query = supabase
    .from('personal_best_efforts')
    .select('*')
    .order('achieved_at', { ascending: true });

  const ownerId = getOwnerId();
  if (ownerId) {
    query = query.eq('owner_id', ownerId);
  }

  const { data, error } = await query;
  if (error) {
    if (isMissingTableError(error)) return [];
    console.error('Failed to fetch personal_best_efforts:', error.message);
    return [];
  }

  return (data ?? []) as PersonalBestEffortRecord[];
}

export async function getLastSyncInfo(): Promise<LastSyncInfo> {
  let logQuery = supabase
    .from('sync_logs')
    .select('started_at, finished_at, status, error_message, activities_upserted')
    .order('started_at', { ascending: false })
    .limit(1);

  const ownerId = getOwnerId();
  if (ownerId) {
    logQuery = logQuery.eq('owner_id', ownerId);
  }

  const { data: logRow, error: logError } = await logQuery.maybeSingle();
  if (!logError && logRow) {
    return {
      timestamp: logRow.finished_at ?? logRow.started_at,
      status: logRow.status as LastSyncInfo['status'],
      source: 'sync_logs',
      errorMessage: logRow.error_message,
      activitiesUpserted: logRow.activities_upserted,
    };
  }

  if (logError && !isMissingTableError(logError)) {
    console.error('Failed to read sync_logs:', logError.message);
  }

  // Fallback: infer from latest updated_at / created_at on activities
  let actQuery = supabase
    .from('activities')
    .select('updated_at, created_at')
    .order('updated_at', { ascending: false })
    .limit(1);

  if (ownerId) {
    actQuery = actQuery.eq('owner_id', ownerId);
  }

  const { data: actRow } = await actQuery.maybeSingle();
  if (actRow) {
    return {
      timestamp: actRow.updated_at ?? actRow.created_at ?? null,
      status: 'inferred',
      source: 'activities',
    };
  }

  return { timestamp: null, status: 'none', source: 'none' };
}

export async function queryActivities(
  params: ActivityQueryParams,
): Promise<ActivityQueryResult> {
  const all = await getAllActivities();
  const sportTypesSet = new Set<string>();
  for (const a of all) {
    if (a.sport_type) sportTypesSet.add(a.sport_type);
  }
  const sportTypes = Array.from(sportTypesSet).sort();

  const q = params.q?.trim().toLowerCase() ?? '';
  const sport = params.sport?.trim() ?? '';
  const fromMs = params.from ? new Date(`${params.from}T00:00:00Z`).getTime() : null;
  const toMs = params.to ? new Date(`${params.to}T23:59:59Z`).getTime() : null;
  const minM =
    typeof params.minKm === 'number' && Number.isFinite(params.minKm)
      ? params.minKm * 1000
      : null;
  const maxM =
    typeof params.maxKm === 'number' && Number.isFinite(params.maxKm)
      ? params.maxKm * 1000
      : null;

  let filtered = all.filter((a) => {
    if (q && !a.name.toLowerCase().includes(q) && !(a.description ?? '').toLowerCase().includes(q)) {
      return false;
    }
    if (sport && sport !== 'all' && a.sport_type !== sport) {
      return false;
    }
    const startMs = new Date(a.start_date).getTime();
    if (fromMs !== null && Number.isFinite(fromMs) && startMs < fromMs) {
      return false;
    }
    if (toMs !== null && Number.isFinite(toMs) && startMs > toMs) {
      return false;
    }
    if (minM !== null && (a.distance || 0) < minM) {
      return false;
    }
    if (maxM !== null && (a.distance || 0) > maxM) {
      return false;
    }
    return true;
  });

  const sort = params.sort ?? 'date_desc';
  filtered = [...filtered].sort((a, b) => {
    switch (sort) {
      case 'date_asc':
        return new Date(a.start_date).getTime() - new Date(b.start_date).getTime();
      case 'distance_desc':
        return (b.distance || 0) - (a.distance || 0);
      case 'pace_asc':
        return getActivitySpeedMps(b) - getActivitySpeedMps(a);
      case 'elevation_desc':
        return (b.total_elevation_gain || 0) - (a.total_elevation_gain || 0);
      case 'date_desc':
      default:
        return new Date(b.start_date).getTime() - new Date(a.start_date).getTime();
    }
  });

  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, params.page ?? 1));
  const startIdx = (page - 1) * pageSize;
  const items = filtered.slice(startIdx, startIdx + pageSize);

  return {
    items,
    total,
    page,
    pageSize,
    totalPages,
    sportTypes,
  };
}
