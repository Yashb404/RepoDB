import { expect, test, type Page } from '@playwright/test';

async function saveOnNew(page: Page, title: string, expiry = '7 days') {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Save & share' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill(title);
  await dialog.getByText(expiry).click();
  await dialog.getByRole('button', { name: 'Save & get link' }).click();
  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{21}$/);
  return page.url();
}

test('landing loads without PGlite wasm or worker requests and navigates to /new', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (req) => requests.push(req.url()));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Real Postgres in your browser/ })).toBeVisible();
  await expect(page.locator('main').getByText('Postgres compiled to WebAssembly, running in your tab', { exact: true })).toHaveCount(0);
  expect(requests.some((u) => u.includes('.wasm') || u.includes('worker'))).toBe(false);

  await page.getByRole('link', { name: 'Open the playground' }).click();
  await expect(page).toHaveURL(/\/new$/);
  await expect(page.getByRole('heading', { name: 'New database' })).toBeVisible();
  await page.getByRole('button', { name: /Blank database/ }).click();
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
});

test('sign-in, claim anonymous blueprint, session-only ownership, attribution, key regen, history, delete, and bob fork', async ({
  page,
  browser,
}) => {
  // 1. Save anonymously on /new
  const url = await saveOnNew(page, 'Alice DB');
  const share = page.getByRole('region', { name: 'Share' });
  const oldKey = await share.locator('code').nth(1).textContent();
  expect(oldKey).toMatch(/^[A-Za-z0-9_-]{43}$/);

  // 2. Click "Sign in with GitHub so you never need the key" -> Continue as alice
  await share.getByRole('link', { name: /Sign in with GitHub so you never need the key/ }).click();
  await page.getByRole('link', { name: 'Continue as alice' }).click();
  await expect(page).toHaveURL(url);
  await expect(page.getByRole('button', { name: /@alice/ })).toBeVisible();

  // Link notice appears -> go to /me -> Link all
  await expect(page.getByRole('status')).toContainText("1 blueprint in this browser isn't linked to your account");
  await page.getByRole('link', { name: 'Review in Dashboard' }).click();
  await expect(page).toHaveURL(/\/me$/);
  await page.getByRole('button', { name: 'Link all to my account' }).click();
  await expect(page.getByText('Linked 1, skipped 0')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your blueprints' }).getByRole('link', { name: 'Alice DB', exact: true })).toBeVisible();

  // Its key is still in localStorage, but the account owns it now: no banner once the account list has loaded.
  const accountList = page.waitForResponse('**/api/me/blueprints');
  await page.goto(url);
  await accountList;
  await expect(page.getByText('linked to your account')).toHaveCount(0);

  // 3. Clear localStorage -> session-only ownership
  await page.evaluate(() => window.localStorage.clear());
  await page.goto(url);
  await page.getByRole('link', { name: 'Settings' }).click();

  // Toggle attribution
  await page.getByLabel('Show my GitHub name on this blueprint').check();
  await expect(page.getByText('@alice').first()).toBeVisible();

  // Regenerate key
  await page.getByRole('button', { name: 'Regenerate owner key' }).click();
  const keyDialog = page.getByRole('dialog');
  const newKey = await keyDialog.locator('code').textContent();
  expect(newKey).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(newKey).not.toBe(oldKey);
  await keyDialog.getByRole('button', { name: 'Done' }).click();

  // Old key gets 403
  const slug = new URL(url).pathname.split('/')[2]!;
  const oldKeyRes = await page.request.post(`/api/blueprints/${slug}/revisions`, {
    headers: { Authorization: `Bearer ${oldKey}` },
    data: { schemaSql: '', seedSql: '', querySql: 'select 1;', message: 'nope' },
  });
  expect(oldKeyRes.status()).toBe(403);

  // 4. Bob in a second context: no Settings tab, forks with 90-day expiry
  const bobCtx = await browser.newContext();
  const bob = await bobCtx.newPage();
  await bob.goto('/');
  await bob.getByRole('link', { name: 'Sign in with GitHub' }).first().click();
  await bob.getByRole('link', { name: 'Continue as bob' }).click();
  await bob.goto(url);
  await expect(bob.getByRole('link', { name: 'Settings' })).toHaveCount(0);
  await expect(bob.getByRole('button', { name: 'Save revision' })).toHaveCount(0);
  await bob.getByRole('button', { name: 'Choose fork expiry' }).click();
  await bob.getByRole('menuitem', { name: '90 days' }).click();
  await bob.getByRole('button', { name: /^Fork/ }).click();
  await expect(bob).toHaveURL(/\/b\/[A-Za-z0-9_-]{21}$/);
  await bob.getByRole('button', { name: 'Done' }).click();
  await expect(bob.getByText(/forked from/)).toBeVisible();

  await bob.goto('/me');
  await expect(bob.getByRole('region', { name: 'Your blueprints' }).getByRole('link', { name: 'Alice DB', exact: true })).toBeVisible();
  await bobCtx.close();

  // Back to Alice: save revision 2 and check History tab
  await page.getByRole('link', { name: 'SQL' }).click();
  await page.getByLabel('Query SQL').fill('select 2 as rev2;');
  await page.getByLabel('Revision message').fill('second rev');
  await page.getByRole('button', { name: 'Save revision' }).click();
  await expect(page).toHaveURL(/\?rev=2$/);

  await page.getByRole('link', { name: /History/ }).click();
  await expect(page.getByText('second rev')).toBeVisible();

  // Delete via type-to-confirm dialog
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Delete blueprint' }).click();
  const delDialog = page.getByRole('dialog');
  await delDialog.getByRole('textbox').fill('Alice DB');
  await delDialog.getByRole('button', { name: 'Delete blueprint' }).click();
  await expect(page).toHaveURL(/\/new$/);

  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Nothing on this sheet' })).toBeVisible();
});

test('sign out, cancel sign-in, and delete account keeps blueprints editable by key', async ({ page, browser }) => {
  // Sign in as alice and save a blueprint
  await page.goto('/');
  await page.getByRole('link', { name: 'Sign in with GitHub' }).first().click();
  await page.getByRole('link', { name: 'Continue as alice' }).click();
  const url = await saveOnNew(page, 'Keep With Key');
  await page.locator('summary', { hasText: 'Owner key (optional)' }).click();
  await page.getByRole('button', { name: 'Reveal' }).click();
  const key = await page.getByRole('region', { name: 'Share' }).locator('code').nth(1).textContent();
  await page.getByRole('button', { name: 'Done' }).click();

  // Sign out -> /me falls back to browser workspace
  await page.getByRole('button', { name: /@alice/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in with GitHub' }).first()).toBeVisible();
  await page.goto('/me');
  await expect(page.getByRole('heading', { name: 'Your workspace' })).toBeVisible();

  // Cancel on fake GitHub shows banner and strips ?auth_error=
  await page.getByRole('link', { name: 'Sign in with GitHub' }).first().click();
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page.getByText('Sign-in was cancelled.')).toBeVisible();
  expect(page.url()).not.toContain('auth_error');

  // Sign back in and delete account via /settings
  await page.getByRole('link', { name: 'Sign in with GitHub' }).first().click();
  await page.getByRole('link', { name: 'Continue as alice' }).click();
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Delete account' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('alice');
  await dialog.getByRole('button', { name: 'Delete account' }).click();
  await expect(page).toHaveURL(/\/$/);

  // Blueprint is still editable via its owner key in a fresh context
  const slug = new URL(url).pathname.split('/')[2]!;
  const fresh = await browser.newContext();
  const res = await fresh.request.post(`http://localhost:4173/api/blueprints/${slug}/revisions`, {
    headers: { Authorization: `Bearer ${key}` },
    data: { schemaSql: '', seedSql: '', querySql: 'select 3;', message: 'still works' },
  });
  expect(res.status()).toBe(201);
  await fresh.close();
});

test('signed-out /settings shows Guest session without redirecting and supports backup, clear, and restore', async ({ page }) => {
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Guest session' })).toBeVisible();
  await expect(page.getByText('This file can edit and delete your blueprints. Keep it private.')).toBeVisible();

  // Save a blueprint signed out
  const url = await saveOnNew(page, 'Backup Demo');
  await page.getByRole('button', { name: 'Done' }).click();

  // Open /settings -> download backup JSON
  await page.goto('/settings');
  await expect(page.getByRole('link', { name: 'Backup Demo', exact: true })).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download backup' }).click(),
  ]);
  const backupPath = await download.path();
  expect(backupPath).toBeTruthy();

  // Clear browser data -> key disappears -> blueprint shows no Save revision button
  await page.getByRole('button', { name: 'Clear browser data' }).click();
  const clearDialog = page.getByRole('dialog');
  await clearDialog.getByRole('textbox').fill('clear');
  await clearDialog.getByRole('button', { name: 'Clear browser data' }).click();
  await expect(page.getByText('No owner keys')).toBeVisible();

  await page.goto(url);
  await expect(page.getByRole('button', { name: 'Save revision' })).toHaveCount(0);

  // Restore from backup file -> key returns -> saving a revision works again
  await page.goto('/settings');
  await page.getByLabel('Restore keys backup file').setInputFiles(backupPath!);
  await expect(page.getByRole('main').getByText('Restored 1, skipped 0')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Backup Demo', exact: true })).toBeVisible();

  await page.goto(url);
  await expect(page.getByRole('button', { name: 'Save revision' })).toBeVisible();
  await page.getByRole('tab', { name: /query\.sql/ }).click();
  await page.getByLabel('Query SQL').fill('SELECT 2 AS restored_rev;');
  await page.getByLabel('Revision message').fill('saved after restore');
  await page.getByRole('button', { name: 'Save revision' }).click();
  await expect(page).toHaveURL(/\?rev=2$/);
});
