import { z } from 'zod';

export const RUNNING_SPORT_TYPES = new Set([
  'Run',
  'TrailRun',
  'VirtualRun',
  'Trail Run',
  'Virtual Run',
]);

export function isRunningSportType(sportType: string | null | undefined): boolean {
  if (!sportType) return false;
  return RUNNING_SPORT_TYPES.has(sportType.trim());
}

export const distanceKeySchema = z.enum([
  '1k',
  '5k',
  '10k',
  'half_marathon',
  'marathon',
]);

export const activitySchema = z.object({
  source_activity_id: z.number().int().positive(),
  name: z.string().min(1),
  start_date: z.string().datetime(),

  distance: z.number().nonnegative(),
  moving_time: z.number().int().nonnegative(),
  elapsed_time: z.number().int().nonnegative(),

  average_speed: z.number().nonnegative().optional(),
  max_speed: z.number().nonnegative().optional(),

  total_elevation_gain: z.number().optional(),

  average_heartrate: z.number().nonnegative().optional(),
  max_heartrate: z.number().nonnegative().optional(),

  sport_type: z.string().optional(),
  description: z.string().optional(),
});

export const splitSchema = z.object({
  split_index: z.number().int().positive(),
  distance: z.number().nonnegative(),
  elapsed_time: z.number().int().nonnegative(),
  moving_time: z.number().int().nonnegative().optional(),
  average_speed: z.number().nonnegative().optional(),
  elevation_difference: z.number().optional(),
  average_heartrate: z.number().nonnegative().optional(),
  max_heartrate: z.number().nonnegative().optional(),
});

export const bestEffortSchema = z.object({
  distance_key: distanceKeySchema,
  distance: z.number().positive(),
  elapsed_time: z.number().int().positive(),
  moving_time: z.number().int().positive().optional(),
  achieved_at: z.string().datetime(),
});
