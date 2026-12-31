import path from 'node:path';

export const browserConfig = {
  headless: true,
  viewport: {
    width: 1366,
    height: 768,
  },
  timeout: 30000,
};

export const DEFAULT_AUTH_STATE_PATH = path.resolve(
  process.cwd(),
  'auth/strava-state.json',
);

export const DEFAULT_MAX_DETAILS = 25;
export const DEFAULT_MAX_PAGES = 20;
export const DETAIL_DELAY_MS = 1500;
