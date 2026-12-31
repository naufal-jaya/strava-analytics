import dotenv from 'dotenv';
import path from 'node:path';
import { DEFAULT_MAX_DETAILS, DETAIL_DELAY_MS } from './collectors/config.js';
import {
  AuthExpiredError,
  MissingSessionError,
  createSession,
} from './collectors/session.js';
import {
  fetchStravaActivities,
  fetchStravaActivityDetails,
} from './collectors/strava.js';
import {
  getActivitiesNeedingDetails,
  getLatestActivityStartDate,
  syncActivities,
  syncActivitySplits,
  syncBestEfforts,
  writeSyncLog,
} from './sync/activities.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function parseArgs(argv: string[]) {
  const dryRun = argv.includes('--dry-run');
  const fullBackfill = argv.includes('--full-backfill');
  const skipDetails = argv.includes('--skip-details');
  const limitArg = argv.find((a) => a.startsWith('--limit='));
  const parsedLimit = limitArg ? Number(limitArg.split('=')[1]) : DEFAULT_MAX_DETAILS;
  const limit =
    Number.isFinite(parsedLimit) && parsedLimit >= 0
      ? Math.floor(parsedLimit)
      : DEFAULT_MAX_DETAILS;

  return { dryRun, fullBackfill, skipDetails, limit };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const startedAt = new Date().toISOString();
  const args = parseArgs(process.argv.slice(2));
  console.log('Strava Analytics Playwright Worker', args);

  let activitiesFetched = 0;
  let activitiesUpserted = 0;
  let splitsUpserted = 0;
  let bestEffortsUpserted = 0;

  let browser: Awaited<ReturnType<typeof createSession>>['browser'] | null = null;

  try {
    const afterDate = args.fullBackfill ? null : await getLatestActivityStartDate();
    if (afterDate) {
      console.log(`Incremental watermark (with 24h buffer): ${afterDate.toISOString()}`);
    } else {
      console.log('No watermark found (or --full-backfill set); fetching recent history.');
    }

    const session = await createSession({ headless: true, requireAuthState: true });
    browser = session.browser;
    const { page } = session;

    const activities = await fetchStravaActivities(page, {
      afterDate,
      maxPages: args.fullBackfill ? 50 : 15,
    });
    activitiesFetched = activities.length;
    console.log(`Fetched ${activitiesFetched} running activities via Playwright.`);

    if (args.dryRun) {
      console.log('[DRY RUN] Sample activities:', activities.slice(0, 3));
      return;
    }

    if (activities.length > 0) {
      const upserted = await syncActivities(activities);
      activitiesUpserted = upserted.length;
    }

    if (!args.skipDetails && args.limit > 0) {
      const candidates = await getActivitiesNeedingDetails(args.limit);
      console.log(`Hydrating splits/efforts for ${candidates.length} activities...`);

      for (const item of candidates) {
        try {
          const { splits, bestEfforts } = await fetchStravaActivityDetails(
            page,
            item.source_activity_id,
            item.start_date,
          );
          const sCount = await syncActivitySplits(item.id, splits);
          const bCount = await syncBestEfforts(item.id, bestEfforts);
          splitsUpserted += sCount;
          bestEffortsUpserted += bCount;
          console.log(
            `  Activity ${item.source_activity_id}: ${sCount} splits, ${bCount} best efforts`,
          );
        } catch (err) {
          if (err instanceof AuthExpiredError) throw err;
          console.warn(
            `  Failed hydrating activity ${item.source_activity_id}:`,
            err instanceof Error ? err.message : err,
          );
        }
        await sleep(DETAIL_DELAY_MS);
      }
    }

    await writeSyncLog({
      status: 'success',
      started_at: startedAt,
      finished_at: new Date().toISOString(),
      activities_fetched: activitiesFetched,
      activities_upserted: activitiesUpserted,
      splits_upserted: splitsUpserted,
      best_efforts_upserted: bestEffortsUpserted,
    });

    console.log('Sync complete:', {
      activitiesFetched,
      activitiesUpserted,
      splitsUpserted,
      bestEffortsUpserted,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status =
      err instanceof AuthExpiredError || err instanceof MissingSessionError
        ? 'auth_expired'
        : 'error';

    console.error(`Worker failed (${status}):`, message);

    if (!args.dryRun) {
      await writeSyncLog({
        status,
        started_at: startedAt,
        finished_at: new Date().toISOString(),
        activities_fetched: activitiesFetched,
        activities_upserted: activitiesUpserted,
        splits_upserted: splitsUpserted,
        best_efforts_upserted: bestEffortsUpserted,
        error_message: message,
      }).catch(() => {});
    }

    process.exitCode = 1;
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

main();
