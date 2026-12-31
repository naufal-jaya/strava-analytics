-- Optional Analytics Extensions for Strava Analytics Dashboard
-- Safe and idempotent to run on top of your existing `activities` and `activity_splits` tables.

-- 1. Optional enrichment columns on `activities`
ALTER TABLE public.activities
  ADD COLUMN IF NOT EXISTS has_detailed_sync boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS map_summary_polyline text,
  ADD COLUMN IF NOT EXISTS workout_type smallint,
  ADD COLUMN IF NOT EXISTS average_cadence double precision,
  ADD COLUMN IF NOT EXISTS calories double precision;

-- Helpful indexes for dashboard queries and incremental sync
CREATE INDEX IF NOT EXISTS idx_activities_owner_start_date
  ON public.activities (owner_id, start_date DESC);

CREATE INDEX IF NOT EXISTS idx_activities_owner_sport_start_date
  ON public.activities (owner_id, sport_type, start_date DESC);

-- 2. Idempotent uniqueness for activity splits
CREATE UNIQUE INDEX IF NOT EXISTS idx_activity_splits_activity_split_idx
  ON public.activity_splits (activity_id, split_index);

-- 3. Personal Best Efforts table (for 1K, 5K, 10K, Half Marathon, Marathon progression)
CREATE TABLE IF NOT EXISTS public.personal_best_efforts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  activity_id uuid NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  distance_key text NOT NULL CHECK (distance_key IN ('1k', '5k', '10k', 'half_marathon', 'marathon')),
  distance double precision NOT NULL,
  elapsed_time integer NOT NULL,
  moving_time integer,
  achieved_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (activity_id, distance_key)
);

CREATE INDEX IF NOT EXISTS idx_personal_best_efforts_owner_distance
  ON public.personal_best_efforts (owner_id, distance_key, achieved_at ASC);

-- 4. Sync Logs table (tracks Playwright worker runs and status)
CREATE TABLE IF NOT EXISTS public.sync_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL CHECK (status IN ('running', 'success', 'auth_expired', 'error')),
  activities_fetched integer NOT NULL DEFAULT 0,
  activities_upserted integer NOT NULL DEFAULT 0,
  splits_upserted integer NOT NULL DEFAULT 0,
  best_efforts_upserted integer NOT NULL DEFAULT 0,
  error_message text
);

CREATE INDEX IF NOT EXISTS idx_sync_logs_owner_started
  ON public.sync_logs (owner_id, started_at DESC);

-- 5. Enable Row Level Security (RLS) with zero anon policies.
-- The passcode-protected Astro server and GitHub Actions worker access Supabase using SUPABASE_SERVICE_ROLE_KEY.
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_best_efforts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_logs ENABLE ROW LEVEL SECURITY;
