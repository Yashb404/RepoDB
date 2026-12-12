import { useCallback, useState } from 'react';
import type { RunResult } from '../runner/engine';
import type { RunInput } from '../runner/types';

export const MAX_RUN_HISTORY = 10;

export type RunHistoryEntry = {
  id: number;
  ranAt: string;
  input: RunInput;
  ok: boolean;
  rows: number;
  totalMs: number;
};

let nextId = 1;

export function makeRunHistoryEntry(input: RunInput, result: RunResult, ranAt = new Date().toISOString()): RunHistoryEntry {
  const timings = 'timings' in result ? Object.values(result.timings) : [];
  const totalMs = timings.reduce((sum, ms) => sum + (ms ?? 0), 0);
  const rows = result.ok ? result.results.reduce((sum, set) => sum + set.totalRows, 0) : 0;
  return {
    id: nextId++,
    ranAt,
    input: { schemaSql: input.schemaSql, seedSql: input.seedSql, querySql: input.querySql },
    ok: result.ok,
    rows,
    totalMs,
  };
}

export function appendRunHistory(prev: readonly RunHistoryEntry[], entry: RunHistoryEntry, cap = MAX_RUN_HISTORY): RunHistoryEntry[] {
  return [entry, ...prev].slice(0, cap);
}

export function useRunHistory() {
  const [history, setHistory] = useState<RunHistoryEntry[]>([]);

  const record = useCallback((input: RunInput, result: RunResult) => {
    setHistory((prev) => appendRunHistory(prev, makeRunHistoryEntry(input, result)));
  }, []);

  return { history, record };
}
