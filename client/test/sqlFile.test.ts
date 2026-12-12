import { MAX_CHARS } from '@repodb/contract';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fromSqlFile, sqlFilename, toSqlFile } from '../src/core/sqlFile';

describe('sqlFile', () => {
  it('property: round-trips arbitrary SQL within MAX_CHARS when no marker lines appear', () => {
    const lineArb = fc
      .string({ maxLength: 60 })
      .map((s) => s.replace(/[\r\n]/g, ''))
      .filter((s) => !/^-- @repodb (?:schema|seed|query)$/.test(s));
    const fieldArb = fc.array(lineArb, { maxLength: 8 }).map((lines) => lines.join('\n'));

    fc.assert(
      fc.property(fieldArb, fieldArb, fieldArb, fc.string({ maxLength: 30 }), (schemaSql, seedSql, querySql, title) => {
        const input = { schemaSql, seedSql, querySql };
        const serialized = toSqlFile(input, title, new Date('2026-12-12T00:00:00Z'));
        const parsed = fromSqlFile(serialized);
        expect(parsed.ok).toBe(true);
        if (parsed.ok) {
          expect(parsed.input).toEqual(input);
        }
      }),
    );
  });

  it('imports a plain .sql file without markers into schemaSql with a note', () => {
    const raw = 'CREATE TABLE notes (id int);\n';
    const res = fromSqlFile(raw);
    expect(res).toEqual({
      ok: true,
      input: { schemaSql: raw, seedSql: '', querySql: '' },
      note: 'No @repodb markers found; imported into schema.sql.',
      findings: [],
    });
  });

  it('rejects files exceeding server field limits', () => {
    const huge = 'x'.repeat(MAX_CHARS.schemaSql + 1);
    const res = fromSqlFile(huge);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).toContain('limit');
    }

    const hugeQuery = toSqlFile({ schemaSql: '', seedSql: '', querySql: 'q'.repeat(MAX_CHARS.querySql + 1) }, 'Too big');
    expect(fromSqlFile(hugeQuery).ok).toBe(false);
  });

  it('scans imported SQL and slugifies filenames', () => {
    const res = fromSqlFile("INSERT INTO k VALUES ('AKIAABCDEFGHIJKLMNOP');");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.findings.some((f) => f.severity === 'BLOCK')).toBe(true);
    }
    expect(sqlFilename('JSONB Filtering & Demos!')).toBe('jsonb-filtering-demos.sql');
    expect(sqlFilename('')).toBe('blueprint.sql');
  });
});
