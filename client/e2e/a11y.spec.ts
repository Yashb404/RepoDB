import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';

async function expectNoViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const formatted = results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.slice(0, 3).map((n) => ({ target: n.target, summary: n.failureSummary })),
  }));
  expect(formatted, `A11y violations on ${label}`).toEqual([]);
}

async function runA11yAudit(browser: Browser, theme: 'dark' | 'light') {
  const ctx = await browser.newContext();
  await ctx.addInitScript((t) => {
    window.localStorage.setItem('repodb:theme:v1', t);
    window.localStorage.setItem('repodb:welcome-seen:v1', '1');
  }, theme);
  const page = await ctx.newPage();

  // 1. Public pages
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForTimeout(550); // wait for hero .reveal animation to finish
  await expectNoViolations(page, `${theme}: /`);

  await page.goto('/how-it-works');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expectNoViolations(page, `${theme}: /how-it-works`);

  await page.goto('/security');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expectNoViolations(page, `${theme}: /security`);

  // 2. Playground (sign in first so we also audit /me, /settings, blueprint tabs, proposals)
  await page.goto('/new');
  await expect(page.getByRole('heading', { name: 'New database' })).toBeVisible();
  await expectNoViolations(page, `${theme}: /new (start screen)`);

  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await page.getByRole('button', { name: /^▶ Run/ }).click();
  await expect(page.getByRole('table').first()).toBeVisible();
  await expectNoViolations(page, `${theme}: /new (after run)`);

  // Sign in as bob (other E2E suites delete alice, so using bob avoids session invalidation races)
  await page.getByRole('link', { name: 'Sign in with GitHub' }).click();
  await page.getByRole('link', { name: 'Continue as bob' }).click();
  await expect(page.getByRole('button', { name: /@bob/ })).toBeVisible();

  // Save blueprint & create rev 2 so History & Compare have real rows
  await page.getByRole('button', { name: 'Save & share' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill(`A11y Demo ${theme}`);
  await dialog.getByRole('button', { name: 'Save & get link' }).click();
  await expect(page).toHaveURL(/\/b\/([A-Za-z0-9_-]{21})$/);
  const parentUrl = page.url();
  await page.getByRole('button', { name: 'Done' }).click();

  await page.getByLabel('Query SQL').fill('SELECT 2 AS rev_two;');
  await page.getByLabel('Revision message').fill('second revision');
  await page.getByRole('button', { name: 'Save revision' }).click();
  await expect(page).toHaveURL(/\?rev=2$/);

  // Bob forks & proposes
  const ctxB = await browser.newContext();
  const pageB = await ctxB.newPage();
  await pageB.goto(parentUrl);
  await pageB.getByRole('button', { name: 'Fork' }).click();
  await expect(pageB).not.toHaveURL(parentUrl);
  await pageB.getByRole('button', { name: 'Done' }).click();
  await pageB.getByLabel('Query SQL').fill('SELECT 3 AS bob_proposal;');
  await pageB.getByLabel('Revision message').fill('propose 3');
  await pageB.getByRole('button', { name: 'Save revision' }).click();
  await expect(pageB).toHaveURL(/\?rev=2$/);
  await pageB.getByRole('button', { name: 'Propose changes to parent' }).click();
  await pageB.getByRole('dialog').getByLabel('Title').fill('A11y proposal');
  await pageB.getByRole('button', { name: 'Submit proposal' }).click();
  await expect(pageB.getByText('Your proposals to this parent')).toBeVisible();
  await ctxB.close();

  // 3. Blueprint tabs: SQL, History, Compare, Proposals list + detail, Settings
  await expectNoViolations(page, `${theme}: /b/:slug SQL`);

  await page.getByRole('link', { name: /History/ }).click();
  await expect(page.getByText('second revision')).toBeVisible();
  await expectNoViolations(page, `${theme}: /b/:slug/history`);

  await page.getByRole('link', { name: 'Compare', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Base revision' })).toBeVisible();
  await expectNoViolations(page, `${theme}: /b/:slug/compare`);

  await page.getByRole('main').getByRole('link', { name: /^Proposals/ }).click();
  await expect(page.getByRole('link', { name: 'A11y proposal' })).toBeVisible();
  await expectNoViolations(page, `${theme}: /b/:slug/proposals`);

  await page.getByRole('link', { name: 'A11y proposal' }).click();
  await expect(page.getByText('SELECT 3 AS bob_proposal;')).toBeVisible();
  await expectNoViolations(page, `${theme}: /b/:slug/proposals/1`);

  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Danger zone' })).toBeVisible();
  await expectNoViolations(page, `${theme}: /b/:slug/settings`);

  // 4. Dashboard & Account settings
  await page.goto('/me');
  await expect(page.getByRole('heading', { name: /Welcome back, @bob/ })).toBeVisible();
  await expectNoViolations(page, `${theme}: /me`);

  await page.goto('/me/proposals');
  await expect(page.getByRole('heading', { level: 1, name: 'Proposals' })).toBeVisible();
  await expectNoViolations(page, `${theme}: /me/proposals`);

  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible();
  await expectNoViolations(page, `${theme}: /settings (signed in)`);

  await ctx.close();

  // Signed-out /settings ("Guest session")
  const anonCtx = await browser.newContext();
  await anonCtx.addInitScript((t) => {
    window.localStorage.setItem('repodb:theme:v1', t);
    window.localStorage.setItem('repodb:welcome-seen:v1', '1');
  }, theme);
  const anonPage = await anonCtx.newPage();
  await anonPage.goto('/settings');
  await expect(anonPage.getByRole('heading', { level: 1, name: 'Guest session' })).toBeVisible();
  await expectNoViolations(anonPage, `${theme}: /settings (signed out)`);
  await anonCtx.close();
}

test('WCAG 2.1 AA audit in dark theme across all public and app routes', async ({ browser }) => {
  test.setTimeout(150_000);
  await runA11yAudit(browser, 'dark');
});

test('WCAG 2.1 AA audit in light theme across all public and app routes', async ({ browser }) => {
  test.setTimeout(150_000);
  await runA11yAudit(browser, 'light');
});

test('menus and mobile navigation drawer return focus on Escape and keyboard navigation works', async ({ browser }) => {
  // Desktop menu focus return
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();

  const fileBtn = page.getByRole('button', { name: 'SQL file actions' });
  await fileBtn.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Download .sql' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(fileBtn).toBeFocused();
  await ctx.close();

  // Mobile drawer traps and returns focus
  const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mob = await mobCtx.newPage();
  await mob.goto('/new?preset=jsonb-filter');
  const navBtn = mob.getByRole('button', { name: 'Open navigation' });
  await navBtn.focus();
  await mob.keyboard.press('Enter');
  await expect(mob.getByRole('dialog', { name: 'Navigation menu' })).toBeVisible();
  await expect(mob.getByRole('button', { name: 'Close navigation' })).toBeFocused();
  await mob.keyboard.press('Escape');
  await expect(navBtn).toBeFocused();
  await mobCtx.close();
});
