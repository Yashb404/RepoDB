import { expect, test } from '@playwright/test';

test('compares two revisions from History and updates URL when selects change', async ({ page }) => {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();

  await page.getByRole('button', { name: 'Save & share' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('Diff Demo');
  await dialog.getByRole('button', { name: 'Save & get link' }).click();
  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{21}$/);
  await page.getByRole('button', { name: 'Done' }).click();

  // Save revision 2 changing one line in Query SQL
  await page.getByLabel('Query SQL').fill('SELECT 2 AS changed_line;');
  await page.getByLabel('Revision message').fill('update query');
  await page.getByRole('button', { name: 'Save revision' }).click();
  await expect(page).toHaveURL(/\?rev=2$/);

  // Open History -> Compare with previous
  await page.getByRole('link', { name: /History/ }).click();
  await page.getByRole('link', { name: 'Compare with previous' }).click();
  await expect(page).toHaveURL(/\/compare\?base=1&head=2$/);

  // Query has +1 / -1, Schema and Seed have "No changes"
  await expect(page.getByText('No changes')).toHaveCount(2);
  await expect(page.getByText('+1').first()).toBeVisible();
  await expect(page.getByText('−1').first()).toBeVisible();
  await expect(page.getByText('SELECT 2 AS changed_line;')).toBeVisible();

  // Change Base select -> URL updates. Hold the revision fetches so the in-between state is observable:
  // the old diff (with the changed line) must not stay on screen under the new selects.
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/api\/blueprints\/[^/]+\?rev=\d+$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.getByLabel('Base revision').selectOption('2');
  await expect(page).toHaveURL(/\/compare\?base=2&head=2$/);
  await expect(page.getByText('SELECT 2 AS changed_line;')).toHaveCount(0);
  release();
  await expect(page.getByText('No changes')).toHaveCount(3);
});
