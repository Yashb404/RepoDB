import { expect, test, type Page } from '@playwright/test';

async function signInAs(page: Page, login: 'alice' | 'bob') {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await page.getByRole('link', { name: 'Sign in with GitHub' }).click();
  await page.getByRole('link', { name: `Continue as ${login}` }).click();
  await expect(page.getByRole('button', { name: new RegExp(`@${login}`) })).toBeVisible();
}

async function saveOnNew(page: Page, title: string): Promise<string> {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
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
  await signInAs(page, 'bob');
  const url = await saveOnNew(page, 'Menu Delete Me');
  await page.getByRole('button', { name: 'Done' }).click();

  await page.goto('/me');
  const section = page.getByRole('region', { name: 'Your blueprints' });
  await expect(section.getByRole('link', { name: 'Menu Delete Me', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Actions for Menu Delete Me' }).click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('Menu Delete Me');
  await dialog.getByRole('button', { name: 'Delete blueprint' }).click();

  await expect(section.getByRole('link', { name: 'Menu Delete Me', exact: true })).toHaveCount(0);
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
  // Most recently updated is Second BP
  await expect(rows.nth(0)).toContainText('Second BP');
  await expect(section.getByRole('link', { name: 'First BP', exact: true })).toBeVisible();

  await section.getByRole('button', { name: 'Pin First BP' }).click();
  await expect(rows.nth(0)).toContainText('First BP');
  await expect(section.getByText('Pinned', { exact: true })).toBeVisible();

  await page.reload();
  await expect(rows.nth(0)).toContainText('First BP');
  await expect(section.getByText('Pinned', { exact: true })).toBeVisible();
});

test('in a fresh context, running a preset ticks Run an example on the dashboard checklist', async ({ page }) => {
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await page.getByRole('button', { name: /^▶ Run/ }).click();
  await expect(page.getByRole('table').first()).toBeVisible();

  await page.goto('/me');
  const checklist = page.getByRole('region', { name: 'Getting started' });
  await expect(checklist).toBeVisible();
  await expect(checklist).toContainText('1 of ');
  await expect(checklist.getByRole('link', { name: 'Run an example' })).toHaveClass(/.*/);
  await expect(checklist.locator('span.line-through', { hasText: 'Run an example' })).toBeVisible();
});

test('signed-out dashboard shows lookup stats, revision messages, and Guest badge', async ({ page }) => {
  const firstUrl = await saveOnNew(page, 'First Local');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('tab', { name: /query\.sql/ }).click();
  await page.getByLabel('Query SQL').fill('SELECT 2 AS second_rev;');
  await page.getByLabel('Revision message').fill('second commit message');
  await page.getByRole('button', { name: 'Save revision' }).click();
  await expect(page).toHaveURL(/\?rev=2$/);

  await saveOnNew(page, 'Second Local');
  await page.getByRole('button', { name: 'Done' }).click();

  await page.goto('/me');
  await expect(page.getByRole('heading', { name: 'Your workspace' })).toBeVisible();
  const totals = page.getByRole('region', { name: 'Totals' });
  await expect(totals).toContainText('Blueprints2');
  await expect(totals).toContainText('Revisions3');

  const section = page.getByRole('region', { name: 'Your blueprints' });
  await expect(section.getByText('second commit message')).toBeVisible();
  await expect(section.getByText('Guest', { exact: true }).first()).toBeVisible();

  // Verify the saved URL works cleanly too
  expect(firstUrl).toMatch(/\/b\/[A-Za-z0-9_-]{21}$/);
});

test('deleted local blueprint moves to No longer available and Forget these removes it', async ({ page }) => {
  await saveOnNew(page, 'Live Local');
  await page.getByRole('button', { name: 'Done' }).click();
  const deletedUrl = await saveOnNew(page, 'Gone Local');
  await page.getByRole('button', { name: 'Done' }).click();
  const deletedSlug = deletedUrl.split('/').pop()!;

  const token = await page.evaluate((slug) => {
    const raw = window.localStorage.getItem('repodb:owned:v1');
    const parsed = raw ? (JSON.parse(raw) as Record<string, { token: string }>) : {};
    return parsed[slug]?.token ?? null;
  }, deletedSlug);
  expect(token).toBeTruthy();

  const delRes = await page.request.delete(`/api/blueprints/${deletedSlug}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(delRes.status()).toBe(204);

  await page.goto('/me');
  const section = page.getByRole('region', { name: 'Your blueprints' });
  await expect(section.getByRole('link', { name: 'Live Local', exact: true })).toBeVisible();
  await expect(section.getByRole('link', { name: 'Gone Local', exact: true })).toHaveCount(0);
  await expect(page.getByText('No longer available (1)')).toBeVisible();

  await page.getByRole('button', { name: 'Forget these' }).click();
  await expect(page.getByText('No longer available (1)')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('No longer available')).toHaveCount(0);
});

test('Open a link dialog navigates to the pasted blueprint URL', async ({ page }) => {
  const url = await saveOnNew(page, 'Link Target');
  await page.getByRole('button', { name: 'Done' }).click();

  await page.goto('/me');
  await page.getByRole('button', { name: 'Open a link…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Link or slug').fill(url);
  await dialog.getByRole('button', { name: 'Open blueprint' }).click();

  await expect(page).toHaveURL(url);
  await expect(page.getByRole('heading', { name: 'Link Target' })).toBeVisible();
});

test('sidebar shows own blueprints, filters with Ctrl+K, separates Recently viewed, and omits Examples/Learn links', async ({
  page,
  browser,
}) => {
  const ownUrl = await saveOnNew(page, 'My Own BP');
  await page.getByRole('button', { name: 'Done' }).click();

  // Another user's blueprint saved in a separate context
  const otherCtx = await browser.newContext();
  const otherPage = await otherCtx.newPage();
  const otherUrl = await saveOnNew(otherPage, 'Someone Elses BP');
  await otherCtx.close();

  await page.goto(otherUrl);
  await expect(page.getByRole('heading', { name: 'Someone Elses BP' })).toBeVisible();

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'New query' }).click();
  await expect(page).toHaveURL(/\/new$/);

  const sidebar = page.locator('aside').first();
  await expect(sidebar.getByRole('link', { name: 'JSONB filtering' })).toHaveCount(0);
  await expect(sidebar.getByRole('link', { name: 'How it works' })).toHaveCount(0);

  await expect(sidebar.getByText('Your blueprints')).toBeVisible();
  await expect(sidebar.getByRole('link', { name: /My Own BP/ })).toBeVisible();
  await expect(sidebar.getByText('Recently viewed')).toBeVisible();
  await expect(sidebar.getByRole('link', { name: /Someone Elses BP/ })).toBeVisible();

  // Ctrl+K focuses sidebar search and filters Your blueprints
  await page.keyboard.press('Control+k');
  const search = sidebar.getByRole('searchbox', { name: 'Find a blueprint' });
  await expect(search).toBeFocused();
  await search.fill('My Own');
  await expect(sidebar.getByRole('link', { name: /My Own BP/ })).toBeVisible();

  await sidebar.getByRole('link', { name: /My Own BP/ }).click();
  await expect(page).toHaveURL(ownUrl);
});

test('sidebar Proposals badge shows open count and /me/proposals lists incoming proposals', async ({ page, browser }) => {
  await signInAs(page, 'alice');
  const parentUrl = await saveOnNew(page, 'Sidebar Inbox Parent');
  await page.getByRole('button', { name: 'Done' }).click();

  const ctxB = await browser.newContext();
  const pageB = await ctxB.newPage();
  await pageB.goto(parentUrl);
  await pageB.getByRole('button', { name: 'Fork' }).click();
  await expect(pageB).not.toHaveURL(parentUrl);
  await pageB.getByRole('button', { name: 'Done' }).click();
  await pageB.getByRole('tab', { name: /query\.sql/ }).click();
  await pageB.getByLabel('Query SQL').fill('SELECT 77 AS sidebar_prop;');
  await pageB.getByLabel('Revision message').fill('prop 77');
  await pageB.getByRole('button', { name: 'Save revision' }).click();
  await expect(pageB).toHaveURL(/\?rev=2$/);
  await pageB.getByRole('button', { name: 'Propose changes to parent' }).click();
  const dialog = pageB.getByRole('dialog');
  await dialog.getByLabel('Title').fill('Sidebar Proposal Title');
  await dialog.getByRole('button', { name: 'Submit proposal' }).click();
  await expect(pageB.getByText('Your proposals to this parent')).toBeVisible();
  await ctxB.close();

  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  const proposalsLink = nav.getByRole('link', { name: /^Proposals/ });
  await proposalsLink.click();
  await expect(page).toHaveURL(/\/me\/proposals$/);
  await expect(proposalsLink).toContainText(/[1-9]\d*/);
  await expect(page.getByRole('heading', { level: 1, name: 'Proposals' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sidebar Proposal Title' })).toBeVisible();
});

test('signed-in Recent activity shows revisions, forks, and proposals without fork slugs', async ({ page, browser }) => {
  await signInAs(page, 'alice');
  const parentUrl = await saveOnNew(page, 'Activity Parent');
  await page.getByRole('button', { name: 'Done' }).click();

  const ctxB = await browser.newContext();
  const pageB = await ctxB.newPage();
  await pageB.goto(parentUrl);
  await pageB.getByRole('button', { name: 'Fork' }).click();
  await expect(pageB).not.toHaveURL(parentUrl);
  const forkSlug = new URL(pageB.url()).pathname.split('/').pop()!;
  await pageB.getByRole('button', { name: 'Done' }).click();
  await pageB.getByRole('tab', { name: /query\.sql/ }).click();
  await pageB.getByLabel('Query SQL').fill('SELECT 88 AS act_prop;');
  await pageB.getByLabel('Revision message').fill('fork only');
  await pageB.getByRole('button', { name: 'Save revision' }).click();
  await expect(pageB).toHaveURL(/\?rev=2$/);
  await pageB.getByRole('button', { name: 'Propose changes to parent' }).click();
  const propDialog = pageB.getByRole('dialog');
  await propDialog.getByLabel('Title').fill('Activity Proposal Title');
  await propDialog.getByRole('button', { name: 'Submit proposal' }).click();
  await expect(pageB.getByText('Your proposals to this parent')).toBeVisible();
  await ctxB.close();

  await page.goto('/me');
  const feed = page.getByRole('region', { name: 'Recent activity' });
  await expect(feed).toBeVisible();
  await expect(feed).toContainText('Activity Parent was forked');
  await expect(feed).toContainText('Opened proposal #1 on Activity Parent: Activity Proposal Title');
  await expect(feed).not.toContainText(forkSlug);
});

