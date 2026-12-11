import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newOwnerToken } from '../src/lib/capabilities.js';
import { Blueprint } from '../src/models/blueprint.js';
import { Revision } from '../src/models/revision.js';
import { addRevision } from '../src/services/revisions.js';
import { bearer, createViaApi, SQL, testApp } from './helpers/api.js';
import { clearDb, startDb, stopDb } from './helpers/db.js';

let app: ReturnType<typeof testApp>;
beforeAll(async () => {
  app = testApp(await startDb());
  await Blueprint.syncIndexes();
  await Revision.syncIndexes();
});
afterAll(stopDb);
beforeEach(clearDb);

const v2 = { ...SQL, querySql: 'SELECT count(*) FROM t;', message: 'count rows' };
const post = (slug: string, headers: Record<string, string>, body: object = v2) => request(app).post(`/api/blueprints/${slug}/revisions`).set(headers).send(body);

describe('POST /api/blueprints/:slug/revisions', () => {
  it('owner adds rev 2; latest moves, rev 1 is unchanged', async () => {
    const { slug, ownerToken } = await createViaApi(app);
    const res = await post(slug, bearer(ownerToken));
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ slug, rev: 2, warnings: [] });

    const latest = await request(app).get(`/api/blueprints/${slug}`);
    expect(latest.body).toMatchObject({ rev: 2, latestRev: 2, querySql: v2.querySql, message: 'count rows' });
    const first = await request(app).get(`/api/blueprints/${slug}?rev=1`);
    expect(first.body).toMatchObject({ rev: 1, querySql: SQL.querySql });
  });

  it('copies the blueprint expiry onto the new revision', async () => {
    const { slug, ownerToken } = await createViaApi(app, { expiry: '1h' });
    await post(slug, bearer(ownerToken));
    const bp = await Blueprint.findOne({ slug }).orFail();
    const rev2 = await Revision.findOne({ blueprintId: bp._id, rev: 2 }).orFail();
    expect(rev2.expiresAt.getTime()).toBe(bp.expiresAt.getTime());
  });

  it.each([
    ['no Authorization header', {}, 401, 'UNAUTHORIZED'],
    ['a non-Bearer scheme', { Authorization: 'Basic abc' }, 401, 'UNAUTHORIZED'],
    ['a malformed token', { Authorization: 'Bearer {"$gt":""}' }, 401, 'UNAUTHORIZED'],
    ['someone else’s token', bearer(newOwnerToken()), 403, 'FORBIDDEN'],
  ])('rejects %s', async (_label, headers, status, code) => {
    const { slug } = await createViaApi(app);
    const res = await post(slug, headers);
    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
    expect(await Revision.countDocuments()).toBe(1);
  });

  it('returns 404 for unknown and expired blueprints, even with a token', async () => {
    const { slug, ownerToken } = await createViaApi(app);
    expect((await post('AAAAAAAAAAAAAAAAAAAAA', bearer(ownerToken))).status).toBe(404);
    await Blueprint.collection.updateOne({ slug }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await post(slug, bearer(ownerToken))).status).toBe(404);
  });

  it('validates the body strictly and scans it for secrets', async () => {
    const { slug, ownerToken } = await createViaApi(app);
    expect((await post(slug, bearer(ownerToken), { ...v2, message: { $gt: '' } })).status).toBe(400);
    expect((await post(slug, bearer(ownerToken), { ...v2, rev: 7 })).status).toBe(400); // clients can't choose the number
    const secret = await post(slug, bearer(ownerToken), { ...v2, schemaSql: '-----BEGIN ' + 'PRIVATE KEY-----' });
    expect(secret.status).toBe(422);
    expect(await Revision.countDocuments()).toBe(1);
  });

  it('20 parallel saves produce revs 2..21 with no gaps, no duplicates and no errors', async () => {
    const { slug, ownerToken } = await createViaApi(app);
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => post(slug, bearer(ownerToken), { ...v2, message: `save ${i}` })),
    );
    expect(results.map((r) => r.status)).toEqual(Array(20).fill(201));
    const revs = results.map((r) => r.body.rev).sort((a, b) => a - b);
    expect(revs).toEqual(Array.from({ length: 20 }, (_, i) => i + 2));

    const bp = await Blueprint.findOne({ slug }).orFail();
    expect(bp.latestRev).toBe(21);
    const stored = await Revision.find({ blueprintId: bp._id }).sort({ rev: 1 }).lean();
    expect(stored.map((r) => r.rev)).toEqual(Array.from({ length: 21 }, (_, i) => i + 1));
  });

  it('gives up with 409 when it keeps losing the race (bounded retries)', async () => {
    const { slug, ownerToken } = await createViaApi(app);
    // A reader that always reports a stale max rev simulates losing every race: rev 2 is taken each time.
    await post(slug, bearer(ownerToken));
    const staleReader = async () => 1;
    await expect(addRevision(slug, { token: ownerToken }, { ...v2 }, { maxRetries: 2, readLatestRev: staleReader })).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    expect(await Revision.countDocuments()).toBe(2);
  });

  it('a slow writer finishing late never moves latestRev backwards ($max, not $set)', async () => {
    const { slug, ownerToken } = await createViaApi(app);
    const bp = await Blueprint.findOne({ slug }).orFail();
    // State after fast writers took revs 2..10, except rev 5, whose slow writer is only now inserting.
    await Revision.insertMany(
      [2, 3, 4, 6, 7, 8, 9, 10].map((rev) => ({ blueprintId: bp._id, rev, expiresAt: bp.expiresAt })),
    );
    await Blueprint.updateOne({ _id: bp._id }, { $set: { latestRev: 10 } });
    const slowWriter = async () => 4; // it read the max rev back when it was 4
    const result = await addRevision(slug, { token: ownerToken }, { ...v2 }, { readLatestRev: slowWriter });
    expect(result.rev).toBe(5);
    expect((await Blueprint.findById(bp._id).orFail()).latestRev).toBe(10);
  });

  it('refuses rev 201 with 409', async () => {
    const { slug, ownerToken } = await createViaApi(app);
    const bp = await Blueprint.findOne({ slug }).orFail();
    await Revision.insertMany(
      Array.from({ length: 199 }, (_, i) => ({ blueprintId: bp._id, rev: i + 2, expiresAt: bp.expiresAt })),
    );
    await Blueprint.updateOne({ _id: bp._id }, { $set: { latestRev: 200 } });
    const res = await post(slug, bearer(ownerToken));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });
});

describe('GET /api/blueprints/:slug/revisions', () => {
  it('lists revision metadata newest first, without SQL', async () => {
    const { slug, ownerToken } = await createViaApi(app, { message: 'initial' });
    await post(slug, bearer(ownerToken));
    const res = await request(app).get(`/api/blueprints/${slug}/revisions`);
    expect(res.status).toBe(200);
    expect(res.body.revisions.map((r: { rev: number; message: string }) => [r.rev, r.message])).toEqual([
      [2, 'count rows'],
      [1, 'initial'],
    ]);
    expect(JSON.stringify(res.body)).not.toContain('SELECT');
  });

  it('returns 404 for an unknown blueprint', async () => {
    expect((await request(app).get('/api/blueprints/AAAAAAAAAAAAAAAAAAAAA/revisions')).status).toBe(404);
  });
});
