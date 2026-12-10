import type { ReactNode } from 'react';
import type { RunResult } from '../runner/engine';
import { MAX_RESULT_SETS, MAX_ROWS } from '../runner/format';
import type { ResultSet, RunError, Timings } from '../runner/types';
import type { RunState } from '../runner/useEngine';
import { stagger } from '../stagger';

// Everything below the editors: idle hint, running state, error, or result sets.
export function ResultsPanel({ run, runKey }: { run: RunState; runKey: string }) {
  if (run.state === 'idle') return <Idle runKey={runKey} />;
  if (run.state === 'running') return <Message>Running…</Message>;
  return <Finished result={run.result} />;
}

export function TimingLine({ timings }: { timings: Timings }) {
  const parts = Object.entries(timings).map(([phase, ms]) => `${phase} ${formatMs(ms)}`);
  return parts.length ? <span>{parts.join(' · ')}</span> : null;
}

function Idle({ runKey }: { runKey: string }) {
  return (
    <Message>
      Press <span className="text-signal-soft">Run</span> <span className="kbd">{runKey}</span> to execute schema, seed and
      query in a brand-new Postgres. It runs inside this tab; no SQL leaves your browser.
    </Message>
  );
}

function Message({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-[12px] leading-relaxed text-chalk-dim">{children}</p>;
}

function Finished({ result }: { result: RunResult }) {
  if ('cancelled' in result) {
    return <Message>Stopped. That Postgres instance was thrown away; the next run starts clean.</Message>;
  }
  if (!result.ok) return <ErrorReport error={result.error} />;
  if (result.results.length === 0) {
    return <Message>Ran without errors. The query pane returned no result sets.</Message>;
  }
  return (
    <div className="divide-y divide-dashed divide-rule">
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

const PHASE_NAMES: Record<RunError['phase'], string> = {
  schema: 'Schema',
  seed: 'Seed',
  query: 'Query',
  engine: 'Postgres',
};

function ErrorReport({ error }: { error: RunError }) {
  const where = error.line ? `${PHASE_NAMES[error.phase]}, line ${error.line}` : PHASE_NAMES[error.phase];
  return (
    <div role="alert" className="m-3 border-l-2 border-fault bg-fault/8 px-4 py-3 font-code text-[12.5px]">
      <p className="label text-fault">
        {where} failed{error.code ? ` · SQLSTATE ${error.code}` : ''}
      </p>
      <p className="mt-1.5 text-chalk">{error.message}</p>
      {error.detail && <p className="mt-1 text-chalk-dim">{error.detail}</p>}
      {error.hint && <p className="mt-1 text-signal-soft">Hint: {error.hint}</p>}
    </div>
  );
}

function ResultBlock({ index, set }: { index: number; set: ResultSet }) {
  const isPlan = set.columns.length === 1 && set.columns[0] === 'QUERY PLAN';
  return (
    <div className="reveal" style={stagger(Math.min(index, 6))}>
      <p className="label flex flex-wrap gap-x-3 px-4 pt-3 pb-2">
        <span className="text-chalk">Statement {index + 1}</span>
        {set.command && <span>{set.command}</span>}
        <span>{describeCount(set)}</span>
      </p>
      {isPlan ? <Plan set={set} /> : set.columns.length > 0 && <Table set={set} />}
      {set.totalRows > MAX_ROWS && (
        <p className="px-4 py-2 text-[11px] text-signal-soft">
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
    <pre className="overflow-x-auto px-4 pb-4 font-code text-[12.5px] leading-relaxed text-chalk">
      {set.rows.map((row) => row[0]).join('\n')}
    </pre>
  );
}

function Table({ set }: { set: ResultSet }) {
  return (
    <div className="overflow-x-auto px-4 pb-4">
      <table className="w-full border-collapse font-code text-[12.5px]">
        <thead>
          <tr>
            {set.columns.map((column, i) => (
              <th
                key={i}
                scope="col"
                className="border-b border-rule py-1.5 pr-6 text-left font-normal whitespace-nowrap text-chalk-dim"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {set.rows.map((row, r) => (
            <tr key={r} className="hover:bg-ink-850/80">
              {row.map((cell, c) => (
                <td key={c} className="border-b border-dashed border-rule/60 py-1.5 pr-6 align-top whitespace-pre">
                  {cell === null ? <span className="text-chalk-faint italic">NULL</span> : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function formatMs(ms: number | undefined): string {
  if (ms === undefined) return '–';
  return ms < 10 ? `${ms.toFixed(1)} ms` : `${Math.round(ms)} ms`;
}
