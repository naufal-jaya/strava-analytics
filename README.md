# Strava Analytics Dashboard

![Astro 6](https://img.shields.io/badge/Astro-6-BC52EE?logo=astro&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Recharts 3](https://img.shields.io/badge/Recharts-3-22b5bf)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-SSR-000000?logo=vercel&logoColor=white)

A self-hosted, passcode-protected personal running analytics platform built to operate at **\$0/month** on free-tier cloud services. It turns Strava activity exports and automated iPhone Apple Health syncs into interactive charts, Personal Best progressions, training consistency heatmaps, and split-by-split breakdowns — with no paid Strava subscription, VPS, or always-on computer required.

---

## Features

- **Dashboard Overview (`/`)**
  - Selectable time windows (`All Time`, `This Year`, `90 Days`, `30 Days`).
  - KPI cards for total distance, moving time, total runs, distance-weighted average pace, and elevation gain.
  - Weekly (16 weeks) and monthly (12 months) mileage bar charts.
  - 26-week daily running consistency heatmap with current and longest weekly streak stats.
  - Recent activities table linking straight into individual run breakdowns.

- **Personal Bests (`/personal-bests`)**
  - Best efforts for **1K, 5K, 10K, Half Marathon, and Marathon**.
  - Interactive chronological PR progression chart showing every milestone broken and time improved.
  - Automatic priority fallback across `personal_best_efforts` → contiguous `activity_splits` sliding windows → qualifying full activities.

- **Performance Analytics (`/analytics`)**
  - Pace trend chart with 5-run rolling average.
  - Pace distribution histogram (bins dynamically adapt to metric or imperial units).
  - Weekly training volume vs. 4-week rolling average.
  - Year-over-Year (YoY) cumulative distance curves and trailing 12-month volume progression.

- **Activity History & Detail (`/activities`, `/activities/[id]`)**
  - Server-backed search and filtering via `/api/activities.json` (title/notes, sport type, date range, min/max distance, sorting, pagination).
  - Inline **Edit** and **Delete** controls (`PATCH` / `DELETE /api/activities/[id]`) to fix run names, update elevation, or remove accidental entries.
  - Lightweight SVG **Route Map** decoded from encoded polylines with start/finish markers.
  - Interactive splits pace & elevation delta chart paired with a detailed splits table.

- **Metric / Imperial Toggle**
  - Live `KM` (`km`, `/km`, `m`) ↔ `MI` (`mi`, `/mi`, `ft`) switcher persisted in a `unit_system` cookie for zero-flash SSR rendering across all pages and React islands.

- **Passcode Protection**
  - Server-side Astro middleware guarding all pages and API routes (except `/login`, `/api/auth/*`, and token-authenticated `/api/ingest`).
  - Constant-time passcode validation (SHA-256 + `crypto.timingSafeEqual`) with HMAC-SHA256 signed `HttpOnly` session cookies.

- **\$0 Data Sync & Archive Import (`/import`, `POST /api/ingest`)**
  - Drag-and-drop importer for **Strava Account Archive `.zip`**, `activities.csv`, `.fit` / `.fit.gz`, `.gpx` / `.gpx.gz`, and `.tcx` / `.tcx.gz` files.
  - Token-protected `POST /api/ingest` webhook supporting Apple Shortcuts JSON summaries, rich Health export route arrays (e.g., HealthPipe / Health Auto Export), embedded GPX XML, and binary `.fit` uploads.
  - Smart deduplication matches by `(source, source_activity_id)` or near timestamp (`±5 min`) + distance tolerance, letting later `.gpx`/`.fit` archive imports enrich existing iPhone summary runs instead of creating duplicates.
  - Timezone-aware default run naming (`APP_TIMEZONE`, defaults to `Asia/Jakarta`) and accidental tiny-tap filtering (`< 50 m`).

---

## Architecture

```text
Strava iOS App ──(Send to Health)──▶ Apple Health ──(iOS Shortcuts / Health Webhook)──┐
                                                                                      ▼
Strava Free Archive (.zip / .fit / .gpx / .tcx / .csv) ──(/import)──▶ Vercel (Astro 6 SSR) ──▶ Supabase PostgreSQL
                                                                                      ▲
GitHub Actions (keep-alive every 3 days + CI checks) ─────────────────────────────────┘
```

- **Hosting:** Vercel Hobby (Astro SSR + `@astrojs/vercel`)
- **Database:** Supabase PostgreSQL (free tier, kept active via scheduled GitHub Actions ping)
- **Sync:** Automated push from iPhone via `POST /api/ingest` + occasional Strava archive backfill via `/import`

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Astro 6 (SSR) + React 19 (`@astrojs/react`) |
| Styling | Tailwind CSS 4 (`@tailwindcss/vite`) |
| Charts & Icons | Recharts 3, `lucide-react` |
| Database | Supabase PostgreSQL (`@supabase/supabase-js`) |
| File Parsing | `fflate` (ZIP / gzip), `fit-file-parser` (`.fit`), built-in GPX/TCX/CSV parsers |
| Hosting | Vercel (`@astrojs/vercel`) |
| Automation | GitHub Actions (CI & Supabase keep-alive) |
| Runtime | Node.js `>= 22.12.0` |

---

## Project Structure

```text
.
├── .github/workflows/
│   ├── ci.yml                     # Unit tests & build checks (root + worker)
│   ├── keep-alive.yml             # Pings Supabase REST API every 3 days
│   └── sync-strava.yml            # Optional manual Playwright worker workflow
├── src/
│   ├── components/                # React islands (Overview, PRs, Analytics, Activities, Import, UnitToggle)
│   ├── layouts/DashboardLayout.astro
│   ├── lib/
│   │   ├── analytics.ts           # Stats, rolling averages, heatmap, PR progression, polyline SVG
│   │   ├── auth.ts                # Passcode check, signed cookies, Bearer ingest token verification
│   │   ├── data.ts                # Server-side Supabase queries & filtering
│   │   ├── ingest.ts              # Deduplicating upsert & split enrichment pipeline
│   │   ├── parsers.ts             # Shortcut JSON, route arrays, GPX, TCX, FIT, CSV, ZIP parsers
│   │   ├── supabase.ts            # Server Supabase client
│   │   ├── types.ts               # Shared TypeScript interfaces
│   │   ├── units.ts               # Metric/imperial conversion & formatting
│   │   └── unitStore.ts           # Cross-island unit sync hook
│   ├── middleware.ts              # Passcode session gate & unit cookie hydration
│   ├── pages/
│   │   ├── index.astro            # Overview
│   │   ├── personal-bests.astro   # Personal Bests & PR progression
│   │   ├── analytics.astro        # Performance Analytics
│   │   ├── import.astro           # Sync & Import UI
│   │   ├── login.astro            # Passcode unlock screen
│   │   ├── activities/            # History table & [id] detail view
│   │   └── api/                   # auth/*, preferences/units, activities.json, activities/[id], import, ingest
│   └── styles/global.css
├── supabase/migrations/
│   └── 001_analytics_extensions.sql # Optional columns, PR/sync_logs tables, indexes, RLS
├── tests/unit/                    # Node test runner unit tests (analytics, auth, parsers, units)
├── worker/                        # Standalone TypeScript/Playwright worker (optional)
├── astro.config.mjs
├── package.json
└── .env.example
```

---

## Local Development

### Prerequisites
- Node.js **`>= 22.12.0`**
- A free [Supabase](https://supabase.com/) project

### Setup
```bash
git clone <your-repo-url>
cd strava-analytics
npm install
cp .env.example .env
```

Fill in `.env` with your credentials (see [Environment Variables](#environment-variables) below), then start the dev server:

```bash
npm run dev
```

Open `http://localhost:4321` and unlock the dashboard using your `DASHBOARD_PASSCODE`.

### Tests & Build
```bash
# Root unit tests (analytics, auth, parsers, units)
worker/node_modules/.bin/tsx --test tests/unit/*.test.ts

# Worker unit tests & build
cd worker && npm test && npm run build

# Production build
npm run build
```

---

## Database Setup (Supabase)

### Required Core Tables
- `activities` (`id`, `owner_id`, `source`, `source_activity_id`, `name`, `start_date`, `distance`, `moving_time`, `elapsed_time`, `average_speed`, `max_speed`, `total_elevation_gain`, `average_heartrate`, `max_heartrate`, `sport_type`, `description`, `created_at`, `updated_at`) with unique constraint on `(owner_id, source, source_activity_id)`.
- `activity_splits` (`id`, `activity_id` FK → `activities.id`, `split_index`, `distance`, `elapsed_time`, `moving_time`, `average_speed`, `elevation_difference`, `average_heartrate`, `max_heartrate`).

### Recommended Extensions Migration
Run [`supabase/migrations/001_analytics_extensions.sql`](supabase/migrations/001_analytics_extensions.sql) in the **Supabase SQL Editor** to enable:
- `map_summary_polyline` and extra enrichment columns on `activities`
- `personal_best_efforts` table
- `sync_logs` table
- Query indexes & unique index on `activity_splits (activity_id, split_index)`
- Row Level Security (RLS) locked down with zero `anon` policies (all reads/writes happen server-side via `SUPABASE_SERVICE_ROLE_KEY`)

---

## Data Sync Setup

### 1. Historical Backfill (Strava Free Account Archive)
1. On `strava.com`, go to **Settings → My Account → Download or Delete Your Account → Get Started → Request Your Archive**.
2. Open `/import` on your dashboard and drag-and-drop the `.zip` file.
3. The parser merges `activities.csv` metadata with `.fit`/`.fit.gz`/`.gpx`/`.tcx` track files to populate real activity names, elevation gain, heart rate, 1 km splits, and route maps.

### 2. Automated iPhone Sync (No Watch Required)
1. In the **Strava iOS app**: **You → Settings → Manage Apps and Devices → Health → Send to Health**.
2. In Apple **Shortcuts**: create a shortcut that runs **Find Health Samples** (`Workouts`, last 7 days) → **Repeat with Each** → **Get Contents of URL** (`POST https://<your-domain>/api/ingest`) with headers:
   - `Content-Type: application/json`
   - `Authorization: Bearer <INGEST_API_TOKEN>`
3. In **Shortcuts → Automation**: trigger on **App → Strava → Is Closed** with **Run Immediately**.

> **Note on GPS maps & splits:** Apple's built-in Shortcuts `Find Health Samples` exports summary metrics only (distance, duration, timestamps). For automatic GPS routes, elevation, and 1 km splits on every run, point an Apple Health webhook app (such as **HealthPipe** or **Health Data Export**) to the same `/api/ingest` endpoint with your Bearer token — or periodically drop a Strava archive `.zip` onto `/import` to enrich existing runs.

---

## Environment Variables

Configure these in `.env` locally and in **Vercel → Project Settings → Environment Variables** (see [`.env.example`](.env.example)):

| Variable | Description |
|---|---|
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key (server-side only; never expose to the browser) |
| `SUPABASE_OWNER_ID` | UUID identifying the athlete owning synced activities |
| `DASHBOARD_PASSCODE` | Passcode required to unlock the dashboard UI |
| `AUTH_COOKIE_SECRET` | Random 64-hex secret used to sign session cookies |
| `INGEST_API_TOKEN` | Bearer token authenticating `POST /api/ingest` |
| `APP_TIMEZONE` | *(Optional)* IANA timezone for default run names (defaults to `Asia/Jakarta`) |
| `PUBLIC_SUPABASE_URL` | *(Optional)* Legacy public URL var |
| `PUBLIC_SUPABASE_ANON_KEY` | *(Optional)* Legacy anon key var |

For the **Supabase Keep-Alive** GitHub Action (`.github/workflows/keep-alive.yml`), add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_OWNER_ID` as repository Actions secrets.

---

## Security & Free-Tier Notes

- Keep the dashboard repository **private** or double-check that `.env`, `worker/.env`, `worker/auth/`, and `.vercel/` are never committed (already covered by `.gitignore`).
- Always use a strong personal `DASHBOARD_PASSCODE` and random secrets in production.
- All database access is performed server-side using `SUPABASE_SERVICE_ROLE_KEY` behind passcode authentication (or Bearer token auth on `/api/ingest`).
- Built to stay comfortably inside the free tiers of **Vercel Hobby**, **Supabase** (kept awake by the 3-day ping workflow), and **GitHub Actions**.
