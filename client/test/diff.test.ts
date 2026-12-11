import { applyPatch, type StructuredPatch } from 'diff';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { diffInputs, type FieldDiff } from '../src/core/diff';
import type { RunInput } from '../src/core/runner/types';

const BASE: RunInput = {
  schemaSql: 'CREATE TABLE t (id int);',
  seedSql: 'INSERT INTO t VALUES (1);',
  querySql: 'SELECT * FROM t;',
};

function toStructuredPatch(fd: FieldDiff): StructuredPatch {
  return {
    oldFileName: fd.field,
    newFileName: fd.field,
    oldHeader: '',
    newHeader: '',
    hunks: fd.hunks.map((h) => ({
      oldStart: h.oldStart,
      oldLines: h.oldLines,
      newStart: h.newStart,
      newLines: h.newLines,
      lines: h.lines.map((l) => `${l.kind === 'add' ? '+' : l.kind === 'del' ? '-' : ' '}${l.text}`),
    })),
  };
}

describe('diffInputs', () => {
  it('returns zero hunks and zero counts for identical inputs', () => {
    const res = diffInputs(BASE, BASE);
    expect(res.added).toBe(0);
    expect(res.removed).toBe(0);
    expect(res.fields.every((f) => f.hunks.length === 0)).toBe(true);
  });

  it('handles pure add, pure delete, and middle modification with context', () => {
    const base: RunInput = {
      schemaSql: '',
      seedSql: 'line1\nline2\nline3\n',
      querySql: 'line1\nline2\nline3\nline4\nline5\nline6\nline7\nline8\nline9\n',
    };
    const head: RunInput = {
      schemaSql: 'CREATE TABLE a (id int);\nCREATE TABLE b (id int);\n',
      seedSql: '',
      querySql: 'line1\nline2\nline3\nline4\nline5-edited\nline6\nline7\nline8\nline9\n',
    };

    const res = diffInputs(base, head, 2);
    expect(res.added).toBe(3);
    expect(res.removed).toBe(4);

    const schema = res.fields.find((f) => f.field === 'schemaSql')!;
    expect(schema.added).toBe(2);
    expect(schema.removed).toBe(0);

    const seed = res.fields.find((f) => f.field === 'seedSql')!;
    expect(seed.added).toBe(0);
    expect(seed.removed).toBe(3);

    const query = res.fields.find((f) => f.field === 'querySql')!;
    expect(query.hunks).toHaveLength(1);
    expect(query.hunks[0]!.lines.map((l) => [l.kind, l.text, l.oldNo, l.newNo])).toEqual([
      ['ctx', 'line3', 3, 3],
      ['ctx', 'line4', 4, 4],
      ['del', 'line5', 5, null],
      ['add', 'line5-edited', null, 5],
      ['ctx', 'line6', 6, 6],
      ['ctx', 'line7', 7, 7],
    ]);
  });

  it('normalizes CRLF to LF and handles trailing-newline differences cleanly', () => {
    const crlf: RunInput = { ...BASE, querySql: 'select 1;\r\nselect 2;\r\n' };
    const lf: RunInput = { ...BASE, querySql: 'select 1;\nselect 2;' };
    const res = diffInputs(crlf, lf);
    expect(res.added).toBe(0);
    expect(res.removed).toBe(0);
    expect(res.fields.find((f) => f.field === 'querySql')!.hunks).toEqual([]);
  });

  it('tracks accurate line numbers across multiple hunks', () => {
    const lines = Array.from({ length: 20 }, (_, i) => `row_${i + 1}`);
    const base = { ...BASE, querySql: lines.join('\n') + '\n' };
    const edited = [...lines];
    edited[1] = 'row_2_changed';
    edited[17] = 'row_18_changed';
    const head = { ...BASE, querySql: edited.join('\n') + '\n' };

    const query = diffInputs(base, head, 1).fields.find((f) => f.field === 'querySql')!;
    expect(query.hunks).toHaveLength(2);
    expect(query.hunks[0]!.oldStart).toBe(1);
    expect(query.hunks[1]!.oldStart).toBe(17);
    expect(query.hunks[1]!.lines.find((l) => l.kind === 'del')?.oldNo).toBe(18);
    expect(query.hunks[1]!.lines.find((l) => l.kind === 'add')?.newNo).toBe(18);
  });

  it('property: applying generated hunks to normalized base yields normalized head', () => {
    const sqlArb = fc.array(fc.string({ minLength: 0, maxLength: 40 }).map((s) => s.replace(/[\r\n]/g, ' ')), {
      minLength: 0,
      maxLength: 30,
    }).map((arr) => arr.join('\n'));

    fc.assert(
      fc.property(sqlArb, sqlArb, (baseSql, headSql) => {
        const diff = diffInputs({ ...BASE, querySql: baseSql }, { ...BASE, querySql: headSql });
        const q = diff.fields.find((f) => f.field === 'querySql')!;
        const norm = (s: string) => {
          const lf = s.replace(/\r\n/g, '\n');
          return lf === '' || lf.endsWith('\n') ? lf : `${lf}\n`;
        };
        const patched = applyPatch(norm(baseSql), toStructuredPatch(q));
        expect(patched).toBe(norm(headSql));
      }),
      { numRuns: 50 },
    );
  });
});
