import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { hashToken } from '../src/lib/capabilities.js';
import { MAX_CHARS } from '../src/limits.js';
import { Blueprint } from '../src/models/blueprint.js';
import { Revision } from '../src/models/revision.js';
import { createBlueprint } from '../src/services/blueprints.js';
import { clearDb, startDb, stopDb } from './helpers/db.js';

let uri: string;
beforeAll(async () => {
  uri = await startDb();
  await Blueprint.syncIndexes();
  await Revision.syncIndexes();
});
afterAll(stopDb);
beforeEach(clearDb);

const app = () => createApp({ MONGODB_URI: uri }, { logger: pino({ level: 'silent' }) });
const AWS_KEY_ID = 'AKIA' + 'IOSFODNN7EXAMPLE';
const HOUR = 3600 * 1000;

const valid = {
  title: 'Orders by region',
  schemaSql: 'CREATE TABLE t (id int);',
  seedSql: 'INSERT INTO t VALUES (1);',
  querySql: 'SELECT * FROM t;',
};

async function create(body: object = valid) {
  return request(app()).post('/api/blueprints').send(body);
}

describe('POST /api/blueprints', () => {
  it('creates rev 1 and returns the slug and owner token once', async () => {
    const before = Date.now();
    const res = await create();
    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({ rev: 1, warnings: [] });
    expect(res.body.slug).toMatch(/^[A-Za-z0-9_-]{21}$/);
    expect(res.body.ownerToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // Default expiry is 7 days.
    const expiresAt = new Date(res.body.expiresAt).getTime();
    expect(expiresAt - before).toBeGreaterThanOrEqual(7 * 24 * HOUR - 1000);
    expect(expiresAt - before).toBeLessThan(7 * 24 * HOUR + 5000);
  });

  it('stores only the token hash, never the token', async () => {
    const res = await create();
    const raw = await Blueprint.collection.findOne({ slug: res.body.slug });
    expect(raw?.ownerTokenHash).toBe(hashToken(res.body.ownerToken));
    const allDocs = JSON.stringify([await Blueprint.collection.find().toArray(), await Revision.collection.find().toArray()]);
    expect(allDocs).not.toContain(res.body.ownerToken);
  });

  it('copies the blueprint expiry onto revision 1', async () => {
    const res = await create({ ...valid, expiry: '1h' });
    const bp = await Blueprint.findOne({ slug: res.body.slug }).orFail();
    const rev = await Revision.findOne({ blueprintId: bp._id, rev: 1 }).orFail();
    expect(rev.expiresAt.getTime()).toBe(bp.expiresAt.getTime());
    expect(bp.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(HOUR);
  });

  it.each([
    ['unknown expiry', { ...valid, expiry: '90d' }],
    ['unknown field', { ...valid, isAdmin: true }],
    ['operator object as title', { ...valid, title: { $gt: '' } }],
    ['number as SQL', { ...valid, querySql: 42 }],
    ['schemaSql over its limit', { ...valid, schemaSql: 'x'.repeat(MAX_CHARS.schemaSql + 1) }],
    ['empty title', { ...valid, title: '   ' }],
  ])('rejects %s with 400', async (_label, body) => {
    const res = await create(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await Blueprint.countDocuments()).toBe(0);
  });

  it('refuses BLOCK secrets with 422, names rule/field/line, never echoes the secret, stores nothing', async () => {
    const res = await create({ ...valid, seedSql: `-- seed\nINSERT INTO k VALUES ('${AWS_KEY_ID}');` });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('SECRET_DETECTED');
    expect(res.body.error.details).toEqual([{ field: 'seedSql', rule: 'aws-access-key-id', line: 2 }]);
    expect(JSON.stringify(res.body)).not.toContain(AWS_KEY_ID);
    expect(await Blueprint.countDocuments()).toBe(0);
    expect(await Revision.countDocuments()).toBe(0);
  });

  it('accepts WARN findings and stores them on the revision', async () => {
    const jwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U'].join('.');
    const res = await create({ ...valid, querySql: `SELECT '${jwt}';` });
    expect(res.status).toBe(201);
    expect(res.body.warnings).toEqual([{ field: 'querySql', rule: 'jwt', line: 1 }]);
    const get = await request(app()).get(`/api/blueprints/${res.body.slug}`);
    expect(get.body.warnings).toEqual([{ field: 'querySql', rule: 'jwt', line: 1 }]);
  });
});

describe('GET /api/blueprints/:slug', () => {
  it('returns the latest revision without any owner secret', async () => {
    const { body: created } = await create();
    const res = await request(app()).get(`/api/blueprints/${created.slug}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ slug: created.slug, title: valid.title, rev: 1, latestRev: 1, forkCount: 0, forkedFrom: null, ...valid });
    expect(JSON.stringify(res.body)).not.toMatch(/ownerToken|ownerTokenHash/);
    expect(JSON.stringify(res.body)).not.toContain(created.ownerToken);
  });

  it('returns a specific revision with ?rev=N', async () => {
    const { body: created } = await create();
    const res = await request(app()).get(`/api/blueprints/${created.slug}?rev=1`);
    expect(res.status).toBe(200);
    expect(res.body.rev).toBe(1);
  });

  it.each([['rev=abc'], ['rev=0'], ['rev=201'], ['rev=1&rev=2'], ['rev[$gt]=0'], ['other=1']])('rejects ?%s with 400', async (qs) => {
    const { body: created } = await create();
    const res = await request(app()).get(`/api/blueprints/${created.slug}?${qs}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('unknown, malformed, missing-rev and expired all return the identical 404', async () => {
    const { body: created } = await create();
    // Expire it the way time would: straight in the collection, bypassing the model's immutability.
    const { body: expiring } = await create();
    await Blueprint.collection.updateOne({ slug: expiring.slug }, { $set: { expiresAt: new Date(Date.now() - 1000) } });

    const paths = [
      '/api/blueprints/AAAAAAAAAAAAAAAAAAAAA',
      `/api/blueprints/${encodeURIComponent('{"$gt":""}')}`,
      `/api/blueprints/${created.slug}?rev=2`,
      `/api/blueprints/${expiring.slug}`,
    ];
    const bodies = [];
    for (const path of paths) {
      const res = await request(app()).get(path);
      expect(res.status, path).toBe(404);
      bodies.push({ code: res.body.error.code, message: res.body.error.message });
      expect(Object.keys(res.body.error).sort()).toEqual(['code', 'message', 'requestId']);
    }
    for (const b of bodies) expect(b).toEqual({ code: 'NOT_FOUND', message: 'Not found' });
  });

  it('treats a revision as gone once its own expiresAt has passed (TTL lag)', async () => {
    const { body: created } = await create();
    const bp = await Blueprint.findOne({ slug: created.slug }).orFail();
    await Revision.collection.updateOne({ blueprintId: bp._id, rev: 1 }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await request(app()).get(`/api/blueprints/${created.slug}`)).status).toBe(404);
  });
});

describe('slug collisions', () => {
  it('retries with a new slug when the generated one already exists', async () => {
    const queue = ['A'.repeat(21), 'A'.repeat(21), 'B'.repeat(21)];
    const generateSlug = () => queue.shift()!;
    const input = { ...valid, message: '', expiry: '7d' as const };
    const first = await createBlueprint(input, { generateSlug });
    const second = await createBlueprint(input, { generateSlug });
    expect(first.slug).toBe('A'.repeat(21));
    expect(second.slug).toBe('B'.repeat(21));
    expect(await Blueprint.countDocuments()).toBe(2);
  });

  it('gives up after a bounded number of collisions', async () => {
    const input = { ...valid, message: '', expiry: '7d' as const };
    await createBlueprint(input, { generateSlug: () => 'C'.repeat(21) });
    await expect(createBlueprint(input, { generateSlug: () => 'C'.repeat(21) })).rejects.toThrow(/slug/i);
    expect(await Blueprint.countDocuments()).toBe(1);
  });
});
