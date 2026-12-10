import { expect, test, type Page } from '@playwright/test';

// Collects uncaught errors and console errors so every test can assert there were none.
function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

async function setQuery(page: Page, sql: string) {
  await page.getByLabel('Query SQL').fill(sql);
}

const runButton = (page: Page) => page.getByRole('button', { name: /^▶ Run/ });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/● Postgres \d+/)).toBeVisible(); // engine booted in its worker
});

test('runs a preset in real Postgres inside the tab', async ({ page }) => {
  const errors = trackErrors(page);
  await page.getByRole('button', { name: /Window-function ranking/ }).click();
  await runButton(page).click();

  const table = page.getByRole('table');
  await expect(table).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(8); // header + 7 rows
  await expect(table.getByRole('row').nth(1)).toContainText('Hana');
  await expect(page.getByText(/schema [\d.]+ ms · seed [\d.]+ ms · query [\d.]+ ms/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('EXPLAIN ANALYZE preset shows both plans', async ({ page }) => {
  await page.getByRole('button', { name: /Index vs sequential scan/ }).click();
  await runButton(page).click();
  await expect(page.getByText(/Seq Scan on events/)).toBeVisible();
  await expect(page.getByText(/events_user_id_idx/).first()).toBeVisible();
});

test('a SQL error names the pane, line and SQLSTATE', async ({ page }) => {
  await setQuery(page, 'select 1;\nselect nope from products;');
  await runButton(page).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Query, line 2 failed · SQLSTATE 42703');
  await expect(alert).toContainText('column "nope" does not exist');
});

test('Stop kills a runaway query and the next run starts clean', async ({ page }) => {
  await setQuery(page, 'with recursive r(n) as (select 1 union all select n + 1 from r) select count(*) from r;');
  await runButton(page).click();
  await page.getByRole('button', { name: /Stop/ }).click();
  await expect(page.getByText(/^Stopped\./)).toBeVisible();

  await setQuery(page, "select 'fresh' as state;");
  await runButton(page).click();
  await expect(page.getByRole('table')).toContainText('fresh');
});

test('Ctrl/Cmd+Enter runs from inside an editor', async ({ page }) => {
  await setQuery(page, 'select 41 + 1 as answer;');
  await page.getByLabel('Query SQL').press('ControlOrMeta+Enter');
  await expect(page.getByRole('table')).toContainText('42');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('long SQL lines do not push panes over the Run button', async ({ page }) => {
    // The JSONB seed has lines wider than the screen; panes must scroll, not grow.
    await runButton(page).click();
    await expect(page.getByRole('table').first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
