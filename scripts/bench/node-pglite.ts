import os from 'node:os';
import { PGlite } from '@electric-sql/pglite';
import { PRESETS } from '../../client/src/core/presets.js';
import { runScript } from '../../client/src/core/runner/core.js';

const RUNS = 10;

function percentile(sorted: number[], p: number): number {
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))] ?? 0;
}

function summarize(label: string, samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  const med = percentile(sorted, 50);
  const p90 = percentile(sorted, 90);
  console.log(`${label.padEnd(24)} runs=${samples.length}  median=${med.toFixed(1)} ms  p90=${p90.toFixed(1)} ms`);
}

async function main() {
  const createMs: number[] = [];
  const select1Ms: number[] = [];
  const presetMs: Record<string, number[]> = Object.fromEntries(PRESETS.map((p) => [p.id, []]));

  for (let i = 0; i < RUNS; i++) {
    const t0 = performance.now();
    const db = await PGlite.create();
    createMs.push(performance.now() - t0);

    const t1 = performance.now();
    await db.exec('SELECT 1;');
    select1Ms.push(performance.now() - t1);
    await db.close();

    for (const preset of PRESETS) {
      const pdb = await PGlite.create();
      const tp = performance.now();
      const outcome = await runScript(pdb, preset);
      const elapsed = performance.now() - tp;
      await pdb.close();
      if (!outcome.ok) {
        throw new Error(`Preset ${preset.id} failed: ${outcome.error.message}`);
      }
      presetMs[preset.id]?.push(elapsed);
    }
  }

  console.log(`Date: ${new Date().toISOString()}`);
  console.log(`Node: ${process.version} | OS: ${os.type()} ${os.release()} | CPU: ${os.cpus()[0]?.model ?? 'unknown'} (${os.cpus().length} cores) | RAM: ${(os.totalmem() / 1024 ** 3).toFixed(1)} GiB\n`);

  summarize('PGlite.create()', createMs);
  summarize('First SELECT 1', select1Ms);
  for (const preset of PRESETS) {
    summarize(`preset:${preset.id}`, presetMs[preset.id] ?? []);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
