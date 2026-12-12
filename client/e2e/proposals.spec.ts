import { expect, test } from '@playwright/test';

test('propose, review diff, accept, moved-on warning + decline, and stranger isolation', async ({ page, browser }) => {
  // 1. User A saves a blueprint
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Save & share' }).click();
  const saveDialog = page.getByRole('dialog');
  await saveDialog.getByLabel('Title').fill('Parent Repo');
  await saveDialog.getByRole('button', { name: 'Save & get link' }).click();
  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{21}$/);
  const parentUrl = page.url();
  await page.getByRole('button', { name: 'Done' }).click();

  // 2. User B forks in a second browser context, edits query, saves rev 2, and proposes
  const ctxB = await browser.newContext();
  const pageB = await ctxB.newPage();
  await pageB.goto(parentUrl);
  await pageB.getByRole('button', { name: 'Fork' }).click();
  await expect(pageB).not.toHaveURL(parentUrl);
  await pageB.getByRole('button', { name: 'Done' }).click();

  await pageB.getByLabel('Query SQL').fill('SELECT 123 AS proposed_value;');
  await pageB.getByLabel('Revision message').fill('propose 123');
  await pageB.getByRole('button', { name: 'Save revision' }).click();
  await expect(pageB).toHaveURL(/\?rev=2$/);

  await pageB.getByRole('button', { name: 'Propose changes to parent' }).click();
  const propDialog = pageB.getByRole('dialog');
  await propDialog.getByLabel('Title').fill('Return 123');
  await propDialog.getByRole('button', { name: 'Submit proposal' }).click();
  await expect(pageB.getByText('Your proposals to this parent')).toBeVisible();
  await expect(pageB.getByText('Return 123')).toBeVisible();

  // 3. User A opens Proposals (open count 1), reviews diff, accepts
  await page.reload();
  await page.getByRole('link', { name: /^Proposals\s*1$/ }).click();
  await page.getByRole('link', { name: 'Return 123' }).click();
  await expect(page.getByText('SELECT 123 AS proposed_value;')).toBeVisible();
  await page.getByRole('button', { name: 'Accept' }).click();
  await page.getByRole('button', { name: 'Confirm accept' }).click();
  await expect(page).toHaveURL(/\?rev=2$/);
  await expect(page.getByLabel('Query SQL')).toContainText('proposed_value');

  await page.getByRole('link', { name: /History/ }).click();
  await expect(page.getByText('Merge proposal #1: Return 123')).toBeVisible();

  // 4. User B proposes rev 1; User A adds a revision first -> A sees moved-on warning and declines
  await pageB.getByRole('button', { name: 'Propose changes to parent' }).click();
  const propDialog2 = pageB.getByRole('dialog');
  await propDialog2.getByLabel('Title').fill('Second proposal');
  await propDialog2.getByLabel('Fork revision').selectOption('1');
  await propDialog2.getByRole('button', { name: 'Submit proposal' }).click();

  await page.getByRole('link', { name: 'SQL' }).click();
  await page.getByLabel('Query SQL').fill('SELECT 456 AS parent_moved;');
  await page.getByLabel('Revision message').fill('move ahead');
  await page.getByRole('button', { name: 'Save revision' }).click();
  await expect(page).toHaveURL(/\?rev=3$/);

  await page.getByRole('link', { name: /^Proposals\s*1$/ }).click();
  await page.getByRole('link', { name: 'Second proposal' }).click();
  await expect(page.getByRole('alert')).toContainText('new revision');
  await page.getByRole('button', { name: 'Decline' }).click();
  await expect(page.getByText('declined').first()).toBeVisible();

  await pageB.reload();
  await expect(pageB.getByText('declined').first()).toBeVisible();
  await ctxB.close();

  // 5. Third stranger context sees no Proposals tab and direct visit shows Owner only
  const ctxC = await browser.newContext();
  const pageC = await ctxC.newPage();
  await pageC.goto(parentUrl);
  await expect(pageC.getByRole('link', { name: /Proposals/ })).toHaveCount(0);
  await pageC.goto(`${parentUrl}/proposals`);
  await expect(pageC.getByText('Owner only')).toBeVisible();
  await ctxC.close();
});
