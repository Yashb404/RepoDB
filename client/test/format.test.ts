import { describe, expect, it } from 'vitest';
import { formatCell, MAX_CELL_CHARS, positionToLine } from '../src/core/runner/format';

describe('formatCell', () => {
  it.each([
    ['null', null, null],
    ['undefined', undefined, null],
    ['string', 'hello', 'hello'],
    ['number', 1.5, '1.5'],
    ['boolean', false, 'false'],
    ['bigint', 9007199254740993n, '9007199254740993'],
    ['Date', new Date('2026-01-02T03:04:05.000Z'), '2026-01-02T03:04:05.000Z'],
    ['bytea', new Uint8Array([0xde, 0xad, 0xbe, 0xef]), '\\xdeadbeef'],
    ['jsonb object', { a: 1, b: [true, null] }, '{"a":1,"b":[true,null]}'],
    ['array', [1, 2, 3], '[1,2,3]'],
  ])('%s', (_name, value, expected) => {
    expect(formatCell(value)).toBe(expected);
  });

  it('caps long text and marks it with an ellipsis', () => {
    const out = formatCell('x'.repeat(MAX_CELL_CHARS + 50));
    expect(out).toHaveLength(MAX_CELL_CHARS + 1);
    expect(out?.endsWith('…')).toBe(true);
  });

  it('caps huge bytea without hex-encoding all of it', () => {
    const out = formatCell(new Uint8Array(1_000_000));
    expect(out?.length).toBeLessThanOrEqual(MAX_CELL_CHARS + 1);
    expect(out?.startsWith('\\x0000')).toBe(true);
  });
});

describe('positionToLine', () => {
  const sql = 'select 1;\nselect nope\nfrom t;';
  it.each([
    ['first line', '1', 1],
    ['second line', '18', 2],
    ['third line', '24', 3],
  ])('%s', (_name, position, line) => {
    expect(positionToLine(sql, position)).toBe(line);
  });

  it.each([undefined, '', '0', '-3', 'abc', '1.5'])('returns null for %j', (position) => {
    expect(positionToLine(sql, position)).toBeNull();
  });
});
