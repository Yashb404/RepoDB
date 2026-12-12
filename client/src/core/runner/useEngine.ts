import { useCallback, useEffect, useRef, useState } from 'react';
import { HAS_RUN_KEY } from '../dashboard';
import { useRunHistory } from '../hooks/useRunHistory';
import { Engine, type EngineStatus, type RunResult } from './engine';
import type { RunInput } from './types';

export type RunState =
  | { state: 'idle' }
  | { state: 'running'; startedAt: number }
  | { state: 'finished'; result: RunResult; finishedAt: number };

// React wrapper around Engine: boots Postgres on mount, exposes run/cancel and status.
export type EngineApi = ReturnType<typeof useEngine>;

export function useEngine() {
  const engine = useRef<Engine | null>(null);
  const [status, setStatus] = useState<EngineStatus>({ state: 'booting' });
  const [run, setRun] = useState<RunState>({ state: 'idle' });
  const { history, record } = useRunHistory();

  useEffect(() => {
    const created = new Engine(setStatus);
    engine.current = created;
    created.warm();
    return () => created.dispose();
  }, []);

  const start = useCallback(
    async (input: RunInput) => {
      if (!engine.current) return;
      setRun({ state: 'running', startedAt: performance.now() });
      const result = await engine.current.run(input);
      if (result.ok) {
        try {
          window.localStorage.setItem(HAS_RUN_KEY, '1');
        } catch {
          // Storage unavailable
        }
      }
      record(input, result);
      setRun({ state: 'finished', result, finishedAt: performance.now() });
    },
    [record],
  );

  const cancel = useCallback(() => engine.current?.cancel(), []);

  return { status, run, history, start, cancel };
}
