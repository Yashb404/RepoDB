import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Blueprint } from '../src/models/blueprint.js';
import { Proposal } from '../src/models/proposal.js';
import { Revision } from '../src/models/revision.js';
import { Session } from '../src/models/session.js';
import { User } from '../src/models/user.js';
import { clearDb, startDb, stopDb } from './helpers/db.js';
import { startFakeGitHub } from './helpers/fakeGitHub.js';

let mongoUri: string;
let fake: Awaited<ReturnType<typeof startFakeGitHub>>;
const ORIGIN = 'http://localhost:5173';
const BP_BODY = {
  title: 'Lookup BP',
  schemaSql: 'CREATE TABLE items (id int);',
  seedSql: 'INSERT INTO items VALUES (1);',
  querySql: 'SELECT * FROM items;',
  message: 'initial commit',
  expiry: '7d' as const,
};

beforeAll(async () => {
  mongoUri = await startDb();
  await Promise.all([
    User.syncIndexes(),
    Session.syncIndexes(),
    Blueprint.syncIndexes(),
    Revision.syncIndexes(),
    Proposal.syncIndexes(),
  ]);
  fake = await startFakeGitHub({ clientId: 'cid', clientSecret: 'csec' });
});

afterAll(async () => {
  await fake.close();
  await stopDb();
});

beforeEach(clearDb);

