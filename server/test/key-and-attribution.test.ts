import { Writable } from 'node:stream';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { REDACT_PATHS } from '../src/logger.js';
import { Blueprint } from '../src/models/blueprint.js';
import { Revision } from '../src/models/revision.js';
import { Session } from '../src/models/session.js';
import { User } from '../src/models/user.js';
import { clearDb, startDb, stopDb } from './helpers/db.js';
import { startFakeGitHub } from './helpers/fakeGitHub.js';

let fake: Awaited<ReturnType<typeof startFakeGitHub>>;
let mongoUri: string;
const ORIGIN = 'http://localhost:5173';
const REV_BODY = {
  schemaSql: 'CREATE TABLE t (id int);',
  seedSql: '',
  querySql: 'SELECT 2;',
  message: 'v2',
};
const BP_BODY = {
  title: 'Test BP',
  schemaSql: 'CREATE TABLE t (id int);',
  seedSql: '',
  querySql: 'SELECT 1;',
  expiry: '7d',
};

beforeAll(async () => {
  mongoUri = await startDb();
  await User.syncIndexes();
  await Session.syncIndexes();
  await Blueprint.syncIndexes();
  await Revision.syncIndexes();
  fake = await startFakeGitHub({ clientId: 'cid', clientSecret: 'csec' });
});

afterAll(async () => {
  await fake.close();
  await stopDb();
});

beforeEach(clearDb);

function makeApp(logger?: pino.Logger) {
  return createApp(
    { MONGODB_URI: mongoUri, auth: { clientId: 'cid', clientSecret: 'csec', appOrigin: ORIGIN } },
    { github: { authorizeUrl: fake.authorizeUrl, tokenUrl: fake.tokenUrl, apiUrl: fake.apiUrl }, ...(logger && { logger }) },
  );
}

async function signInAs(app: ReturnType<typeof makeApp>, login: 'alice' | 'bob') {
  const agent = request.agent(app);
  const start = await agent.get('/api/auth/github/start?returnTo=/me');
  const html = await (await fetch(start.headers.location as string)).text();
  const match = html.match(new RegExp(`href="([^"]+)">Continue as ${login}<`));
  const approve = await fetch(`${fake.baseUrl}${match![1]}`, { redirect: 'manual' });
  const cb = new URL(approve.headers.get('location')!);
  await agent.get(cb.pathname + cb.search);
  return agent;
}

describe('POST /api/blueprints/:slug/key (key regeneration)', () => {
  it('regenerates the owner key via session or token, invalidating the old key immediately', async () => {
    let logs = '';
    const stream = new Writable({
      write(chunk, _enc, cb) {
        logs += chunk.toString();
        cb();
      },
    });
    const app = makeApp(pino({ level: 'info', redact: REDACT_PATHS }, stream));
    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    const created = await alice.post('/api/blueprints').set('Origin', ORIGIN).send(BP_BODY);
    const { slug, ownerToken: key1 } = created.body as { slug: string; ownerToken: string };

    // No auth -> 401; non-owner -> 403
    expect((await request(app).post(`/api/blueprints/${slug}/key`)).status).toBe(401);
    expect((await bob.post(`/api/blueprints/${slug}/key`).set('Origin', ORIGIN)).status).toBe(403);

    // Regenerate via session
    const regen1 = await alice.post(`/api/blueprints/${slug}/key`).set('Origin', ORIGIN);
    expect(regen1.status).toBe(200);
    const key2 = regen1.body.ownerToken as string;
    expect(key2).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(key2).not.toBe(key1);
    expect(logs).not.toContain(key2);

    // Old key fails, new key works
    expect((await request(app).post(`/api/blueprints/${slug}/revisions`).set('Authorization', `Bearer ${key1}`).send(REV_BODY)).status).toBe(403);
    expect((await request(app).post(`/api/blueprints/${slug}/revisions`).set('Authorization', `Bearer ${key2}`).send(REV_BODY)).status).toBe(201);

    // Regenerate via key itself
    const regen2 = await request(app).post(`/api/blueprints/${slug}/key`).set('Authorization', `Bearer ${key2}`);
    expect(regen2.status).toBe(200);
    const key3 = regen2.body.ownerToken as string;
    expect(key3).not.toBe(key2);
    expect((await request(app).post(`/api/blueprints/${slug}/revisions`).set('Authorization', `Bearer ${key2}`).send(REV_BODY)).status).toBe(403);
    expect((await request(app).post(`/api/blueprints/${slug}/revisions`).set('Authorization', `Bearer ${key3}`).send(REV_BODY)).status).toBe(201);
  });

  it('two concurrent regenerations: exactly one of the returned keys works', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');
    const created = await alice.post('/api/blueprints').set('Origin', ORIGIN).send(BP_BODY);
    const { slug } = created.body as { slug: string };

    const [r1, r2] = await Promise.all([
      alice.post(`/api/blueprints/${slug}/key`).set('Origin', ORIGIN),
      alice.post(`/api/blueprints/${slug}/key`).set('Origin', ORIGIN),
    ]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    const [use1, use2] = await Promise.all([
      request(app).post(`/api/blueprints/${slug}/revisions`).set('Authorization', `Bearer ${r1.body.ownerToken}`).send(REV_BODY),
      request(app).post(`/api/blueprints/${slug}/revisions`).set('Authorization', `Bearer ${r2.body.ownerToken}`).send(REV_BODY),
    ]);
    expect([use1.status, use2.status].sort()).toEqual([201, 403]);
  });
});

