import { PGlite } from '@electric-sql/pglite';
import { afterEach, describe, expect, it } from 'vitest';
import { PRESETS } from '../src/core/presets';
import { runScript } from '../src/core/runner/core';
import { MAX_RESULT_SETS, MAX_ROWS } from '../src/core/runner/format';
import type { RunInput, RunOutcome } from '../src/core/runner/types';

// Golden tests: real Postgres (PGlite in Node), the same runScript the browser worker uses,
// exact expected output. A preset or feature that stops working fails here.

let db: PGlite | null = null;
afterEach(async () => {
  await db?.close();
  db = null;
});

async function run(input: Partial<RunInput>): Promise<RunOutcome> {
  db = await PGlite.create();
  return runScript(db, { schemaSql: '', seedSql: '', querySql: '', ...input });
}

async function runOk(input: Partial<RunInput>) {
  const outcome = await run(input);
  if (!outcome.ok) throw new Error(`expected success, got ${JSON.stringify(outcome.error)}`);
  return outcome;
}

function preset(id: string) {
  const found = PRESETS.find((p) => p.id === id);
  if (!found) throw new Error(`no preset ${id}`);
  return found;
}

describe('presets', () => {
  it('ships exactly the three documented presets', () => {
    expect(PRESETS.map((p) => p.id)).toEqual(['jsonb-filter', 'window-ranking', 'index-vs-seq']);
  });

  it('JSONB filtering returns the waterproof size-9 shoes and the per-color counts', async () => {
    const { results } = await runOk(preset('jsonb-filter'));
    expect(results).toHaveLength(2);
    expect(results[0]?.columns).toEqual(['name', 'color']);
    expect(results[0]?.rows).toEqual([
      ['Hiking boot', 'brown'],
      ['Trail runner', 'red'],
    ]);
    expect(results[1]?.rows).toEqual([
      ['red', '2'],
      ['blue', '1'],
      ['brown', '1'],
      ['yellow', '1'],
    ]);
  });

  it('window ranking shows rank() skipping after a tie and dense_rank() not', async () => {
    const { results } = await runOk(preset('window-ranking'));
    expect(results).toHaveLength(1);
    expect(results[0]?.columns).toEqual(['dept', 'name', 'salary', 'rank', 'dense_rank']);
    expect(results[0]?.rows).toEqual([
      ['Design', 'Hana', '112000', '1', '1'],
      ['Design', 'Ivan', '99000', '2', '2'],
      ['Engineering', 'Asha', '145000', '1', '1'],
      ['Engineering', 'Bilal', '132000', '2', '2'],
      ['Engineering', 'Chen', '132000', '2', '2'],
      ['Sales', 'Fatima', '104000', '1', '1'],
      ['Sales', 'Emeka', '98000', '2', '2'],
    ]);
  });

  it('EXPLAIN ANALYZE shows a sequential scan before the index and an index scan after', async () => {
    const { results } = await runOk(preset('index-vs-seq'));
    // EXPLAIN, CREATE INDEX, ANALYZE, EXPLAIN
    expect(results).toHaveLength(4);
    const plan = (i: number) => (results[i]?.rows ?? []).map((row) => row[0]).join('\n');
    expect(results[0]?.columns).toEqual(['QUERY PLAN']);
    expect(plan(0)).toMatch(/Seq Scan on events/);
    expect(plan(0)).not.toMatch(/Index/);
    expect(plan(0)).toMatch(/Execution Time: [\d.]+ ms/); // ANALYZE really executed it
    expect(plan(3)).toMatch(/Index Scan|Bitmap Index Scan/);
    expect(plan(3)).toMatch(/events_user_id_idx/);
  });
});

