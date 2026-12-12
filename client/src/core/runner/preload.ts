import dataUrl from '@electric-sql/pglite/pglite.data?url';
import wasmUrl from '@electric-sql/pglite/pglite.wasm?url';
import workerUrl from './worker.ts?worker&url';

let preloaded = false;

/**
 * Warms the browser cache for the worker script and PGlite WASM/data assets on
 * user intent (hover/focus of a playground CTA or dashboard mount) without booting Postgres.
 */
export function preloadEngine(): void {
  if (preloaded || typeof fetch !== 'function') return;
  preloaded = true;
  for (const url of [workerUrl, wasmUrl, dataUrl]) {
    void fetch(url).catch(() => {});
  }
}
