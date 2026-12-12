import { expect, test, type Page } from '@playwright/test';

// Save → open → revise → fork → delete, through the real UI, API and MongoDB.

const runButton = (page: Page) => page.getByRole('button', { name: /^▶ Run/ });

async function bootHome(page: Page) {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
}

/** Saves the current workspace from "/" and returns the blueprint URL. */
async function saveFromHome(page: Page, title = 'Ranking demo'): Promise<string> {
  await page.getByRole('button', { name: 'Save & share' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill(title);
  await dialog.getByText('24 hours').click();
  await dialog.getByRole('button', { name: 'Save & get link' }).click();
  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{21}$/);
  return page.url();
}

test('save shows the link and owner token once, and the link reopens the SQL', async ({ page, browser }) => {
  await bootHome(page);
  await page.getByRole('button', { name: 'Examples' }).click();
  await page.getByRole('menuitem', { name: /Window-function ranking/ }).click();
  const url = await saveFromHome(page);

  const share = page.getByRole('region', { name: 'Share' });
  await expect(share).toContainText(url);
  await expect(share.locator('code').nth(1)).toHaveText(/^[A-Za-z0-9_-]{43}$/); // the owner token
  await expect(page.getByRole('region', { name: 'Blueprint' })).toContainText('Ranking demo');
  await expect(page.getByText('Revision 1 of 1')).toBeVisible();

  // A stranger opens the link: same SQL, runs it, but cannot change it.
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(url);
  await expect(stranger.getByLabel('Query SQL')).toContainText('dense_rank()');
  await expect(stranger.getByRole('region', { name: 'Share' })).toHaveCount(0); // token never shown again
  await expect(stranger.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await expect(stranger.getByRole('button', { name: 'Save revision' })).toHaveCount(0);
  await expect(stranger.getByText(/Read-only for you/)).toBeVisible();
  await expect(stranger.getByText(/Postgres \d+/).first()).toBeVisible();
  await runButton(stranger).click();
  await expect(stranger.getByRole('table')).toContainText('Hana');
});

test('the owner saves a revision; ?rev=1 still shows the original', async ({ page }) => {
  await bootHome(page);
  const url = await saveFromHome(page, 'Revisions');
  await page.getByRole('button', { name: 'Done' }).click();

  await page.getByLabel('Query SQL').fill('select 2 as second_revision;');
  await page.getByLabel('Revision message').fill('simpler query');
  await page.getByRole('button', { name: 'Save revision' }).click();

  await expect(page).toHaveURL(/\?rev=2$/);
  await expect(page.getByText('Revision 2 of 2')).toBeVisible();
  await expect(page.getByText('“simpler query”')).toBeVisible();

  await page.goto(`${url}?rev=1`);
  await expect(page.getByText('Revision 1 of 2')).toBeVisible();
  await expect(page.getByLabel('Query SQL')).not.toContainText('second_revision');
  await page.getByRole('link', { name: 'newer ›' }).click();
  await expect(page.getByLabel('Query SQL')).toContainText('second_revision');
});

test('anyone can fork; edits made before forking become revision 2 of the fork', async ({ page, browser }) => {
  await bootHome(page);
  const url = await saveFromHome(page, 'Original');

  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(url);
  await expect(stranger.getByText('Revision 1 of 1')).toBeVisible();
  await stranger.getByLabel('Query SQL').fill('select 99 as my_change;');
  await stranger.getByRole('button', { name: 'Fork with my edits' }).click();

  await expect(stranger).not.toHaveURL(url); // wait for the navigation to the fork
  await expect(stranger).toHaveURL(/\/b\/[A-Za-z0-9_-]{21}$/);
  await expect(stranger.getByRole('region', { name: 'Share' })).toContainText('Forked');
  await expect(stranger.getByText('Revision 2 of 2')).toBeVisible();
  await expect(stranger.getByText(/forked from/)).toBeVisible();
  await expect(stranger.getByRole('link', { name: 'Settings' })).toBeVisible(); // the forker owns the fork
  await expect(stranger.getByLabel('Query SQL')).toContainText('my_change');

  // The original is untouched and now counts one fork.
  await page.reload();
  await expect(page.getByText('1 fork', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Query SQL')).not.toContainText('my_change');
});

test('the owner deletes; the link then shows not found for everyone', async ({ page }) => {
  await bootHome(page);
  const url = await saveFromHome(page, 'Short-lived');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Delete blueprint' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('Short-lived');
  await dialog.getByRole('button', { name: 'Delete blueprint' }).click();

  await expect(page).toHaveURL(/\/new$/);
  await expect(page.getByRole('status')).toContainText('Deleted Short-lived');
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Nothing on this sheet' })).toBeVisible();
});

test('the scanner blocks a secret before it is uploaded', async ({ page }) => {
  await bootHome(page);
  await page.getByRole('tab', { name: 'seed.sql' }).click();
  await page.getByLabel('Seed SQL').fill("insert into keys values ('AKIAABCDEFGHIJKLMNOP');");
  let posted = false;
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes('/api/blueprints')) posted = true;
  });
  await page.getByRole('button', { name: 'Save & share' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('Seed, line 1 · aws-access-key-id');
  await expect(dialog.getByRole('alert')).not.toContainText('AKIA');
  await expect(dialog.getByRole('button', { name: 'Save & get link' })).toBeDisabled();
  expect(posted).toBe(false);
});

test('unknown slugs and unknown paths show the same not-found page', async ({ page }) => {
  await page.goto('/b/aaaaaaaaaaaaaaaaaaaaa');
  await expect(page.getByRole('heading', { name: 'Nothing on this sheet' })).toBeVisible();
  await page.goto('/no/such/page');
  await expect(page.getByRole('heading', { name: 'Nothing on this sheet' })).toBeVisible();
});

test('Fork button is visible without scrolling at 1024 and 390 and joined count updates after forking', async ({ page, browser }) => {
  await bootHome(page);
  const url = await saveFromHome(page, 'Fork Visible Demo');
  await page.getByRole('button', { name: 'Done' }).click();

  for (const viewport of [
    { width: 1024, height: 768 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(page.getByRole('button', { name: /^Fork/ })).toBeInViewport();
  }

  const strangerCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const stranger = await strangerCtx.newPage();
  await stranger.goto(url);
  await expect(stranger.getByRole('button', { name: /^Fork/ })).toBeInViewport();
  await stranger.getByRole('button', { name: /^Fork/ }).click();
  await expect(stranger).not.toHaveURL(url);
  await strangerCtx.close();

  await page.reload();
  await expect(page.getByLabel('1 forks')).toBeVisible();
});