describe('runScript', () => {
  it('times every phase', async () => {
    const { timings } = await runOk({ schemaSql: 'create table t (x int);', seedSql: 'insert into t values (1);', querySql: 'select * from t;' });
    expect(Object.keys(timings)).toEqual(['schema', 'seed', 'query']);
    for (const ms of Object.values(timings)) expect(ms).toBeGreaterThanOrEqual(0);
  });

  it.each(['', '   \n', '-- only a comment'])('shows no result sets for an empty query pane (%j)', async (querySql) => {
    const outcome = await runOk({ querySql });
    expect(outcome.results).toEqual([]);
    expect(outcome.totalSets).toBe(0);
  });

  it('starts from an empty database every time', async () => {
    await runOk({ schemaSql: 'create table leftover (x int);' });
    await db?.close();
    const outcome = await run({ querySql: 'select * from leftover;' });
    expect(outcome.ok).toBe(false);
  });

  it('keeps bigint values exact above 2^53', async () => {
    const { results } = await runOk({ querySql: 'select 9007199254740993::bigint as big, 12.50::numeric as num;' });
    expect(results[0]?.rows).toEqual([['9007199254740993', '12.50']]);
  });

  it('keeps duplicate column names as separate columns', async () => {
    const { results } = await runOk({ querySql: 'select 1 as x, 2 as x;' });
    expect(results[0]?.columns).toEqual(['x', 'x']);
    expect(results[0]?.rows).toEqual([['1', '2']]);
  });

  it('formats NULL, jsonb, arrays, bytea and timestamps', async () => {
    const { results } = await runOk({
      querySql: `select null::text as n, '{"a": [1, 2]}'::jsonb as j, array[1, 2] as arr,
                        '\\xdead'::bytea as b, timestamptz '2026-01-02 03:04:05+00' as ts;`,
    });
    expect(results[0]?.rows).toEqual([[null, '{"a":[1,2]}', '[1,2]', '\\xdead', '2026-01-02T03:04:05.000Z']]);
  });

  it('reports the command and affected rows of non-SELECT statements', async () => {
    const { results } = await runOk({ schemaSql: 'create table t (x int);', querySql: 'insert into t values (1), (2);' });
    expect(results[0]).toMatchObject({ columns: [], rows: [], affectedRows: 2 });
  });

  it('caps rows per result set and reports the real total', async () => {
    const { results } = await runOk({ querySql: 'select g from generate_series(1, 5000) g;' });
    expect(results[0]?.rows).toHaveLength(MAX_ROWS);
    expect(results[0]?.totalRows).toBe(5000);
  });

  it('caps the number of result sets and reports the real total', async () => {
    const { results, totalSets } = await runOk({ querySql: 'select 1;'.repeat(MAX_RESULT_SETS + 5) });
    expect(results).toHaveLength(MAX_RESULT_SETS);
    expect(totalSets).toBe(MAX_RESULT_SETS + 5);
  });
});

describe('errors', () => {
  it('names the failing phase and line, with SQLSTATE and hint', async () => {
    const outcome = await run({
      schemaSql: 'create table t (x int);',
      seedSql: 'insert into t values (1);\ninsert into t values (2);\ninsert into t (y) values (3);',
    });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.error).toMatchObject({ phase: 'seed', code: '42703', line: 3 });
    expect(outcome.error.message).toMatch(/column "y" of relation "t" does not exist/);
    expect(Object.keys(outcome.timings)).toEqual(['schema', 'seed']); // query never ran
  });

  it('reports a schema error before running seed or query', async () => {
    const outcome = await run({ schemaSql: 'create tabel t (x int);', seedSql: 'select 1;' });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.error).toMatchObject({ phase: 'schema', code: '42601', line: 1 });
  });

  it('carries detail from constraint violations', async () => {
    const outcome = await run({
      schemaSql: 'create table t (id int primary key);',
      seedSql: 'insert into t values (1);',
      querySql: 'insert into t values (1);',
    });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.error).toMatchObject({ phase: 'query', code: '23505' });
    expect(outcome.error.detail).toMatch(/Key \(id\)=\(1\) already exists/);
  });
});
