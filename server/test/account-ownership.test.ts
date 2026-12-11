import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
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

function makeApp() {
  return createApp(
    { MONGODB_URI: mongoUri, auth: { clientId: 'cid', clientSecret: 'csec', appOrigin: ORIGIN } },
    { github: { authorizeUrl: fake.authorizeUrl, tokenUrl: fake.tokenUrl, apiUrl: fake.apiUrl } },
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

describe('account ownership', () => {
  it('signed-in create sets ownerUserId and still returns ownerToken; anonymous create has null', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');

    const resAlice = await alice.post('/api/blueprints').set('Origin', ORIGIN).send(BP_BODY);
    expect(resAlice.status).toBe(201);
    expect(resAlice.body.ownerToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const bpAlice = await Blueprint.findOne({ slug: resAlice.body.slug }).lean();
    expect(bpAlice?.ownerUserId).not.toBeNull();

    const resAnon = await request(app).post('/api/blueprints').send(BP_BODY);
    expect(resAnon.status).toBe(201);
    const bpAnon = await Blueprint.findOne({ slug: resAnon.body.slug }).lean();
    expect(bpAnon?.ownerUserId).toBeNull();
  });

  it('signed-in fork belongs to the forking user, not the parent owner', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    const parent = await alice.post('/api/blueprints').set('Origin', ORIGIN).send(BP_BODY);
    const forkRes = await bob.post(`/api/blueprints/${parent.body.slug}/forks`).set('Origin', ORIGIN).send({});
    expect(forkRes.status).toBe(201);

    const aliceUser = await User.findOne({ login: 'alice' }).lean();
    const bobUser = await User.findOne({ login: 'bob' }).lean();
    const forkBp = await Blueprint.findOne({ slug: forkRes.body.slug }).lean();
    expect(forkBp?.ownerUserId?.toString()).toBe(bobUser?._id.toString());
    expect(forkBp?.ownerUserId?.toString()).not.toBe(aliceUser?._id.toString());
  });

  it('session owner can revise and delete without a token; other user gets 403; neither gets 401; token still works', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    const created = await alice.post('/api/blueprints').set('Origin', ORIGIN).send(BP_BODY);
    const { slug, ownerToken } = created.body as { slug: string; ownerToken: string };

    // Neither token nor session -> 401 (even for unknown slug, proving 401 happens before DB read)
    expect((await request(app).post('/api/blueprints/unknown-slug-aaaaaaaa/revisions').send(REV_BODY)).status).toBe(401);
    expect((await request(app).delete('/api/blueprints/unknown-slug-aaaaaaaa')).status).toBe(401);

    // Bob's session -> 403
    expect((await bob.post(`/api/blueprints/${slug}/revisions`).set('Origin', ORIGIN).send(REV_BODY)).status).toBe(403);
    expect((await bob.delete(`/api/blueprints/${slug}`).set('Origin', ORIGIN)).status).toBe(403);

    // Alice's session without token -> 201
    expect((await alice.post(`/api/blueprints/${slug}/revisions`).set('Origin', ORIGIN).send(REV_BODY)).status).toBe(201);

    // Token still works on account-owned blueprint
    const revByToken = await request(app)
      .post(`/api/blueprints/${slug}/revisions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(REV_BODY);
    expect(revByToken.status).toBe(201);

    // Alice's session deletes without token -> 204
    expect((await alice.delete(`/api/blueprints/${slug}`).set('Origin', ORIGIN)).status).toBe(204);
  });

  it('ownedByYou is true only for the session owner, and ownerUserId never appears in raw JSON', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    const created = await alice.post('/api/blueprints').set('Origin', ORIGIN).send(BP_BODY);
    const { slug } = created.body as { slug: string };

    const gAlice = await alice.get(`/api/blueprints/${slug}`);
    expect(gAlice.body.ownedByYou).toBe(true);
    expect(JSON.stringify(gAlice.body)).not.toContain('ownerUserId');

    const gBob = await bob.get(`/api/blueprints/${slug}`);
    expect(gBob.body.ownedByYou).toBe(false);

    const gAnon = await request(app).get(`/api/blueprints/${slug}`);
    expect(gAnon.body.ownedByYou).toBe(false);

    // Token-only owner (anonymous blueprint) has ownedByYou: false
    const anonCreated = await request(app).post('/api/blueprints').send(BP_BODY);
    const gTokenOwner = await request(app).get(`/api/blueprints/${anonCreated.body.slug}`);
    expect(gTokenOwner.body.ownedByYou).toBe(false);
  });
});

describe('POST /api/blueprints/:slug/claim', () => {
  it('links an anonymous blueprint, is idempotent for same user, and handles 409/403/401/404', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    const anon = await request(app).post('/api/blueprints').send(BP_BODY);
    const { slug, ownerToken } = anon.body as { slug: string; ownerToken: string };

    // Missing session -> 401
    expect((await request(app).post(`/api/blueprints/${slug}/claim`).set('Authorization', `Bearer ${ownerToken}`)).status).toBe(401);
    // Missing token -> 401
    expect((await alice.post(`/api/blueprints/${slug}/claim`).set('Origin', ORIGIN)).status).toBe(401);
    // Wrong token -> 403
    expect(
      (await alice.post(`/api/blueprints/${slug}/claim`).set('Origin', ORIGIN).set('Authorization', `Bearer ${'x'.repeat(43)}`)).status,
    ).toBe(403);

    // Valid claim -> 200
    const c1 = await alice.post(`/api/blueprints/${slug}/claim`).set('Origin', ORIGIN).set('Authorization', `Bearer ${ownerToken}`);
    expect(c1.status).toBe(200);
    expect(c1.body).toEqual({ slug });

    // Same user again -> 200 (idempotent)
    const c2 = await alice.post(`/api/blueprints/${slug}/claim`).set('Origin', ORIGIN).set('Authorization', `Bearer ${ownerToken}`);
    expect(c2.status).toBe(200);

    // Another user with the correct token -> 409
    const cBob = await bob.post(`/api/blueprints/${slug}/claim`).set('Origin', ORIGIN).set('Authorization', `Bearer ${ownerToken}`);
    expect(cBob.status).toBe(409);

    // Expired blueprint -> 404
    await Blueprint.collection.updateOne({ slug }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect(
      (await alice.post(`/api/blueprints/${slug}/claim`).set('Origin', ORIGIN).set('Authorization', `Bearer ${ownerToken}`)).status,
    ).toBe(404);

    // Slug injection -> 404
    expect(
      (await alice.post('/api/blueprints/%7B%22%24gt%22%3A%22%22%7D/claim').set('Origin', ORIGIN).set('Authorization', `Bearer ${ownerToken}`)).status,
    ).toBe(404);
  });

  it('concurrent claims by two users: exactly one 200 and one 409 (10 runs)', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    for (let i = 0; i < 10; i++) {
      const anon = await request(app).post('/api/blueprints').send(BP_BODY);
      const { slug, ownerToken } = anon.body as { slug: string; ownerToken: string };
      const [rA, rB] = await Promise.all([
        alice.post(`/api/blueprints/${slug}/claim`).set('Origin', ORIGIN).set('Authorization', `Bearer ${ownerToken}`),
        bob.post(`/api/blueprints/${slug}/claim`).set('Origin', ORIGIN).set('Authorization', `Bearer ${ownerToken}`),
      ]);
      expect([rA.status, rB.status].sort()).toEqual([200, 409]);
    }
  });
});

describe('GET /api/me/blueprints and DELETE /api/me', () => {
  it('lists only live caller blueprints newest first, capped at 100, without SQL or hashes', async () => {
    const app = makeApp();
    expect((await request(app).get('/api/me/blueprints')).status).toBe(401);

    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');
    await bob.post('/api/blueprints').set('Origin', ORIGIN).send({ ...BP_BODY, title: 'Bob only' });

    const aliceUser = await User.findOne({ login: 'alice' }).orFail();
    const now = Date.now();
    // Insert 101 blueprints for alice + 1 expired
    await Blueprint.insertMany([
      ...Array.from({ length: 101 }, (_, i) => ({
        slug: `slug-alice-${String(i).padStart(10, '0')}`,
        ownerTokenHash: 'h'.repeat(64),
        ownerUserId: aliceUser._id,
        title: `BP ${i}`,
        latestRev: 1,
        expiresAt: new Date(now + 86400_000),
        createdAt: new Date(now + i * 1000),
      })),
      {
        slug: 'slug-alice-expired000',
        ownerTokenHash: 'h'.repeat(64),
        ownerUserId: aliceUser._id,
        title: 'Expired',
        latestRev: 1,
        expiresAt: new Date(now - 1000),
        createdAt: new Date(now + 200_000),
      },
    ]);

    const res = await alice.get('/api/me/blueprints');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(100);
    expect(res.body[0].title).toBe('BP 100');
    expect(res.body[99].title).toBe('BP 1');
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('Bob only');
    expect(raw).not.toContain('Expired');
    expect(raw).not.toContain('schemaSql');
    expect(raw).not.toContain('ownerTokenHash');
    expect(raw).not.toContain('ownerUserId');
  });

  it('DELETE /api/me deletes user and all sessions, unlinks blueprints, clears cookie, leaves others intact', async () => {
    const app = makeApp();
    const alice1 = await signInAs(app, 'alice');
    const alice2 = await signInAs(app, 'alice'); // second device
    const bob = await signInAs(app, 'bob');

    const created = await alice1.post('/api/blueprints').set('Origin', ORIGIN).send(BP_BODY);
    const { slug, ownerToken } = created.body as { slug: string; ownerToken: string };
    await alice1.patch(`/api/blueprints/${slug}`).set('Origin', ORIGIN).send({ showAuthor: true });
    await bob.post('/api/blueprints').set('Origin', ORIGIN).send(BP_BODY);

    const del = await alice1.delete('/api/me').set('Origin', ORIGIN);
    expect(del.status).toBe(204);
    const delCookies = Array.isArray(del.headers['set-cookie']) ? del.headers['set-cookie'] : [String(del.headers['set-cookie'] ?? '')];
    expect(delCookies.some((c) => c.startsWith('repodb_session=;') && c.includes('Max-Age=0'))).toBe(true);

    // Both alice sessions are gone; bob's session and user remain
    expect((await alice1.get('/api/auth/me')).body.user).toBeNull();
    expect((await alice2.get('/api/auth/me')).body.user).toBeNull();
    expect((await bob.get('/api/auth/me')).body.user.login).toBe('bob');
    expect(await User.findOne({ login: 'alice' })).toBeNull();

    // Blueprint still opens, showAuthor reset, author null, token still works
    const getRes = await request(app).get(`/api/blueprints/${slug}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.author).toBeNull();
    const revRes = await request(app)
      .post(`/api/blueprints/${slug}/revisions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(REV_BODY);
    expect(revRes.status).toBe(201);
  });
});
