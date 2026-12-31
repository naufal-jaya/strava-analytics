import { createSession } from './session.js';

export async function launchBrowser() {
  const { browser, page } = await createSession({
    headless: true,
    requireAuthState: false,
  });

  try {
    await page.goto('https://example.com');
    console.log('Browser title:', await page.title());
  } finally {
    await browser.close();
  }
}
