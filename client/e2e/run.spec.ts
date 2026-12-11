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
  await page.goto('/new');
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
  await expect(page.getByText(/schema [\d.]+ ms · seed [\d.]+ ms · query [\d.]+ ms/).filter({ visible: true })).toBeVisible();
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

  test('Run is on screen without scrolling', async ({ page }) => {
    await expect(runButton(page)).toBeInViewport();
  });

  test('long SQL lines do not push panes over the Run button', async ({ page }) => {
    // The JSONB seed has lines wider than the screen; panes must scroll, not grow.
    await runButton(page).click();
    await expect(page.getByRole('table').first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test('status stays "Postgres 19" at the moment a result appears, not "starting"', async ({ page }) => {
  await runButton(page).click();
  await expect(page.getByRole('table').first()).toBeVisible();
  // Read once, without retrying: a retrying assertion would wait out the flicker and hide it.
  const header = await page.getByLabel('Where your SQL runs').innerText();
  expect(header).toContain('Postgres 19');
  expect(header).not.toContain('starting');
});

test('results are not mid-animation when they appear', async ({ page }) => {
  await runButton(page).click();
  await expect(page.getByRole('table').first()).toBeVisible();
  const running = await page.evaluate(
    () => document.querySelector('table')?.closest('section')?.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
  );
  expect(running).toBe(0);
});

test('loading an example over edited SQL offers Undo and restores it', async ({ page }) => {
  await setQuery(page, 'select 1 as mine;');
  await page.getByRole('button', { name: /Window-function ranking/ }).click();
  await expect(page.getByRole('status')).toContainText('Window-function ranking');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByLabel('Query SQL')).toContainText('select 1 as mine;');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('loading an example over an untouched example needs no Undo', async ({ page }) => {
  await page.getByRole('button', { name: /Window-function ranking/ }).click();
  await expect(page.getByRole('status')).toHaveCount(0);
});
