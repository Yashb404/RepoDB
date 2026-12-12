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
  title: 'Parent BP',
  schemaSql: 'CREATE TABLE t (id int);',
  seedSql: 'INSERT INTO t VALUES (1);',
  querySql: 'SELECT * FROM t;',
  expiry: '7d',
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

describe('GET /api/me/blueprints', () => {
  it('counts only open non-expired proposals on caller blueprints; ignores accepted, declined, and other users', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    const parent = (await alice.post('/api/blueprints').set('Origin', ORIGIN).send(BP_BODY)).body as { slug: string };
    const clean = (await alice.post('/api/blueprints').set('Origin', ORIGIN).send({ ...BP_BODY, title: 'Clean BP' })).body as {
      slug: string;
    };
    const bobsBp = (await bob.post('/api/blueprints').set('Origin', ORIGIN).send({ ...BP_BODY, title: 'Bob BP' })).body as {
      slug: string;
    };

    const aliceForkOfBob = (await alice.post(`/api/blueprints/${bobsBp.slug}/forks`).set('Origin', ORIGIN).send({})).body as {
      slug: string;
    };
    await alice
      .post(`/api/blueprints/${aliceForkOfBob.slug}/revisions`)
      .set('Origin', ORIGIN)
      .send({ schemaSql: BP_BODY.schemaSql, seedSql: BP_BODY.seedSql, querySql: 'SELECT count(*) FROM t;', message: 'alice edit' });
    const bobProp = await alice
      .post(`/api/blueprints/${bobsBp.slug}/proposals`)
      .set('Origin', ORIGIN)
      .send({ fromSlug: aliceForkOfBob.slug, title: 'For Bob' });
    expect(bobProp.status).toBe(201);

    const bobFork = (await bob.post(`/api/blueprints/${parent.slug}/forks`).set('Origin', ORIGIN).send({})).body as {
      slug: string;
    };
    await bob
      .post(`/api/blueprints/${bobFork.slug}/revisions`)
      .set('Origin', ORIGIN)
      .send({ schemaSql: BP_BODY.schemaSql, seedSql: BP_BODY.seedSql, querySql: 'SELECT count(*) FROM t;', message: 'bob edit' });

    const openNums: number[] = [];
    for (let i = 1; i <= 4; i++) {
      const p = await bob
        .post(`/api/blueprints/${parent.slug}/proposals`)
        .set('Origin', ORIGIN)
        .send({ fromSlug: bobFork.slug, title: `Prop ${i}` });
      expect(p.status).toBe(201);
      openNums.push((p.body as { number: number }).number);
    }

    expect((await alice.post(`/api/blueprints/${parent.slug}/proposals/${openNums[0]}/accept`).set('Origin', ORIGIN)).status).toBe(200);
    expect((await alice.post(`/api/blueprints/${parent.slug}/proposals/${openNums[1]}/decline`).set('Origin', ORIGIN)).status).toBe(200);

    // Also insert an already-expired open proposal directly to verify read-time expiry filtering.
    const parentDoc = await Blueprint.findOne({ slug: parent.slug }).orFail();
    await Proposal.collection.insertOne({
      parentId: parentDoc._id,
      number: 99,
      fromSlug: bobFork.slug,
      fromRev: 2,
      baseRev: 1,
      title: 'Expired open',
      body: '',
      schemaSql: '',
      seedSql: '',
      querySql: '',
      warnings: [],
      status: 'open',
      acceptedRev: null,
      resolvedAt: null,
      expiresAt: new Date(Date.now() - 1000),
      createdAt: new Date(),
    });

    const list = await alice.get('/api/me/blueprints');
    expect(list.status).toBe(200);
    const bySlug = new Map((list.body as { slug: string; openProposals: number }[]).map((b) => [b.slug, b]));
    expect(bySlug.get(parent.slug)?.openProposals).toBe(2);
    expect(bySlug.get(clean.slug)?.openProposals).toBe(0);
    expect(bySlug.has(bobsBp.slug)).toBe(false);
  });

  it('reports updatedAt from the latest revision createdAt (later than blueprint createdAt)', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');
    const created = (await alice.post('/api/blueprints').set('Origin', ORIGIN).send(BP_BODY)).body as { slug: string };

    await new Promise((r) => setTimeout(r, 25));

    const revRes = await alice
      .post(`/api/blueprints/${created.slug}/revisions`)
      .set('Origin', ORIGIN)
      .send({
        schemaSql: BP_BODY.schemaSql,
        seedSql: BP_BODY.seedSql,
        querySql: 'SELECT 2;',
        message: 'update later',
      });
    expect(revRes.status).toBe(201);

    const rev2 = await Revision.findOne({ rev: 2 }).orFail();
    const list = await alice.get('/api/me/blueprints');
    expect(list.status).toBe(200);
    const bp = (list.body as { slug: string; createdAt: string; updatedAt: string }[])[0]!;
    expect(bp.updatedAt).toBe(rev2.createdAt.toISOString());
    expect(new Date(bp.updatedAt).getTime()).toBeGreaterThan(new Date(bp.createdAt).getTime());
  });
});
