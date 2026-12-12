import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { toCsv, toMarkdown } from '../src/core/export';
import type { ResultSet } from '../src/core/runner/types';

function parseRfc4180(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let i = 0;
  let inQuotes = false;

  while (i < csv.length) {
    const ch = csv[i]!;
    if (inQuotes) {
      if (ch === '"' && csv[i + 1] === '"') {
        field += '"';
        i += 2;
      } else if (ch === '"') {
        inQuotes = false;
        i += 1;
      } else {
        field += ch;
        i += 1;
      }
    } else if (ch === '"' && field === '') {
      inQuotes = true;
      i += 1;
    } else if (ch === ',') {
      row.push(field);
      field = '';
      i += 1;
    } else if (ch === '\r' && csv[i + 1] === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 2;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else {
      field += ch;
      i += 1;
    }
  }
  if (field !== '' || row.length > 0 || csv.endsWith('\r\n')) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

describe('export formatters', () => {
  it('formats CSV with RFC 4180 quoting, CRLF line endings, empty NULLs, unicode, and empty rows', () => {
    const set: ResultSet = {
      command: 'SELECT',
      columns: ['a,b', 'quote"col', 'notes'],
      rows: [
        ['hello, world', 'say "hi"', 'line1\nline2'],
        [null, '日本語 🐘', 'cr\rline'],
      ],
      totalRows: 2,
      affectedRows: null,
    };

    expect(toCsv(set)).toBe(
      '"a,b","quote""col",notes\r\n"hello, world","say ""hi""","line1\nline2"\r\n,日本語 🐘,"cr\rline"',
    );

    const empty: ResultSet = {
      command: 'SELECT',
      columns: ['id', 'name'],
      rows: [],
      totalRows: 0,
      affectedRows: null,
    };
    expect(toCsv(empty)).toBe('id,name');
  });

  it('formats Markdown tables escaping pipes/newlines/NULL and appending cap note when truncated', () => {
    const set: ResultSet = {
      command: 'SELECT',
      columns: ['name', 'note'],
      rows: [
        ['a|b', 'x\ny'],
        [null, 'z\r\nw'],
      ],
      totalRows: 50,
      affectedRows: null,
    };

    expect(toMarkdown(set)).toBe(
      '| name | note |\n| --- | --- |\n| a\\|b | x<br>y |\n| NULL | z<br>w |\n\n_2 of 50 rows shown_',
    );
    expect(toCsv(set)).not.toContain('50');
  });

  it('property: RFC 4180 parser round-trips arbitrary cells from toCsv', () => {
    const cell = fc.oneof(fc.constant(null), fc.string({ maxLength: 40 }));
    const colName = fc.string({ minLength: 1, maxLength: 20 });
    fc.assert(
      fc.property(fc.array(colName, { minLength: 1, maxLength: 5 }), fc.array(fc.array(cell, { minLength: 1, maxLength: 5 }), { maxLength: 8 }), (cols, rawRows) => {
        const rows = rawRows.map((r) => cols.map((_, idx) => r[idx % r.length] ?? null));
        const set: ResultSet = {
          command: 'SELECT',
          columns: cols,
          rows,
          totalRows: rows.length,
          affectedRows: null,
        };
        const parsed = parseRfc4180(toCsv(set));
        expect(parsed[0]).toEqual(cols);
        expect(parsed.slice(1)).toEqual(rows.map((r) => r.map((v) => v ?? '')));
      }),
    );
  });
});
