// Tier 0 e2e: load the unpacked extension in Chromium, open the popup,
// assert the welcome screen renders and the service worker answers ping.
// Run: npm run build && node e2e/tier0.mjs
import { chromium } from 'playwright';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const dist = resolve('dist');
const userDataDir = mkdtempSync(join(tmpdir(), 'masque-e2e-'));

const context = await chromium.launchPersistentContext(userDataDir, {
  headless: false,
  args: [
    '--headless=new',
    '--no-sandbox',
    `--disable-extensions-except=${dist}`,
    `--load-extension=${dist}`,
  ],
});

try {
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const extensionId = new URL(worker.url()).host;
  console.log('service worker:', worker.url());

  const page = await context.newPage();
  await page.setViewportSize({ width: 360, height: 600 });
  await page.goto(`chrome-extension://${extensionId}/src/popup/index.html`);
  await page.getByText('Every dapp meets a stranger.').waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Create a new wallet' }).waitFor();
  await page.screenshot({ path: 'docs/tier0-popup.png' });
  console.log('popup renders p01 welcome: OK');

  const pong = await page.evaluate(() => chrome.runtime.sendMessage({ type: 'masque:ping' }));
  console.log('background ping:', JSON.stringify(pong));
  if (!pong?.ok) throw new Error('ping failed');

  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/src/options/index.html`);
  await options.getByText('Privacy report — who sees what').waitFor({ timeout: 10000 });
  console.log('options page renders d01 shell: OK');
} finally {
  await context.close();
}
