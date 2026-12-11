import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Blueprint } from '../src/models/blueprint.js';
import { Session } from '../src/models/session.js';
import { User } from '../src/models/user.js';
import { clearDb, startDb, stopDb } from './helpers/db.js';

beforeAll(async () => {
  await startDb();
  await User.syncIndexes();
  await Session.syncIndexes();
  await Blueprint.syncIndexes();
});
afterAll(stopDb);
beforeEach(clearDb);

const inTwoWeeks = () => new Date(Date.now() + 14 * 24 * 3600 * 1000);

describe('auth indexes', () => {
  it('users: unique githubId', async () => {
    const indexes = await User.collection.indexes();
    expect(indexes).toContainEqual(expect.objectContaining({ key: { githubId: 1 }, unique: true }));
  });

  it('sessions: unique tokenHash, userId, and TTL on expiresAt', async () => {
    const indexes = await Session.collection.indexes();
    expect(indexes).toContainEqual(expect.objectContaining({ key: { tokenHash: 1 }, unique: true }));
    expect(indexes).toContainEqual(expect.objectContaining({ key: { userId: 1 } }));
    expect(indexes).toContainEqual(expect.objectContaining({ key: { expiresAt: 1 }, expireAfterSeconds: 0 }));
  });

  it('blueprints: partial {ownerUserId: 1, createdAt: -1} index', async () => {
    const indexes = await Blueprint.collection.indexes();
    expect(indexes).toContainEqual(
      expect.objectContaining({
        key: { ownerUserId: 1, createdAt: -1 },
        partialFilterExpression: { ownerUserId: { $type: 'objectId' } },
      }),
    );
  });
});

describe('auth model constraints and defaults', () => {
  it('rejects a duplicate githubId with E11000', async () => {
    await User.create({ githubId: 42, login: 'alice', lastLoginAt: new Date() });
    await expect(User.create({ githubId: 42, login: 'bob', lastLoginAt: new Date() })).rejects.toMatchObject({ code: 11000 });
  });

  it('rejects a duplicate tokenHash with E11000', async () => {
    const user = await User.create({ githubId: 1, login: 'alice', lastLoginAt: new Date() });
    await Session.create({ tokenHash: 'a'.repeat(64), userId: user._id, expiresAt: inTwoWeeks() });
    await expect(Session.create({ tokenHash: 'a'.repeat(64), userId: user._id, expiresAt: inTwoWeeks() })).rejects.toMatchObject({ code: 11000 });
  });

  it('session.expiresAt cannot be changed after creation', async () => {
    const user = await User.create({ githubId: 2, login: 'alice', lastLoginAt: new Date() });
    const session = await Session.create({ tokenHash: 'b'.repeat(64), userId: user._id, expiresAt: inTwoWeeks() });
    const original = session.expiresAt.getTime();
    await Session.updateOne({ _id: session._id }, { $set: { expiresAt: new Date(0) } });
    const reloaded = await Session.findById(session._id).orFail();
    expect(reloaded.expiresAt.getTime()).toBe(original);
  });

  it('blueprint ownerUserId defaults to null and showAuthor defaults to false', async () => {
    const bp = await Blueprint.create({
      slug: 'slug-aaaaaaaaaaaaaaaaa',
      ownerTokenHash: 'h'.repeat(64),
      title: 't',
      latestRev: 1,
      expiresAt: inTwoWeeks(),
    });
    expect(bp.ownerUserId).toBeNull();
    expect(bp.showAuthor).toBe(false);
  });
});
