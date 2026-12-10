import { describe, expect, it } from 'vitest';
import { RULES, scan } from '../src/index.js';

describe('scan', () => {
  it('returns no findings for empty text', () => {
    expect(scan('')).toEqual([]);
  });

  it('returns no findings for ordinary SQL', () => {
    const sql = "CREATE TABLE users (id serial PRIMARY KEY, email text);\nINSERT INTO users (email) VALUES ('a@example.com');";
    expect(scan(sql)).toEqual([]);
  });

  it('exposes its rule list', () => {
    expect(Array.isArray(RULES)).toBe(true);
  });
});
