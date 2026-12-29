// Tier 1 e2e: create wallet, enable Masque on the test dapp, connect as a
// stranger, unlimited Claim blocked by firewall, exact Safe swap reviewed.
// Run: npm run build && node e2e/tier1.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

const dist = resolve('dist');
// VM egress proxy is IPv6-only; Chromium needs the bracketed literal.
let proxyArg = [];
if (process.env.https_proxy) {
  const u = new URL(process.env.https_proxy);
  try {
    const { lookup } = await import('node:dns/promises');
    const { address, family } = await lookup(u.hostname);
    proxyArg = [`--proxy-server=${u.protocol}//${family === 6 ? `[${address}]` : address}:${u.port}`];
  } catch { proxyArg = [`--proxy-server=${process.env.https_proxy}`]; }
}
const testdappDir = resolve('testdapp');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const path = req.url === '/' ? '/index.html' : req.url;
  try {
    const body = await readFile(join(testdappDir, path));
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'text/plain' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});
await new Promise((r) => server.listen(8792, '127.0.0.1', r));

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'masque-e2e1-')), {
  headless: false,
  args: ['--headless=new', '--no-sandbox', ...proxyArg, `--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});

try {
  // VM egress proxy needs auth Chromium cannot take from a flag, so RPC is
  // mocked here. The live endpoint itself is verified separately with cast.
  await context.route('https://bsc-testnet-dataseed.bnbchain.org/**', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}');
    const result = body.method === 'eth_chainId' ? '0x61' : '0x0';
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ jsonrpc: '2.0', id: 1, result }) });
  });
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = new URL(worker.url()).host;

  // Create wallet through the real UI.
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 360, height: 600 });
  await popup.goto(`chrome-extension://${extId}/src/popup/index.html`);
  await popup.getByRole('button', { name: 'Create a new wallet' }).click();
  await popup.getByText('Password + recovery phrase').click();
  await popup.getByPlaceholder('Password (8+ characters)').fill('tier1-test-password');
  await popup.getByRole('button', { name: 'Continue' }).click();
  await popup.getByText('Write these 12 words on paper').waitFor();
  await popup.screenshot({ path: 'docs/tier1-backup.png' });
  await popup.getByRole('button', { name: 'I wrote it down' }).click();
  // VM cannot complete the Nym gateway handshake (egress proxy), so the
  // Tier 1 flow runs with mixnet explicitly off; Tier 3 e2e covers fail-closed.
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'masque:setMixnet', enabled: false }));
  await popup.getByText('Total across main + strangers').waitFor();
    // Tier 3 final CSP blocks direct RPC even with mixnet off, so balances
  // honestly show — in the VM. Live endpoint verified via cast; real
  // balances load through the tunnel in a normal Chrome.
  await popup.locator('.big', { hasText: '—' }).waitFor({ timeout: 15000 });
  console.log('balances fail closed under Leak Guard CSP: OK');
  await popup.screenshot({ path: 'docs/tier1-home.png' });
  console.log('wallet created, home renders: OK');

  // Test dapp: hidden until enabled.
  const dapp = await context.newPage();
  await dapp.goto('http://localhost:8792/');
  const before = await dapp.evaluate(() => typeof window.ethereum);
  console.log('window.ethereum before enable:', before);
  if (before !== 'undefined') throw new Error('provider leaked before enable');

  // No "tabs" permission by design (activeTab only), so tab URLs are hidden.
  // In real use the toolbar click grants the active tab; here we try each id.
  const tabIds = await worker.evaluate(async () => (await chrome.tabs.query({})).map((t) => t.id));
  for (const id of tabIds) {
    await popup.evaluate((tabId) => chrome.runtime.sendMessage({ type: 'masque:enableTab', tabId }), id);
    if (await dapp.evaluate(() => window.ethereum?.isMasque === true)) break;
  }
  const after = await dapp.evaluate(() => window.ethereum?.isMasque === true);
  console.log('provider injected after enable:', after);
  if (!after) throw new Error('provider not injected');

  // Connect: prompt window opens, approve, stranger address returned.
  const connectPrompt = context.waitForEvent('page', { timeout: 15000 });
  const accountsPromise = dapp.evaluate(() => window.ethereum.request({ method: 'eth_requestAccounts' }));
  const prompt1 = await connectPrompt;
  await prompt1.getByText('This dapp will meet a stranger').waitFor();
  await prompt1.screenshot({ path: 'docs/tier1-connect.png' });
  await prompt1.getByRole('button', { name: 'Connect as stranger' }).click();
  const accounts = await accountsPromise;
  console.log('connected accounts:', accounts);
  if (!Array.isArray(accounts) || accounts.length !== 1) throw new Error('expected exactly one stranger');

  const main = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'masque:state' }).then((s) => s.mainAddress));
  if (accounts[0].toLowerCase() === String(main).toLowerCase()) throw new Error('MAIN WALLET LEAKED TO DAPP');
  console.log('main wallet not exposed: OK');

  // FIX 2: a cross-origin iframe must learn nothing from the bridge.
  const iframeResult = await dapp.evaluate(async () => {
    const frame = document.createElement('iframe');
    frame.src = 'http://127.0.0.1:8792/';
    document.body.appendChild(frame);
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve('nothing'), 2500);
      window.addEventListener('message', (ev) => {
        if (ev.data?.__masque === 'response') { clearTimeout(timer); resolve(ev.data); }
      });
      frame.onload = () => frame.contentWindow.postMessage(
        { __masque: 'request', id: 999, method: 'eth_accounts', params: [] }, '*');
    });
  });
  console.log('cross-origin iframe result:', iframeResult);
  if (iframeResult !== 'nothing') throw new Error('IFRAME LEARNED STRANGER VIA BRIDGE');

  // Claim reward = unlimited approval: firewall must block.
  await dapp.evaluate(() => {
    window.__claim = window.ethereum
      .request({
        method: 'eth_sendTransaction',
        params: [{ from: undefined, to: '0x2222222222222222222222222222222222222222', data: '0x095ea7b3' + '0000000000000000000000003333333333333333333333333333333333333333' + 'f'.repeat(64) }],
      })
      .then(() => 'sent')
      .catch((e) => `rejected: ${e.message}`);
  });
  const prompt2 = await context.waitForEvent('page', { timeout: 15000 });
  await prompt2.getByText('Unlimited approval blocked').waitFor();
  await prompt2.screenshot({ path: 'docs/tier1-blocked.png' });
  await prompt2.getByRole('button', { name: 'Reject' }).click();
  console.log('claim result:', await dapp.evaluate(() => window.__claim));

  // Safe swap = exact approval: review screen, reject to avoid spending.
  await dapp.evaluate(() => {
    const amount = (10n * 10n ** 18n).toString(16).padStart(64, '0');
    window.__safe = window.ethereum
      .request({
        method: 'eth_sendTransaction',
        params: [{ to: '0x2222222222222222222222222222222222222222', data: '0x095ea7b3' + '0000000000000000000000003333333333333333333333333333333333333333' + amount }],
      })
      .then(() => 'sent')
      .catch((e) => `rejected: ${e.message}`);
  });
  const prompt3 = await context.waitForEvent('page', { timeout: 15000 });
  await prompt3.getByText(/exactly the amount shown/i).waitFor();
  await prompt3.screenshot({ path: 'docs/tier1-review.png' });
  await prompt3.getByRole('button', { name: 'Reject' }).click();
  console.log('safe result:', await dapp.evaluate(() => window.__safe));

  const blocked = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'masque:state' }).then((s) => s.blockedCount));
  console.log('blocked count:', blocked);
  if (blocked !== 1) throw new Error('blocked count should be 1');
  console.log('TIER1 E2E PASS');
} finally {
  await context.close();
  server.close();
}
