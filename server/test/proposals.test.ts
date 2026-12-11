import { Writable } from 'node:stream';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { REDACT_PATHS } from '../src/logger.js';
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
const BASE_SQL = {
  title: 'Parent BP',
  schemaSql: 'CREATE TABLE t (id int);',
  seedSql: 'INSERT INTO t VALUES (1);',
  querySql: 'SELECT * FROM t;',
  expiry: '7d',
};
const REV_SQL = {
  schemaSql: BASE_SQL.schemaSql,
  seedSql: BASE_SQL.seedSql,
  querySql: BASE_SQL.querySql,
};

beforeAll(async () => {
  mongoUri = await startDb();
  await Promise.all([
    Blueprint.syncIndexes(),
    Revision.syncIndexes(),
    Proposal.syncIndexes(),
    User.syncIndexes(),
    Session.syncIndexes(),
  ]);
  fake = await startFakeGitHub({ clientId: 'cid', clientSecret: 'csec' });
});

afterAll(async () => {
  await fake.close();
  await stopDb();
});

beforeEach(clearDb);

function makeApp(opts: { now?: () => number; logger?: pino.Logger } = {}) {
  return createApp(
    { MONGODB_URI: mongoUri, auth: { clientId: 'cid', clientSecret: 'csec', appOrigin: ORIGIN } },
    {
      github: { authorizeUrl: fake.authorizeUrl, tokenUrl: fake.tokenUrl, apiUrl: fake.apiUrl },
      rateLimits: { read: { limit: 500, windowMs: 60_000 }, write: { limit: 500, windowMs: 60_000 } },
      ...(opts.now && { now: opts.now }),
      ...(opts.logger && { logger: opts.logger }),
    },
  );
}

