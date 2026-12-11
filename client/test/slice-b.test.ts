import { describe, expect, it } from 'vitest';
import { ApiError, toApiError } from '../src/core/api';
import { parseOwned } from '../src/core/ownership';
import { blueprintPath, parseRoute } from '../src/core/route';
import { scanInput } from '../src/core/secrets';
import { timeUntil } from '../src/core/time';

const SLUG = 'abcdefghijklmnopqrstu'; // 21 characters
const TOKEN = 'A'.repeat(43);

describe('parseRoute', () => {
  it.each([
    ['/', '', { page: 'landing' }],
    [`/b/${SLUG}`, '', { page: 'blueprint', slug: SLUG, tab: 'sql', rev: null }],
    [`/b/${SLUG}/`, '', { page: 'blueprint', slug: SLUG, tab: 'sql', rev: null }],
    [`/b/${SLUG}`, '?rev=3', { page: 'blueprint', slug: SLUG, tab: 'sql', rev: 3 }],
    [`/b/${SLUG}`, '?rev=0', { page: 'blueprint', slug: SLUG, tab: 'sql', rev: null }],
    [`/b/${SLUG}`, '?rev=abc', { page: 'blueprint', slug: SLUG, tab: 'sql', rev: null }],
    [`/b/${SLUG}`, '?rev=1e3', { page: 'blueprint', slug: SLUG, tab: 'sql', rev: null }],
    ['/b/short', '', { page: 'missing' }],
    [`/b/${SLUG}x`, '', { page: 'missing' }],
    ['/admin', '', { page: 'missing' }],
  ])('%s%s', (pathname, search, expected) => {
    expect(parseRoute(pathname, search)).toEqual(expected);
  });

  it('builds paths that parse back to the same route', () => {
    expect(parseRoute(blueprintPath(SLUG), '')).toEqual({ page: 'blueprint', slug: SLUG, tab: 'sql', rev: null });
    const withRev = new URL(blueprintPath(SLUG, 7), 'http://x');
    expect(parseRoute(withRev.pathname, withRev.search)).toEqual({ page: 'blueprint', slug: SLUG, tab: 'sql', rev: 7 });
  });
});

describe('toApiError', () => {
  it('reads the server error shape', () => {
    const err = toApiError(422, { error: { code: 'SECRET_DETECTED', message: 'no', details: [{ field: 'seedSql', rule: 'r', line: 2 }], requestId: 'x' } });
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'SECRET_DETECTED', status: 422, message: 'no', details: [{ field: 'seedSql', rule: 'r', line: 2 }] });
  });

  it.each([null, 'oops', {}, { error: 'x' }, { error: { code: 1, message: 'm' } }])('falls back to a generic error for %j', (body) => {
    expect(toApiError(502, body)).toMatchObject({ code: 'INTERNAL', status: 502 });
  });
});

describe('parseOwned', () => {
  const good = { token: TOKEN, title: 'T', savedAt: '2026-12-11T00:00:00.000Z' };

  it('round-trips well-formed entries', () => {
    expect(parseOwned(JSON.stringify({ [SLUG]: good }))).toEqual({ [SLUG]: good });
  });

  it.each([null, '', 'not json', '[]', '"string"', '42', 'null'])('returns nothing for %j', (raw) => {
    expect(parseOwned(raw)).toEqual({});
  });

  it('drops malformed entries and keeps the good ones', () => {
    const raw = JSON.stringify({
      [SLUG]: good,
      shortToken: { ...good, token: 'abc' },
      objectToken: { ...good, token: { $gt: '' } },
      missingTitle: { token: TOKEN, savedAt: good.savedAt },
      nothing: null,
    });
    expect(Object.keys(parseOwned(raw))).toEqual([SLUG]);
  });
});

describe('scanInput', () => {
  it('reports pane, line and severity, never the secret itself', () => {
    const findings = scanInput({ schemaSql: '', seedSql: "select 1;\ninsert into k values ('AKIAABCDEFGHIJKLMNOP');", querySql: '' });
    expect(findings).toEqual([{ field: 'seedSql', rule: 'aws-access-key-id', line: 2, severity: 'BLOCK' }]);
    expect(JSON.stringify(findings)).not.toContain('AKIA');
  });

  it('finds nothing in the presets-style SQL', () => {
    expect(scanInput({ schemaSql: 'create table t (id uuid);', seedSql: "insert into t values ('6f1c3a2e-8b4d-4f1a-9c3e-2d5b7a9e1f00');", querySql: 'select * from t;' })).toEqual([]);
  });
});

describe('timeUntil', () => {
  const now = Date.parse('2026-12-11T00:00:00Z');
  const at = (ms: number) => new Date(now + ms).toISOString();
  it.each([
    [30 * 1000, 'in 1 minute'],
    [45 * 60_000, 'in 45 minutes'],
    [3 * 3600_000, 'in 3 hours'],
    [7 * 86400_000, 'in 7 days'],
    [-1000, 'now'],
  ])('%i ms → %s', (ms, expected) => {
    expect(timeUntil(at(ms), now)).toBe(expected);
  });
  it('handles a bad date', () => expect(timeUntil('nope', now)).toBe('unknown'));
});
