import { PGlite } from '@electric-sql/pglite';
import { afterEach, describe, expect, it } from 'vitest';
import { formatSql } from '../src/core/format';
import { PRESETS } from '../src/core/presets';
import { runScript } from '../src/core/runner/core';

let db: PGlite | null = null;
afterEach(async () => {
  await db?.close();
  db = null;
});

describe('formatSql', () => {
  it('formats all three presets without changing execution semantics in PGlite', async () => {
    for (const preset of PRESETS) {
      const s = await formatSql(preset.schemaSql);
      const d = await formatSql(preset.seedSql);
      const q = await formatSql(preset.querySql);

      expect(s.ok).toBe(true);
      expect(d.ok).toBe(true);
      expect(q.ok).toBe(true);
      if (!s.ok || !d.ok || !q.ok) continue;

      db = await PGlite.create();
      const orig = await runScript(db, preset);
      await db.close();

      db = await PGlite.create();
      const formatted = await runScript(db, { schemaSql: s.text, seedSql: d.text, querySql: q.text });

      expect(orig.ok).toBe(true);
      expect(formatted.ok).toBe(true);
      if (orig.ok && formatted.ok) {
        const normalize = (sets: typeof orig.results) =>
          sets.map((set) => ({
            ...set,
            rows: set.rows.map((r) =>
              r.map((cell) =>
                cell?.replace(/actual time=[\d.]+..[\d.]+/g, 'actual time=X').replace(/Time: [\d.]+ ms/g, 'Time: X ms') ?? null,
              ),
            ),
          }));
        expect(normalize(formatted.results)).toEqual(normalize(orig.results));
      }
    }
  });

  it('returns ok: false on malformed SQL', async () => {
    const res = await formatSql("SELECT 'unterminated");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message.length).toBeGreaterThan(0);
    }
  });
});
