import { PGlite } from '@electric-sql/pglite';
import { runScript, toRunError } from './core';
import type { RunInput } from './types';
import type { WorkerMessage } from './engine';

// One worker = one Postgres = one run. The page starts this worker ahead of time,
// so Postgres is usually booted before the user presses Run. Afterwards the page
// terminates the worker, which throws the whole database away.

// The client tsconfig uses the DOM lib, whose global postMessage is the window version.
// In a worker the right signature is the Worker one.
const post = (message: WorkerMessage) => (self as unknown as Worker).postMessage(message);

const ready = PGlite.create().then(async (db) => {
  const { rows } = await db.query<{ version: string }>("select current_setting('server_version') as version");
  post({ type: 'ready', version: rows[0]?.version ?? 'unknown' });
  return db;
});
ready.catch((err: unknown) => post({ type: 'failed', error: toRunError(err, 'engine', '') }));

self.onmessage = async (event: MessageEvent<RunInput>) => {
  try {
    const db = await ready;
    post({ type: 'done', outcome: await runScript(db, event.data) });
  } catch (err) {
    post({ type: 'failed', error: toRunError(err, 'engine', '') });
  }
};
