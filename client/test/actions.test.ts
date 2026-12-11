import { describe, expect, inject, it } from 'vitest';
import {
  acceptProposal,
  declineProposal,
  deleteBlueprint,
  forkBlueprint,
  listProposals,
  propose,
  regenerateKey,
  saveNewBlueprint,
  saveRevision,
} from '../src/core/actions';
import { ApiError, createApi } from '../src/core/api';
import { createMemoryStorage, ownerTokenFor } from '../src/core/ownership';

const BASE_SQL = {
  schemaSql: 'CREATE TABLE items (id int);',
  seedSql: 'INSERT INTO items VALUES (1);',
  querySql: 'SELECT * FROM items;',
};

describe('client core actions against real API', () => {
  it('saves, revises, forks with edits (2 revisions), and deletes (404 afterwards, key forgotten)', async () => {
    const api = createApi(inject('apiUrl'));
    const storage = createMemoryStorage();
    const ctx = { api, storage };

    // 1. Save new blueprint
    const created = await saveNewBlueprint(ctx, BASE_SQL, 'Action Test', '7d');
    expect(ownerTokenFor(created.slug, storage)).toBe(created.ownerToken);

    // 2. Save revision 2
    const rev2 = await saveRevision(ctx, created.slug, { ...BASE_SQL, querySql: 'SELECT count(*) FROM items;' }, 'count', false);
    expect(rev2.rev).toBe(2);

    // 3. Fork with edits -> fork has 2 revisions
    const forkStorage = createMemoryStorage();
    const fork = await forkBlueprint(
      { api, storage: forkStorage },
      created.slug,
      2,
      '24h',
      'Action Test',
      { ...BASE_SQL, querySql: 'SELECT 42;' },
    );
    expect(ownerTokenFor(fork.slug, forkStorage)).toBe(fork.ownerToken);
    const forkView = await api.get(fork.slug, null);
    expect(forkView.latestRev).toBe(2);
    expect(forkView.querySql).toBe('SELECT 42;');

    // 4. Delete parent -> key forgotten, subsequent GET throws ApiError NOT_FOUND
    await deleteBlueprint(ctx, created.slug, false);
    expect(ownerTokenFor(created.slug, storage)).toBeNull();
    await expect(api.get(created.slug, null)).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });

  it('regenerateKey invalidates old key (403) and stores the new key', async () => {
    const api = createApi(inject('apiUrl'));
    const storage = createMemoryStorage();
    const ctx = { api, storage };

    const created = await saveNewBlueprint(ctx, BASE_SQL, 'Regen Test', '1h');
    const oldKey = created.ownerToken;
    const newKey = await regenerateKey(ctx, created.slug, 'Regen Test', false);

    expect(newKey).not.toBe(oldKey);
    expect(ownerTokenFor(created.slug, storage)).toBe(newKey);

    // Old key fails with 403 FORBIDDEN
    await expect(api.addRevision(created.slug, oldKey, { ...BASE_SQL, message: 'stale' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
    });

    // New key succeeds
    const res = await saveRevision(ctx, created.slug, { ...BASE_SQL, querySql: 'SELECT 2;' }, 'with new key', false);
    expect(res.rev).toBe(2);
  });

  it('surfaces ApiError with the right code on secret, validation, and missing-resource errors', async () => {
    const api = createApi(inject('apiUrl'));
    const storage = createMemoryStorage();
    const ctx = { api, storage };

    // Secret blocked locally before upload
    await expect(
      saveNewBlueprint(ctx, { ...BASE_SQL, seedSql: "INSERT INTO t VALUES ('AKIAABCDEFGHIJKLMNOP');" }, 'Secret', '1h'),
    ).rejects.toMatchObject({ code: 'SECRET_DETECTED', status: 422 });

    // 90d anonymous rejected by server
    await expect(saveNewBlueprint(ctx, BASE_SQL, 'Too long', '90d')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });

    // Unknown slug returns ApiError NOT_FOUND
    try {
      await api.get('a'.repeat(21), null);
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).code).toBe('NOT_FOUND');
    }
  });

  it('proposes, lists, accepts, declines, and surfaces proposal ApiError codes', async () => {
    const api = createApi(inject('apiUrl'));
    const parentStorage = createMemoryStorage();
    const forkStorage = createMemoryStorage();

    const parent = await saveNewBlueprint({ api, storage: parentStorage }, BASE_SQL, 'Parent', '7d');
    const fork = await forkBlueprint(
      { api, storage: forkStorage },
      parent.slug,
      1,
      '7d',
      'Parent',
      { ...BASE_SQL, querySql: 'SELECT 99;' },
    );

    const p1 = await propose({ api, storage: forkStorage }, parent.slug, {
      fromSlug: fork.slug,
      title: 'Change query',
      body: 'Details',
    });
    expect(p1).toEqual({ number: 1, status: 'open' });

    const list = await listProposals({ api, storage: parentStorage }, parent.slug);
    expect(list).toHaveLength(1);

    const acc = await acceptProposal({ api, storage: parentStorage }, parent.slug, 1);
    expect(acc).toEqual({ number: 1, status: 'accepted', rev: 2 });

    // Re-accepting gives 409 CONFLICT
    await expect(acceptProposal({ api, storage: parentStorage }, parent.slug, 1)).rejects.toMatchObject({
      code: 'CONFLICT',
      status: 409,
    });

    // Propose rev 1 of fork (different from parent rev 2 now) and decline
    const p2 = await propose({ api, storage: forkStorage }, parent.slug, {
      fromSlug: fork.slug,
      fromRev: 1,
      title: 'Revert query',
    });
    const dec = await declineProposal({ api, storage: parentStorage }, parent.slug, p2.number);
    expect(dec).toEqual({ number: 2, status: 'declined' });
  });
});
