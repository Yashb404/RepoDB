import type { ReactNode } from 'react';
import type { RunResult } from '../../core/runner/engine';
import { MAX_RESULT_SETS, MAX_ROWS } from '../../core/runner/format';
import type { ResultSet, RunError } from '../../core/runner/types';
import type { RunState } from '../../core/runner/useEngine';
import { RUN_KEY } from './RunControls';

/** Everything the last run produced: a hint, "running", the Postgres error, or every result set in order. */
export function Results({ run }: { run: RunState }) {
  if (run.state === 'idle') {
    return (
      <Message>
        Press <span className="font-medium text-fg">Run</span> <kbd className="kbd">{RUN_KEY}</kbd> to run schema, seed and
        query in a brand-new Postgres. It runs inside this tab; no SQL leaves your browser.
      </Message>
    );
  }
  if (run.state === 'running') return <Message>Running…</Message>;
  return <Finished result={run.result} />;
}

/** A one-line summary for the panel header, e.g. "2 statements · 6 rows". */
export function summarize(run: RunState): string | null {
  if (run.state !== 'finished') return null;
  const { result } = run;
  if ('cancelled' in result) return 'Stopped';
  if (!result.ok) return 'Error';
  const rows = result.results.reduce((sum, set) => sum + set.totalRows, 0);
  const sets = result.totalSets;
  return `${sets} statement${sets === 1 ? '' : 's'} · ${rows.toLocaleString()} row${rows === 1 ? '' : 's'}`;
}

function Message({ children }: { children: ReactNode }) {
  return <p className="max-w-2xl px-4 py-5 text-[13px] leading-relaxed text-fg-muted">{children}</p>;
}

function Finished({ result }: { result: RunResult }) {
  if ('cancelled' in result) {
    return <Message>Stopped. That Postgres instance was thrown away; the next run starts clean.</Message>;
  }
  if (!result.ok) return <ErrorReport error={result.error} />;
  if (result.results.length === 0) return <Message>Ran without errors. The query returned no result sets.</Message>;
  return (
    <div className="divide-y divide-border">
      {result.results.map((set, i) => (
        <ResultBlock key={i} index={i} set={set} />
      ))}
      {result.totalSets > MAX_RESULT_SETS && (
        <Message>
          Showing the first {MAX_RESULT_SETS} of {result.totalSets} result sets.
        </Message>
      )}
    </div>
  );
}

const PHASE_NAMES: Record<RunError['phase'], string> = { schema: 'Schema', seed: 'Seed', query: 'Query', engine: 'Postgres' };

function ErrorReport({ error }: { error: RunError }) {
  const where = error.line ? `${PHASE_NAMES[error.phase]}, line ${error.line}` : PHASE_NAMES[error.phase];
  return (
    <div role="alert" className="m-3 rounded-md border border-danger/40 bg-danger/8 px-4 py-3 font-code text-[12.5px]">
      <p className="font-sans text-xs font-semibold text-danger">
        {where} failed{error.code ? ` · SQLSTATE ${error.code}` : ''}
      </p>
      <p className="mt-1.5 text-fg">{error.message}</p>
      {error.detail && <p className="mt-1 text-fg-muted">{error.detail}</p>}
      {error.hint && <p className="mt-1 text-brand-fg">Hint: {error.hint}</p>}
    </div>
  );
}

function ResultBlock({ index, set }: { index: number; set: ResultSet }) {
  const isPlan = set.columns.length === 1 && set.columns[0] === 'QUERY PLAN';
  return (
    <div>
      <p className="sticky left-0 flex flex-wrap items-center gap-x-2.5 px-4 pt-3 pb-2 text-xs">
        <span className="font-medium text-fg">Statement {index + 1}</span>
        {set.command && (
          <span className="rounded border border-border bg-surface-2 px-1.5 py-px font-code text-[11px] text-fg-muted">{set.command}</span>
        )}
        <span className="text-fg-subtle">{describeCount(set)}</span>
      </p>
      {isPlan ? <Plan set={set} /> : set.columns.length > 0 && <Table set={set} />}
      {set.totalRows > MAX_ROWS && (
        <p className="px-4 py-2 text-xs text-warn">
          Showing the first {MAX_ROWS.toLocaleString()} of {set.totalRows.toLocaleString()} rows.
        </p>
      )}
    </div>
  );
}

function describeCount(set: ResultSet): string {
  if (set.columns.length > 0) return `${set.totalRows.toLocaleString()} ${set.totalRows === 1 ? 'row' : 'rows'}`;
  if (set.affectedRows) return `${set.affectedRows.toLocaleString()} affected`;
  return 'ok';
}

function Plan({ set }: { set: ResultSet }) {
  return (
    <pre className="mx-4 mb-4 overflow-x-auto rounded-md border border-border bg-surface-2 p-3 font-code text-[12px] leading-relaxed text-fg">
      {set.rows.map((row) => row[0]).join('\n')}
    </pre>
  );
}

function Table({ set }: { set: ResultSet }) {
  return (
    <div className="mx-4 mb-4 overflow-x-auto rounded-md border border-border">
      <table className="w-full border-collapse font-code text-[12.5px]">
        <thead>
          <tr className="bg-surface-2">
            <th scope="col" className="w-10 border-b border-border px-2 py-1.5 text-right font-normal text-fg-subtle">
              #
            </th>
            {set.columns.map((column, i) => (
              <th key={i} scope="col" className="border-b border-l border-border px-3 py-1.5 text-left font-medium whitespace-nowrap text-fg-muted">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {set.rows.map((row, r) => (
            <tr key={r} className="hover:bg-surface-2/70">
              <td className="border-b border-border/70 px-2 py-1.5 text-right align-top text-fg-subtle">{r + 1}</td>
              {row.map((cell, c) => (
                <td key={c} className="border-b border-l border-border/70 px-3 py-1.5 align-top whitespace-pre text-fg">
                  {cell === null ? <span className="text-fg-subtle italic">NULL</span> : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
