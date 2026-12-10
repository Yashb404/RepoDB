import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hasBlocking, RULES, scan } from '../src/index.js';

// Test inputs are assembled from parts so this file itself never contains
// a literal that looks like a real credential.
const AWS_KEY_ID = 'AKIA' + 'IOSFODNN7EXAMPLE'; // AWS's documented example id
const PEM_HEADER = '-----BEGIN ' + 'RSA PRIVATE KEY-----';
const JWT = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U'].join('.');

function rulesHit(text: string): string[] {
  return scan(text).map((f) => f.rule);
}

describe('BLOCK rules', () => {
  it('flags an AWS access key id', () => {
    expect(rulesHit(`INSERT INTO cfg VALUES ('${AWS_KEY_ID}');`)).toEqual(['aws-access-key-id']);
  });

  it('flags a private key header', () => {
    expect(rulesHit(`-- ${PEM_HEADER}`)).toEqual(['private-key']);
    expect(rulesHit('-----BEGIN ' + 'OPENSSH PRIVATE KEY-----')).toEqual(['private-key']);
    expect(rulesHit('-----BEGIN ' + 'PRIVATE KEY-----')).toEqual(['private-key']);
  });

  it('flags a URI with embedded credentials', () => {
    expect(rulesHit("SELECT dblink_connect('postgres://admin:hunter2@db.internal:5432/app');")).toEqual(['credential-uri']);
    expect(rulesHit('mongodb+srv://user:pa55@cluster0.example.net')).toEqual(['credential-uri']);
  });

  it('is marked BLOCK so the server can refuse it', () => {
    expect(hasBlocking(scan(AWS_KEY_ID))).toBe(true);
  });
});

describe('WARN rules', () => {
  it('flags a JWT-shaped token', () => {
    expect(rulesHit(`UPDATE sessions SET token = '${JWT}';`)).toEqual(['jwt']);
  });

  it('flags a high-entropy token', () => {
    // Fixed, not random: a random draw lacks a digit ~0.1% of the time, which would make the test flaky.
    const token = 'q8Vt2LmZ0rXa7KpW' + '3nBy6HcD1sFj4GuE5wRo9TiN';
    expect(rulesHit(`INSERT INTO api_keys VALUES ('${token}');`)).toEqual(['high-entropy-token']);
  });

  it('is not BLOCK', () => {
    expect(hasBlocking(scan(JWT))).toBe(false);
  });
});

describe('true negatives', () => {
  it.each([
    ['empty text', ''],
    ['ordinary DDL', 'CREATE TABLE users (id serial PRIMARY KEY, email text NOT NULL UNIQUE);'],
    ['a URI without a password', "SELECT 'https://example.com/path?q=1';"],
    ['a URI with only a user', "SELECT 'postgres://admin@localhost/app';"],
    ['a long snake_case identifier', 'SELECT customer_lifetime_value_rolling_ninety_days FROM metrics;'],
    ['a UUID', `SELECT '${'550e8400-e29b-41d4-a716-446655440000'}'::uuid;`],
    ['a sha256 hex digest', `SELECT '${createHash('sha256').update('x').digest('hex')}';`],
    ['a non-AKIA AWS-like id', "SELECT 'AROAEXAMPLEROLEID1234';"],
    ['PEM public key header', '-----BEGIN ' + 'PUBLIC KEY-----'],
  ])('does not flag %s', (_label, text) => {
    expect(scan(text)).toEqual([]);
  });
});

describe('findings', () => {
  it('report 1-based line numbers and never include the matched text', () => {
    const findings = scan(`SELECT 1;\n\nSELECT '${AWS_KEY_ID}';`);
    expect(findings).toEqual([{ rule: 'aws-access-key-id', severity: 'BLOCK', line: 3 }]);
    expect(JSON.stringify(findings)).not.toContain(AWS_KEY_ID);
  });

  it('are stable across repeated calls (no stateful regex)', () => {
    const text = `${AWS_KEY_ID}\n${AWS_KEY_ID}`;
    expect(scan(text)).toHaveLength(2);
    expect(scan(text)).toHaveLength(2);
  });

  it('every rule has a unique name', () => {
    const names = RULES.map((r) => r.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('false-positive rate on realistic seed data', () => {
  it('flags nothing in 1,000 rows of UUIDs, hashes, emails, timestamps and JSON', () => {
    const rows: string[] = [];
    for (let i = 0; i < 1000; i++) {
      const id = randomUUID();
      const sha = createHash('sha256').update(String(i)).digest('hex');
      const md5 = createHash('md5').update(String(i)).digest('hex');
      const ts = new Date(Date.UTC(2026, 0, 1) + i * 3_600_000).toISOString();
      const json = JSON.stringify({ plan: i % 2 ? 'pro' : 'free', tags: ['a', 'b'], score: i / 7 });
      rows.push(`('${id}', 'user${i}@example.com', '${sha}', '${md5}', '${ts}', '${json}')`);
    }
    const seed = `INSERT INTO events (id, email, sha256, md5, created_at, meta) VALUES\n${rows.join(',\n')};`;
    expect(scan(seed)).toEqual([]);
  });
});

describe('performance on adversarial input', () => {
  // Each input targets one rule's structure: long runs that almost match.
  const size = 64 * 1024;
  const cases: [string, string][] = [
    ['all letters', 'a'.repeat(size)],
    ['repeated AKIA prefixes', 'AKIA'.repeat(size / 4)],
    ['repeated PEM openers', '-----BEGIN '.repeat(size / 11)],
    ['scheme with endless colons', 'x://' + 'a:'.repeat(size / 2)],
    ['scheme with endless users', 'x://' + 'a'.repeat(size)],
    ['JWT prefix without dots', 'eyJ' + 'A'.repeat(size)],
    ['repeated JWT segments', 'eyJaaaaaaaaa.'.repeat(size / 13)],
    ['one giant base64 run', randomBytes(size).toString('base64url').slice(0, size)],
  ];

  it.each(cases)('scans %s (64 KB) in under 200 ms', (_label, text) => {
    const start = performance.now();
    scan(text);
    expect(performance.now() - start).toBeLessThan(200);
  });
});
