import { expect, test } from '@playwright/test';

// The public pages are plain marketing pages: none of them may start Postgres.
for (const { path, heading } of [
  { path: '/how-it-works', heading: 'How RepoDB works' },
  { path: '/security', heading: 'Security and privacy' },
]) {
  test(`${path} loads without PGlite wasm or worker requests`, async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (req) => requests.push(req.url()));
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    expect(requests.some((u) => u.includes('.wasm') || u.includes('worker'))).toBe(false);
  });
}

test('the top nav moves between the public pages and marks the current one', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await nav.getByRole('link', { name: 'How it works' }).click();
  await expect(page).toHaveURL(/\/how-it-works$/);
  await expect(nav.getByRole('link', { name: 'How it works' })).toHaveAttribute('aria-current', 'page');

  await nav.getByRole('link', { name: 'Security' }).click();
  await expect(page).toHaveURL(/\/security$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Security and privacy' })).toBeVisible();

  await page.getByRole('link', { name: 'RepoDB', exact: true }).first().click();
  await expect(page).toHaveURL(/\/$/);
});

test('hovering Open the playground preloads the PGlite wasm asset without loading on initial paint', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (req) => requests.push(req.url()));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Real Postgres in your browser/ })).toBeVisible();
  expect(requests.some((u) => u.includes('.wasm'))).toBe(false);

  const wasmPromise = page.waitForRequest((req) => req.url().includes('.wasm'));
  await page.getByRole('link', { name: 'Open the playground' }).hover();
  await wasmPromise;
});

test('defaults to light mode on first visit even when the browser prefers dark', async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: 'dark' });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#f6f6f6');
  await ctx.close();
});
