import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Blueprint } from '../src/models/blueprint.js';
import { Revision } from '../src/models/revision.js';
import { clearDb, startDb, stopDb } from './helpers/db.js';

beforeAll(async () => {
  await startDb();
  // Build indexes explicitly; tests must not depend on background autoIndex timing.
  await Blueprint.syncIndexes();
  await Revision.syncIndexes();
});
afterAll(stopDb);
beforeEach(clearDb);

const inAWeek = () => new Date(Date.now() + 7 * 24 * 3600 * 1000);

function newBlueprint(slug = 'slug-aaaaaaaaaaaaaaaaa') {
  return Blueprint.create({ slug, ownerTokenHash: 'h'.repeat(64), title: 't', latestRev: 1, expiresAt: inAWeek() });
}

describe('indexes', () => {
  it('blueprints: unique slug and TTL on expiresAt', async () => {
    const indexes = await Blueprint.collection.indexes();
    expect(indexes).toContainEqual(expect.objectContaining({ key: { slug: 1 }, unique: true }));
    expect(indexes).toContainEqual(expect.objectContaining({ key: { expiresAt: 1 }, expireAfterSeconds: 0 }));
  });

  it('revisions: unique {blueprintId, rev} and TTL on expiresAt', async () => {
    const indexes = await Revision.collection.indexes();
    expect(indexes).toContainEqual(expect.objectContaining({ key: { blueprintId: 1, rev: 1 }, unique: true }));
    expect(indexes).toContainEqual(expect.objectContaining({ key: { expiresAt: 1 }, expireAfterSeconds: 0 }));
  });
});

describe('constraints', () => {
  it('rejects a duplicate slug with E11000', async () => {
    await newBlueprint();
    await expect(newBlueprint()).rejects.toMatchObject({ code: 11000 });
  });

  it('rejects a duplicate revision number for the same blueprint with E11000', async () => {
    const bp = await newBlueprint();
    const rev = { blueprintId: bp._id, rev: 1, expiresAt: bp.expiresAt };
    await Revision.create(rev);
    await expect(Revision.create(rev)).rejects.toMatchObject({ code: 11000 });
  });

  it('expiresAt cannot be changed after creation', async () => {
    const bp = await newBlueprint();
    const original = bp.expiresAt.getTime();
    await Blueprint.updateOne({ _id: bp._id }, { $set: { expiresAt: new Date(0) } });
    const reloaded = await Blueprint.findById(bp._id).orFail();
    expect(reloaded.expiresAt.getTime()).toBe(original);
  });

  it('rejects revision numbers above the per-blueprint cap', async () => {
    const bp = await newBlueprint();
    await expect(Revision.create({ blueprintId: bp._id, rev: 201, expiresAt: bp.expiresAt })).rejects.toThrow(/rev/);
  });
});
