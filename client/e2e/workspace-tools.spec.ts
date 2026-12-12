import { expect, test } from '@playwright/test';

test('exports results as Markdown to the clipboard', async ({ browser }) => {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();

  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await page.getByRole('button', { name: /^▶ Run/ }).click();
  await expect(page.getByRole('table').first()).toBeVisible();

  await page.getByRole('button', { name: 'Export statement 1' }).click();
  await page.getByRole('menuitem', { name: 'Copy as Markdown' }).click();

  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toContain('| name | color |');
  expect(clipboard).toContain('| --- | --- |');
  await context.close();
});

test('schema browser populates Tables after running a preset', async ({ page }) => {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();

  const tables = page.getByRole('region', { name: 'Tables' });
  await expect(tables).toHaveCount(0);

  await page.getByRole('button', { name: /^▶ Run/ }).click();
  await expect(tables.getByRole('button', { name: /products/ })).toBeVisible();
  await expect(tables.getByText('attrs', { exact: true })).toBeVisible();
  await expect(tables.getByText('jsonb')).toBeVisible();
  await expect(tables.getByText(/products_attrs_gin/)).toBeVisible();
});

test('formats active SQL file cleanly', async ({ page }) => {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await page.getByLabel('Query SQL').fill('select   1   as  formatted_ok ;');
  await page.getByRole('button', { name: 'Format' }).click();
  await expect(page.getByLabel('Query SQL')).toContainText('SELECT');
  await expect(page.getByLabel('Query SQL')).toContainText('AS formatted_ok');
});

test('imports a multi-section .sql file into all three tabs', async ({ page }) => {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();

  const content = [
    '-- RepoDB blueprint: Imported Fixture',
    '-- @repodb schema',
    'CREATE TABLE items (id int PRIMARY KEY);',
    '-- @repodb seed',
    'INSERT INTO items VALUES (42);',
    '-- @repodb query',
    'SELECT id AS imported_id FROM items;',
  ].join('\n');

  await page.getByLabel('Import .sql file').setInputFiles({
    name: 'fixture.sql',
    mimeType: 'text/sql',
    buffer: Buffer.from(content, 'utf8'),
  });

  await expect(page.getByLabel('Query SQL')).toContainText('imported_id');
  await page.getByRole('tab', { name: /schema\.sql/ }).click();
  await expect(page.getByLabel('Schema SQL')).toContainText('CREATE TABLE items');
  await page.getByRole('tab', { name: /seed\.sql/ }).click();
  await expect(page.getByLabel('Seed SQL')).toContainText('INSERT INTO items VALUES (42);');
});

test('settings shows Open in RepoDB badge snippet with slug and revision toggle', async ({ page }) => {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Save & share' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('Badge Demo');
  await dialog.getByRole('button', { name: 'Save & get link' }).click();
  await expect(page).toHaveURL(/\/b\/([A-Za-z0-9_-]{21})$/);
  const slug = page.url().split('/b/')[1]!;
  await page.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByText(`[![Open in RepoDB](`, { exact: false })).toBeVisible();
  await expect(page.getByText(`/b/${slug})`)).toBeVisible();
  await page.getByLabel(/Link to this revision/).check();
  await expect(page.getByText(`/b/${slug}?rev=1)`)).toBeVisible();
});

test('run history records runs and restores previous SQL into the editors', async ({ page }) => {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();

  await page.getByRole('button', { name: /^▶ Run/ }).click();
  await expect(page.getByRole('table').first()).toBeVisible();

  await page.getByLabel('Query SQL').fill('SELECT 777 AS second_run;');
  await page.getByRole('button', { name: /^▶ Run/ }).click();
  await expect(page.getByRole('table').first()).toContainText('777');

  await page.getByRole('button', { name: 'Run history' }).click();
  const items = page.getByRole('menuitem');
  await expect(items).toHaveCount(2);
  await items.nth(1).click();

  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByLabel('Query SQL')).toContainText("attrs->>'color'");
});

test('copying a share link shows a toast notification that auto-dismisses', async ({ browser }) => {
  const context = await browser.newContext({ permissions: ['clipboard-write'] });
  const page = await context.newPage();

  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Save & share' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('Toast Demo');
  await dialog.getByRole('button', { name: 'Save & get link' }).click();
  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{21}$/);
  await page.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Copy', exact: true }).first().click();

  const status = page.getByRole('status').filter({ hasText: 'Link copied' });
  await expect(status).toBeVisible();
  await expect(status).toBeHidden({ timeout: 8000 });
  await context.close();
});

test('pressing ? outside editors opens the keyboard shortcuts dialog', async ({ page }) => {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await page.getByLabel('Workspace status').click();
  await page.keyboard.press('?');
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Run SQL');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
