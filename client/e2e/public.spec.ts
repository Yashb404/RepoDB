import { expect, test } from '@playwright/test';

// The public pages are plain marketing pages: none of them may start Postgres.
test('how-it-works loads without PGlite wasm or worker requests', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (req) => requests.push(req.url()));
  await page.goto('/how-it-works');
  await expect(page.getByRole('heading', { level: 1, name: 'Your first blueprint in 2 minutes' })).toBeVisible();
  expect(requests.some((u) => u.includes('.wasm') || u.includes('worker'))).toBe(false);
});

for (const { path, heading } of [{ path: '/security', heading: 'Security and privacy' }]) {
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

test('tutorial Try it links resolve to app routes', async ({ page }) => {
  await page.goto('/how-it-works');
  const tryLinks = page.getByRole('link', { name: 'Try it' });
  const count = await tryLinks.count();
  expect(count).toBe(8);

  for (let i = 0; i < count; i += 1) {
    const href = await tryLinks.nth(i).getAttribute('href');
    expect(href).toBeTruthy();
    await page.goto(href!);
    await expect(page.getByRole('heading', { name: 'Nothing on this sheet' })).toHaveCount(0);
    await page.goto('/how-it-works');
  }
});

test('public pages and the start screen have no horizontal overflow at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/', '/how-it-works', '/security', '/new']) {
    await page.goto(path);
    if (path === '/new') {
      await expect(page.getByRole('heading', { name: 'New database' })).toBeVisible();
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} horizontal overflow`).toBeLessThanOrEqual(0);
  }
});

test('the first-visit prompt opens the tutorial once per browser', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('repodb:welcome-seen:v1'));
  await page.goto('/new');
  const prompt = page.getByRole('complementary', { name: 'Welcome to RepoDB' }).filter({ visible: true });
  await expect(prompt).toBeVisible();
  await expect(prompt.getByText('New to RepoDB?', { exact: true })).toBeVisible();
  await prompt.getByRole('link', { name: 'Open the tour' }).click();
  await expect(page).toHaveURL(/\/how-it-works$/);
  await page.goto('/new');
  await expect(page.getByRole('complementary', { name: 'Welcome to RepoDB' }).filter({ visible: true })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('repodb:welcome-seen:v1'))).toBe('1');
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
