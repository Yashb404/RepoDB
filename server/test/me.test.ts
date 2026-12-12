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

describe('GET /api/me/proposals', () => {
  it('requires a session and returns only open non-expired proposals on caller blueprints', async () => {
    const app = makeApp();
    expect((await request(app).get('/api/me/proposals')).status).toBe(401);

    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    const parent = (await alice.post('/api/blueprints').set('Origin', ORIGIN).send({ ...BP_BODY, title: 'Alice Parent' })).body as {
      slug: string;
    };
    const bobsBp = (await bob.post('/api/blueprints').set('Origin', ORIGIN).send({ ...BP_BODY, title: 'Bob Parent' })).body as {
      slug: string;
    };

    const bobFork = (await bob.post(`/api/blueprints/${parent.slug}/forks`).set('Origin', ORIGIN).send({})).body as { slug: string };
    await bob
      .post(`/api/blueprints/${bobFork.slug}/revisions`)
      .set('Origin', ORIGIN)
      .send({ schemaSql: BP_BODY.schemaSql, seedSql: BP_BODY.seedSql, querySql: 'SELECT 2;', message: 'bob change' });

    const pOpen = (
      await bob.post(`/api/blueprints/${parent.slug}/proposals`).set('Origin', ORIGIN).send({ fromSlug: bobFork.slug, title: 'Open item' })
    ).body as { number: number };
    const pAccepted = (
      await bob.post(`/api/blueprints/${parent.slug}/proposals`).set('Origin', ORIGIN).send({ fromSlug: bobFork.slug, title: 'Accepted item' })
    ).body as { number: number };
    await alice.post(`/api/blueprints/${parent.slug}/proposals/${pAccepted.number}/accept`).set('Origin', ORIGIN);

    // Bob's own blueprint gets a proposal from Alice — must NOT show up for Alice.
    const aliceForkOfBob = (await alice.post(`/api/blueprints/${bobsBp.slug}/forks`).set('Origin', ORIGIN).send({})).body as {
      slug: string;
    };
    await alice
      .post(`/api/blueprints/${aliceForkOfBob.slug}/revisions`)
      .set('Origin', ORIGIN)
      .send({ schemaSql: BP_BODY.schemaSql, seedSql: BP_BODY.seedSql, querySql: 'SELECT 3;', message: 'alice edit' });
    await alice
      .post(`/api/blueprints/${bobsBp.slug}/proposals`)
      .set('Origin', ORIGIN)
      .send({ fromSlug: aliceForkOfBob.slug, title: 'Bob only' });

    const res = await alice.get('/api/me/proposals?status=open');
    expect(res.status).toBe(200);
    const items = res.body as Record<string, unknown>[];
    expect(items).toHaveLength(1);
    expect(Object.keys(items[0]!).sort()).toEqual([
      'blueprintSlug',
      'blueprintTitle',
      'createdAt',
      'fromSlug',
      'number',
      'title',
    ]);
    expect(items[0]).toMatchObject({
      blueprintSlug: parent.slug,
      blueprintTitle: 'Alice Parent',
      number: pOpen.number,
      title: 'Open item',
      fromSlug: bobFork.slug,
    });
  });
});

