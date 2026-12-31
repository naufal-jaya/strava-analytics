import fs from 'node:fs';
import path from 'node:path';
import {
  chromium,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from 'playwright';
import { browserConfig, DEFAULT_AUTH_STATE_PATH } from './config.js';

export class MissingSessionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MissingSessionError';
  }
}

export class AuthExpiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

type StorageStateInput = BrowserContextOptions['storageState'];

export function resolveStorageState(): StorageStateInput {
  const b64 = process.env.STRAVA_STORAGE_STATE_B64?.trim();
  if (b64) {
    const decoded = Buffer.from(b64, 'base64').toString('utf8');
    return JSON.parse(decoded) as StorageStateInput;
  }

  const configuredPath = process.env.STRAVA_STORAGE_STATE_PATH?.trim();
  const statePath = configuredPath
    ? path.resolve(process.cwd(), configuredPath)
    : DEFAULT_AUTH_STATE_PATH;

  if (!fs.existsSync(statePath)) {
    throw new MissingSessionError(
      `No Playwright session found at ${statePath}. Run \`npm run auth:login\` inside worker/ or set STRAVA_STORAGE_STATE_B64.`,
    );
  }

  return statePath;
}

export interface BrowserSession {
  browser: Browser;
  context: BrowserContext;
  page: Page;
}

export async function createSession(options?: {
  headless?: boolean;
  requireAuthState?: boolean;
}): Promise<BrowserSession> {
  const headless = options?.headless ?? browserConfig.headless;
  const requireAuthState = options?.requireAuthState ?? true;

  const browser = await chromium.launch({ headless });
  const storageState = requireAuthState ? resolveStorageState() : undefined;

  const context = await browser.newContext({
    viewport: browserConfig.viewport,
    storageState,
  });

  const page = await context.newPage();
  page.setDefaultTimeout(browserConfig.timeout);

  return { browser, context, page };
}

export async function assertAuthenticated(page: Page): Promise<void> {
  const currentUrl = page.url();
  if (
    currentUrl.includes('/login') ||
    currentUrl.includes('/session') ||
    currentUrl.includes('/register')
  ) {
    throw new AuthExpiredError(
      `Strava session expired (redirected to ${currentUrl}). Re-run \`npm run auth:login\` locally to refresh.`,
    );
  }

  // Detect any anti-bot or verification gate and stop cleanly without bypassing.
  const isChallenged = await page
    .evaluate(() => {
      const title = document.title.toLowerCase();
      const bodyText = (document.body?.innerText || '').slice(0, 1500).toLowerCase();
      return (
        title.includes('just a moment') ||
        title.includes('verify you are human') ||
        bodyText.includes('cf-challenge') ||
        Boolean(document.querySelector('#challenge-form, .g-recaptcha, .h-captcha'))
      );
    })
    .catch(() => false);

  if (isChallenged) {
    throw new AuthExpiredError(
      'Strava presented a verification/bot check. Stopping cleanly without bypassing; refresh your session manually via `npm run auth:login`.',
    );
  }
}
