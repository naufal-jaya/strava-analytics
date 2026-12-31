import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { createSession } from './collectors/session.js';
import { DEFAULT_AUTH_STATE_PATH } from './collectors/config.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

async function main() {
  console.log('Opening Chromium for manual Strava login...');
  console.log('Please sign into your Strava account in the browser window.');
  console.log('Once you reach your dashboard, your session will be saved automatically.\n');

  const { browser, context, page } = await createSession({
    headless: false,
    requireAuthState: false,
  });

  try {
    await page.goto('https://www.strava.com/login', { waitUntil: 'domcontentloaded' });

    await page.waitForURL(
      (url) =>
        url.hostname.includes('strava.com') &&
        (url.pathname.startsWith('/dashboard') ||
          url.pathname.startsWith('/athlete/training')),
      { timeout: 5 * 60 * 1000 },
    );

    fs.mkdirSync(path.dirname(DEFAULT_AUTH_STATE_PATH), { recursive: true });
    await context.storageState({ path: DEFAULT_AUTH_STATE_PATH });

    console.log(`\nSaved Playwright auth state to: ${DEFAULT_AUTH_STATE_PATH}`);
    console.log('To configure GitHub Actions, store the base64 output as STRAVA_STORAGE_STATE_B64:');
    console.log(`  base64 -w 0 ${DEFAULT_AUTH_STATE_PATH}`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('Login helper failed:', err);
  process.exit(1);
});
