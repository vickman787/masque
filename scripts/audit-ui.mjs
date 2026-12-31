import { chromium } from 'playwright';
import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const dist = join(process.cwd(), 'dist');
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'masque-ui-')), {
  headless: false, args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
let [worker] = ctx.serviceWorkers();
if (!worker) worker = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
const extId = new URL(worker.url()).host;
const page = await ctx.newPage();
await page.setViewportSize({ width: 360, height: 600 });
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0,160)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0,160)); });
await page.goto(`chrome-extension://${extId}/src/popup/index.html`);
await page.getByRole('button', { name: 'Create a new wallet' }).click();
await page.getByText('Password + recovery phrase').click();
await page.getByPlaceholder('Password (8+ characters)').fill('audit-password-1');
await page.getByRole('button', { name: 'Continue' }).click();
await page.waitForTimeout(800);
const btns = await page.getByRole('button').allTextContents();
console.log('backup buttons', btns);
for (const name of ['I wrote it down', 'Continue', 'Done']) {
  const b = page.getByRole('button', { name, exact: false }).first();
  if (await b.count()) { await b.click().catch(()=>{}); await page.waitForTimeout(600); break; }
}
for (const tab of ['Strangers', 'Firewall', 'Privacy', 'Home']) {
  await page.getByText(tab, { exact: true }).last().click().catch(e => console.log(tab, 'click fail'));
  await page.waitForTimeout(700);
  console.log(tab, (await page.locator('body').innerText()).slice(0, 120).replace(/\n/g, ' | '));
}
for (const name of ['Receive', 'Send', 'Confidential vault']) {
  const b = page.getByRole('button', { name, exact: false }).first();
  if (await b.count()) {
    await b.click().catch(()=>{}); await page.waitForTimeout(900);
    console.log(name, (await page.locator('body').innerText()).slice(0, 200).replace(/\n/g, ' | '));
    await page.getByText('Home', { exact: true }).last().click().catch(()=>{});
    await page.waitForTimeout(500);
  } else console.log(name, 'NOT FOUND');
}
// Receive stealth meta click
const recv = page.getByRole('button', { name: 'Receive' }).first();
if (await recv.count()) {
  await recv.click(); await page.waitForTimeout(600);
  await page.getByRole('button', { name: /stealth meta/ }).click();
  await page.waitForTimeout(1200);
  console.log('meta after click', (await page.locator('body').innerText()).match(/st:bnb:[0-9a-fx]+/)?.[0]?.slice(0, 40) ?? 'NOT SHOWN');
}
console.log('errors', [...new Set(errors)].slice(0, 10));
await ctx.close();
