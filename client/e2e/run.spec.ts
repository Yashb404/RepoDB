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

async function pickExample(page: Page, name: RegExp) {
  await page.getByRole('button', { name: 'Examples' }).click();
  await page.getByRole('menuitem', { name }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible(); // engine booted in its worker
});

test('runs a preset in real Postgres inside the tab', async ({ page }) => {
  const errors = trackErrors(page);
  await pickExample(page, /Window-function ranking/);
  await runButton(page).click();

  const table = page.getByRole('table');
  await expect(table).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(8); // header + 7 rows
  await expect(table.getByRole('row').nth(1)).toContainText('Hana');
  await expect(page.getByText(/schema [\d.]+ ms · seed [\d.]+ ms · query [\d.]+ ms/).filter({ visible: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('EXPLAIN ANALYZE preset shows both plans', async ({ page }) => {
  await pickExample(page, /Index vs sequential scan/);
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
  await expect(page.getByRole('region', { name: 'Results' }).getByText(/^Stopped\./)).toBeVisible();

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
  await pickExample(page, /Window-function ranking/);
  await expect(page.getByRole('status')).toContainText('Window-function ranking');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByLabel('Query SQL')).toContainText('select 1 as mine;');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('loading an example over an untouched example needs no Undo', async ({ page }) => {
  await pickExample(page, /Window-function ranking/);
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('start screen shows 4 choices, opens Blank database, and expands preset cards', async ({ page }) => {
  await page.goto('/new');
  await expect(page.getByRole('heading', { name: 'New database' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Blank database/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Start from an example/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Import a \.sql file/ })).toBeVisible();
  await expect(page.getByLabel('Open a share link')).toBeVisible();

  await page.getByRole('button', { name: /Start from an example/ }).click();
  await page.getByRole('button', { name: /JSONB filtering/ }).click();
  await expect(page).toHaveURL(/\/new\?preset=jsonb-filter$/);
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();

  await page.goto('/new');
  await page.getByRole('button', { name: /Blank database/ }).click();
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await expect(page.getByLabel('Query SQL')).toContainText('-- 3. Query your data');
});

test('inline title rename pre-fills Save dialog and status bar warns above 80% of file limit', async ({ page }) => {
  await page.goto('/new');
  await page.getByRole('button', { name: /Blank database/ }).click();
  await expect(page.getByRole('button', { name: /Untitled database/ })).toBeVisible();
  await page.getByRole('button', { name: /Untitled database/ }).click();
  const titleInput = page.getByLabel('Database title');
  await titleInput.fill('Renamed Query');
  await titleInput.press('Enter');

  await page.getByRole('button', { name: 'Save & share' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Title')).toHaveValue('Renamed Query');
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  const bigSql = 'SELECT 1;\n' + 'x'.repeat(13 * 1024);
  await setQuery(page, bigSql);
  const status = page.getByLabel('Workspace status');
  await expect(status).toContainText(/query\.sql .* \/ 16 KB/);
  await expect(status.locator('.text-warn')).toBeVisible();
});

test('Inspector is open at 1440px and collapsed by default at 1024px', async ({ browser }) => {
  const wideCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const wide = await wideCtx.newPage();
  await wide.goto('/new?preset=jsonb-filter');
  await expect(wide.getByText(/Postgres \d+/).first()).toBeVisible();
  await expect(wide.getByRole('tab', { name: 'Run' })).toBeVisible();
  await wideCtx.close();

  const laptopCtx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  const laptop = await laptopCtx.newPage();
  await laptop.goto('/new?preset=jsonb-filter');
  await expect(laptop.getByText(/Postgres \d+/).first()).toBeVisible();
  await expect(laptop.getByRole('button', { name: 'Open inspector' })).toBeVisible();
  await expect(laptop.getByRole('tab', { name: 'Run' })).toBeHidden();
  await laptopCtx.close();
});

test('playground panes resize independently and persist their sizes', async ({ page }) => {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();

  const files = page.getByRole('complementary', { name: 'Files' });
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  const drag = async (label: string, dx: number, dy: number) => {
    const handle = page.getByRole('separator', { name: label });
    const box = await handle.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width / 2 + dx, box!.y + box!.height / 2 + dy, { steps: 4 });
    await page.mouse.up();
  };

  const filesWidth = await files.evaluate((el) => el.getBoundingClientRect().width);
  await drag('Resize files pane', 48, 0);
  await expect.poll(() => files.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(filesWidth + 24);
  await page.getByRole('separator', { name: 'Resize files pane' }).focus();
  const resizedFilesValue = Number(await page.getByRole('separator', { name: 'Resize files pane' }).getAttribute('aria-valuenow'));
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('separator', { name: 'Resize files pane' })).toHaveAttribute(
    'aria-valuenow',
    String(resizedFilesValue - 32),
  );

  const inspectorWidth = await inspector.evaluate((el) => el.getBoundingClientRect().width);
  const inspectorHandle = page.getByRole('separator', { name: 'Resize inspector pane' });
  await drag('Resize inspector pane', -48, 0);
  await expect.poll(() => inspector.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(inspectorWidth + 24);
  const resizedInspectorValue = Number(await inspectorHandle.getAttribute('aria-valuenow'));
  await inspectorHandle.focus();
  await page.keyboard.press('ArrowRight');
  await expect(inspectorHandle).toHaveAttribute('aria-valuenow', String(resizedInspectorValue - 32));

  const results = page.getByRole('region', { name: 'Results' });
  const resultsHeight = await results.evaluate((el) => el.getBoundingClientRect().height);
  await drag('Resize results', 0, -48);
  await expect.poll(() => results.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(resultsHeight + 24);

  const finalFilesWidth = await files.evaluate((el) => el.getBoundingClientRect().width);
  const finalInspectorWidth = await inspector.evaluate((el) => el.getBoundingClientRect().width);
  const finalResultsHeight = await results.evaluate((el) => el.getBoundingClientRect().height);
  await page.reload();
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await expect.poll(() => files.evaluate((el) => el.getBoundingClientRect().width)).toBeCloseTo(finalFilesWidth, 0);
  await expect.poll(() => inspector.evaluate((el) => el.getBoundingClientRect().width)).toBeCloseTo(finalInspectorWidth, 0);
  await expect.poll(() => results.evaluate((el) => el.getBoundingClientRect().height)).toBeCloseTo(finalResultsHeight, 0);
});

test('phone 390px floating Run button switches to Results tab', async ({ browser }) => {
  const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mob = await mobCtx.newPage();
  await mob.goto('/new?preset=jsonb-filter');
  await expect(mob.getByText(/Postgres \d+/).first()).toBeVisible();
  await mob.getByRole('button', { name: /^▶ Run/ }).click();
  await expect(mob.getByRole('table').first()).toBeVisible();
  await mobCtx.close();
});