describe('GET /api/me/activity', () => {
  it('requires a session and excludes another user unrelated activity', async () => {
    const app = makeApp();
    expect((await request(app).get('/api/me/activity')).status).toBe(401);

    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    await alice.post('/api/blueprints').set('Origin', ORIGIN).send({ ...BP_BODY, title: 'Alice Solo' });
    const bobsBp = (await bob.post('/api/blueprints').set('Origin', ORIGIN).send({ ...BP_BODY, title: 'Bob Secret' })).body as {
      slug: string;
    };
    await bob
      .post(`/api/blueprints/${bobsBp.slug}/revisions`)
      .set('Origin', ORIGIN)
      .send({ schemaSql: BP_BODY.schemaSql, seedSql: BP_BODY.seedSql, querySql: 'SELECT 2;', message: 'bob internal' });

    const res = await alice.get('/api/me/activity');
    expect(res.status).toBe(200);
    const events = res.body as { blueprintTitle: string; type: string }[];
    expect(events.some((e) => e.blueprintTitle === 'Alice Solo')).toBe(true);
    expect(JSON.stringify(events)).not.toContain('Bob Secret');
    expect(JSON.stringify(events)).not.toContain('bob internal');
    expect(JSON.stringify(events)).not.toContain(bobsBp.slug);
  });

  it('hides fork slug and title on fork events and asserts exact event keys', async () => {
    const app = makeApp();
    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    const parent = (await alice.post('/api/blueprints').set('Origin', ORIGIN).send({ ...BP_BODY, title: 'Parent Repo' })).body as {
      slug: string;
    };
    const bobFork = (await bob.post(`/api/blueprints/${parent.slug}/forks`).set('Origin', ORIGIN).send({})).body as {
      slug: string;
    };
    await bob
      .post(`/api/blueprints/${bobFork.slug}/revisions`)
      .set('Origin', ORIGIN)
      .send({ schemaSql: BP_BODY.schemaSql, seedSql: BP_BODY.seedSql, querySql: 'SELECT 9;', message: 'secret fork edit' });

    const res = await alice.get('/api/me/activity');
    expect(res.status).toBe(200);
    const events = res.body as Record<string, unknown>[];
    const forkEvent = events.find((e) => e['type'] === 'fork');
    expect(forkEvent).toBeDefined();
    expect(Object.keys(forkEvent!).sort()).toEqual(['at', 'blueprintSlug', 'blueprintTitle', 'type']);
    expect(forkEvent).toMatchObject({
      type: 'fork',
      blueprintSlug: parent.slug,
      blueprintTitle: 'Parent Repo',
    });
    expect(JSON.stringify(events)).not.toContain(bobFork.slug);
    expect(JSON.stringify(events)).not.toContain('secret fork edit');
  });

  it('merges revisions, forks, and proposals in descending time order and caps at 30', async () => {
    const app = makeApp({
      rateLimits: {
        read: { limit: 500, windowMs: 60_000 },
        write: { limit: 100, windowMs: 60_000 },
      },
    });
    const alice = await signInAs(app, 'alice');
    const bob = await signInAs(app, 'bob');

    const parent = (await alice.post('/api/blueprints').set('Origin', ORIGIN).send({ ...BP_BODY, title: 'Merge Parent' })).body as {
      slug: string;
    };
    const bobFork = (await bob.post(`/api/blueprints/${parent.slug}/forks`).set('Origin', ORIGIN).send({})).body as {
      slug: string;
    };

    // Add 32 revisions + 1 proposal so merged events > 30
    for (let i = 2; i <= 33; i++) {
      const r = await alice
        .post(`/api/blueprints/${parent.slug}/revisions`)
        .set('Origin', ORIGIN)
        .send({ schemaSql: BP_BODY.schemaSql, seedSql: BP_BODY.seedSql, querySql: `SELECT ${i};`, message: `rev ${i}` });
      expect(r.status).toBe(201);
    }
    await new Promise((r) => setTimeout(r, 15));
    const propRes = await bob
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Origin', ORIGIN)
      .send({ fromSlug: bobFork.slug, title: 'Latest Proposal' });
    expect(propRes.status).toBe(201);

    const res = await alice.get('/api/me/activity');
    expect(res.status).toBe(200);
    const events = res.body as { type: string; at: string; proposalNumber?: number; rev?: number }[];
    expect(events).toHaveLength(30);
    expect(events[0]?.type).toBe('proposal_opened');
    expect(events[1]).toMatchObject({ type: 'revision', rev: 33 });
    for (let i = 1; i < events.length; i++) {
      expect(Date.parse(events[i - 1]!.at)).toBeGreaterThanOrEqual(Date.parse(events[i]!.at));
    }
  });
});
