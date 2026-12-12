import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { backupFilename, clearAllBrowserData, exportKeysBackup, parseKeysBackup, restoreKeysBackup } from '../src/core/keysBackup';
import { createMemoryStorage, listOwned, rememberOwner } from '../src/core/ownership';

const SLUG_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
const arbBase64Url = (length: number) =>
  fc.array(fc.integer({ min: 0, max: SLUG_CHARS.length - 1 }), { minLength: length, maxLength: length }).map((arr) =>
    arr.map((i) => SLUG_CHARS[i]!).join(''),
  );

describe('keys backup', () => {
  it('round-trips exported keys through JSON and restores without overwriting existing slugs', () => {
    const src = createMemoryStorage();
    const slugA = 'AbCdEfGhIjKlMnOpQrStU';
    const slugB = '0123456789abcdef_GHIJ';
    const tokenA = 'A'.repeat(43);
    const tokenB = 'B'.repeat(43);
    const existingTokenA = 'Z'.repeat(43);

    rememberOwner(slugA, tokenA, 'Alpha BP', src);
    rememberOwner(slugB, tokenB, 'Beta BP', src);

    const backup = exportKeysBackup(src, new Date('2026-12-12T10:00:00.000Z'));
    expect(backup.version).toBe(1);
    expect(backup.keys).toHaveLength(2);
    expect(backupFilename(new Date('2026-12-12T10:00:00.000Z'))).toBe('repodb-keys-2026-12-12.json');

    const dest = createMemoryStorage();
    rememberOwner(slugA, existingTokenA, 'Existing Alpha', dest);

    const res = restoreKeysBackup(JSON.stringify(backup), dest);
    expect(res).toEqual({ ok: true, restored: 1, skipped: 1 });

    const owned = listOwned(dest);
    expect(owned.find((e) => e.slug === slugA)?.token).toBe(existingTokenA);
    expect(owned.find((e) => e.slug === slugB)?.token).toBe(tokenB);
  });

  it('rejects malformed JSON, wrong version, bad slug, bad token, and unknown fields', () => {
    const valid = {
      version: 1,
      exportedAt: '2026-12-12T00:00:00.000Z',
      keys: [
        {
          slug: 'AbCdEfGhIjKlMnOpQrStU',
          token: 'T'.repeat(43),
          title: 'Test',
          savedAt: '2026-12-12T00:00:00.000Z',
        },
      ],
    };

    expect(parseKeysBackup('{not json').ok).toBe(false);
    expect(parseKeysBackup(JSON.stringify({ ...valid, version: 2 })).ok).toBe(false);
    expect(parseKeysBackup(JSON.stringify({ ...valid, extra: true })).ok).toBe(false);
    expect(parseKeysBackup(JSON.stringify({ ...valid, keys: [{ ...valid.keys[0], slug: 'short' }] })).ok).toBe(false);
    expect(parseKeysBackup(JSON.stringify({ ...valid, keys: [{ ...valid.keys[0], token: 'bad' }] })).ok).toBe(false);
  });

  it('clears all browser RepoDB keys and preferences cleanly', () => {
    const storage = createMemoryStorage();
    rememberOwner('AbCdEfGhIjKlMnOpQrStU', 'K'.repeat(43), 'Keep', storage);
    storage.setItem('repodb:pins:v1', '["AbCdEfGhIjKlMnOpQrStU"]');
    storage.setItem('repodb:recent:v1', '[{"slug":"AbCdEfGhIjKlMnOpQrStU","title":"Keep","openedAt":"2026-12-12T00:00:00.000Z"}]');
    storage.setItem('repodb:has-run:v1', '1');
    storage.setItem('repodb:onboarding-dismissed:v1', '1');
    storage.setItem('repodb:theme:v1', 'dark');

    clearAllBrowserData(storage);
    expect(listOwned(storage)).toEqual([]);
    expect(storage.getItem('repodb:pins:v1')).toBeNull();
    expect(storage.getItem('repodb:recent:v1')).toBeNull();
    expect(storage.getItem('repodb:has-run:v1')).toBeNull();
    expect(storage.getItem('repodb:onboarding-dismissed:v1')).toBeNull();
    expect(storage.getItem('repodb:theme:v1')).toBeNull();
  });

  it('property: any list of valid entries survives export/restore round trip', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            slug: arbBase64Url(21),
            token: arbBase64Url(43),
            title: fc.string({ minLength: 0, maxLength: 100 }),
          }),
          { minLength: 0, maxLength: 15 },
        ),
        (entries) => {
          const src = createMemoryStorage();
          for (const entry of entries) rememberOwner(entry.slug, entry.token, entry.title, src);
          const expectedCount = listOwned(src).length;

          const backupJson = JSON.stringify(exportKeysBackup(src));
          const dest = createMemoryStorage();
          const result = restoreKeysBackup(backupJson, dest);
          expect(result).toEqual({ ok: true, restored: expectedCount, skipped: 0 });
          expect(listOwned(dest)).toEqual(listOwned(src));
        },
      ),
    );
  });
});