function makeApp(options?: Parameters<typeof createApp>[1]) {
  return createApp(
    { MONGODB_URI: mongoUri, auth: { clientId: 'cid', clientSecret: 'csec', appOrigin: ORIGIN } },
    { logger: pino({ level: 'silent' }), github: { authorizeUrl: fake.authorizeUrl, tokenUrl: fake.tokenUrl, apiUrl: fake.apiUrl }, ...options },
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

describe('POST /api/blueprints/lookup', () => {
  it('returns only live blueprints in request order and omits expired, deleted, and unknown slugs', async () => {
    const app = makeApp();
    const first = (await request(app).post('/api/blueprints').send({ ...BP_BODY, title: 'First' })).body as {
      slug: string;
      ownerToken: string;
    };
    const expired = (await request(app).post('/api/blueprints').send({ ...BP_BODY, title: 'Expired' })).body as {
      slug: string;
    };
    const deleted = (await request(app).post('/api/blueprints').send({ ...BP_BODY, title: 'Deleted' })).body as {
      slug: string;
      ownerToken: string;
    };
    const second = (await request(app).post('/api/blueprints').send({ ...BP_BODY, title: 'Second' })).body as {
      slug: string;
    };

    await Blueprint.collection.updateOne({ slug: expired.slug }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await request(app).delete(`/api/blueprints/${deleted.slug}`).set('Authorization', `Bearer ${deleted.ownerToken}`)).status).toBe(204);

    const res = await request(app)
      .post('/api/blueprints/lookup')
      .send({
        slugs: [second.slug, expired.slug, 'missing_slug_12345678', deleted.slug, first.slug, second.slug],
      });

    expect(res.status).toBe(200);
    const list = (res.body as { blueprints: { slug: string; title: string }[] }).blueprints;
    expect(list.map((b) => b.slug)).toEqual([second.slug, first.slug]);
    expect(list.map((b) => b.title)).toEqual(['Second', 'First']);
  });

  it('rejects 51 slugs, empty list, non-slugs, unknown fields, and operator injections with 400', async () => {
    const app = makeApp();
    const validSlug = 'abcdefghijklmnopqrstu';

    expect((await request(app).post('/api/blueprints/lookup').send({ slugs: [] })).status).toBe(400);
    expect(
      (await request(app).post('/api/blueprints/lookup').send({ slugs: Array.from({ length: 51 }, () => validSlug) })).status,
    ).toBe(400);
    expect((await request(app).post('/api/blueprints/lookup').send({ slugs: ['too-short'] })).status).toBe(400);
    expect((await request(app).post('/api/blueprints/lookup').send({ slugs: [{ $gt: '' }] })).status).toBe(400);
    expect((await request(app).post('/api/blueprints/lookup').send({ slugs: { $gt: '' } })).status).toBe(400);
    expect((await request(app).post('/api/blueprints/lookup').send({ slugs: [validSlug], extra: 1 })).status).toBe(400);
  });

  it('sets openProposals to null for non-owners/anonymous and counts open non-expired proposals for signed-in owner', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    const aliceBp = (await alice.post('/api/blueprints').set('Origin', ORIGIN).send({ ...BP_BODY, title: 'Alice Parent' })).body as {
      slug: string;
    };
    const bobBp = (await bob.post('/api/blueprints').set('Origin', ORIGIN).send({ ...BP_BODY, title: 'Bob Own' })).body as {
      slug: string;
    };
    const bobFork = (await bob.post(`/api/blueprints/${aliceBp.slug}/forks`).set('Origin', ORIGIN).send({})).body as { slug: string };
    await bob
      .post(`/api/blueprints/${bobFork.slug}/revisions`)
      .set('Origin', ORIGIN)
      .send({ schemaSql: BP_BODY.schemaSql, seedSql: BP_BODY.seedSql, querySql: 'SELECT 2;', message: 'fork change' });
    await bob
      .post(`/api/blueprints/${aliceBp.slug}/proposals`)
      .set('Origin', ORIGIN)
      .send({ fromSlug: bobFork.slug, title: 'Open prop' });

    const anonRes = await request(app)
      .post('/api/blueprints/lookup')
      .send({ slugs: [aliceBp.slug, bobBp.slug] });
    expect(anonRes.status).toBe(200);
    const anonList = (anonRes.body as { blueprints: { openProposals: number | null }[] }).blueprints;
    expect(anonList.map((b) => b.openProposals)).toEqual([null, null]);

    const aliceRes = await alice
      .post('/api/blueprints/lookup')
      .set('Origin', ORIGIN)
      .send({ slugs: [aliceBp.slug, bobBp.slug] });
    expect(aliceRes.status).toBe(200);
    const aliceList = (aliceRes.body as { blueprints: { slug: string; openProposals: number | null; forkCount: number }[] }).blueprints;
    expect(aliceList[0]?.openProposals).toBe(1);
    expect(aliceList[0]?.forkCount).toBe(1);
    expect(aliceList[1]?.openProposals).toBeNull();
  });

  it('reads lastMessage and updatedAt from the latest revision and returns exact allowed keys', async () => {
    const app = makeApp();
    const created = (await request(app).post('/api/blueprints').send(BP_BODY)).body as { slug: string; ownerToken: string };
    await new Promise((r) => setTimeout(r, 25));

    await request(app)
      .post(`/api/blueprints/${created.slug}/revisions`)
      .set('Authorization', `Bearer ${created.ownerToken}`)
      .send({
        schemaSql: BP_BODY.schemaSql,
        seedSql: BP_BODY.seedSql,
        querySql: 'SELECT 42;',
        message: 'latest rev msg',
      });

    const rev2 = await Revision.findOne({ rev: 2 }).orFail();
    const res = await request(app)
      .post('/api/blueprints/lookup')
      .send({ slugs: [created.slug] });
    expect(res.status).toBe(200);

    const [entry] = (res.body as { blueprints: Record<string, unknown>[] }).blueprints;
    expect(entry).toBeDefined();
    expect(Object.keys(entry!).sort()).toEqual([
      'createdAt',
      'expiresAt',
      'forkCount',
      'forkedFrom',
      'lastMessage',
      'latestRev',
      'openProposals',
      'slug',
      'title',
      'updatedAt',
    ]);
    expect(entry!['lastMessage']).toBe('latest rev msg');
    expect(entry!['updatedAt']).toBe(rev2.createdAt.toISOString());
    expect(entry!['latestRev']).toBe(2);
    expect(JSON.stringify(res.body)).not.toContain('ownerTokenHash');
    expect(JSON.stringify(res.body)).not.toContain('ownerUserId');
    expect(JSON.stringify(res.body)).not.toContain('SELECT 42;');
  });

  it('counts lookup against the read rate-limit budget', async () => {
    const app = makeApp({
      rateLimits: {
        read: { limit: 3, windowMs: 60_000 },
        write: { limit: 1, windowMs: 60_000 },
      },
    });
    const created = (await request(app).post('/api/blueprints').send(BP_BODY)).body as { slug: string };
    // Write budget (1) is now exhausted; read lookups still get their budget of 3.
    for (let i = 0; i < 3; i++) {
      expect((await request(app).post('/api/blueprints/lookup').send({ slugs: [created.slug] })).status).toBe(200);
    }
    expect((await request(app).post('/api/blueprints/lookup').send({ slugs: [created.slug] })).status).toBe(429);
  });
});
