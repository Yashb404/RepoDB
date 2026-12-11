import { MAX_CHARS } from '@repodb/contract';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../src/core/errors';
import { decodeLocalLink, encodeLocalLink } from '../src/core/localLink';
import { PRESETS } from '../src/core/presets';

async function rawDeflate(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const buf = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = '';
  for (const b of buf) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('localLink', () => {
  it('round-trips a preset identically', async () => {
    const p = PRESETS[0]!;
    const input = { schemaSql: p.schemaSql, seedSql: p.seedSql, querySql: p.querySql };
    const frag = await encodeLocalLink(input, p.title);
    expect(frag.startsWith('v1.')).toBe(true);

    const decoded = await decodeLocalLink(frag);
    expect(decoded).toEqual({ ok: true, title: p.title, input, warnings: [] });
  });

  it('round-trips empty fields and unicode (emoji, CJK, NUL)', async () => {
    const empty = { schemaSql: '', seedSql: '', querySql: '' };
    expect(await decodeLocalLink(await encodeLocalLink(empty, ''))).toEqual({
      ok: true,
      title: '',
      input: empty,
      warnings: [],
    });

    const unicode = {
      schemaSql: "-- 日本語 🐘\nCREATE TABLE t (s text);",
      seedSql: "INSERT INTO t VALUES ('hello\u0000world');",
      querySql: 'SELECT * FROM t;',
    };
    expect(await decodeLocalLink(await encodeLocalLink(unicode, 'Unicode 🎉'))).toEqual({
      ok: true,
      title: 'Unicode 🎉',
      input: unicode,
      warnings: [],
    });
  });

  it('returns unsupported-version for unknown versions', async () => {
    expect(await decodeLocalLink('v2.abc')).toEqual({ ok: false, reason: 'unsupported-version' });
  });

  it('returns invalid for malformed base64, truncated deflate, non-JSON, extra keys, wrong types, or oversized fields', async () => {
    expect(await decodeLocalLink('v1.!!!not-base64!!!')).toEqual({ ok: false, reason: 'invalid' });
    const valid = await encodeLocalLink({ schemaSql: 'select 1;', seedSql: '', querySql: '' }, 't');
    expect(await decodeLocalLink(valid.slice(0, -6))).toEqual({ ok: false, reason: 'invalid' });

    expect(await decodeLocalLink(`v1.${await rawDeflate('not json')}`)).toEqual({ ok: false, reason: 'invalid' });
    expect(await decodeLocalLink(`v1.${await rawDeflate(JSON.stringify({ t: 'a', s: '', d: '', q: '', extra: 1 }))}`)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(await decodeLocalLink(`v1.${await rawDeflate(JSON.stringify({ t: 123, s: '', d: '', q: '' }))}`)).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(
      await decodeLocalLink(
        `v1.${await rawDeflate(JSON.stringify({ t: 'a'.repeat(MAX_CHARS.title + 1), s: '', d: '', q: '' }))}`,
      ),
    ).toEqual({ ok: false, reason: 'invalid' });
  });

  it('refuses to encode a BLOCK secret', async () => {
    await expect(
      encodeLocalLink({ schemaSql: '', seedSql: "INSERT INTO k VALUES ('AKIAABCDEFGHIJKLMNOP');", querySql: '' }, 'Leak'),
    ).rejects.toMatchObject({ code: 'SECRET_DETECTED', status: 422 } satisfies Partial<ApiError>);
  });

  it('aborts a 50 MB compression bomb quickly with too-large', async () => {
    // 50 MB of "a" compresses to ~50 KB
    const bomb = 'a'.repeat(50 * 1024 * 1024);
    const payload = await rawDeflate(bomb);
    const started = performance.now();
    const res = await decodeLocalLink(`v1.${payload}`);
    const elapsed = performance.now() - started;

    expect(res).toEqual({ ok: false, reason: 'too-large' });
    expect(elapsed).toBeLessThan(1000);
  });

  it('property: arbitrary strings within field caps round-trip identically', async () => {
    const str = (max: number) => fc.string({ minLength: 0, maxLength: Math.min(max, 500) });
    await fc.assert(
      fc.asyncProperty(str(MAX_CHARS.title), str(MAX_CHARS.schemaSql), str(MAX_CHARS.seedSql), str(MAX_CHARS.querySql), async (t, s, d, q) => {
        const input = { schemaSql: s, seedSql: d, querySql: q };
        // Skip accidental BLOCK secret matches
        try {
          const frag = await encodeLocalLink(input, t);
          const dec = await decodeLocalLink(frag);
          expect(dec).toMatchObject({ ok: true, title: t, input });
        } catch (err) {
          expect(err).toBeInstanceOf(ApiError);
        }
      }),
      { numRuns: 30 },
    );
  });
});
