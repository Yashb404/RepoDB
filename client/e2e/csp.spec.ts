import { expect, test, type Page } from '@playwright/test';

interface CspViolation {
  violatedDirective: string;
  blockedURI: string;
}

declare global {
  interface Window {
    __cspViolations?: CspViolation[];
    __inlineScriptRan?: boolean;
  }
}

async function trackCspViolations(page: Page) {
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__cspViolations?.push({
        violatedDirective: e.violatedDirective,
        blockedURI: e.blockedURI,
      });
    });
  });
}

async function getCspViolations(page: Page): Promise<CspViolation[]> {
  return page.evaluate(() => window.__cspViolations ?? []);
}

const runButton = (page: Page) => page.getByRole('button', { name: /^▶ Run/ });

test('zero CSP violations across landing, sign-in, presets, Stop, save, open, and fork', async ({ page }) => {
  await trackCspViolations(page);
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Open the playground' })).toBeVisible();

  // Sign in via fake GitHub (also exercises avatar img-src under CSP)
  await page.getByRole('link', { name: 'Sign in with GitHub' }).first().click();
  await page.getByRole('link', { name: 'Continue as alice' }).click();
  await expect(page.getByRole('button', { name: /@alice/ })).toBeVisible();

  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();

  // 1. Default JSONB preset
  await runButton(page).click();
  await expect(page.getByRole('table').first()).toBeVisible();

  // 2. Window-function ranking preset
  await page.getByRole('button', { name: 'Examples' }).click();
  await page.getByRole('menuitem', { name: /Window-function ranking/ }).click();
  await runButton(page).click();
  await expect(page.getByRole('table')).toContainText('Hana');

  // 3. EXPLAIN ANALYZE preset
  await page.getByRole('button', { name: 'Examples' }).click();
  await page.getByRole('menuitem', { name: /Index vs sequential scan/ }).click();
  await runButton(page).click();
  await expect(page.getByText(/Seq Scan on events/)).toBeVisible();

  // 4. Stop a runaway query, then run again
  await page.getByLabel('Query SQL').fill('with recursive r(n) as (select 1 union all select n + 1 from r) select count(*) from r;');
  await runButton(page).click();
  await page.getByRole('button', { name: /Stop/ }).click();
  await expect(page.getByRole('region', { name: 'Results' }).getByText(/^Stopped\./)).toBeVisible();

  await page.getByLabel('Query SQL').fill("select 'after-stop' as state;");
  await runButton(page).click();
  await expect(page.getByRole('table')).toContainText('after-stop');

  // 5. Save, open in a fresh navigation, and fork
  await page.getByRole('button', { name: 'Save & share' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('CSP test');
  await dialog.getByRole('button', { name: 'Save & get link' }).click();
  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{21}$/);
  const shareUrl = page.url();

  await page.goto(shareUrl);
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();
  await page.getByRole('button', { name: /^Fork/ }).click();
  await expect(page.getByRole('region', { name: 'Share' })).toBeVisible();

  expect(await getCspViolations(page)).toEqual([]);
});

test('blocks outbound fetch with connect-src', async ({ page }) => {
  await trackCspViolations(page);
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();

  const failed = await page.evaluate(async () => {
    try {
      await fetch('https://example.com');
      return false;
    } catch {
      return true;
    }
  });

  expect(failed).toBe(true);
  const violations = await getCspViolations(page);
  expect(violations.some((v) => v.violatedDirective.startsWith('connect-src'))).toBe(true);
});

test('blocks injected inline script execution', async ({ page }) => {
  await trackCspViolations(page);
  await page.goto('/new?preset=jsonb-filter');
  await expect(page.getByText(/Postgres \d+/).first()).toBeVisible();

  const ran = await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'window.__inlineScriptRan = true;';
    document.body.appendChild(script);
    return window.__inlineScriptRan === true;
  });

  expect(ran).toBe(false);
  const violations = await getCspViolations(page);
  expect(violations.some((v) => v.violatedDirective.startsWith('script-src'))).toBe(true);
});
