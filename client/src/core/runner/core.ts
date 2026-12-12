import type { PGlite, Results } from '@electric-sql/pglite';
import { formatCell, MAX_RESULT_SETS, MAX_ROWS, positionToLine } from './format';
import {
  PHASES,
  type Catalog,
  type CatalogTable,
  type Phase,
  type ResultSet,
  type RunError,
  type RunInput,
  type RunOutcome,
  type Timings,
} from './types';

// int8 (oid 20) would be parsed into a JS number and lose precision above 2^53.
// Keep Postgres' own text instead. numeric already arrives as text.
const PARSERS = { 20: (text: string) => text };

const CATALOG_SQL = `
SELECT c.table_name, c.column_name, c.data_type, c.is_nullable = 'YES' AS is_nullable, c.column_default
FROM information_schema.columns c
JOIN information_schema.tables t
  ON t.table_schema = c.table_schema AND t.table_name = c.table_name
WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
ORDER BY c.table_name, c.ordinal_position;

SELECT cl.relname AS table_name, pg_get_constraintdef(con.oid) AS def
FROM pg_constraint con
JOIN pg_class cl ON cl.oid = con.conrelid
JOIN pg_namespace ns ON ns.oid = cl.relnamespace
WHERE ns.nspname = 'public' AND con.contype IN ('p', 'f', 'u')
ORDER BY cl.relname, con.conname;

SELECT tablename AS table_name, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;
`;

async function readCatalog(db: PGlite): Promise<Catalog> {
  const sets = (await db.exec(CATALOG_SQL, { rowMode: 'array' })) as Results<unknown[]>[];
  const byName = new Map<string, CatalogTable>();
  const ensure = (name: string): CatalogTable => {
    let table = byName.get(name);
    if (!table) {
      table = { name, columns: [], constraints: [], indexes: [] };
      byName.set(name, table);
    }
    return table;
  };

  for (const row of sets[0]?.rows ?? []) {
    const table = ensure(String(row[0]));
    table.columns.push({
      name: String(row[1]),
      type: String(row[2]),
      nullable: row[3] === true || row[3] === 't',
      default: row[4] === null || row[4] === undefined ? null : String(row[4]),
    });
  }
  for (const row of sets[1]?.rows ?? []) {
    const table = byName.get(String(row[0]));
    if (table) table.constraints.push(String(row[1]));
  }
  for (const row of sets[2]?.rows ?? []) {
    const table = byName.get(String(row[0]));
    if (table) table.indexes.push(String(row[1]));
  }

  return { tables: [...byName.values()] };
}

// Runs schema, then seed, then query against a fresh database. Used unchanged by the
// browser worker and by the Node golden tests, so the tests exercise the real code path.
export async function runScript(db: PGlite, input: RunInput): Promise<RunOutcome> {
  const timings: Timings = {};
  let queryResults: Results<unknown[]>[] = [];
  let catalog: Catalog | undefined;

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
      return catalog
        ? { ok: false, timings, error: toRunError(err, phase, sql), catalog }
        : { ok: false, timings, error: toRunError(err, phase, sql) };
    }
    timings[phase] = performance.now() - started;
    if (phase === 'seed') {
      catalog = await readCatalog(db);
    }
  }

  return {
    ok: true,
    timings,
    results: queryResults.slice(0, MAX_RESULT_SETS).map(toResultSet),
    totalSets: queryResults.length,
    catalog: catalog ?? { tables: [] },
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
