// README screenshots: `npm run build`, then `npx tsx scripts/screenshots.ts`.
// Starts the real e2e API (real mongod, fake GitHub for "Continue as alice") and `vite preview`,
// drives the app with Playwright, and writes docs/screenshots/*.png. Nothing is mocked.
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'docs/screenshots');
const API_PORT = 3160;
const WEB = 'http://localhost:4173'; // the e2e server's OAuth callback expects this origin

function start(cmd: string, args: string[], cwd: string, env: Record<string, string>, ready: string): Promise<ChildProcess> {
  const proc = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${cmd} did not start`)), 120_000);
    const onData = (chunk: Buffer) => {
      if (chunk.toString().includes(ready)) {
        clearTimeout(timer);
        resolve(proc);
      }
    };
    proc.stdout?.on('data', onData);
    proc.stderr?.on('data', onData);
    proc.on('exit', (code) => reject(new Error(`${cmd} exited early (${code})`)));
  });
}

const run = async (p: Page) => {
  await p.getByRole('button', { name: /^▶ Run/ }).click();
  await p.getByRole('table').first().waitFor();
  await p.waitForTimeout(300);
};

async function main() {
  mkdirSync(OUT, { recursive: true });
  const api = await start('node', ['--import', 'tsx', 'server/test/e2e-server.ts'], ROOT, { E2E_API_PORT: String(API_PORT), E2E_GITHUB_PORT: '3260' }, 'e2e API on');
  const web = await start('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], path.join(ROOT, 'client'), { API_PROXY_TARGET: `http://localhost:${API_PORT}` }, 'Local:');
  const browser = await chromium.launch();
  try {
    for (const theme of ['dark', 'light'] as const) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript((t) => {
        localStorage.setItem('repodb:theme:v1', t);
        localStorage.setItem('repodb:welcome-seen:v1', '1');
      }, theme);
      const p = await ctx.newPage();
      const shot = (name: string, fullPage = false) => p.screenshot({ path: path.join(OUT, `${theme}-${name}.png`), fullPage });
      const assertResponsiveNoOverflow = async (name: string) => {
        for (const width of [1024, 768, 390]) {
          await p.setViewportSize({ width, height: width === 390 ? 844 : 900 });
          const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          if (overflow > 0) throw new Error(`${name} overflows horizontally at ${width}px by ${overflow}px`);
        }
        await p.setViewportSize({ width: 1440, height: 900 });
      };

      await p.goto(WEB + '/');
      await p.waitForTimeout(800);
      await shot('landing');
      await assertResponsiveNoOverflow('landing');

      if (theme === 'light') {
        await p.goto(WEB + '/how-it-works');
        await p.getByRole('heading', { name: 'Your first blueprint in 2 minutes' }).waitFor();
        await assertResponsiveNoOverflow('how-it-works');
        await p.goto(WEB + '/security');
        await p.getByRole('heading', { name: 'Security and privacy' }).waitFor();
        await assertResponsiveNoOverflow('security');
        await p.goto(WEB + '/new');
        await p.getByRole('heading', { name: 'New database' }).waitFor();
        await assertResponsiveNoOverflow('playground-start');
        await ctx.close();
        continue;
      }

      await p.goto(WEB + '/how-it-works');
      await p.getByRole('heading', { name: 'Your first blueprint in 2 minutes' }).waitFor();
      await shot('how-it-works');
      await assertResponsiveNoOverflow('how-it-works');

      await p.goto(WEB + '/security');
      await p.getByRole('heading', { name: 'Security and privacy' }).waitFor();
      await shot('security');
      await assertResponsiveNoOverflow('security');

      await p.goto(WEB + '/new');
      await p.getByRole('heading', { name: 'New database' }).waitFor();
      await shot('playground-start');
      await assertResponsiveNoOverflow('playground-start');
      await p.getByRole('button', { name: /Blank database/ }).click();
      await p.getByText(/● Postgres \d+/).waitFor({ timeout: 60_000 });
      await shot('playground-blank');

      await p.goto(WEB + '/new?preset=jsonb-filter');
      await p.getByText(/● Postgres \d+/).waitFor({ timeout: 60_000 });
      await run(p);
      await shot('playground-inspector');
      await p.getByRole('button', { name: 'Close inspector' }).click();
      await p.setViewportSize({ width: 1024, height: 768 });
      let overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) throw new Error(`Playground overflows horizontally at 1024px by ${overflow}px`);
      await p.setViewportSize({ width: 1440, height: 900 });

      await p.goto(WEB + '/how-it-works');
      await p.goto(WEB + '/security');

      // Playground: a preset, then the EXPLAIN ANALYZE plan, then a Postgres error with its line.
      await p.goto(WEB + '/new?preset=jsonb-filter');
      await p.getByText(/● Postgres \d+/).waitFor({ timeout: 60_000 });
      await run(p);
      await p.getByRole('region', { name: 'Tables' }).getByRole('button', { name: /products/ }).waitFor();
      await shot('playground');
      await p.getByLabel('Query SQL').fill('SELECT name\nFROM products\nWHERE price > 10;');
      await p.getByRole('button', { name: /^▶ Run/ }).click();
      await p.getByRole('alert').first().waitFor();
      await p.waitForTimeout(300);
      await shot('postgres-error');
      await p.goto(WEB + '/new?preset=index-vs-seq');
      await p.getByText(/● Postgres \d+/).waitFor({ timeout: 60_000 });
      await p.getByRole('button', { name: /^▶ Run/ }).click();
      await p.getByText(/Execution Time/).first().waitFor({ timeout: 60_000 }); // plans render as text, not a table
      await p.waitForTimeout(300);
      await shot('explain-analyze');

      // Save, then the blueprint, its history, a revision compare and the settings tab.
      await p.goto(WEB + '/new?preset=jsonb-filter');
      await p.getByText(/● Postgres \d+/).waitFor({ timeout: 60_000 });
      await p.getByRole('button', { name: 'Save & share' }).click();
      await p.getByRole('dialog').getByLabel('Title').fill('Orders demo');
      await shot('save-dialog');
      await p.getByRole('dialog').getByRole('button', { name: 'Save & get link' }).click();
      await p.waitForURL(/\/b\//);
      await p.waitForTimeout(500);
      await shot('created-dialog');
      await p.getByRole('button', { name: 'Done' }).click();
      const parentUrl = p.url();
      await p.getByLabel('Query SQL').fill("-- only red products\nSELECT name FROM products WHERE attrs->>'color' = 'red';");
      await p.getByLabel('Revision message').fill('Only red products');
      await p.getByRole('button', { name: 'Save revision' }).click();
      await p.getByText('Revision 2 of 2').waitFor();
      await run(p);
      await shot('blueprint');
      await p.getByRole('link', { name: /History/ }).click();
      await p.waitForTimeout(500);
      await shot('history');
      await p.getByRole('link', { name: 'Compare with previous' }).click();
      await p.waitForTimeout(700);
      await shot('compare');
      await p.getByRole('link', { name: 'Settings' }).click();
      await p.waitForTimeout(500);
      await shot('settings', true);

      // Fork with an edit, propose it back, then review it as the parent's owner (this browser holds both keys).
      await p.getByRole('link', { name: 'SQL' }).click();
      await p.getByRole('button', { name: /^Fork/ }).click();
      await p.getByRole('button', { name: 'Done' }).click();
      await p.getByLabel('Query SQL').fill("SELECT name FROM products WHERE attrs->>'color' IN ('red', 'blue');");
      await p.getByLabel('Revision message').fill('Red and blue');
      await p.getByRole('button', { name: 'Save revision' }).click();
      await p.getByText('Revision 2 of 2').waitFor();
      await p.getByRole('button', { name: 'Propose changes to parent' }).click();
      await p.getByRole('dialog').getByLabel('Title').fill('Include blue products');
      await p.getByRole('button', { name: 'Submit proposal' }).click();
      await p.waitForTimeout(800);
      await p.goto(parentUrl + '/proposals/1');
      await p.waitForTimeout(1000);
      await shot('proposal');

      // Signed-out dashboard and Guest session screenshots before signing in.
      await p.goto(WEB + '/me');
      await p.getByRole('heading', { name: 'Your workspace' }).waitFor();
      await p.waitForTimeout(500);
      await shot('dashboard-signed-out');
      await p.goto(WEB + '/settings');
      await p.getByRole('heading', { level: 1, name: 'Guest session' }).waitFor();
      await p.waitForTimeout(500);
      await shot('this-browser', true);

      // Sign in as alice, link her blueprints, then have bob fork and propose so the dashboard shows an open proposal.
      await p.goto(WEB + '/me');
      await p.getByRole('link', { name: 'Sign in with GitHub' }).first().click();
      await p.getByRole('link', { name: 'Continue as alice' }).click();
      await p.getByRole('button', { name: /@alice/ }).first().waitFor();
      await p.goto(WEB + '/me');
      await p.getByRole('button', { name: 'Link all to my account' }).click();

      const bobCtx = await browser.newContext();
      await bobCtx.addInitScript(() => localStorage.setItem('repodb:welcome-seen:v1', '1'));
      const bobPage = await bobCtx.newPage();
      await bobPage.goto(WEB + '/new');
      await bobPage.getByText(/● Postgres \d+/).waitFor({ timeout: 60_000 });
      await bobPage.getByRole('link', { name: 'Sign in with GitHub' }).first().click();
      await bobPage.getByRole('link', { name: 'Continue as bob' }).click();
      await bobPage.getByRole('button', { name: /@bob/ }).first().waitFor();
      await bobPage.goto(parentUrl);
      await bobPage.getByRole('button', { name: /^Fork/ }).click();
      await bobPage.getByRole('button', { name: 'Done' }).click();
      await bobPage.getByLabel('Query SQL').fill("SELECT name FROM products WHERE attrs->>'color' = 'green';");
      await bobPage.getByLabel('Revision message').fill('Green products');
      await bobPage.getByRole('button', { name: 'Save revision' }).click();
      await bobPage.getByText('Revision 2 of 2').waitFor();
      await bobPage.getByRole('button', { name: 'Propose changes to parent' }).click();
      await bobPage.getByRole('dialog').getByLabel('Title').fill('Include green products');
      await bobPage.getByRole('button', { name: 'Submit proposal' }).click();
      await bobPage.getByText('Your proposals to this parent').waitFor();
      await bobCtx.close();

      await p.reload();
      await p.getByRole('region', { name: 'Needs your review' }).waitFor();
      await p.waitForTimeout(500);
      await shot('dashboard');

      // Phone width.
      await p.setViewportSize({ width: 390, height: 844 });
      await p.goto(WEB + '/');
      await p.waitForTimeout(600);
      await shot('landing-phone');
      await p.goto(WEB + '/new');
      await p.getByRole('heading', { name: 'New database' }).waitFor();
      overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) throw new Error(`Playground start screen overflows horizontally at 390px by ${overflow}px`);
      await p.goto(WEB + '/new?preset=jsonb-filter');
      await p.getByText(/● Postgres \d+/).waitFor({ timeout: 60_000 });
      await run(p);
      overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) throw new Error(`Playground overflows horizontally at 390px by ${overflow}px`);
      await shot('playground-phone');
      await ctx.close();
    }
  } finally {
    await browser.close();
    web.kill('SIGTERM');
    api.kill('SIGTERM'); // graceful: e2e-server stops mongod and removes its data dir
  }
  console.log(`Screenshots written to ${path.relative(ROOT, OUT)}/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
