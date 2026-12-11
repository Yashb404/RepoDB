import type { RunError, RunInput, RunOutcome } from './types';

export type WorkerMessage =
  | { type: 'ready'; version: string }
  | { type: 'done'; outcome: RunOutcome }
  | { type: 'failed'; error: RunError };

export type EngineStatus =
  | { state: 'booting' }
  | { state: 'ready'; version: string }
  | { state: 'failed'; message: string };

export type RunResult = RunOutcome | { ok: false; cancelled: true };

// Owns the Web Workers that host Postgres. Keeps one "spare" worker booting in the
// background so Run starts instantly; every run uses a fresh worker and kills it after.
export class Engine {
  private spare: Worker | null = null;
  private everReady = false; // after the first ready, a spare booting is not news
  private broken = new WeakSet<Worker>(); // workers whose script failed to load
  private current: { worker: Worker; finish: (result: RunResult) => void } | null = null;
  private onStatus: (status: EngineStatus) => void;

  constructor(onStatus: (status: EngineStatus) => void) {
    this.onStatus = onStatus;
  }

  warm(): void {
    if (!this.spare) this.spare = this.spawn();
  }

  run(input: RunInput): Promise<RunResult> {
    this.cancel();
    const worker = this.spare ?? this.spawn();
    this.spare = null;
    if (this.broken.has(worker)) {
      // A worker whose script never loaded would never answer: fail now instead of hanging.
      worker.terminate();
      return Promise.resolve(engineError('Postgres failed to load in this browser'));
    }

    return new Promise<RunResult>((resolve) => {
      const finish = (result: RunResult) => {
        if (this.current?.worker !== worker) return; // already finished or cancelled
        this.current = null;
        worker.terminate(); // throw the database away
        resolve(result);
        this.warm(); // start booting the next fresh Postgres
      };
      this.current = { worker, finish };
      worker.addEventListener('message', (event: MessageEvent<WorkerMessage>) => {
        if (event.data.type === 'done') finish(event.data.outcome);
        if (event.data.type === 'failed') finish({ ok: false, timings: {}, error: event.data.error });
      });
      worker.addEventListener('error', (event) => finish(engineError(event.message)));
      worker.postMessage(input);
    });
  }

  // Stopping a runaway query = killing its worker. Postgres has no way to object.
  cancel(): void {
    this.current?.finish({ ok: false, cancelled: true });
  }

  dispose(): void {
    this.cancel();
    this.spare?.terminate();
    this.spare = null;
  }

  private spawn(): Worker {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    if (!this.everReady) this.onStatus({ state: 'booting' });
    worker.addEventListener('message', (event: MessageEvent<WorkerMessage>) => {
      if (event.data.type === 'ready') {
        this.everReady = true;
        this.onStatus({ state: 'ready', version: event.data.version });
      }
      if (event.data.type === 'failed') this.onStatus({ state: 'failed', message: event.data.error.message });
    });
    worker.addEventListener('error', (event) => {
      this.broken.add(worker);
      this.onStatus({ state: 'failed', message: event.message || 'Postgres failed to load' });
    });
    return worker;
  }
}

function engineError(message: string): RunOutcome {
  return {
    ok: false,
    timings: {},
    error: { phase: 'engine', message: message || 'Postgres crashed', code: null, detail: null, hint: null, line: null },
  };
}
