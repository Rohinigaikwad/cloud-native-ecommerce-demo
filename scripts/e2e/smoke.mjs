// End-to-end smoke test: drives a real browser (installed Microsoft Edge or Chrome)
// through the whole user journey and saves screenshots.
//
// Usage:  node smoke.mjs [shellUrl] [screenshotDir]
//   e.g.  node smoke.mjs http://localhost:4200 ../../docs/screenshots/compose
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const shellUrl = (process.argv[2] ?? 'http://localhost:4200').replace(/\/$/, '');
const shotDir = process.argv[3] ?? './screenshots';
const channel = process.env.BROWSER_CHANNEL ?? 'msedge';
mkdirSync(shotDir, { recursive: true });

const browser = await chromium.launch({ channel, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

const consoleErrors = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
const requests = [];
page.on('request', (r) => requests.push(r.url()));

const shot = (name) => page.screenshot({ path: `${shotDir}/${name}.png`, fullPage: true });
const step = (msg) => console.log(`✔ ${msg}`);

try {
  // 1. Shell home page + gateway health
  await page.goto(shellUrl);
  await page.getByTestId('gateway-status').filter({ hasText: 'Healthy' }).waitFor({ timeout: 15000 });
  step('Shell loaded and API Gateway reports Healthy');
  await shot('01-home');

  // 2. Products page is served by the remote (Native Federation)
  await page.getByRole('link', { name: 'Products', exact: true }).click();
  await page.locator('article.card').first().waitFor({ timeout: 15000 });
  const cards = await page.locator('article.card').count();
  const remoteEntry = requests.find((u) => u.endsWith('/remoteEntry.json') && !u.startsWith(shellUrl));
  if (!remoteEntry) throw new Error('Products remote was not loaded from a separate origin');
  step(`Products micro-frontend loaded at runtime from ${remoteEntry}`);
  step(`${cards} products listed (data from Product service via gateway)`);
  await shot('02-products');

  // 3. Select a product (remote detail page)
  await page.getByTestId('product-3').getByRole('link', { name: 'Select' }).click();
  await page.getByRole('heading', { name: '4K Monitor' }).waitFor();
  step('Product selected: 4K Monitor');
  const rating = (await page.getByTestId('rating').textContent({ timeout: 15000 }))?.replace(/\s+/g, ' ').trim();
  if (!rating?.includes('out of 5')) throw new Error(`Review summary missing on product page: "${rating}"`);
  step(`Reviews shown (Review service via gateway): ${rating}`);
  await shot('03-product-detail');

  // 4. Hand-off to Shell checkout
  await page.getByRole('link', { name: 'Buy now' }).click();
  await page.locator('#name').waitFor();
  await page.locator('#name').fill('Demo User');
  await page.locator('#qty').fill('2');
  const total = await page.getByTestId('total').textContent();
  step(`Checkout page (Shell) shows total ${total}`);
  await shot('04-checkout');

  // 5. Place order -> Order service (which calls Product service) -> confirmation
  await page.getByRole('button', { name: 'Place order' }).click();
  await page.getByRole('heading', { name: /Order confirmed/ }).waitFor({ timeout: 15000 });
  const orderId = (await page.getByTestId('order-id').textContent())?.trim();
  step(`Order confirmed: ${orderId}`);
  await shot('05-confirmation');

  // 6. Order history
  await page.getByRole('link', { name: 'Orders', exact: true }).click();
  await page.getByRole('cell', { name: orderId }).waitFor();
  step('Order appears in order history');
  await shot('06-orders');

  if (consoleErrors.length) {
    console.log('Browser console errors:', consoleErrors);
    process.exitCode = 1;
  } else {
    step('No browser console errors');
  }
  console.log(`\nE2E PASSED — screenshots in ${shotDir}`);
} catch (err) {
  await shot('99-failure').catch(() => {});
  console.error('E2E FAILED:', err.message);
  if (consoleErrors.length) console.error('Browser console errors:', consoleErrors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
