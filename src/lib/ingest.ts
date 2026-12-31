import { getOwnerId, supabase } from './supabase';
import type { NormalizedRunInput } from './parsers';

export interface IngestSummary {
  imported: number;
  updated: number;
  skipped: number;
  splitsInserted: number;
  errors: string[];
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

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    (error.message?.includes('column') ?? false)
  );
}

interface ExistingActivityRow {
  id: string;
  source: string;
  source_activity_id: number;
  start_date: string;
  distance: number;
  name: string;
}

const FIVE_MINUTES_MS = 5 * 60 * 1000;

export async function upsertNormalizedRuns(
  runs: NormalizedRunInput[],
): Promise<IngestSummary> {
  const ownerId = getOwnerId();
  if (!ownerId) {
    throw new Error('Missing SUPABASE_OWNER_ID environment variable');
  }

  const summary: IngestSummary = {
    imported: 0,
    updated: 0,
    skipped: 0,
    splitsInserted: 0,
    errors: [],
  };

  if (runs.length === 0) return summary;

  const { data: existingRows, error: fetchError } = await supabase
    .from('activities')
    .select('id, source, source_activity_id, start_date, distance, name')
    .eq('owner_id', ownerId);

  if (fetchError) {
    throw new Error(`Failed loading existing activities: ${fetchError.message}`);
  }

  const existing: ExistingActivityRow[] = (existingRows ?? []) as ExistingActivityRow[];

  for (const run of runs) {
    try {
      const runStartMs = new Date(run.start_date).getTime();

      const match = existing.find((row) => {
        if (row.source === run.source && row.source_activity_id === run.source_activity_id) {
          return true;
        }
        const rowStartMs = new Date(row.start_date).getTime();
        const closeInTime = Math.abs(rowStartMs - runStartMs) <= FIVE_MINUTES_MS;
        const tolerance = Math.max(200, Math.max(row.distance || 0, run.distance) * 0.15);
        const closeInDistance = Math.abs((row.distance || 0) - run.distance) <= tolerance;
        return closeInTime && closeInDistance;
      });

      const basePayload = {
        owner_id: ownerId,
        source: match ? match.source : run.source,
        source_activity_id: match ? match.source_activity_id : run.source_activity_id,
        name: run.name,
        start_date: run.start_date,
        distance: run.distance,
        moving_time: run.moving_time,
        elapsed_time: run.elapsed_time,
        average_speed: run.average_speed ?? null,
        max_speed: run.max_speed ?? null,
        total_elevation_gain: run.total_elevation_gain ?? null,
        average_heartrate: run.average_heartrate ?? null,
        max_heartrate: run.max_heartrate ?? null,
        sport_type: run.sport_type,
        description: run.description ?? null,
      };

      let activityId: string;

      if (match) {
        const { error: updateError } = await supabase
          .from('activities')
          .update(basePayload)
          .eq('id', match.id);

        if (updateError) {
          summary.errors.push(`${run.name}: ${updateError.message}`);
          summary.skipped += 1;
          continue;
        }
        activityId = match.id;
        summary.updated += 1;
      } else {
        const { data: inserted, error: insertError } = await supabase
          .from('activities')
          .upsert(basePayload, { onConflict: 'owner_id,source,source_activity_id' })
          .select('id, source, source_activity_id, start_date, distance, name')
          .single();

        if (insertError || !inserted) {
          summary.errors.push(`${run.name}: ${insertError?.message ?? 'Insert failed'}`);
          summary.skipped += 1;
          continue;
        }
        activityId = inserted.id as string;
        existing.push(inserted as ExistingActivityRow);
        summary.imported += 1;
      }

      // Optional enrichment: save polyline if migration column exists
      if (run.map_summary_polyline) {
        const { error: polyError } = await supabase
          .from('activities')
          .update({ map_summary_polyline: run.map_summary_polyline })
          .eq('id', activityId);
        if (polyError && !isMissingColumnError(polyError)) {
          console.warn('Could not save polyline:', polyError.message);
        }
      }

      // Replace splits idempotently when trackpoint splits are available
      if (run.splits.length > 0) {
        await supabase.from('activity_splits').delete().eq('activity_id', activityId);
        const splitRows = run.splits.map((s) => ({
          ...s,
          activity_id: activityId,
        }));
        const { error: splitError } = await supabase.from('activity_splits').insert(splitRows);
        if (splitError) {
          summary.errors.push(`${run.name} splits: ${splitError.message}`);
        } else {
          summary.splitsInserted += splitRows.length;
        }
      }
    } catch (err) {
      summary.errors.push(
        `${run.name}: ${err instanceof Error ? err.message : String(err)}`,
      );
      summary.skipped += 1;
    }
  }

  // Record sync log if optional table exists
  const { error: logError } = await supabase.from('sync_logs').insert({
    owner_id: ownerId,
    started_at: new Date().toISOString(),
    finished_at: new Date().toISOString(),
    status: summary.errors.length > 0 && summary.imported + summary.updated === 0 ? 'error' : 'success',
    activities_fetched: runs.length,
    activities_upserted: summary.imported + summary.updated,
    splits_upserted: summary.splitsInserted,
    best_efforts_upserted: 0,
    error_message: summary.errors.length > 0 ? summary.errors.slice(0, 5).join('; ') : null,
  });

  if (logError && !isMissingTableError(logError)) {
    console.warn('Failed to write sync_logs:', logError.message);
  }

  return summary;
}
