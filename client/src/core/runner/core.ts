import type { PGlite, Results } from '@electric-sql/pglite';
import { formatCell, MAX_RESULT_SETS, MAX_ROWS, positionToLine } from './format';
import { PHASES, type Phase, type ResultSet, type RunError, type RunInput, type RunOutcome, type Timings } from './types';

// int8 (oid 20) would be parsed into a JS number and lose precision above 2^53.
// Keep Postgres' own text instead. numeric already arrives as text.
const PARSERS = { 20: (text: string) => text };

// Runs schema, then seed, then query against a fresh database. Used unchanged by the
// browser worker and by the Node golden tests, so the tests exercise the real code path.
export async function runScript(db: PGlite, input: RunInput): Promise<RunOutcome> {
  const timings: Timings = {};
  let queryResults: Results<unknown[]>[] = [];

  for (const phase of PHASES) {
    const sql = sqlFor(input, phase);
    const started = performance.now();
    try {
      const results = await db.exec(sql, { rowMode: 'array', parsers: PARSERS });
      // A pane holding only comments or whitespace yields an "empty query" response with
      // no command and no columns. Every real statement reports a command.
      if (phase === 'query') {
        queryResults = (results as Results<unknown[]>[]).filter((r) => r.command !== undefined || r.fields.length > 0);
      }
    } catch (err) {
      timings[phase] = performance.now() - started;
      return { ok: false, timings, error: toRunError(err, phase, sql) };
    }
    timings[phase] = performance.now() - started;
  }

  return {
    ok: true,
    timings,
    results: queryResults.slice(0, MAX_RESULT_SETS).map(toResultSet),
    totalSets: queryResults.length,
  };
}

function sqlFor(input: RunInput, phase: Phase): string {
  if (phase === 'schema') return input.schemaSql;
  if (phase === 'seed') return input.seedSql;
  return input.querySql;
}

function toResultSet(result: Results<unknown[]>): ResultSet {
  return {
    command: result.command ?? null,
    columns: result.fields.map((field) => field.name),
    rows: result.rows.slice(0, MAX_ROWS).map((row) => row.map(formatCell)),
    totalRows: result.rows.length,
    affectedRows: result.affectedRows ?? null,
  };
}

// Postgres errors carry SQLSTATE, detail, hint and position. Copy them into a plain
// object: Error subclasses lose their extra fields when posted out of a worker.
export function toRunError(err: unknown, phase: RunError['phase'], sql: string): RunError {
  const e = (err ?? {}) as { message?: unknown; code?: unknown; detail?: unknown; hint?: unknown; position?: unknown };
  const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);
  return {
    phase,
    message: text(e.message) ?? String(err),
    code: text(e.code),
    detail: text(e.detail),
    hint: text(e.hint),
    line: positionToLine(sql, typeof e.position === 'string' ? e.position : undefined),
  };
}
