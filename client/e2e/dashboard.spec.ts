import { expect, test, type Page } from '@playwright/test';

async function signInAs(page: Page, login: 'alice' | 'bob') {
  await page.goto('/new');
  await expect(page.getByText(/● Postgres \d+/)).toBeVisible();
  await page.getByRole('link', { name: 'Sign in with GitHub' }).click();
  await page.getByRole('link', { name: `Continue as ${login}` }).click();
  await expect(page.getByRole('button', { name: new RegExp(`@${login}`) })).toBeVisible();
}

async function saveOnNew(page: Page, title: string): Promise<string> {
  await page.goto('/new');
  await expect(page.getByText(/● Postgres \d+/)).toBeVisible();
  await page.getByRole('button', { name: 'Save & share' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill(title);
  await dialog.getByRole('button', { name: 'Save & get link' }).click();
  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{21}$/);
  return page.url();
}

test('open-proposals inbox shows count pill and Needs your review card linking to Proposals', async ({ page, browser }) => {
  await signInAs(page, 'alice');
  const parentUrl = await saveOnNew(page, 'Alice Inbox Parent');
  await page.getByRole('button', { name: 'Done' }).click();

  // Bob forks in another context, adds rev 2, and proposes
  const ctxB = await browser.newContext();
  const pageB = await ctxB.newPage();
  await pageB.goto(parentUrl);
  await pageB.getByRole('button', { name: 'Fork' }).click();
  await expect(pageB).not.toHaveURL(parentUrl);
  await pageB.getByRole('button', { name: 'Done' }).click();

  await pageB.getByRole('tab', { name: /query\.sql/ }).click();
  await pageB.getByLabel('Query SQL').fill('SELECT 999 AS proposed;');
  await pageB.getByLabel('Revision message').fill('propose 999');
  await pageB.getByRole('button', { name: 'Save revision' }).click();
  await expect(pageB).toHaveURL(/\?rev=2$/);

  await pageB.getByRole('button', { name: 'Propose changes to parent' }).click();
  const propDialog = pageB.getByRole('dialog');
  await propDialog.getByLabel('Title').fill('Inbox proposal');
  await propDialog.getByRole('button', { name: 'Submit proposal' }).click();
  await expect(pageB.getByText('Your proposals to this parent')).toBeVisible();
  await ctxB.close();

  // Alice visits /me and sees "1 open" pill and "Needs your review" card
  await page.goto('/me');
  await expect(page.getByRole('heading', { name: /Welcome back, @alice/ })).toBeVisible();
  const listSection = page.getByRole('region', { name: 'Your blueprints' });
  await expect(listSection.getByRole('link', { name: '1 open' })).toBeVisible();

  const reviewCard = page.getByRole('region', { name: 'Needs your review' });
  await expect(reviewCard).toBeVisible();
  await reviewCard.getByRole('link', { name: /Alice Inbox Parent/ }).click();
  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{21}\/proposals$/);
  await expect(page.getByRole('link', { name: 'Inbox proposal' })).toBeVisible();
});

test('row actions menu deletes a blueprint and its link returns not found', async ({ page }) => {
  await signInAs(page, 'alice');
  const url = await saveOnNew(page, 'Menu Delete Me');
  await page.getByRole('button', { name: 'Done' }).click();

  await page.goto('/me');
  await expect(page.getByRole('link', { name: 'Menu Delete Me' })).toBeVisible();

  await page.getByRole('button', { name: 'Actions for Menu Delete Me' }).click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('Menu Delete Me');
  await dialog.getByRole('button', { name: 'Delete blueprint' }).click();

  await expect(page.getByRole('link', { name: 'Menu Delete Me' })).toHaveCount(0);
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Nothing on this sheet' })).toBeVisible();
});

test('pinning the second blueprint puts it first and persists across reload', async ({ page }) => {
  await signInAs(page, 'alice');
  await saveOnNew(page, 'First BP');
  await page.getByRole('button', { name: 'Done' }).click();
  await saveOnNew(page, 'Second BP');
  await page.getByRole('button', { name: 'Done' }).click();

  await page.goto('/me');
  const section = page.getByRole('region', { name: 'Your blueprints' });
  const rows = section.locator('li:has(a[href^="/b/"])');
  await expect(rows).toHaveCount(2);
  // Most recently updated is Second BP, second row is First BP
  await expect(rows.nth(0)).toContainText('Second BP');
  await expect(rows.nth(1)).toContainText('First BP');

  await page.getByRole('button', { name: 'Pin First BP' }).click();
  await expect(rows.nth(0)).toContainText('First BP');
  await expect(section.getByText('Pinned', { exact: true })).toBeVisible();

  await page.reload();
  await expect(rows.nth(0)).toContainText('First BP');
  await expect(section.getByText('Pinned', { exact: true })).toBeVisible();
});

test('in a fresh context, running a preset ticks Run an example on the dashboard checklist', async ({ page }) => {
  await page.goto('/new');
  await expect(page.getByText(/● Postgres \d+/)).toBeVisible();
  await page.getByRole('button', { name: /^▶ Run/ }).click();
  await expect(page.getByRole('table').first()).toBeVisible();

  await page.goto('/me');
  const checklist = page.getByRole('region', { name: 'Getting started' });
  await expect(checklist).toBeVisible();
  await expect(checklist).toContainText('1 of ');
  await expect(checklist.getByRole('link', { name: 'Run an example' })).toHaveClass(/.*/);
  await expect(checklist.locator('span.line-through', { hasText: 'Run an example' })).toBeVisible();
});