async function createAndFork(app: ReturnType<typeof makeApp>) {
  const parentRes = await request(app).post('/api/blueprints').send(BASE_SQL);
  const parent = parentRes.body as { slug: string; ownerToken: string };
  const forkRes = await request(app).post(`/api/blueprints/${parent.slug}/forks`).send({});
  const fork = forkRes.body as { slug: string; ownerToken: string };
  await request(app)
    .post(`/api/blueprints/${fork.slug}/revisions`)
    .set('Authorization', `Bearer ${fork.ownerToken}`)
    .send({
      schemaSql: BASE_SQL.schemaSql,
      seedSql: BASE_SQL.seedSql,
      querySql: 'SELECT count(*) FROM t;',
      message: 'count rows',
    });
  return { parent, fork };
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

describe('proposals API', () => {
  it('happy path: propose, list, read detail, accept, and update parent latest revision', async () => {
    const app = makeApp();
    const { parent, fork } = await createAndFork(app);

    const propRes = await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${fork.ownerToken}`)
      .send({ fromSlug: fork.slug, title: 'Count rows instead', body: 'Faster summary' });
    expect(propRes.status).toBe(201);
    expect(propRes.body).toEqual({ number: 1, status: 'open' });

    const listRes = await request(app)
      .get(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${parent.ownerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0]).toMatchObject({ number: 1, title: 'Count rows instead', status: 'open', fromSlug: fork.slug, fromRev: 2, baseRev: 1 });
    expect(listRes.body[0].querySql).toBeUndefined();

    const detailRes = await request(app)
      .get(`/api/blueprints/${parent.slug}/proposals/1`)
      .set('Authorization', `Bearer ${parent.ownerToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body).toMatchObject({
      number: 1,
      body: 'Faster summary',
      querySql: 'SELECT count(*) FROM t;',
      parentLatestRev: 1,
      revisionsSinceBase: 0,
    });

    const acceptRes = await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals/1/accept`)
      .set('Authorization', `Bearer ${parent.ownerToken}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body).toEqual({ number: 1, status: 'accepted', rev: 2 });

    const parentGet = await request(app).get(`/api/blueprints/${parent.slug}`);
    expect(parentGet.body.latestRev).toBe(2);
    expect(parentGet.body.querySql).toBe('SELECT count(*) FROM t;');
    expect(parentGet.body.message).toBe('Merge proposal #1: Count rows instead');
  });

  it('decline path and 409 on re-accept or re-decline', async () => {
    const app = makeApp();
    const { parent, fork } = await createAndFork(app);
    await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${fork.ownerToken}`)
      .send({ fromSlug: fork.slug, title: 'Decline me' });

    const dec = await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals/1/decline`)
      .set('Authorization', `Bearer ${parent.ownerToken}`);
    expect(dec.status).toBe(200);
    expect(dec.body).toEqual({ number: 1, status: 'declined' });

    expect(
      (await request(app).post(`/api/blueprints/${parent.slug}/proposals/1/accept`).set('Authorization', `Bearer ${parent.ownerToken}`)).status,
    ).toBe(409);
    expect(
      (await request(app).post(`/api/blueprints/${parent.slug}/proposals/1/decline`).set('Authorization', `Bearer ${parent.ownerToken}`)).status,
    ).toBe(409);
  });

  it('auth matrix: strangers, wrong keys, and unrelated sessions are rejected with 401/403', async () => {
    const app = makeApp();
    const { parent, fork } = await createAndFork(app);
    const strangerSession = await signInAs(app, 'bob');

    await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${fork.ownerToken}`)
      .send({ fromSlug: fork.slug, title: 'Auth check' });

    // Stranger (no auth) -> 401
    expect((await request(app).get(`/api/blueprints/${parent.slug}/proposals`)).status).toBe(401);
    expect((await request(app).get(`/api/blueprints/${parent.slug}/proposals/1`)).status).toBe(401);
    expect((await request(app).post(`/api/blueprints/${parent.slug}/proposals/1/accept`)).status).toBe(401);
    expect((await request(app).post(`/api/blueprints/${parent.slug}/proposals/1/decline`)).status).toBe(401);

    // Fork key cannot list all or accept/decline on parent -> 403
    expect(
      (await request(app).get(`/api/blueprints/${parent.slug}/proposals`).set('Authorization', `Bearer ${fork.ownerToken}`)).status,
    ).toBe(403);
    expect(
      (await request(app).post(`/api/blueprints/${parent.slug}/proposals/1/accept`).set('Authorization', `Bearer ${fork.ownerToken}`)).status,
    ).toBe(403);
    expect(
      (await request(app).post(`/api/blueprints/${parent.slug}/proposals/1/decline`).set('Authorization', `Bearer ${fork.ownerToken}`)).status,
    ).toBe(403);

    // Parent key cannot propose as the fork -> 403
    expect(
      (
        await request(app)
          .post(`/api/blueprints/${parent.slug}/proposals`)
          .set('Authorization', `Bearer ${parent.ownerToken}`)
          .send({ fromSlug: fork.slug, title: 'Spoofed' })
      ).status,
    ).toBe(403);

    // Unrelated session user -> 403
    expect((await strangerSession.get(`/api/blueprints/${parent.slug}/proposals`)).status).toBe(403);
    expect((await strangerSession.get(`/api/blueprints/${parent.slug}/proposals/1`)).status).toBe(403);
    expect((await strangerSession.post(`/api/blueprints/${parent.slug}/proposals/1/accept`).set('Origin', ORIGIN)).status).toBe(403);

    // Proposals are private: a stranger cannot tell which proposal numbers exist (1 exists, 99 does not).
    const existing = await strangerSession.get(`/api/blueprints/${parent.slug}/proposals/1`);
    const missing = await strangerSession.get(`/api/blueprints/${parent.slug}/proposals/99`);
    expect(missing.status).toBe(existing.status);
    expect(missing.body.error.code).toBe(existing.body.error.code);
    expect(missing.body.error.message).toBe(existing.body.error.message);
  });

  it('rejects non-direct forks (fork-of-fork) and unrelated blueprints with 400', async () => {
    const app = makeApp();
    const { parent, fork } = await createAndFork(app);
    const grandForkRes = await request(app).post(`/api/blueprints/${fork.slug}/forks`).send({});
    const grandFork = grandForkRes.body as { slug: string; ownerToken: string };
    const unrelatedRes = await request(app).post('/api/blueprints').send(BASE_SQL);
    const unrelated = unrelatedRes.body as { slug: string; ownerToken: string };

    const r1 = await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${grandFork.ownerToken}`)
      .send({ fromSlug: grandFork.slug, title: 'Grandfork' });
    expect(r1.status).toBe(400);

    const r2 = await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${unrelated.ownerToken}`)
      .send({ fromSlug: unrelated.slug, title: 'Unrelated' });
    expect(r2.status).toBe(400);
  });

  it('author can read their own proposal detail and ?from= list, but not other forks proposals', async () => {
    const app = makeApp();
    const { parent, fork: fork1 } = await createAndFork(app);
    const fork2Res = await request(app).post(`/api/blueprints/${parent.slug}/forks`).send({});
    const fork2 = fork2Res.body as { slug: string; ownerToken: string };
    await request(app)
      .post(`/api/blueprints/${fork2.slug}/revisions`)
      .set('Authorization', `Bearer ${fork2.ownerToken}`)
      .send({ ...REV_SQL, querySql: 'SELECT 99;', message: 'fork2' });

    await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${fork1.ownerToken}`)
      .send({ fromSlug: fork1.slug, title: 'P1' });
    await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${fork2.ownerToken}`)
      .send({ fromSlug: fork2.slug, title: 'P2' });

    const ownList = await request(app)
      .get(`/api/blueprints/${parent.slug}/proposals?from=${fork1.slug}`)
      .set('Authorization', `Bearer ${fork1.ownerToken}`);
    expect(ownList.status).toBe(200);
    expect(ownList.body).toHaveLength(1);
    expect(ownList.body[0].title).toBe('P1');

    expect(
      (await request(app).get(`/api/blueprints/${parent.slug}/proposals/1`).set('Authorization', `Bearer ${fork1.ownerToken}`)).status,
    ).toBe(200);
    expect(
      (await request(app).get(`/api/blueprints/${parent.slug}/proposals/2`).set('Authorization', `Bearer ${fork1.ownerToken}`)).status,
    ).toBe(403);
  });

  it('frozen copy: editing or deleting the fork does not affect the proposal; tracks revisionsSinceBase', async () => {
    const app = makeApp();
    const { parent, fork } = await createAndFork(app);

    await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${fork.ownerToken}`)
      .send({ fromSlug: fork.slug, title: 'Frozen' });

    // Edit fork after proposing, then delete fork
    await request(app)
      .post(`/api/blueprints/${fork.slug}/revisions`)
      .set('Authorization', `Bearer ${fork.ownerToken}`)
      .send({ ...REV_SQL, querySql: 'SELECT 999;', message: 'later' });
    await request(app).delete(`/api/blueprints/${fork.slug}`).set('Authorization', `Bearer ${fork.ownerToken}`);

    // Parent adds 2 revisions
    for (const q of ['SELECT 10;', 'SELECT 20;']) {
      await request(app)
        .post(`/api/blueprints/${parent.slug}/revisions`)
        .set('Authorization', `Bearer ${parent.ownerToken}`)
        .send({ ...REV_SQL, querySql: q, message: 'parent moved' });
    }

    const detail = await request(app)
      .get(`/api/blueprints/${parent.slug}/proposals/1`)
      .set('Authorization', `Bearer ${parent.ownerToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.querySql).toBe('SELECT count(*) FROM t;');
    expect(detail.body.revisionsSinceBase).toBe(2);

    const acc = await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals/1/accept`)
      .set('Authorization', `Bearer ${parent.ownerToken}`);
    expect(acc.status).toBe(200);
    expect(acc.body.rev).toBe(4);
  });

  it('rejects identical-to-head with 400 and BLOCK secrets with 422', async () => {
    const app = makeApp();
    const parentRes = await request(app).post('/api/blueprints').send(BASE_SQL);
    const parent = parentRes.body as { slug: string; ownerToken: string };
    const forkRes = await request(app).post(`/api/blueprints/${parent.slug}/forks`).send({});
    const fork = forkRes.body as { slug: string; ownerToken: string };

    const ident = await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${fork.ownerToken}`)
      .send({ fromSlug: fork.slug, title: 'No-op' });
    expect(ident.status).toBe(400);

    // Inject a BLOCK secret directly into fork revision 2 (bypassing scanner) and propose
    const forkBp = await Blueprint.findOne({ slug: fork.slug }).orFail();
    await Revision.create({
      blueprintId: forkBp._id,
      rev: 2,
      schemaSql: BASE_SQL.schemaSql,
      seedSql: "INSERT INTO t VALUES ('AKIAABCDEFGHIJKLMNOP');",
      querySql: 'SELECT * FROM t;',
      message: 'secret',
      expiresAt: forkBp.expiresAt,
    });
    await Blueprint.updateOne({ _id: forkBp._id }, { $set: { latestRev: 2 } });

    const sec = await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${fork.ownerToken}`)
      .send({ fromSlug: fork.slug, title: 'Secret' });
    expect(sec.status).toBe(422);
    expect(await Proposal.countDocuments()).toBe(0);
  });

  it('concurrency: 10 parallel accepts yield one 200 and nine 409s; 20 parallel proposals get numbers 1..20', async () => {
    const app = makeApp();
    const { parent, fork } = await createAndFork(app);
    await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${fork.ownerToken}`)
      .send({ fromSlug: fork.slug, title: 'Race accept' });

    const accepts = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post(`/api/blueprints/${parent.slug}/proposals/1/accept`)
          .set('Authorization', `Bearer ${parent.ownerToken}`),
      ),
    );
    const statuses = accepts.map((r) => r.status).sort((a, b) => a - b);
    expect(statuses).toEqual([200, ...Array(9).fill(409)]);
    expect((await Blueprint.findOne({ slug: parent.slug }).orFail()).latestRev).toBe(2);

    // 20 parallel proposals from 20 different forks
    const forks = await Promise.all(
      Array.from({ length: 20 }, async (_, i) => {
        const f = (await request(app).post(`/api/blueprints/${parent.slug}/forks`).send({})).body as {
          slug: string;
          ownerToken: string;
        };
        await request(app)
          .post(`/api/blueprints/${f.slug}/revisions`)
          .set('Authorization', `Bearer ${f.ownerToken}`)
          .send({ ...REV_SQL, querySql: `SELECT ${i + 100};`, message: `f${i}` });
        return f;
      }),
    );

    const created = await Promise.all(
      forks.map((f, i) =>
        request(app)
          .post(`/api/blueprints/${parent.slug}/proposals`)
          .set('Authorization', `Bearer ${f.ownerToken}`)
          .send({ fromSlug: f.slug, title: `P${i}` }),
      ),
    );
    expect(created.every((r) => r.status === 201)).toBe(true);
    const numbers = created.map((r) => r.body.number as number).sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: 20 }, (_, i) => i + 2));
  });

  it('accept at 200-revision cap returns 409 and reverts proposal to open; 51st open proposal returns 409', async () => {
    const app = makeApp();
    const { parent, fork } = await createAndFork(app);
    await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${fork.ownerToken}`)
      .send({ fromSlug: fork.slug, title: 'At cap' });

    const parentBp = await Blueprint.findOne({ slug: parent.slug }).orFail();
    await Revision.insertMany(
      Array.from({ length: 199 }, (_, i) => ({
        blueprintId: parentBp._id,
        rev: i + 2,
        schemaSql: BASE_SQL.schemaSql,
        seedSql: BASE_SQL.seedSql,
        querySql: BASE_SQL.querySql,
        message: '',
        expiresAt: parentBp.expiresAt,
      })),
    );
    await Blueprint.updateOne({ _id: parentBp._id }, { $set: { latestRev: 200 } });

    const acc = await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals/1/accept`)
      .set('Authorization', `Bearer ${parent.ownerToken}`);
    expect(acc.status).toBe(409);
    expect((await Proposal.findOne({ parentId: parentBp._id, number: 1 }).orFail()).status).toBe('open');

    // 50 open proposals cap (already 1 open above -> insert 49 more)
    await Proposal.insertMany(
      Array.from({ length: 49 }, (_, i) => ({
        parentId: parentBp._id,
        number: i + 2,
        fromSlug: fork.slug,
        fromRev: 2,
        baseRev: 1,
        title: `Open ${i}`,
        schemaSql: BASE_SQL.schemaSql,
        seedSql: BASE_SQL.seedSql,
        querySql: 'SELECT 2;',
        status: 'open',
        expiresAt: parentBp.expiresAt,
      })),
    );
    const p51 = await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${fork.ownerToken}`)
      .send({ fromSlug: fork.slug, title: '51st' });
    expect(p51.status).toBe(409);
  });

  it('expiry, parent delete (zero orphans), NoSQL injection, and log redaction', async () => {
    let logs = '';
    const stream = new Writable({
      write(chunk, _enc, cb) {
        logs += chunk.toString();
        cb();
      },
    });
    const app = makeApp({ logger: pino({ level: 'info', redact: REDACT_PATHS }, stream) });
    const { parent, fork } = await createAndFork(app);

    await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals`)
      .set('Authorization', `Bearer ${fork.ownerToken}`)
      .send({ fromSlug: fork.slug, title: 'SecretLogCheck' });

    // NoSQL injection
    expect(
      (
        await request(app)
          .post(`/api/blueprints/${parent.slug}/proposals`)
          .set('Authorization', `Bearer ${fork.ownerToken}`)
          .send({ fromSlug: { $gt: '' }, title: 'Inject' })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .get(`/api/blueprints/${parent.slug}/proposals/%7B%22%24ne%22%3A1%7D`)
          .set('Authorization', `Bearer ${parent.ownerToken}`)
      ).status,
    ).toBe(404);

    // Accept & check logs contain neither owner keys nor SQL
    await request(app)
      .post(`/api/blueprints/${parent.slug}/proposals/1/accept`)
      .set('Authorization', `Bearer ${parent.ownerToken}`);
    expect(logs).not.toContain(parent.ownerToken);
    expect(logs).not.toContain(fork.ownerToken);
    expect(logs).not.toContain('SELECT count(*) FROM t;');

    // Expire parent -> all proposal routes return 404
    await Blueprint.collection.updateOne({ slug: parent.slug }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect(
      (await request(app).get(`/api/blueprints/${parent.slug}/proposals`).set('Authorization', `Bearer ${parent.ownerToken}`)).status,
    ).toBe(404);
    expect(
      (await request(app).get(`/api/blueprints/${parent.slug}/proposals/1`).set('Authorization', `Bearer ${parent.ownerToken}`)).status,
    ).toBe(404);

    // Unexpire and delete parent -> zero proposals left
    await Blueprint.collection.updateOne({ slug: parent.slug }, { $set: { expiresAt: new Date(Date.now() + 86400_000) } });
    expect(
      (await request(app).delete(`/api/blueprints/${parent.slug}`).set('Authorization', `Bearer ${parent.ownerToken}`)).status,
    ).toBe(204);
    expect(await Proposal.countDocuments()).toBe(0);
  });
});