describe('PATCH /api/blueprints/:slug (attribution)', () => {
  it('toggles showAuthor for session owner only and exposes author on GET only when enabled', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    const created = await alice.post('/api/blueprints').set('Origin', ORIGIN).send(BP_BODY);
    const { slug, ownerToken } = created.body as { slug: string; ownerToken: string };

    // Off by default
    expect((await request(app).get(`/api/blueprints/${slug}`)).body.author).toBeNull();

    // Anonymous blueprint -> author null; PATCH with key only -> 403
    const anon = await request(app).post('/api/blueprints').send(BP_BODY);
    expect((await request(app).get(`/api/blueprints/${anon.body.slug}`)).body.author).toBeNull();
    expect(
      (await request(app).patch(`/api/blueprints/${slug}`).set('Authorization', `Bearer ${ownerToken}`).send({ showAuthor: true })).status,
    ).toBe(403);
    expect((await request(app).patch(`/api/blueprints/${slug}`).send({ showAuthor: true })).status).toBe(401);
    expect((await bob.patch(`/api/blueprints/${slug}`).set('Origin', ORIGIN).send({ showAuthor: true })).status).toBe(403);

    // Invalid body -> 400
    expect((await alice.patch(`/api/blueprints/${slug}`).set('Origin', ORIGIN).send({ showAuthor: 'yes' })).status).toBe(400);
    expect((await alice.patch(`/api/blueprints/${slug}`).set('Origin', ORIGIN).send({ showAuthor: true, extra: 1 })).status).toBe(400);

    // Valid toggle -> author appears
    const p1 = await alice.patch(`/api/blueprints/${slug}`).set('Origin', ORIGIN).send({ showAuthor: true });
    expect(p1.status).toBe(200);
    expect((await request(app).get(`/api/blueprints/${slug}`)).body.author).toEqual({
      login: 'alice',
      avatarUrl: 'https://avatars.githubusercontent.com/u/1001?v=4',
    });
  });
});

describe('90-day expiry', () => {
  it('accepts 90d only with a session, copies expiresAt to revisions, rejects anonymous with 400', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');

    const anon90 = await request(app).post('/api/blueprints').send({ ...BP_BODY, expiry: '90d' });
    expect(anon90.status).toBe(400);
    expect(anon90.body.error.message).toBe('90-day expiry requires sign-in');

    const before = Date.now();
    const res = await alice.post('/api/blueprints').set('Origin', ORIGIN).send({ ...BP_BODY, expiry: '90d' });
    expect(res.status).toBe(201);
    const expiresAtMs = new Date(res.body.expiresAt as string).getTime();
    expect(expiresAtMs - before).toBeGreaterThan(89 * 24 * 3600 * 1000);

    await alice.post(`/api/blueprints/${res.body.slug}/revisions`).set('Origin', ORIGIN).send(REV_BODY);
    const bp = await Blueprint.findOne({ slug: res.body.slug }).orFail();
    const rev2 = await Revision.findOne({ blueprintId: bp._id, rev: 2 }).orFail();
    expect(rev2.expiresAt.getTime()).toBe(bp.expiresAt.getTime());
  });
});
