// Tier 3 e2e: mixnet on by default, tunnel cannot complete in the VM
// (egress proxy kills the gateway websocket), so Leak Guard must fail
// closed: balances blocked, route log shows blocked, zero direct.
// Run: npm run build && node e2e/tier3.mjs
import { chromium } from 'playwright';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const dist = resolve('dist');
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'masque-e2e3-')), {
  headless: false,
  args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
try {
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = new URL(worker.url()).host;
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 360, height: 600 });
  await popup.goto(`chrome-extension://${extId}/src/popup/index.html`);
  await popup.getByRole('button', { name: 'Create a new wallet' }).click();
  await popup.getByText('Password + recovery phrase').click();
  await popup.getByPlaceholder('Password (8+ characters)').fill('tier3-test-password');
  await popup.getByRole('button', { name: 'Continue' }).click();
  await popup.getByRole('button', { name: 'I wrote it down' }).click();
  await popup.getByText('Total across main + strangers').waitFor();

  const state = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'masque:state' }));
  console.log('mixnetEnabled:', state.mixnetEnabled, 'tunnelState:', state.tunnelState);
  if (!state.mixnetEnabled) throw new Error('mixnet must default on');

  const balances = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'masque:balances' }));
  console.log('balances response:', balances);
  if (!String(balances.error ?? '').includes('Leak Guard')) {
    throw new Error('expected fail-closed Leak Guard block while tunnel is down');
  }

  const status = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'masque:mixStatus' }));
  console.log('routeSummary:', status.routeSummary);
  if (status.routeSummary.direct !== 0) throw new Error('direct requests leaked');
  if (status.routeSummary.blocked < 1) throw new Error('expected blocked entries');

  await popup.getByRole('button', { name: /Privacy/ }).click();
  await popup.getByText('Requests via mixnet').waitFor();
  await popup.screenshot({ path: 'docs/tier3-privacy.png' });
  console.log('TIER3 E2E PASS (fail-closed; live tunnel round-trip needs real Chrome)');
} finally {
  await context.close();
}
