import { expect, test } from '@playwright/test';

test('encodes SQL into #fragment, decodes in a fresh context without auto-running or sending SQL to the server', async ({
  page,
  browser,
}) => {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();

  const schemaSql = 'CREATE TABLE secret_local_marker (v text);';
  const seedSql = "INSERT INTO secret_local_marker VALUES ('local-only-proof-xyz');";
  const querySql = 'SELECT v FROM secret_local_marker;';

  await page.getByRole('tab', { name: 'schema.sql' }).click();
  await page.getByLabel('Schema SQL').fill(schemaSql);
  await page.getByRole('tab', { name: 'seed.sql' }).click();
  await page.getByLabel('Seed SQL').fill(seedSql);
  await page.getByRole('tab', { name: 'query.sql' }).click();
  await page.getByLabel('Query SQL').fill(querySql);

  await page.getByRole('button', { name: 'SQL file actions' }).click();
  await page.getByRole('menuitem', { name: 'Copy local-only link' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  const urlText = await dialog.locator('code').filter({ hasText: '/local#v1.' }).textContent();
  expect(urlText).toBeTruthy();
  const url = new URL(urlText!);
  expect(url.pathname).toBe('/local');
  expect(url.hash.startsWith('#v1.')).toBe(true);
  const payload = url.hash.slice(1);

  const freshContext = await browser.newContext();
  await freshContext.addInitScript(() => localStorage.setItem('repodb:welcome-seen:v1', '1'));
  const freshPage = await freshContext.newPage();
  const requests: { url: string; method: string; postData: string | null }[] = [];
  freshPage.on('request', (req) => {
    requests.push({ url: req.url(), method: req.method(), postData: req.postData() });
  });

  try {
    await freshPage.goto(url.toString());
    await expect(
      freshPage.getByText('Opened from a local-only link. Nothing about it is stored on a server. Review the SQL before running it.'),
    ).toBeVisible();
    await expect(freshPage.getByText(/Postgres \d+/).first()).toBeVisible();

    await freshPage.getByRole('tab', { name: 'schema.sql' }).click();
    await expect(freshPage.getByLabel('Schema SQL')).toContainText(schemaSql);
    await freshPage.getByRole('tab', { name: 'seed.sql' }).click();
    await expect(freshPage.getByLabel('Seed SQL')).toContainText(seedSql);
    await freshPage.getByRole('tab', { name: 'query.sql' }).click();
    await expect(freshPage.getByLabel('Query SQL')).toContainText(querySql);

    // Must not auto-run SQL on load.
    await expect(freshPage.getByRole('table')).toHaveCount(0);

    // Network proof: no request carried the SQL, marker, or compressed payload; only /api/auth/me hit /api/.
    for (const req of requests) {
      expect(req.url).not.toContain('secret_local_marker');
      expect(req.url).not.toContain('local-only-proof-xyz');
      expect(req.url).not.toContain(payload);
      if (req.postData) {
        expect(req.postData).not.toContain('secret_local_marker');
        expect(req.postData).not.toContain('local-only-proof-xyz');
        expect(req.postData).not.toContain(payload);
      }
      const reqPath = new URL(req.url).pathname;
      if (reqPath.startsWith('/api/')) {
        expect(reqPath).toBe('/api/auth/me');
      }
    }

    // Running manually still works.
    await freshPage.getByRole('button', { name: /^▶ Run/ }).click();
    await expect(freshPage.getByRole('table')).toContainText('local-only-proof-xyz');
  } finally {
    await freshContext.close();
  }
});

test('shows clear error states for invalid and unsupported-version links', async ({ page }) => {
  await page.goto('/local#v1.!!!not-base64!!!');
  await expect(page.getByText('Invalid local-only link')).toBeVisible();

  await page.goto('/local#v2.abc');
  await expect(page.getByText('Unsupported link version')).toBeVisible();
});
