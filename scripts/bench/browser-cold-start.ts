import { spawn, type ChildProcess } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { chromium, type Browser } from '@playwright/test';

const RUNS = Number(process.env.RUNS ?? 10);
const PORT = 4174;
const BASE_URL = `http://localhost:${PORT}/`;
// The landing page never loads Postgres (D76), so the engine is measured on the playground preset URL.
const PLAYGROUND_URL = `${BASE_URL}new?preset=jsonb-filter`;

function percentile(sorted: number[], p: number): number {
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))] ?? 0;
}

function summarize(label: string, samples: number[], unit = 'ms') {
  const sorted = [...samples].sort((a, b) => a - b);
  const med = percentile(sorted, 50);
  const p90 = percentile(sorted, 90);
  console.log(`${label.padEnd(32)} runs=${samples.length}  median=${med.toFixed(1)} ${unit}  p90=${p90.toFixed(1)} ${unit}`);
}

async function startPreview(): Promise<ChildProcess> {
  const clientDir = path.resolve(import.meta.dirname, '../../client');
  const proc = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
    cwd: clientDir,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('vite preview timed out')), 15_000);
    const onData = (chunk: Buffer) => {
      if (chunk.toString().includes('Local:')) {
        clearTimeout(timer);
        resolve();
      }
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`vite preview exited early with code ${code}`));
    });
  });

  return proc;
}

async function measureSuite(browser: Browser, throttled: boolean) {
  const engineReadyMs: number[] = [];
  const firstResultMs: number[] = [];
  const warmResultMs: number[] = [];
  const bytesTransferred: number[] = [];

  for (let i = 0; i < RUNS; i++) {
    const context = await browser.newContext();
    const page = await context.newPage();
    let totalBytes = 0;
    const bodyPromises: Promise<void>[] = [];

    if (throttled) {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        downloadThroughput: (9 * 1000 * 1000) / 8,
        uploadThroughput: (9 * 1000 * 1000) / 8,
        latency: 40,
      });
      // page.on('response') captures both main-thread and Web Worker fetches (WASM + .data).
      page.on('response', (res) => {
        bodyPromises.push(
          res.body().then((buf) => {
            totalBytes += buf.byteLength;
          }).catch(() => {}),
        );
      });
    }

    const t0 = performance.now();
    await page.goto(PLAYGROUND_URL);
    await page.getByText(/● Postgres \d+/).waitFor({ state: 'visible', timeout: 60_000 });
    engineReadyMs.push(performance.now() - t0);

    await page.getByRole('button', { name: /^▶ Run/ }).click();
    await page.getByRole('table').first().waitFor({ state: 'visible', timeout: 60_000 });
    firstResultMs.push(performance.now() - t0);
    if (throttled) {
      await Promise.all(bodyPromises);
      bytesTransferred.push(totalBytes);
    }

    // Warm reload in the same browser context (HTTP cache warm)
    const tWarm = performance.now();
    await page.reload();
    await page.getByText(/● Postgres \d+/).waitFor({ state: 'visible', timeout: 60_000 });
    await page.getByRole('button', { name: /^▶ Run/ }).click();
    await page.getByRole('table').first().waitFor({ state: 'visible', timeout: 60_000 });
    warmResultMs.push(performance.now() - tWarm);

    await context.close();
  }

  console.log(`\n=== ${throttled ? 'Throttled (9 Mbit/s, 40 ms RTT)' : 'Unthrottled (localhost)'} ===`);
  summarize('Navigation -> engine ready', engineReadyMs);
  summarize('Navigation -> first result', firstResultMs);
  summarize('Warm reload -> first result', warmResultMs);
  if (throttled) {
    const mb = bytesTransferred.map((b) => b / (1024 * 1024));
    summarize('Transferred (cold)', mb, 'MB');
  }
}

/** Landing page: time to the hero heading, bytes it pulls in, and proof it fetches no wasm or worker. */
async function measureLanding(browser: Browser) {
  const headingMs: number[] = [];
  const kb: number[] = [];
  let engineRequests = 0;
  for (let i = 0; i < RUNS; i++) {
    const context = await browser.newContext();
    const page = await context.newPage();
    let total = 0;
    const bodies: Promise<void>[] = [];
    page.on('request', (req) => {
      if (req.url().includes('.wasm') || req.url().includes('worker')) engineRequests++;
    });
    page.on('response', (res) => {
      bodies.push(res.body().then((b) => void (total += b.byteLength)).catch(() => {}));
    });
    const t0 = performance.now();
    await page.goto(BASE_URL);
    await page.getByRole('heading', { level: 1 }).waitFor({ state: 'visible', timeout: 30_000 });
    headingMs.push(performance.now() - t0);
    await page.waitForLoadState('networkidle');
    await Promise.all(bodies);
    kb.push(total / 1024);
    await context.close();
  }
  console.log('\n=== Landing page (localhost) ===');
  summarize('Navigation -> hero heading', headingMs);
  summarize('Transferred (uncompressed)', kb, 'KB');
  console.log(`Postgres wasm/worker requests: ${engineRequests}`);
}

/** Measures landing -> click "Open the playground" -> first result, with and without a 300 ms hover first. */
async function measurePreload(browser: Browser) {
  const directMs: number[] = [];
  const hoverMs: number[] = [];

  for (let i = 0; i < RUNS; i++) {
    for (const withHover of [false, true]) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(BASE_URL);
      const link = page.getByRole('link', { name: 'Open the playground' });
      await link.waitFor({ state: 'visible', timeout: 30_000 });
      if (withHover) {
        await link.hover();
        await page.waitForTimeout(300);
      }
      const t0 = performance.now();
      await link.click();
      await page.getByText(/● Postgres \d+/).waitFor({ state: 'visible', timeout: 60_000 });
      await page.getByRole('button', { name: /^▶ Run/ }).click();
      await page.getByRole('table').first().waitFor({ state: 'visible', timeout: 60_000 });
      (withHover ? hoverMs : directMs).push(performance.now() - t0);
      await context.close();
    }
  }

  console.log('\n=== Landing -> playground preload comparison (localhost) ===');
  summarize('Click -> first result', directMs);
  summarize('Hover 300 ms -> click -> result', hoverMs);
}

async function main() {
  const preview = await startPreview();
  const browser = await chromium.launch();
  try {
    console.log(`Date: ${new Date().toISOString()}`);
    console.log(`Node: ${process.version} | Chrome: ${browser.version()} | OS: ${os.type()} ${os.release()} | CPU: ${os.cpus()[0]?.model ?? 'unknown'} (${os.cpus().length} cores) | RAM: ${(os.totalmem() / 1024 ** 3).toFixed(1)} GiB`);
    await measureLanding(browser);
    await measurePreload(browser);
    await measureSuite(browser, false);
    await measureSuite(browser, true);
  } finally {
    await browser.close();
    preview.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
